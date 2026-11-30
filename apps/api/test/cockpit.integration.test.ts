/**
 * apps/api/test/cockpit.integration.test.ts
 *
 * Il cockpit dei ruoli ghost, fase 1 (ADR-0063 D2-D3): la vista «Oggi» in sola lettura.
 * Le prove confrontano la risposta con il catalogo e con un conteggio indipendente fatto qui, mai
 * con numeri scritti: il database della CI è un clone congelato, e un numero fisso sarebbe verde
 * lì e rosso in produzione (o il contrario).
 *
 * Il cockpit sta nel Backstage e ne segue l'accesso (ghost_unit:read, 000526): legge come
 * HRMS_MANAGER (valentina.conti@), un TENANT_ADMIN senza Backstage (governo@) riceve un diniego.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { spia } from "../src/modules/cockpit/service.js";
import type { CockpitIndicator, CockpitTodayResponse } from "@heuresys/shared";

interface S { cookies: Map<string, string>; tenantId: string }
function ch(c: Map<string, string>) { return [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; "); }
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  const u = await pool.query<{ t: string }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_email = $1`, [email]);
  const tenantId = u.rows[0]?.t;
  if (!tenantId) throw new Error(`persona di prova senza tenant: ${email}`);
  return { cookies, tenantId };
}

const MANDATO_HR = "valentina.conti@rtl-bank.org";
const SENZA_BACKSTAGE = "governo@collaudo.invalid";
const PRINCIPALI = [
  "HR.TAL.CRITICAL_READY_NOW", "HR.TAL.EXIT_RATE_12M", "HR.OBV.REVIEW_CYCLE_COMPLETION",
  "HR.OBV.GOALS_OVERDUE", "HR.ORG.POSITIONS_FILLED", "HR.ORG.CLIMATE_SCORE",
];

let suite: TestApp;
let s: S;
let oggi: CockpitTodayResponse;
const per = (code: string): CockpitIndicator => {
  const i = oggi.items.find((x) => x.code === code);
  if (!i) throw new Error(`strumento assente: ${code}`);
  return i;
};

describe("/v1/cockpit integration", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    s = await login(suite, MANDATO_HR);
    const r = await suite.app.inject({ method: "GET", url: "/v1/cockpit/oggi", headers: { cookie: ch(s.cookies) } });
    expect(r.statusCode).toBe(200);
    oggi = r.json() as CockpitTodayResponse;
  });

  afterAll(async () => {
    await suite.app.close();
    await closePool();
  });

  it("OGGI: gli strumenti sono quelli attivi del catalogo, nell'ordine del catalogo, del proprio tenant", async () => {
    const cat = await pool.query<{ code: string }>(
      `SELECT cockpit_indicator_code AS code FROM sys.sys_cockpit_indicators
        WHERE cockpit_indicator_is_active ORDER BY cockpit_indicator_display_order, cockpit_indicator_code`);
    expect(oggi.tenantId).toBe(s.tenantId);
    expect(oggi.items.map((i) => i.code)).toEqual(cat.rows.map((x) => x.code));
    expect(oggi.total).toBe(cat.rows.length);
  });

  it("OGGI: tutti gli strumenti del catalogo hanno un calcolo, e un valore che manca dice perché", async () => {
    expect(oggi.items.every((i) => i.computed)).toBe(true);
    expect(oggi.computedCount).toBe(oggi.total);
    for (const i of oggi.items) {
      expect(i.missingReason, i.code).not.toBe("CALCOLO_NON_DISPONIBILE");
      // un valore c'è o manca con il suo perché, mai tutti e due e mai nessuno dei due
      expect(i.value === null, i.code).toBe(i.missingReason !== null);
      if (i.value !== null && i.unit === "PERCENTUALE" && i.code !== "HR.AMM.GENDER_PAY_GAP") {
        expect(i.value, i.code).toBeGreaterThanOrEqual(0);
        expect(i.value, i.code).toBeLessThanOrEqual(100);
      }
      if (i.value !== null && i.unit === "CONTEGGIO") expect(Number.isInteger(i.value), i.code).toBe(true);
    }
    for (const c of PRINCIPALI) expect(per(c).isPrimary, c).toBe(true);
  });

  it("CALCOLO: le richieste approvate e mai applicate, le assenze in attesa già cominciate e gli scenari aperti tornano con un conteggio fatto qui", async () => {
    const ap = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_approval_requests
        WHERE approval_request_tenant_id = $1 AND approval_request_status = 'APPROVED' AND approval_request_applied_at IS NULL`, [s.tenantId]);
    expect(per("HR.AMM.APPROVED_NOT_APPLIED").value).toBe(Number(ap.rows[0]?.n));
    const fe = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_time_off_requests
        WHERE request_tenant_id = $1 AND request_status = 'PENDING' AND request_start_date < current_date`, [s.tenantId]);
    expect(per("HR.AMM.LEAVE_PENDING_STARTED").value).toBe(Number(fe.rows[0]?.n));
    const sc = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_scenarios WHERE scenario_tenant_id = $1 AND scenario_status = 'APERTO'`, [s.tenantId]);
    expect(per("HR.ORG.OPEN_SCENARIOS").value).toBe(Number(sc.rows[0]?.n));
  });

  it("CALCOLO: i due strumenti che vengono dalla striscia dicono lo stesso numero della striscia", () => {
    expect(per("HR.SEL.VACANT_OVER_90D").value).toBe(oggi.headcount.vacantOver90Days);
    expect(per("HR.ORG.SPAN_OF_CONTROL").value).toBe(oggi.headcount.reportsAvg);
  });

  it("SPIA: nasce dal valore e dalla soglia in vigore, e la soglia è quella del tenant", async () => {
    for (const i of oggi.items) {
      expect(i.light, i.code).toBe(spia(i.value, i.threshold));
      if (i.threshold) {
        const t = await pool.query<{ tenant: string; status: string }>(
          `SELECT cockpit_threshold_tenant_id AS tenant, cockpit_threshold_status AS status
             FROM sys.sys_cockpit_thresholds WHERE cockpit_threshold_id = $1`, [i.threshold.thresholdId]);
        expect(t.rows[0]?.tenant, i.code).toBe(s.tenantId);
        expect(t.rows[0]?.status, i.code).toBe(i.threshold.status);
      }
    }
  });

  it("SPIA: oltre il rosso è avviso, oltre l'ambra attenzione, sul limite resta dentro", () => {
    const sale = { thresholdId: "00000000-0000-0000-0000-000000000000", status: "PROPOSTA" as const,
      amberBelow: 75, redBelow: 50, amberAbove: null, redAbove: null, rationale: null, approvedAt: null };
    expect(spia(80, sale)).toBe("NORMALE");
    expect(spia(75, sale)).toBe("NORMALE");
    expect(spia(60, sale)).toBe("ATTENZIONE");
    expect(spia(49.9, sale)).toBe("AVVISO");
    const scende = { ...sale, amberBelow: null, redBelow: null, amberAbove: 15, redAbove: 30 };
    expect(spia(15, scende)).toBe("NORMALE");
    expect(spia(20, scende)).toBe("ATTENZIONE");
    expect(spia(31, scende)).toBe("AVVISO");
    expect(spia(null, sale)).toBe("NON_MISURATO");
    expect(spia(10, null)).toBe("NON_MISURATO");
  });

  it("CALCOLO: le posizioni coperte e gli obiettivi in ritardo tornano con un conteggio fatto qui", async () => {
    const pos = await pool.query<{ num: string; den: string }>(
      `SELECT count(DISTINCT p.position_id) FILTER (WHERE a.user_position_assignment_id IS NOT NULL) AS num,
              count(DISTINCT p.position_id) AS den
         FROM sys.sys_positions p
         LEFT JOIN sys.sys_user_position_assignments a
                ON a.user_position_assignment_position_id = p.position_id
               AND a.user_position_assignment_status = 'ACTIVE'
               AND a.user_position_assignment_start_date <= current_date
               AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= current_date)
               AND EXISTS (SELECT 1 FROM sys.sys_users u WHERE u.user_id = a.user_position_assignment_user_id
                             AND u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
                             AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e
                                              WHERE e.user_employment_user_id = u.user_id
                                                AND e.user_employment_termination_date <= current_date))
        WHERE p.position_tenant_id = $1 AND p.position_is_active`, [s.tenantId]);
    const filled = per("HR.ORG.POSITIONS_FILLED");
    expect(filled.numerator).toBe(Number(pos.rows[0]?.num));
    expect(filled.denominator).toBe(Number(pos.rows[0]?.den));

    const goals = await pool.query<{ num: string; den: string }>(
      `SELECT count(*) FILTER (WHERE goal_due_date < current_date) AS num, count(*) AS den
         FROM sys.sys_goals WHERE goal_tenant_id = $1 AND goal_status NOT IN ('COMPLETED', 'CANCELLED')`, [s.tenantId]);
    const overdue = per("HR.OBV.GOALS_OVERDUE");
    expect(overdue.numerator).toBe(Number(goals.rows[0]?.num));
    expect(overdue.denominator).toBe(Number(goals.rows[0]?.den));
  });

  it("ORGANICO: la striscia conta le persone in forza e le posizioni attive del tenant, e le parti tornano al tutto", async () => {
    const h = oggi.headcount;
    const pos = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_positions WHERE position_tenant_id = $1 AND position_is_active`, [s.tenantId]);
    expect(h.activePositions).toBe(Number(pos.rows[0]?.n));
    expect(h.activePositions).toBe(per("HR.ORG.POSITIONS_FILLED").denominator);
    expect(h.vacantPositions).toBe(h.activePositions - (per("HR.ORG.POSITIONS_FILLED").numerator ?? 0));
    expect(h.vacantOver90Days).toBeLessThanOrEqual(h.vacantPositions);
    expect(h.activePeople).toBeGreaterThan(0);
    expect(h.genderMale + h.genderFemale + h.genderOther).toBeLessThanOrEqual(h.activePeople);
    expect(h.fixedTerm).toBeLessThanOrEqual(h.employments);
    if (h.reportsMax !== null && h.reportsAvg !== null) expect(h.reportsAvg).toBeLessThanOrEqual(h.reportsMax);
    expect(h.unitLevels).toBeLessThanOrEqual(h.activeUnits);
  });

  it("INTERVENTI: in testa vanno solo quelli preparati o in coda del proprio tenant", async () => {
    const r = await pool.query<{ id: string }>(
      `SELECT cockpit_intervention_id AS id FROM sys.sys_cockpit_interventions
        WHERE cockpit_intervention_tenant_id = $1 AND cockpit_intervention_status IN ('PREPARATO', 'IN_CODA')`, [s.tenantId]);
    expect(oggi.interventions.map((x) => x.interventionId).sort()).toEqual(r.rows.map((x) => x.id).sort());
    for (const x of oggi.interventions) expect(["PREPARATO", "IN_CODA"]).toContain(x.status);
  });

  it("CALCOLO: una quota sta fra 0 e 100 e torna con la sua base; il clima sta fra 0 e 10", () => {
    for (const c of PRINCIPALI.filter((x) => x !== "HR.ORG.CLIMATE_SCORE")) {
      const i = per(c);
      if (i.value === null) continue;
      expect(i.unit, c).toBe("PERCENTUALE");
      expect(i.value, c).toBeGreaterThanOrEqual(0);
      expect(i.value, c).toBeLessThanOrEqual(100);
      expect(i.denominator, c).toBeGreaterThan(0);
    }
    const clima = per("HR.ORG.CLIMATE_SCORE");
    if (clima.value !== null) {
      expect(clima.value).toBeGreaterThanOrEqual(0);
      expect(clima.value).toBeLessThanOrEqual(10);
      expect(clima.reference).not.toBeNull();
    }
  });

  it("CALCOLO: senza un ciclo annuale avviato le valutazioni dell'anno non valgono zero, dicono perché", async () => {
    const i = per("HR.OBV.REVIEW_CYCLE_COMPLETION");
    const avviato = await pool.query(
      `SELECT 1 FROM sys.sys_review_cycles WHERE review_cycle_tenant_id = $1 AND review_cycle_type = 'ANNUAL'
          AND review_cycle_status NOT IN ('DRAFT', 'CANCELLED') AND review_cycle_period_start <= current_date`, [s.tenantId]);
    if ((avviato.rowCount ?? 0) > 0) {
      expect(i.reference).not.toBeNull();
      return;
    }
    expect(i.value).toBeNull();
    expect(["CICLO_IN_BOZZA", "NESSUN_CICLO_ANNUALE"]).toContain(i.missingReason);
  });

  it("PERIMETRO: un tenant diverso dal proprio non si legge", async () => {
    const altro = await pool.query<{ id: string }>(
      `SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_id <> $1 LIMIT 1`, [s.tenantId]);
    if (!altro.rows[0]) return;
    const r = await suite.app.inject({
      method: "GET", url: `/v1/cockpit/oggi?tenantId=${altro.rows[0].id}`, headers: { cookie: ch(s.cookies) },
    });
    expect(r.statusCode).toBe(403);
    expect((r.json() as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
  });

  it("PERMESSI: un TENANT_ADMIN senza Backstage riceve un diniego, e senza sessione non si legge", async () => {
    const altro = await login(suite, SENZA_BACKSTAGE);
    const r = await suite.app.inject({ method: "GET", url: "/v1/cockpit/oggi", headers: { cookie: ch(altro.cookies) } });
    expect(r.statusCode).toBe(403);
    expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
    const anonimo = await suite.app.inject({ method: "GET", url: "/v1/cockpit/oggi" });
    expect(anonimo.statusCode).toBe(401);
  });
});
