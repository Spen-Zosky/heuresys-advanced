/**
 * apps/api/src/modules/assistant-knowledge/aggiorna.ts — l'aggiornamento automatico della biblioteca
 * dell'assistente (ADR-0065 D9; piano del RAG voce R5).
 *
 *   pnpm assistant-knowledge:aggiorna              il giro: scaffale 1, poi scaffali 2 e 3 di ogni tenant
 *   pnpm assistant-knowledge:aggiorna --controllo  il giro della domenica: in più conta i buchi rimasti
 *   pnpm assistant-knowledge:aggiorna --freschezza dice quando è finito l'ultimo giro, senza caricare
 *
 * IL GIRO. Ogni 15 minuti (timer `heuresys-advanced-assistant-knowledge.timer`) si rifanno i due
 * caricatori, che confrontano l'impronta di ogni fonte e riscrivono solo ciò che è cambiato: un
 * contenuto di RTL modificato si trova nella forma nuova entro 15 minuti, una riga cancellata sparisce
 * entro 15 minuti. Lo scaffale 1 legge il repository della copia in servizio: dopo un rilascio, il
 * primo giro porta gli ADR e il wiki nuovi (D9 «a ogni rilascio»), senza un passo in più nel deploy.
 *
 * PERCHÉ NON IL REGISTRO PER RIGA. La 000546 ha il registro dei pezzi da rifare per una scrittura per
 * riga di business; servirebbero un trigger su ognuna delle tabelle che alimentano gli scaffali e una
 * migrazione. Il confronto delle impronte su tutto il tenant costa una lettura per giro e rende lo
 * stesso effetto entro 15 minuti; il registro per riga resta lì per quando un giro costerà troppo.
 * Il registro intanto tiene il diario dei giri: una riga per giro, già chiusa, con motivo
 * CONTROLLO e riferimento `giro:<tipo>`, l'ora d'inizio e di fine e l'errore se c'è. È quella che
 * legge il controllo di freschezza (`docs/kb/tools/db_health.py`).
 *
 * Senza chiave Voyage i vettori si saltano e la ricerca resta per parole: il giro non fallisce.
 *
 * I RILIEVI DELLA REVISIONE (2026-12-06, `docs/piani/NOTE_r5-rilievi-minori-fable_20261206.md`):
 *   a. una famiglia dello scaffale 1 che perderebbe più di metà delle fonti ferma il giro (`carica`);
 *   b. un PDF che in un giro non si legge non riscrive il documento senza il suo testo (`documenti.ts`);
 *   c. i due timer prendono lo stesso blocco (`flock` nelle unità), e l'esito della domenica resta
 *      nel controllo di freschezza finché la domenica dopo non lo sostituisce;
 *   d. il diario tiene 30 giorni e li pulisce da sé a ogni giro; dopo un ritorno a una copia che non
 *      ha questo file le unità si saltano invece di fallire (`ExecCondition`).
 */
import { join } from "node:path";
import { pool } from "../../db/client.js";
import { env } from "../../config/env.js";
import { makeEmbedder } from "../semantic-matching/voyage-client.js";
import { carica } from "./carica-piattaforma.js";
import { caricaTenants } from "./carica-tenant.js";

type Db = { query: <R extends object = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }> };

export type TipoGiro = "15m" | "domenica";

/** Scrive il diario di un giro: una riga già chiusa nel registro (D9). */
/** I giorni di diario che si tengono (rilievo d): una riga per giro, 96 al giorno. */
export const GIORNI_DI_DIARIO = 30;

