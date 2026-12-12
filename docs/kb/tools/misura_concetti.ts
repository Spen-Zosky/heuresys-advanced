/**
 * docs/kb/tools/misura_concetti.ts — la batteria di qualità della voce R3 del piano RAG
 * (ADR-0065 D4, D11): 50 domande, il concetto giusto deve stare fra i primi tre almeno 45 volte.
 *
 *   cd apps/api && pnpm exec tsx ../../docs/kb/tools/misura_concetti.ts
 *
 * Legge il database del .env (le fonti `concetto` caricate da `assistant-knowledge:carica`) e, se
 * la chiave Voyage c'è, calcola i vettori delle 50 domande in una chiamata sola. Non scrive niente.
 * Misura tre cose, sullo stesso elenco di domande:
 *   prima    la ricerca del catalogo di prima di R3: sinonimi e parole, in ordine alfabetico;
 *   parole   R3 senza vettori: sinonimi ordinati per punteggio, fusi con la ricerca a parole
 *            delle descrizioni nella biblioteca;
 *   ibrida   R3 intera: in più la vicinanza dei vettori (solo con la chiave Voyage).
 * L'ordine e la fusione sono gli stessi del gateway (`apps/agent-gateway/src/concetti-esclusi.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pool } from "../../../apps/api/src/db/client.js";
import { env } from "../../../apps/api/src/config/env.js";
import { makeEmbedder } from "../../../apps/api/src/modules/semantic-matching/voyage-client.js";
import { cercaConcetti } from "../../../apps/api/src/modules/assistant-knowledge/repository.js";
import { concettiPer, ordinaConcetti, punteggiConcetti } from "../../../apps/agent-gateway/src/concetti-esclusi.js";

const RADICE = join(import.meta.dirname, "..", "..", "..");
type Concetti = Record<string, { operations: Record<string, { path: string; permission: string | null }> }>;
const mappa = JSON.parse(readFileSync(join(RADICE, "docs/kb/atlas/agent-operations.json"), "utf8")) as { concepts: Concetti };
const batteria = JSON.parse(readFileSync(join(RADICE, "docs/kb/atlas/batteria-concetti.json"), "utf8")) as {
  _soglia: number;
  domande: Domanda[];
  controllo: Domanda[];
};
type Domanda = { q: string; atteso: string[] };

const tutti = Object.keys(mappa.concepts);
const testoDi = (id: string) => Object.values(mappa.concepts[id]!.operations).map((o) => `${o.path} ${o.permission ?? ""}`).join(" ");
const presa = (primi: string[], atteso: string[]) => primi.slice(0, 3).some((x) => atteso.includes(x));

async function misura(domande: Domanda[]) {
  let vettori: (number[] | null)[] = domande.map(() => null);
  if (env.VOYAGE_API_KEY) vettori = await makeEmbedder().embed(domande.map((d) => d.q), "query");
  const conta = { prima: 0, parole: 0, ibrida: 0 };
  const mancate: { q: string; parole: string[]; ibrida?: string[] }[] = [];
  for (const [i, d] of domande.entries()) {
    const t = concettiPer(d.q, tutti, testoDi);
    if (presa(t.length ? t : tutti, d.atteso)) conta.prima++;

    const punteggi = punteggiConcetti(d.q, tutti, testoDi);
    const parole = ordinaConcetti(punteggi, (await cercaConcetti(pool, d.q, null, 10)).map((r) => r.concept_id), tutti);
    const presaParole = presa(parole, d.atteso);
    if (presaParole) conta.parole++;

    let ibrida: string[] | undefined;
    if (vettori[i]) {
      ibrida = ordinaConcetti(punteggi, (await cercaConcetti(pool, d.q, vettori[i]!, 10)).map((r) => r.concept_id), tutti);
      if (presa(ibrida, d.atteso)) conta.ibrida++;
    }
    if (!presaParole || (ibrida && !presa(ibrida, d.atteso))) {
      mancate.push({ q: d.q, parole: parole.slice(0, 3), ...(ibrida ? { ibrida: ibrida.slice(0, 3) } : {}) });
    }
  }
  return {
    domande: domande.length,
    prima: conta.prima,
    parole: conta.parole,
    ibrida: env.VOYAGE_API_KEY ? conta.ibrida : "non misurata: manca la chiave Voyage",
    mancate,
  };
}

async function main(): Promise<void> {
  const batteriaR3 = await misura(batteria.domande);
  const controllo = await misura(batteria.controllo);
  const ibrida = typeof batteriaR3.ibrida === "number" ? batteriaR3.ibrida : null;
  console.log(JSON.stringify({
    misurato_il: new Date().toISOString(),
    soglia: batteria._soglia,
    esito: ibrida === null ? "PARZIALE (senza vettori)" : ibrida >= batteria._soglia ? "PRESA" : "SOTTO SOGLIA",
    batteria: batteriaR3,
    controllo,
  }, null, 2));
}

main()
  .then(() => pool.end())
  .catch((e: unknown) => { console.error("misura FALLITA:", e); void pool.end().finally(() => process.exit(1)); });
