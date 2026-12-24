/**
 * apps/api/test/successione.integration.test.ts — le viste della successione del giro 3 (G3-13).
 *
 * GET /v1/successione/tavola (vista 3) e GET /v1/me/successione (vista 2). Le prove confrontano i
 * conteggi con una lettura indipendente del database e controllano che le risposte non portino
 * nessun nome o identificativo di candidato: le viste dicono solo quanti e con quale prontezza.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { ChiMiSuccede, DettaglioPosto, TavolaSuccessione } from "@heuresys/shared";

const RTL_BANK = "86ba7a65-217f-48ba-8ce5-5c09b40a66b0";
const HRMS_MANAGER_EMAIL = "maria.colombo@rtl-bank.org";

let suite: TestApp;
let hr = "";
let hrUserId = "";

async function cookie(email: string): Promise<{ c: string; userId: string }> {
  const r = await loginRaw(suite.app, email, TEST_PERSONA_PASSWORD);
  const b = r.json() as { user: { userId: string } };
  return { c: r.cookies.map((x) => `${x.name}=${x.value}`).join("; "), userId: b.user.userId };
}

const get = (url: string, c: string) => suite.app.inject({ method: "GET", url, headers: { cookie: c } });

/** I candidati validi del tenant, letti senza passare dal modulo. */
const CANDIDATI = `
  SELECT sp.succession_pool_position_id AS pid, sc.successor_candidate_user_id AS uid,
         sc.successor_candidate_readiness_level AS pr
    FROM sys.sys_succession_pools sp
    JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
   WHERE sp.succession_pool_tenant_id = $1 AND sp.succession_pool_status <> 'ARCHIVED'
     AND sc.successor_candidate_status <> 'WITHDRAWN'`;

beforeAll(async () => {
  suite = await buildTestApp();
  const h = await cookie(HRMS_MANAGER_EMAIL);
  hr = h.c;
  hrUserId = h.userId;
});

afterAll(async () => {
  await suite?.app.close();
  await closePool();
});