export async function scriviDiario(db: Db, tipo: TipoGiro, inizio: Date, errore: string | null): Promise<void> {
  await db.query(
    `INSERT INTO sys.sys_assistant_knowledge_refresh_queue
       (knowledge_refresh_tenant_id, knowledge_refresh_ref, knowledge_refresh_reason,
        knowledge_refresh_enqueued_at, knowledge_refresh_processed_at, knowledge_refresh_attempts, knowledge_refresh_last_error)
     VALUES (NULL, $1, 'CONTROLLO', $2, clock_timestamp(), 1, $3)`,
    [`giro:${tipo}`, inizio, errore === null ? null : errore.slice(0, 500)],
  );
  // La conservazione del diario sta nel rito che lo scrive: solo le righe dei giri, già chiuse.
  await db.query(
    `DELETE FROM sys.sys_assistant_knowledge_refresh_queue
      WHERE knowledge_refresh_ref LIKE 'giro:%' AND knowledge_refresh_processed_at IS NOT NULL
        AND knowledge_refresh_processed_at < now() - make_interval(days => $1)`,
    [GIORNI_DI_DIARIO],
  );
}

export interface Freschezza {
  ultimoGiro: string | null; minuti: number | null; errore: string | null; ultimoRiuscito: string | null;
  /** rilievo c: l'ultimo controllo della domenica, che un giro dei 15 minuti riuscito non copre */
  domenica: { quando: string | null; errore: string | null };
}

/** Quando è finito l'ultimo giro, e l'ultimo riuscito. */
export async function freschezza(db: Db): Promise<Freschezza> {
  const { rows } = await db.query<{ ultimo: string | null; minuti: number | null; errore: string | null; riuscito: string | null; domenica: string | null; domenica_errore: string | null }>(
    `SELECT (SELECT knowledge_refresh_processed_at::text FROM sys.sys_assistant_knowledge_refresh_queue
              WHERE knowledge_refresh_ref LIKE 'giro:%' ORDER BY knowledge_refresh_processed_at DESC LIMIT 1) AS ultimo,
            (SELECT knowledge_refresh_last_error FROM sys.sys_assistant_knowledge_refresh_queue
              WHERE knowledge_refresh_ref LIKE 'giro:%' ORDER BY knowledge_refresh_processed_at DESC LIMIT 1) AS errore,
            (SELECT max(knowledge_refresh_processed_at)::text FROM sys.sys_assistant_knowledge_refresh_queue
              WHERE knowledge_refresh_ref LIKE 'giro:%' AND knowledge_refresh_last_error IS NULL) AS riuscito,
            (SELECT greatest(0, floor(extract(epoch FROM now() - max(knowledge_refresh_processed_at)) / 60))::int
               FROM sys.sys_assistant_knowledge_refresh_queue
              WHERE knowledge_refresh_ref LIKE 'giro:%' AND knowledge_refresh_last_error IS NULL) AS minuti,
            (SELECT knowledge_refresh_processed_at::text FROM sys.sys_assistant_knowledge_refresh_queue
              WHERE knowledge_refresh_ref = 'giro:domenica' ORDER BY knowledge_refresh_processed_at DESC LIMIT 1) AS domenica,
            (SELECT knowledge_refresh_last_error FROM sys.sys_assistant_knowledge_refresh_queue
              WHERE knowledge_refresh_ref = 'giro:domenica' ORDER BY knowledge_refresh_processed_at DESC LIMIT 1) AS domenica_errore`,
  );
  const r = rows[0];
  return {
    ultimoGiro: r?.ultimo ?? null, minuti: r?.minuti ?? null, errore: r?.errore ?? null, ultimoRiuscito: r?.riuscito ?? null,
    domenica: { quando: r?.domenica ?? null, errore: r?.domenica_errore ?? null },
  };
}

export interface Buchi { fontiSenzaPezzi: number; testiSenzaVettore: number }

