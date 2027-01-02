/**
 * apps/api/test/helpers/tx-isolation.ts — D-52: file-level transactional isolation.
 *
 * Every test FILE runs inside ONE real transaction on the live VM database and is rolled back
 * at file end, so the suite leaves ZERO residue and files can no longer couple through leftover
 * rows (the old model: per-file afterAll DELETE cleanup, drift-prone — debt class D-23/D-29).
 *
 * How it composes with the app's own pool usage (the reason D-52 needed a design):
 *  - `pool.query(...)` is routed to a single dedicated client holding the file transaction.
 *    Under vitest singleThread semantics queries serialize on that client — same behaviour,
 *    same data visibility (everything the file wrote, still uncommitted).
 *  - `pool.connect()` (used by `withTransaction` and the brownfield loader) returns a facade on
 *    the same client that maps BEGIN → SAVEPOINT, COMMIT → RELEASE SAVEPOINT and ROLLBACK →
 *    ROLLBACK TO SAVEPOINT, so the app's commit/rollback semantics keep working *inside* the
 *    file transaction (savepoint nesting), and `release()` is a no-op.
 *  - Intra-file sequential flows (create → get → update → delete across tests) are preserved:
 *    isolation is per FILE, not per test — nothing a test wrote is undone before the next one.
 *
 * Known, accepted deltas vs. autocommit:
 *  - now()/DEFAULT now() is transaction_timestamp() → constant for the whole file. Files whose
 *    assertions need distinct created_at instants must order by a secondary key (or opt out).
 *  - Sequence values are consumed and not rolled back (ids simply advance) — irrelevant.
 *  - Vitest isolates the module graph per file, so the pool (and this patch) is per-file state;
 *    nothing leaks across files.
 *
 * Statement-level atomicity: in autocommit a failed statement kills only itself; inside one big
 * transaction it would abort the WHOLE file (25P02) — and the suite intentionally exercises DB
 * error paths (FK/unique violations → 404/409). So direct `pool.query` WRITE statements run
 * inside their own savepoint (rolled back on error), restoring autocommit error semantics.
 * Two constraints shaped this:
 *  - WRITES ONLY: the intentional-failure class is INSERT/UPDATE/DELETE (FK/unique violations);
 *    wrapping every SELECT tripled the tunnel round-trips (suite 1112s → 2078s) and pushed heavy
 *    beforeAll hooks past hookTimeout. Reads go straight through.
 *  - MUTEX: concurrent triples (app code uses Promise.all on pool.query) interleave on the ONE
 *    physical client and RELEASE destroys later savepoints ("savepoint … does not exist"), so
 *    write-triples are serialized through a promise chain. Plain reads may still land between a
 *    triple's statements — harmless: ROLLBACK TO only undoes the triple's own write.
 * The `withTransaction` facade path needs none of this: a failure aborts up to the app's own
 * savepoint and the app's ROLLBACK (→ ROLLBACK TO SAVEPOINT) clears the aborted state, exactly
 * like a real transaction. Residual known hole: a bare `pool.query` SELECT that fails would
 * abort the file tx — the write-detector does not savepoint reads. Since S1029 that is no
 * longer hypothetical: `readSlowQueries` (observability) issues a read that legitimately
 * fails with SQLSTATE 55000 when pg_stat_statements is not preloaded. It protects ITSELF by
 * taking a dedicated `pool.connect()` and wrapping the read in BEGIN/COMMIT — which the
 * facade above maps to a savepoint. That is the canonical mitigation: production code whose
 * read can fail by design opens its own transaction rather than relying on the detector.
 *
 * Escape hatch: TEST_TX_ISOLATION=0 runs the suite in the legacy autocommit mode.
 */

import type { PoolClient } from "pg";
import { pool } from "../../src/db/client.js";
import { registroInVolo } from "../../src/lib/valore/registro.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

let fileClient: PoolClient | null = null;
let savepointSeq = 0;
const savepointStack: string[] = [];
let origQuery: any = null;
let origConnect: any = null;
let origEnd: any = null;

function firstStatement(args: any[]): string {
  const text = typeof args[0] === "string" ? args[0] : (args[0]?.text as string | undefined);
  return (text ?? "").trim().toUpperCase().replace(/;$/, "");
}

/** Serializer for write-triples (SAVEPOINT / stmt / RELEASE must not interleave). */
let writeChain: Promise<unknown> = Promise.resolve();

/** True iff the statement can mutate rows — the class whose intentional failures the suite
 *  exercises (FK/unique violations). Covers WITH … INSERT/UPDATE/DELETE CTEs too. */