describe("/v1/successione/tavola — la tavola della successione (G3-13, vista 3)", () => {
  let tavola: TavolaSuccessione;

  it("il mandato HR vede il tenant", async () => {
    const r = await get("/v1/successione/tavola", hr);
    expect(r.statusCode).toBe(200);
    tavola = r.json() as TavolaSuccessione;
    expect(tavola.scope).toBe("TENANT");
  });

  it("le posizioni critiche sono quelle attive del registro, contate come una lettura indipendente", async () => {
    const atteso = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_critical_positions c
         JOIN sys.sys_positions p ON p.position_id = c.critical_position_position_id
        WHERE p.position_tenant_id = $1 AND p.position_is_active`, [RTL_BANK]);
    expect(tavola.summary.critical).toBe(Number(atteso.rows[0]!.n));
    expect(tavola.items.filter((r) => r.criticality === "REGISTRO")).toHaveLength(tavola.summary.critical);
  });

  it("candidati e pronti ora di ogni riga coincidono con i piani di successione", async () => {
    const c = await pool.query<{ pid: string; n: string; ora: string }>(
      `WITH cand AS (${CANDIDATI})
       SELECT pid, count(*) AS n, count(*) FILTER (WHERE pr = 'READY_NOW') AS ora FROM cand GROUP BY pid`, [RTL_BANK]);
    const per = new Map(c.rows.map((x) => [x.pid, x]));
    for (const r of tavola.items) {
      const x = per.get(r.positionId);
      expect(r.candidates, r.positionTitle).toBe(x ? Number(x.n) : 0);
      expect(r.readyNow, r.positionTitle).toBe(x ? Number(x.ora) : 0);
    }
  });

  it("i buchi a catena sono i candidati pronti entro un anno il cui posto primario non ha candidati", async () => {
    const b = await pool.query<{ n: string }>(
      `WITH cand AS (${CANDIDATI}),
            posto AS (SELECT user_position_assignment_user_id AS uid, user_position_assignment_position_id AS pid
                        FROM sys.sys_user_position_assignments
                       WHERE user_position_assignment_tenant_id = $1 AND user_position_assignment_kind = 'PRIMARY'
                         AND user_position_assignment_status = 'ACTIVE')
       SELECT count(*) AS n
         FROM cand c
         JOIN sys.sys_positions p ON p.position_id = c.pid AND p.position_is_active
         JOIN posto pc ON pc.uid = c.uid
        WHERE c.pr IN ('READY_NOW', 'READY_6_MONTHS', 'READY_1_YEAR')
          AND NOT EXISTS (SELECT 1 FROM cand c2 WHERE c2.pid = pc.pid)`, [RTL_BANK]);
    expect(tavola.summary.chainGaps).toBe(Number(b.rows[0]!.n));
  });

  it("nessun nome né identificativo di candidato nella risposta", async () => {
    const chiavi = new Set(tavola.items.flatMap((r) => Object.keys(r)));
    for (const k of chiavi) expect(k).not.toMatch(/userId|candidateName|holder/);
    const nomi = await pool.query<{ nome: string }>(
      `WITH cand AS (${CANDIDATI})
       SELECT DISTINCT u.user_last_name || ', ' || u.user_first_name AS nome
         FROM cand JOIN sys.sys_users u ON u.user_id = cand.uid`, [RTL_BANK]);
    const testo = JSON.stringify(tavola);
    for (const n of nomi.rows) expect(testo.includes(n.nome), n.nome).toBe(false);
  });

  it("la vista del vertice è un sottoinsieme della tavola intera", async () => {
    const r = await get("/v1/successione/tavola?perimetro=vertice", hr);
    expect(r.statusCode).toBe(200);
    const v = r.json() as TavolaSuccessione;
    const tutte = new Set(tavola.items.map((x) => x.positionId));
    for (const x of v.items) expect(tutte.has(x.positionId), x.positionTitle).toBe(true);
    expect(v.items.length).toBeLessThanOrEqual(tavola.items.length);
    // Misura indipendente dai tipi di unità: il vertice è la cima della catena dei riporti, risalita
    // dalla posizione di Risorse Umane; la vista porta la cima e chi le riporta direttamente. In RTL
    // il Direttore Generale sta nell'unità HEADQUARTERS: un filtro sul solo GENERAL_MANAGEMENT dava 0.
    const cima = await pool.query<{ pid: string }>(
      `WITH RECURSIVE su(pid, sopra, d) AS (
         SELECT p.position_id, p.position_reports_to_position_id, 0
           FROM sys.sys_users u
           JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = u.user_id
            AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
           JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
          WHERE u.user_email = $1
         UNION ALL
         SELECT p.position_id, p.position_reports_to_position_id, su.d + 1
           FROM su JOIN sys.sys_positions p ON p.position_id = su.sopra WHERE su.d < 20)
       SELECT pid FROM su WHERE sopra IS NULL`, [HRMS_MANAGER_EMAIL]);
    expect(cima.rows.length).toBe(1);
    const top = cima.rows[0]!.pid;
    const figli = await pool.query<{ pid: string }>(
      `SELECT position_id AS pid FROM sys.sys_positions WHERE position_reports_to_position_id = $1 OR position_id = $1`, [top]);
    const attesi = new Set(figli.rows.map((x) => x.pid));
    const atteseNellaTavola = tavola.items.filter((x) => attesi.has(x.positionId)).map((x) => x.positionId).sort();
    expect(atteseNellaTavola.length).toBeGreaterThan(0);
    expect(v.items.map((x) => x.positionId).sort()).toEqual(atteseNellaTavola);
  });

  it("senza autenticazione risponde 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/successione/tavola" });
    expect(r.statusCode).toBe(401);
  });
});

describe("/v1/successione/posti/:positionId — il dettaglio di un posto (richiesta di Enzo del 19/12/2026)", () => {
  it("i candidati per nome coincidono con i piani del posto, e la copertura con la tavola", async () => {
    const t = (await get("/v1/successione/tavola", hr)).json() as TavolaSuccessione;
    const riga = t.items.find((r) => r.candidates > 0);
    expect(riga, "nessun posto della tavola con candidati").toBeDefined();
    const r = await get(`/v1/successione/posti/${riga!.positionId}`, hr);
    expect(r.statusCode).toBe(200);
    const d = r.json() as DettaglioPosto;
    expect(d.positionId).toBe(riga!.positionId);
    expect(d.candidates).toBe(riga!.candidates);
    expect(d.readyNow).toBe(riga!.readyNow);
    const atteso = await pool.query<{ uid: string }>(
      `WITH cand AS (${CANDIDATI}) SELECT uid FROM cand WHERE pid = $2`, [RTL_BANK, riga!.positionId]);
    expect(d.successors.map((c) => c.userId).sort()).toEqual(atteso.rows.map((x) => x.uid).sort());
    expect(d.chainGaps).toBe(d.successors.filter((c) => c.chainGap).length);
    expect(d.chainGaps).toBe(riga!.chainGaps);
  });

  it("una posizione che non c'è risponde 404", async () => {
    const r = await get("/v1/successione/posti/00000000-0000-4000-8000-000000000000", hr);
    expect(r.statusCode).toBe(404);
  });

  it("senza autenticazione risponde 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/successione/posti/00000000-0000-4000-8000-000000000000" });
    expect(r.statusCode).toBe(401);
  });
});

describe("/v1/me/successione — chi mi succede (G3-13, vista 2)", () => {
  it("il mio posto porta solo la copertura, e la squadra sono le posizioni che riportano al mio", async () => {
    const r = await get("/v1/me/successione", hr);
    expect(r.statusCode).toBe(200);
    const d = r.json() as ChiMiSuccede;
    const mio = await pool.query<{ pid: string }>(
      `SELECT user_position_assignment_position_id AS pid FROM sys.sys_user_position_assignments
        WHERE user_position_assignment_user_id = $1 AND user_position_assignment_kind = 'PRIMARY'
          AND user_position_assignment_status = 'ACTIVE'`, [hrUserId]);
    if (mio.rowCount === 0) {
      expect(d.mine).toBeNull();
      return;
    }
    expect(mio.rows.map((x) => x.pid)).toContain(d.mine!.positionId);
    expect(Object.keys(d.mine!).sort()).toEqual(
      ["candidates", "criticality", "hasPlan", "positionId", "positionTitle", "readyNow", "updatedOn", "withinTwoYears", "withinYear"]);
    const squadra = await pool.query<{ position_id: string }>(
      `SELECT position_id FROM sys.sys_positions
        WHERE position_tenant_id = $1 AND position_is_active AND position_reports_to_position_id = $2`,
      [RTL_BANK, d.mine!.positionId]);
    expect(d.team.map((p) => p.positionId).sort()).toEqual(squadra.rows.map((x) => x.position_id).sort());
  });

  it("senza autenticazione risponde 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/me/successione" });
    expect(r.statusCode).toBe(401);
  });
});