/** Il controllo della domenica: fonti rimaste senza pezzi e testi rimasti senza vettore. */
export async function buchi(db: Db, conVettori: boolean): Promise<Buchi> {
  const { rows } = await db.query<{ fonti: number; testi: number }>(
    `SELECT (SELECT count(*) FROM sys.sys_assistant_knowledge_sources s
              WHERE NOT EXISTS (SELECT 1 FROM sys.sys_assistant_knowledge_chunks c
                                 WHERE c.knowledge_chunk_source_id = s.knowledge_source_id))::int AS fonti,
            (SELECT count(*) FROM sys.sys_assistant_knowledge_texts WHERE knowledge_text_embedding IS NULL)::int AS testi`,
  );
  return { fontiSenzaPezzi: rows[0]?.fonti ?? 0, testiSenzaVettore: conVettori ? (rows[0]?.testi ?? 0) : 0 };
}

export async function aggiorna(opts: { tipo: TipoGiro; radice: string; log?: (o: object) => void }): Promise<{ errore: string | null }> {
  const log = opts.log ?? ((o: object) => console.log(JSON.stringify(o)));
  const inizio = new Date();
  const embedder = env.VOYAGE_API_KEY ? makeEmbedder() : null;
  let errore: string | null = null;
  try {
    // Uno scaffale 1 fermato (rilievo a) non ferma gli scaffali dei tenant: l'errore resta nel diario.
    try {
      const piattaforma = await carica(opts.radice, { embedder, log: () => {} });
      log({ fase: "scaffale 1", nuove: piattaforma.nuove, cambiate: piattaforma.cambiate, tolte: piattaforma.tolte, vettori: piattaforma.vettori });
    } catch (e) {
      errore = `scaffale 1: ${e instanceof Error ? e.message : String(e)}`;
      log({ fase: "scaffale 1", errore });
    }
    const tenant = await caricaTenants({ embedder, log: () => {} });
    for (const t of tenant.tenant) {
      // rilievo b: un PDF non letto in questo giro lascia il documento com'era, e lo si dice
      if (t.documenti.pdfIlleggibili > 0 || t.documenti.pdfSenzaEstrattore > 0) {
        log({ fase: "avviso", tenantId: t.tenantId, pdfIlleggibili: t.documenti.pdfIlleggibili, pdfSenzaEstrattore: t.documenti.pdfSenzaEstrattore });
      }
      log({ fase: "tenant", tenantId: t.tenantId, nuove: t.nuove, cambiate: t.cambiate, tolte: t.tolte,
            persone: { nuove: t.persone.nuove, cambiate: t.persone.cambiate, tolte: t.persone.tolte } });
    }
    log({ fase: "vettori", fatti: tenant.vettori });
    if (opts.tipo === "domenica") {
      const b = await buchi(pool, embedder !== null);
      log({ fase: "controllo", ...b });
      if ((b.fontiSenzaPezzi > 0 || b.testiSenzaVettore > 0) && errore === null) errore = `controllo: ${b.fontiSenzaPezzi} fonti senza pezzi, ${b.testiSenzaVettore} testi senza vettore`;
    }
  } catch (e) {
    errore = [errore, e instanceof Error ? e.message : String(e)].filter(Boolean).join("; ");
  }
  await scriviDiario(pool, opts.tipo, inizio, errore);
  log({ fase: "fatto", tipo: opts.tipo, secondi: Math.round((Date.now() - inizio.getTime()) / 1000), errore });
  return { errore };
}

const invocato = process.argv[1] ?? "";
if (invocato.endsWith("aggiorna.ts") || invocato.endsWith("aggiorna.js")) {
  const radice = process.env.HEURESYS_REPO_ROOT ?? join(process.cwd(), "../..");
  const lavoro = process.argv.includes("--freschezza")
    ? freschezza(pool).then((f) => { console.log(JSON.stringify(f)); return { errore: null }; })
    : aggiorna({ tipo: process.argv.includes("--controllo") ? "domenica" : "15m", radice });
  lavoro
    .then((e) => pool.end().then(() => process.exit(e.errore === null ? 0 : 1)))
    .catch((err: unknown) => { console.error("aggiornamento della biblioteca FALLITO:", err); void pool.end().finally(() => process.exit(1)); });
}
