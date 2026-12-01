/**
 * apps/api/src/modules/assistant-knowledge/proposte-settimanali.ts — il giro settimanale delle
 * domande non coperte (ADR-0065 D11 livello 4, piano del RAG voce R3b).
 *
 *   pnpm assistant-knowledge:proposte            scrive le proposte della settimana scorsa
 *   pnpm assistant-knowledge:proposte --prova    dice che cosa proporrebbe, senza scrivere
 *   pnpm assistant-knowledge:proposte --settimana AAAA-MM-GG   un'altra settimana (un lunedì)
 *
 * CHE COSA FA. Legge le domande NON_COPERTA della settimana (già generiche: le ha rese tali l'API
 * quando le ha registrate), le raggruppa per parole in comune e, per ogni gruppo con almeno
 * `MIN_DOMANDE` domande, propone una di tre cose (D11):
 *   SINONIMO   un concetto esiste e la biblioteca lo trova per significato, ma le parole della
 *              domanda non portavano a lui: si propone di aggiungerle alla sua descrizione;
 *   DOCUMENTO  il gruppo chiede «come si fa», «che cosa significa», una regola: serve un documento;
 *   CONCETTO   il resto: serve un concetto o un'operazione di lettura nuova (una PR, con le prove).
 * Le proposte arrivano nel Backstage, al mandato di piattaforma; niente entra nella mappa senza
 * approvazione. Il giro è un programma deterministico, senza modello: decide per regole scritte qui.
 * Rieseguito sulla stessa settimana non duplica (chiave della proposta).
 */
import { pool } from "../../db/client.js";
import { makeEmbedder, type Embedder } from "../semantic-matching/voyage-client.js";
import { env } from "../../config/env.js";
import * as repo from "./repository.js";
import { lunedi } from "./domande.js";
import { raggruppa, termini, tipoDelGruppo } from "./gruppi.js";

export const MIN_DOMANDE = 2;

export interface EsitoProposte { settimana: string; domande: number; gruppi: number; proposte: number; nuove: number; perTipo: Record<string, number> }

export async function proponi(opts: { settimana?: string; prova?: boolean; embedder?: Embedder | null; log?: (o: object) => void } = {}): Promise<EsitoProposte> {
  const log = opts.log ?? ((o: object) => console.log(JSON.stringify(o)));
  const settimana = opts.settimana ?? lunedi(new Date(Date.now() - 7 * 86_400_000));
  const domande = await repo.domandeNonCoperte(pool, settimana);
  const gruppi = raggruppa(domande).filter((g) => g.domande.length >= MIN_DOMANDE);
  const embedder = opts.embedder !== undefined ? opts.embedder : env.VOYAGE_API_KEY ? makeEmbedder() : null;
  const vettori = embedder && gruppi.length > 0 ? await embedder.embed(gruppi.map((g) => termini(g)), "query") : [];
  const esito: EsitoProposte = { settimana, domande: domande.length, gruppi: gruppi.length, proposte: 0, nuove: 0, perTipo: {} };
  for (const [i, g] of gruppi.entries()) {
    const t = termini(g);
    // Il primo concetto per significato, se la biblioteca lo trova per significato e non per parole:
    // per parole la domanda lo avrebbe già trovato, e allora la proposta non aggiunge niente.
    const primo = vettori[i] ? (await repo.cercaConcetti(pool, t, vettori[i]!, 1))[0] : undefined;
    const perSignificato = primo && primo.per_significato && !primo.per_parole ? primo.concept_id : null;
    const { kind, conceptId } = tipoDelGruppo(g, perSignificato);
    const proposta: repo.PropostaDaScrivere = {
      week: settimana, kind, conceptId, terms: t,
      questions: [...new Set(g.domande.map((d) => d.question))].slice(0, 10),
      occurrences: g.domande.length,
      tenants: new Set(g.domande.map((d) => d.tenant_id)).size,
      dedupeKey: `${kind}:${conceptId ?? ""}:${[...g.radici.keys()].sort().join(" ")}`.slice(0, 200),
    };
    esito.proposte++;
    esito.perTipo[kind] = (esito.perTipo[kind] ?? 0) + 1;
    if (opts.prova) { log({ fase: "proposta", prova: true, kind, conceptId, terms: t, occurrences: proposta.occurrences }); continue; }
    if (await repo.scriviProposta(pool, proposta)) esito.nuove++;
  }
  log({ fase: "fatto", ...esito });
  return esito;
}

const invocato = process.argv[1] ?? "";
if (invocato.endsWith("proposte-settimanali.ts") || invocato.endsWith("proposte-settimanali.js")) {
  const i = process.argv.indexOf("--settimana");
  const settimana = i >= 0 ? process.argv[i + 1] : undefined;
  proponi({ ...(settimana ? { settimana } : {}), prova: process.argv.includes("--prova") })
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err: unknown) => { console.error("proposte FALLITE:", err); void pool.end().finally(() => process.exit(1)); });
}
