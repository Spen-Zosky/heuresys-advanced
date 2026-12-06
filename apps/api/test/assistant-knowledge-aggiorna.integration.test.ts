/**
 * ADR-0065 R5 — l'aggiornamento automatico della biblioteca e i quattro rilievi della revisione
 * (`docs/piani/NOTE_r5-rilievi-minori-fable_20261206.md`). Il diario si scrive dentro la transazione
 * del file (rollback alla fine): le righe vecchie si fingono con un'ora passata.
 *   a. una famiglia dello scaffale 1 che perderebbe più di metà delle fonti ferma il giro;
 *   b. un PDF che non si legge segna il documento come letto in parte, e non lo riscrive;
 *   c. l'esito della domenica resta nella freschezza anche dopo un giro dei 15 minuti riuscito;
 *   d. il diario tiene trenta giorni.
 */
import { describe, it, expect, afterAll } from "vitest";
import { Readable } from "node:stream";
import { closePool, pool } from "../src/db/client.js";
import { famigliaCheSparisce } from "../src/modules/assistant-knowledge/carica-piattaforma.js";
import { fontiDeiDocumenti } from "../src/modules/assistant-knowledge/documenti.js";
import { GIORNI_DI_DIARIO, freschezza, scriviDiario } from "../src/modules/assistant-knowledge/aggiorna.js";

afterAll(async () => {
  await closePool();
});

const chiavi = (kind: string, n: number) => Array.from({ length: n }, (_, i) => `${kind}\u0000${kind}-${i}`);

describe("assistant-knowledge — l'aggiornamento automatico (ADR-0065 R5)", () => {
  it("a. una famiglia che perderebbe più di metà delle fonti ferma il giro; poche fonti o un ritiro piccolo no", () => {
    const esistenti = [...chiavi("adr", 40), ...chiavi("wiki", 15)];
    expect(famigliaCheSparisce(esistenti, chiavi("adr", 40))).toEqual({ kind: "adr", tolte: 40, registrate: 40 });
    expect(famigliaCheSparisce(esistenti, chiavi("adr", 3))).toBeNull();
    expect(famigliaCheSparisce(chiavi("guida", 1), chiavi("guida", 1))).toBeNull();
  });

  it("b. un PDF che non si legge lascia il documento com'era: la fonte è segnata letta in parte", async () => {
    const tenantId = "00000000-0000-4000-8000-000000000001";
    const db = {
      query: async <R extends object>(sql: string): Promise<{ rows: R[] }> => ({
        rows: (sql.includes("sys_content_documents")
          ? [{ id: "00000000-0000-4000-8000-0000000000d1", title: "Regolamento", body: "Testo del regolamento.", format: "markdown", kind: "policy", data: null }]
          : [{ doc: "00000000-0000-4000-8000-0000000000d1", key: "k", nome: "r.pdf", sha: "s" }]) as unknown as R[],
      }),
    };
    const store = { put: async () => undefined, delete: async () => undefined, createReadStream: () => Readable.from([Buffer.from("x")]) };
    const rotto = await fontiDeiDocumenti(db, tenantId, { store, estrai: async () => { throw new Error("illeggibile"); } });
    expect(rotto.conto.pdfIlleggibili).toBe(1);
    expect(rotto.fonti[0]!.incompleta).toBe(true);
    const sano = await fontiDeiDocumenti(db, tenantId, { store, estrai: async () => ["Articolo 1. Regola."] });
    expect(sano.fonti[0]!.incompleta).toBeUndefined();
  });

  it("c. l'esito della domenica resta visibile dopo un giro dei 15 minuti riuscito", async () => {
    await scriviDiario(pool, "domenica", new Date(), "controllo: 2 fonti senza pezzi, 0 testi senza vettore");
    await scriviDiario(pool, "15m", new Date(), null);
    const f = await freschezza(pool);
    expect(f.errore).toBeNull();
    expect(f.minuti).toBe(0);
    expect(f.domenica.errore).toMatch(/fonti senza pezzi/);
  });

  it("d. il diario tiene trenta giorni: le righe più vecchie le toglie il giro stesso", async () => {
    await pool.query(
      `INSERT INTO sys.sys_assistant_knowledge_refresh_queue
         (knowledge_refresh_ref, knowledge_refresh_reason, knowledge_refresh_enqueued_at, knowledge_refresh_processed_at, knowledge_refresh_attempts)
       VALUES ('giro:15m', 'CONTROLLO', now() - interval '40 days', now() - interval '40 days', 1),
              ('giro:15m', 'CONTROLLO', now() - interval '10 days', now() - interval '10 days', 1)`,
    );
    await scriviDiario(pool, "15m", new Date(), null);
    const { rows } = await pool.query<{ vecchie: number; recenti: number }>(
      `SELECT count(*) FILTER (WHERE knowledge_refresh_processed_at < now() - make_interval(days => $1))::int AS vecchie,
              count(*) FILTER (WHERE knowledge_refresh_processed_at > now() - interval '11 days')::int AS recenti
         FROM sys.sys_assistant_knowledge_refresh_queue WHERE knowledge_refresh_ref LIKE 'giro:%'`,
      [GIORNI_DI_DIARIO],
    );
    expect(rows[0]!.vecchie).toBe(0);
    expect(rows[0]!.recenti).toBeGreaterThanOrEqual(2);
  });
});