function isWriteStatement(args: any[]): boolean {
  const stmt = firstStatement(args);
  if (/^(INSERT|UPDATE|DELETE|MERGE|TRUNCATE)\b/.test(stmt)) return true;
  if (stmt.startsWith("WITH")) return /\b(INSERT|UPDATE|DELETE|MERGE)\b/.test(stmt);
  // Funzioni che scrivono chiamate con SELECT (e che le prove fanno fallire apposta):
  // la fotografia del motore degli scenari (000515) rifiuta una seconda fotografia.
  if (/\bSYS_SCENARIO_FOTOGRAFA\s*\(/.test(stmt)) return true;  // stmt è già in maiuscolo
  return false;
}

/** A PoolClient facade over the file-transaction client: tx verbs become savepoint ops. */
function makeClientFacade(): PoolClient {
  const facade: any = {
    query: (...args: any[]) => {
      const stmt = firstStatement(args);
      // «BEGIN ISOLATION LEVEL …» vale come BEGIN: dentro la transazione del file il livello è già fissato.
      // «BEGIN READ ONLY» (la distanza del consolidamento) diventa un savepoint in sola lettura: passato tale e
      // quale renderebbe di sola lettura l'intera transazione del file, e ogni scrittura dopo fallirebbe. La sola
      // lettura vale dentro il savepoint e si toglie con ROLLBACK TO, che annulla anche il cambio di modalità.
      if (stmt === "BEGIN" || /^BEGIN ISOLATION LEVEL /i.test(stmt) || /^BEGIN( TRANSACTION)? READ ONLY$/i.test(stmt)) {
        const name = `d52_sp_${++savepointSeq}`;
        const readOnly = /READ ONLY$/i.test(stmt);
        savepointStack.push(readOnly ? `${name}:ro` : name);
        const sql = readOnly ? `SAVEPOINT ${name}; SET TRANSACTION READ ONLY` : `SAVEPOINT ${name}`;
        // Il registro delle scritture (onResponse, dopo che la risposta è partita) scrive con
        // `pool.query` in un savepoint suo: se arrivasse qui in mezzo, il suo RELEASE
        // distruggerebbe questo savepoint («d52_sp_N non esiste» al COMMIT). Lo si aspetta prima.
        return registroInVolo().then(() => (fileClient as any).query(sql));
      }
      if (stmt === "COMMIT") {
        const entry = savepointStack.pop();
        if (entry?.endsWith(":ro")) {
          // Una transazione in sola lettura non ha scritto niente: si chiude tornando indietro, così la modalità
          // di sola lettura non sopravvive al savepoint.
          const name = entry.slice(0, -3);
          return (fileClient as any).query(`ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`);
        }
        return (fileClient as any).query(entry ? `RELEASE SAVEPOINT ${entry}` : "SELECT 1");
      }
      if (stmt === "ROLLBACK") {
        const name = savepointStack.pop()?.replace(/:ro$/, "");
        return (fileClient as any).query(
          name ? `ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}` : "SELECT 1",
        );
      }
      return (fileClient as any).query(...args);
    },
    release: () => {
      /* the underlying client belongs to the file transaction — never released here */
    },
  };
  return facade as PoolClient;
}

/** Open the file transaction and route the app's pool through it. Idempotent per file. */
export async function beginFileTx(): Promise<void> {
  if (fileClient) return;
  fileClient = await pool.connect();
  await fileClient.query("BEGIN");
  origQuery = pool.query;
  origConnect = pool.connect;
  origEnd = pool.end;
  // Direct pool.query: WRITE statements get autocommit-like atomicity via a per-statement
  // savepoint; the triples are serialized (writeChain) so Promise.all writes can't interleave
  // SAVEPOINT/RELEASE pairs on the single client. Reads pass straight through.
  (pool as any).query = (...args: any[]) => {
    if (!isWriteStatement(args)) return (fileClient as any).query(...args);
    const run = async () => {
      const sp = `d52_q_${++savepointSeq}`;
      await (fileClient as any).query(`SAVEPOINT ${sp}`);
      try {
        const res = await (fileClient as any).query(...args);
        await (fileClient as any).query(`RELEASE SAVEPOINT ${sp}`);
        return res;
      } catch (err) {
        await (fileClient as any).query(`ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}`);
        throw err;
      }
    };
    const p = writeChain.then(run, run);
    writeChain = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  };
  (pool as any).connect = async () => makeClientFacade();
  // ~110 files call closePool() in their afterAll (per-file pool, vitest module isolation).
  // pool.end() waits for every client to be released — the file-tx client would deadlock it.
  // So closing the pool FIRST ends the file transaction, then really ends the pool.
  const realEnd = origEnd;
  (pool as any).end = async (...args: any[]) => {
    await endFileTx();
    return realEnd.apply(pool, args);
  };
}

/** Roll the whole file back and restore the real pool. Safe to call once at file end. */
export async function endFileTx(): Promise<void> {
  if (!fileClient) return;
  const client = fileClient;
  fileClient = null;
  savepointStack.length = 0;
  writeChain = Promise.resolve();
  (pool as any).query = origQuery;
  (pool as any).connect = origConnect;
  (pool as any).end = origEnd;
  try {
    await client.query("ROLLBACK");
    client.release();
  } catch (err) {
    // Broken connection state — destroy it instead of returning it to the pool.
    client.release(err as Error);
  }
}
