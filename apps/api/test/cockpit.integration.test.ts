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
 *
 * I cockpit dei ruoli (000548): l'elenco dei ruoli ghost con lo stato del loro cockpit, e la
 * decisione (approva, rimetti in prova, ritira) che spetta al solo cockpit:approve, cioè a
 * PLATFORM_ADMIN (platform-test-admin@). La prova che decide riporta lo stato a com'era.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { cockpitService, spia, spiaObiettivo } from "../src/modules/cockpit/service.js";
import { PERSONE_SENZA_MODELLO, VALUTAZIONI, holderScope } from "../src/modules/cockpit/repository.js";
import type { CockpitIndicator, CockpitRolesResponse, CockpitTodayResponse } from "@heuresys/shared";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";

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

  it("OGGI: gli strumenti sono quelli attivi del modello HR, nell'ordine del modello, del proprio tenant", async () => {
    // 000564: il cockpit HR legge gli strumenti del suo modello; quelli delle unità (UNIT.*) non entrano
    const cat = await pool.query<{ code: string }>(
      `SELECT i.cockpit_indicator_code AS code
         FROM sys.sys_cockpit_model_indicators x
         JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = x.cockpit_model_id
         JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_id = x.cockpit_indicator_id
         JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_id = x.cockpit_model_indicator_squad_id
        WHERE m.cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE' AND i.cockpit_indicator_is_active
        ORDER BY q.cockpit_squad_display_order, x.cockpit_model_indicator_order, i.cockpit_indicator_code`);
    expect(cat.rows.length).toBeGreaterThan(0);
    expect(oggi.items.some((i) => i.code.startsWith("UNIT."))).toBe(false);
    expect(oggi.squads.map((q) => q.code)).toEqual(
      ["TALENTI", "COMPETENZE", "OBIETTIVI", "SELEZIONE", "ORGANIZZAZIONE", "PROCESSI", "AMMINISTRAZIONE"]);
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
        WHERE request_tenant_id = $1 AND request_status = 'PENDING' AND request_start_date < ${OGGI_A_ROMA_SQL}`, [s.tenantId]);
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
               AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
               AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
               AND EXISTS (SELECT 1 FROM sys.sys_users u WHERE u.user_id = a.user_position_assignment_user_id
                             AND u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
                             AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e
                                              WHERE e.user_employment_user_id = u.user_id
                                                AND e.user_employment_termination_date <= ${OGGI_A_ROMA_SQL}))
        WHERE p.position_tenant_id = $1 AND p.position_is_active`, [s.tenantId]);
    const filled = per("HR.ORG.POSITIONS_FILLED");
    expect(filled.numerator).toBe(Number(pos.rows[0]?.num));
    expect(filled.denominator).toBe(Number(pos.rows[0]?.den));

    const goals = await pool.query<{ num: string; den: string }>(
      `SELECT count(*) FILTER (WHERE goal_due_date < ${OGGI_A_ROMA_SQL}) AS num, count(*) AS den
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
          AND review_cycle_status NOT IN ('DRAFT', 'CANCELLED') AND review_cycle_period_start <= ${OGGI_A_ROMA_SQL}`, [s.tenantId]);
    if ((avviato.rowCount ?? 0) > 0) {
      expect(i.reference).not.toBeNull();
      return;
    }
    expect(i.value).toBeNull();
    expect(["CICLO_IN_BOZZA", "NESSUN_CICLO_ANNUALE"]).toContain(i.missingReason);
  });

  // Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026): il rischio di uscita calcolato è
  // spento per tutti. Lo strumento resta nel catalogo e dichiara di essere spento invece di contare
  // zero (un conteggio zero direbbe «nessuno a rischio», che è un giudizio).
  it("GIRO 1: il rischio di uscita alto è spento, senza valore e con il suo perché", async () => {
    const i = per("HR.TAL.FLIGHT_RISK_HIGH");
    expect(i.value).toBeNull();
    expect(i.numerator).toBeNull();
    expect(i.denominator).toBeNull();
    expect(i.missingReason).toBe("GIUDIZIO_SPENTO");
    expect(i.light).toBe("NON_MISURATO");
    // Le righe dei punteggi esistono ancora (ADR-0035): lo strumento è spento, non vuoto.
    const righe = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_flight_risk_scores WHERE flight_risk_score_tenant_id = $1`, [s.tenantId]);
    if (righe.rows[0]!.n === 0) console.warn("cockpit: nessuna riga di rischio nel tenant, la prova di «spento, non vuoto» è debole");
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
  // ── I cockpit dei ruoli (000548) ──────────────────────────────────────────────────────────

  const PIATTAFORMA = "platform-test-admin@collaudo.invalid";
  async function csrfLogin(email: string): Promise<{ cookie: string; csrf: string }> {
    const r = await loginRaw(suite.app, email, TEST_PERSONA_PASSWORD);
    return { cookie: r.cookies.map((c) => `${c.name}=${c.value}`).join("; "), csrf: (r.json() as { csrfToken: string }).csrfToken };
  }

  it("RUOLI: tutte e sole le unità ghost aperte del tenant, con il cockpit agganciato e chi può decidere", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/cockpit/ruoli", headers: { cookie: ch(s.cookies) } });
    expect(r.statusCode).toBe(200);
    const b = r.json() as CockpitRolesResponse;
    const aperte = await pool.query<{ code: string }>(
      `SELECT ghost_unit_code AS code FROM sys.sys_ghost_units
        WHERE ghost_unit_tenant_id = $1 AND ghost_unit_valid_to IS NULL ORDER BY ghost_unit_code`, [s.tenantId]);
    expect(b.tenantId).toBe(s.tenantId);
    expect(b.items.filter((i) => i.ghostOpen).map((i) => i.ghostCode).sort()).toEqual(aperte.rows.map((x) => x.code));
    // Un cockpit vivo su un'unità non più aperta resta in elenco, per poterlo ritirare.
    for (const i of b.items.filter((x) => !x.ghostOpen)) expect(i.status).not.toBe("RITIRATO");
    expect(b.total).toBe(b.items.length);
    // HRMS_MANAGER legge ma non decide (scelta B di Enzo, 30/11/2026).
    expect(b.canDecide).toBe(false);
    const vivi = await pool.query<{ code: string; status: string }>(
      `SELECT cockpit_deployment_ghost_code AS code, cockpit_deployment_status AS status
         FROM sys.sys_cockpit_deployments
        WHERE cockpit_deployment_tenant_id = $1 AND cockpit_deployment_status <> 'RITIRATO'`, [s.tenantId]);
    for (const v of vivi.rows) {
      const i = b.items.find((x) => x.ghostCode === v.code);
      if (i) expect(i.status).toBe(v.status);
    }
    for (const i of b.items) {
      expect(i.status === "DA_PREPARARE").toBe(i.deploymentId === null);
      if (i.deploymentId) expect(i.modelName).toBeTruthy();
    }
  });

  it("DECISIONE: solo cockpit:approve decide; lo stato visto deve essere quello vero; il passaggio resta nella storia", async () => {
    const vivo = await pool.query<{ id: string; status: string }>(
      `SELECT cockpit_deployment_id AS id, cockpit_deployment_status AS status FROM sys.sys_cockpit_deployments
        WHERE cockpit_deployment_tenant_id = $1 AND cockpit_deployment_status IN ('IN_PROVA', 'APPROVATO')
        ORDER BY cockpit_deployment_changed_at LIMIT 1`, [s.tenantId]);
    let d = vivo.rows[0];
    if (!d) {
      // Il cockpit HR di RTL nasce da 000548 solo dove c'è l'unità ghost DIV-HRO: altrimenti la
      // prova ne aggancia uno in prova alla prima unità aperta senza cockpit (la transazione del
      // file lo porta via alla fine).
      const nuovo = await pool.query<{ id: string; status: string }>(
        `INSERT INTO sys.sys_cockpit_deployments
           (cockpit_deployment_tenant_id, cockpit_deployment_ghost_code, cockpit_deployment_model_id, cockpit_deployment_status)
         SELECT g.ghost_unit_tenant_id, g.ghost_unit_code, m.cockpit_model_id, 'IN_PROVA'
           FROM sys.sys_ghost_units g CROSS JOIN sys.sys_cockpit_models m
          WHERE g.ghost_unit_tenant_id = $1 AND g.ghost_unit_valid_to IS NULL
            AND m.cockpit_model_code = 'RISORSE_UMANE_ORGANIZZAZIONE'
            AND NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_deployments x
                             WHERE x.cockpit_deployment_tenant_id = g.ghost_unit_tenant_id
                               AND x.cockpit_deployment_ghost_code = g.ghost_unit_code
                               AND x.cockpit_deployment_status <> 'RITIRATO')
          ORDER BY g.ghost_unit_level, g.ghost_unit_code LIMIT 1
         RETURNING cockpit_deployment_id AS id, cockpit_deployment_status AS status`, [s.tenantId]);
      d = nuovo.rows[0];
    }
    if (!d) throw new Error("il tenant HR di prova non ha unità ghost aperte: la prova della decisione non ha su cosa decidere");
    const url = `/v1/cockpit/ruoli/${d.id}/decisione`;

    // HRMS_MANAGER non ha cockpit:approve: il middleware nega.
    const hr = await csrfLogin(MANDATO_HR);
    const no = await suite.app.inject({ method: "POST", url,
      headers: { cookie: hr.cookie, "x-csrf-token": hr.csrf, "content-type": "application/json" },
      payload: { decision: "RITIRA", expectedStatus: d.status } });
    expect(no.statusCode).toBe(403);
    expect((no.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");

    const pa = await csrfLogin(PIATTAFORMA);
    const h = { cookie: pa.cookie, "x-csrf-token": pa.csrf, "content-type": "application/json" };
    // Senza CSRF non passa.
    const senza = await suite.app.inject({ method: "POST", url, headers: { cookie: pa.cookie, "content-type": "application/json" },
      payload: { decision: "RIPROVA", expectedStatus: d.status } });
    expect(senza.statusCode).toBe(403);
    // Uno stato visto diverso da quello vero: niente cambia.
    const altro = d.status === "IN_PROVA" ? "APPROVATO" : "IN_PROVA";
    const vecchio = await suite.app.inject({ method: "POST", url, headers: h,
      payload: { decision: altro === "APPROVATO" ? "RIPROVA" : "APPROVA", expectedStatus: altro } });
    expect(vecchio.statusCode).toBe(409);
    expect((vecchio.json() as { error: { code: string } }).error.code).toBe("COCKPIT_STATO_CAMBIATO");
    // Un passaggio che non esiste.
    const vietato = await suite.app.inject({ method: "POST", url, headers: h,
      payload: { decision: "APPROVA", expectedStatus: "APPROVATO" } });
    expect(vietato.statusCode).toBe(409);
    expect((vietato.json() as { error: { code: string } }).error.code).toBe("COCKPIT_PASSAGGIO_NON_AMMESSO");

    // Le utenze di collaudo sono SERVICE: hanno il permesso ma non sono persone, e la guardia di
    // 000548 non le lascia decidere. Il servizio lo dice con un 403, non con un 500, e niente cambia.
    const servizio = await suite.app.inject({ method: "POST", url, headers: h,
      payload: { decision: d.status === "IN_PROVA" ? "APPROVA" : "RIPROVA", expectedStatus: d.status } });
    expect(servizio.statusCode).toBe(403);
    expect((servizio.json() as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");

    // Andata e ritorno con una persona in forza del tenant, attraverso il servizio (la rotta la
    // ammette solo con cockpit:approve, provato sopra): lo stato torna com'era e la storia ha due
    // righe in più con chi ha deciso. Le persone vere non si impersonano, quindi niente login.
    const persona = await pool.query<{ id: string }>(
      `SELECT user_id AS id FROM sys.sys_users
        WHERE user_tenant_id = $1 AND sys.sys_cockpit_persona_in_forza(user_id)
        ORDER BY user_email LIMIT 1`, [s.tenantId]);
    const chi = persona.rows[0]?.id;
    if (!chi) throw new Error("nel tenant HR di prova non c'è una persona in forza");
    const attore = { userId: chi, tenantId: s.tenantId, roles: ["HRMS_MANAGER" as const] };
    const prima = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_cockpit_deployment_events WHERE cockpit_deployment_id = $1`, [d.id]);
    const andata = d.status === "IN_PROVA"
      ? { decision: "APPROVA" as const, to: "APPROVATO" as const } : { decision: "RIPROVA" as const, to: "IN_PROVA" as const };
    const ritorno = d.status === "IN_PROVA" ? "RIPROVA" as const : "APPROVA" as const;
    const a = await cockpitService.decide(attore, d.id, { decision: andata.decision, expectedStatus: d.status as "IN_PROVA" | "APPROVATO" });
    expect(a.items.find((i) => i.deploymentId === d.id)?.status).toBe(andata.to);
    await cockpitService.decide(attore, d.id, { decision: ritorno, expectedStatus: andata.to });
    const ora = await pool.query<{ status: string }>(
      `SELECT cockpit_deployment_status AS status FROM sys.sys_cockpit_deployments WHERE cockpit_deployment_id = $1`, [d.id]);
    expect(ora.rows[0]?.status).toBe(d.status);
    const dopo = await pool.query<{ n: string; by: string }>(
      `SELECT count(*) AS n, count(*) FILTER (WHERE cockpit_deployment_event_by = $2) AS by
         FROM sys.sys_cockpit_deployment_events WHERE cockpit_deployment_id = $1`, [d.id, chi]);
    expect(Number(dopo.rows[0]?.n)).toBe(Number(prima.rows[0]?.n) + 2);
    expect(Number(dopo.rows[0]?.by)).toBeGreaterThanOrEqual(2);
  });

  // ── Cockpit di unità (costruzione del 2026-12-08, C1 e C2) ───────────────────────────────────

  /** Il sottoalbero attivo dell'unità di origine di un ruolo ghost, contato qui in modo indipendente. */
  async function sottoalbero(ghost: string): Promise<string[]> {
    const r = await pool.query<{ id: string }>(
      `WITH RECURSIVE a AS (
         SELECT o.organization_unit_id AS id FROM sys.sys_ghost_units g
           JOIN sys.sys_organization_units o ON o.organization_unit_id = g.ghost_unit_source_unit_id
          WHERE g.ghost_unit_tenant_id = $1 AND g.ghost_unit_code = $2 AND g.ghost_unit_valid_to IS NULL
         UNION
         SELECT o.organization_unit_id FROM sys.sys_organization_units o JOIN a ON o.organization_unit_parent_id = a.id
          WHERE o.organization_unit_is_active
            AND (o.organization_unit_effective_to IS NULL OR o.organization_unit_effective_to >= ${OGGI_A_ROMA_SQL}))
       SELECT id FROM a`, [s.tenantId, ghost]);
    return r.rows.map((x) => x.id);
  }
  async function oggiDi(ghost: string): Promise<{ statusCode: number; body: CockpitTodayResponse }> {
    const r = await suite.app.inject({ method: "GET", url: `/v1/cockpit/oggi?ghost=${encodeURIComponent(ghost)}`, headers: { cookie: ch(s.cookies) } });
    return { statusCode: r.statusCode, body: r.json() as CockpitTodayResponse };
  }

  it("UNITÀ: il cockpit dei Crediti guarda il solo sottoalbero dei Crediti, posizioni e persone comprese", async () => {
    const unita = await sottoalbero("DIV-CRED");
    expect(unita.length).toBeGreaterThan(0);
    const { statusCode, body } = await oggiDi("DIV-CRED");
    expect(statusCode).toBe(200);
    expect(body.ghost).toMatchObject({ ghostCode: "DIV-CRED", scoped: true, unitCount: unita.length });
    const pos = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_positions
        WHERE position_tenant_id = $1 AND position_is_active AND position_organization_unit_id = ANY($2::uuid[])`,
      [s.tenantId, unita]);
    expect(body.headcount.activePositions).toBe(Number(pos.rows[0]?.n));
    expect(body.headcount.activePositions).toBeLessThan(oggi.headcount.activePositions);
    expect(body.headcount.activePeople).toBeLessThan(oggi.headcount.activePeople);
    const coperte = body.items.find((i) => i.code === "HR.ORG.POSITIONS_FILLED");
    expect(coperte?.denominator).toBe(body.headcount.activePositions);
  });

  it("UNITÀ: posizioni critiche e lacune di competenza contano le sole posizioni del perimetro", async () => {
    // Collaudo dal vivo del 13/12/2026: un position_id non qualificato dentro il filtro del
    // perimetro si leggeva come la colonna della sottoquery, e i quattro strumenti davano i
    // numeri di tutta la banca in ogni cockpit di unità.
    const unita = await sottoalbero("DIV-CRED");
    const { body } = await oggiDi("DIV-CRED");
    const cop = await pool.query<{ pronte: string; senza: string; tutte: string }>(
      `SELECT count(*) FILTER (WHERE v.best_readiness = 'READY_NOW') AS pronte,
              count(*) FILTER (WHERE v.candidates = 0) AS senza, count(*) AS tutte
         FROM sys.v_critical_role_coverage_live v JOIN sys.sys_positions p ON p.position_id = v.position_id
        WHERE v.tenant_id = $1 AND p.position_organization_unit_id = ANY($2::uuid[])`, [s.tenantId, unita]);
    const gap = await pool.query<{ manca: string; misurabili: string; cieche: string; tutte: string }>(
      `SELECT count(*) FILTER (WHERE NOT cieca AND requisiti_critici_mancanti > 0) AS manca,
              count(*) FILTER (WHERE NOT cieca) AS misurabili, count(*) FILTER (WHERE cieca) AS cieche,
              count(*) AS tutte
         FROM sys.v_positions_with_critical_skill_gap
        WHERE tenant_id = $1 AND organization_unit_id = ANY($2::uuid[])`, [s.tenantId, unita]);
    const c = cop.rows[0]!; const g = gap.rows[0]!;
    const atteso: Record<string, [number, number]> = {
      "HR.TAL.CRITICAL_READY_NOW": [Number(c.pronte), Number(c.tutte)],
      "HR.TAL.CRITICAL_NO_SUCCESSOR": [Number(c.senza), Number(c.tutte)],
      "HR.COM.CRITICAL_GAP_POSITIONS": [Number(g.manca), Number(g.misurabili)],
      "HR.COM.POSITIONS_WITHOUT_REQUIREMENTS": [Number(g.cieche), Number(g.tutte)],
    };
    let visti = 0;
    let uguali = 0;
    for (const [code, [num, den]] of Object.entries(atteso)) {
      const i = body.items.find((x) => x.code === code);
      if (!i) continue; // non tutti i modelli di unità portano tutti e quattro gli strumenti
      visti++;
      expect(i.numerator ?? 0, code).toBe(num);
      expect(i.denominator, code).toBe(den);
      // il cockpit dell'unità non deve ridire il tenant (revisione di #810, R8)
      const tutto = oggi.items.find((x) => x.code === code);
      if (tutto && tutto.numerator === i.numerator && tutto.denominator === i.denominator) uguali++;
    }
    expect(visti).toBeGreaterThan(0);
    if (uguali === visti) console.warn("UNITÀ: i numeri dei Crediti coincidono con quelli del tenant in questo database, prova debole");
  });

  it("SOGLIE: negli obiettivi «più basso è meglio» il limite accettabile sta sopra l'obiettivo e l'eccellenza sotto", async () => {
    // collaudo dal vivo del 13/12/2026 e migrazione delle soglie girate (revisione di #810, R7)
    const r = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM sys.sys_kpi_targets t
         JOIN sys.sys_kpi_definitions k ON k.kpi_definition_id = t.kpi_target_kpi_id
        WHERE t.kpi_target_tenant_id = $1 AND k.kpi_definition_polarity = 'LOWER_IS_BETTER'
          AND t.kpi_target_metadata->>'allinea' = 'R'
          AND coalesce(t.kpi_target_minimum_value, t.kpi_target_target_value) <= t.kpi_target_target_value
          AND coalesce(t.kpi_target_stretch_value, t.kpi_target_target_value) >= t.kpi_target_target_value
          AND (t.kpi_target_minimum_value < t.kpi_target_target_value
               OR t.kpi_target_stretch_value > t.kpi_target_target_value)`, [s.tenantId]);
    expect(Number(r.rows[0]?.n)).toBe(0);
    // e il cockpit legge il limite come tale: oltre il limite è avviso
    const { body } = await oggiDi("DIV-CRED");
    for (const k of body.unitKpis.filter((x) => x.polarity === "LOWER_IS_BETTER" && x.minimum !== null && x.minimum > x.target)) {
      expect(spiaObiettivo((k.minimum ?? k.target) + 1, k.polarity, k.target, k.minimum, k.stretch), k.kpiCode).toBe("AVVISO");
    }
  });

  it("UNITÀ: senza un modello agganciato il ruolo mostra gli strumenti delle persone che si restringono al perimetro", async () => {
    const { body } = await oggiDi("DIV-CRED");
    if (body.ghost?.modelCode !== null) return; // con il modello agganciato (C3) vale la prova del modello
    expect(body.ghost?.deploymentStatus).toBe("DA_PREPARARE");
    const attivi = await pool.query<{ code: string }>(
      `SELECT cockpit_indicator_code AS code FROM sys.sys_cockpit_indicators WHERE cockpit_indicator_is_active`);
    const vivi = new Set(attivi.rows.map((x) => x.code));
    expect(new Set(body.items.map((i) => i.code))).toEqual(new Set([...PERSONE_SENZA_MODELLO].filter((c) => vivi.has(c))));
    expect(body.items.some((i) => i.code === "HR.TAL.FLIGHT_RISK_HIGH")).toBe(false);
    expect(body.items.every((i) => i.missingReason !== "PERIMETRO_NON_SUPPORTATO")).toBe(true);
  });

  it("UNITÀ: gli obiettivi di business sono quelli in vigore sulle posizioni del perimetro, e una misura che manca lo dice", async () => {
    const unita = await sottoalbero("DIV-CRED");
    const { body } = await oggiDi("DIV-CRED");
    const attesi = await pool.query<{ id: string }>(
      `SELECT k.kpi_target_id AS id FROM sys.sys_kpi_targets k
         JOIN sys.sys_positions p ON p.position_id = k.kpi_target_position_id AND p.position_is_active
        WHERE k.kpi_target_tenant_id = $1 AND p.position_organization_unit_id = ANY($2::uuid[])
          AND k.kpi_target_period_start <= ${OGGI_A_ROMA_SQL} AND k.kpi_target_period_end >= ${OGGI_A_ROMA_SQL}`,
      [s.tenantId, unita]);
    expect(body.unitKpis.map((k) => k.targetId).sort()).toEqual(attesi.rows.map((x) => x.id).sort());
    // la squadra è quella dell'aggancio del cockpit del tenant (000564), altrimenti gli obiettivi dell'unità
    const agganci = await pool.query<{ kpi_id: string; squad: string; prim: boolean }>(
      `SELECT k.cockpit_deployment_kpi_definition_id AS kpi_id, q.cockpit_squad_code AS squad,
              k.cockpit_deployment_kpi_is_primary AS prim
         FROM sys.sys_cockpit_deployment_kpis k
         JOIN sys.sys_cockpit_deployments d ON d.cockpit_deployment_id = k.cockpit_deployment_id
         JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_id = k.cockpit_deployment_kpi_squad_id
        WHERE d.cockpit_deployment_tenant_id = $1 AND d.cockpit_deployment_ghost_code = 'DIV-CRED'
          AND d.cockpit_deployment_status <> 'RITIRATO'`, [s.tenantId]);
    const perKpi = new Map(agganci.rows.map((a) => [a.kpi_id, a]));
    for (const k of body.unitKpis) {
      const a = perKpi.get(k.kpiId);
      expect(k.squad, k.kpiCode).toBe(a?.squad ?? "OBIETTIVI_UNITA");
      expect(k.isPrimary, k.kpiCode).toBe(a?.prim ?? false);
    }
    for (const k of body.unitKpis) {
      if (k.value === null) {
        expect(k.missingReason, k.kpiCode).toBe("MISURA_MANCANTE");
        expect(k.light, k.kpiCode).toBe("NON_MISURATO");
      } else {
        expect(k.measuredPeriod, k.kpiCode).toMatch(/^\d{4}-\d{2}$/);
        expect(k.history.length, k.kpiCode).toBeGreaterThan(0);
      }
    }
  });

  it("MODELLI: un ruolo con il cockpit agganciato mostra gli strumenti e le squadre del suo modello, senza il rischio di uscita", async () => {
    const vivi = await pool.query<{ ghost: string; model: string; mode: string; dep: string }>(
      `SELECT d.cockpit_deployment_ghost_code AS ghost, m.cockpit_model_code AS model,
              m.cockpit_model_kpi_mode AS mode, d.cockpit_deployment_id AS dep
         FROM sys.sys_cockpit_deployments d
         JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = d.cockpit_deployment_model_id
         JOIN sys.sys_ghost_units g ON g.ghost_unit_tenant_id = d.cockpit_deployment_tenant_id
                                   AND g.ghost_unit_code = d.cockpit_deployment_ghost_code AND g.ghost_unit_valid_to IS NULL
        WHERE d.cockpit_deployment_tenant_id = $1 AND d.cockpit_deployment_status <> 'RITIRATO'
          AND m.cockpit_model_scope = 'UNITA'
        ORDER BY m.cockpit_model_display_order`, [s.tenantId]);
    for (const v of vivi.rows) {
      const { statusCode, body } = await oggiDi(v.ghost);
      expect(statusCode, v.ghost).toBe(200);
      expect(body.ghost?.modelCode, v.ghost).toBe(v.model);
      const legami = await pool.query<{ code: string; squad: string; prim: boolean }>(
        `SELECT i.cockpit_indicator_code AS code, q.cockpit_squad_code AS squad, x.cockpit_model_indicator_is_primary AS prim
           FROM sys.sys_cockpit_model_indicators x
           JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = x.cockpit_model_id
           JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_id = x.cockpit_indicator_id AND i.cockpit_indicator_is_active
           JOIN sys.sys_cockpit_squads q ON q.cockpit_squad_id = x.cockpit_model_indicator_squad_id
          WHERE m.cockpit_model_code = $1`, [v.model]);
      expect(body.items.map((i) => `${i.code}|${i.squad}|${i.isPrimary}`).sort(), v.ghost)
        .toEqual(legami.rows.map((l) => `${l.code}|${l.squad}|${l.prim}`).sort());
      const squadre = new Set(body.squads.map((q) => q.code));
      for (const i of body.items) expect(squadre.has(i.squad), `${v.ghost} ${i.code}`).toBe(true);
      for (const k of body.unitKpis) expect(squadre.has(k.squad), `${v.ghost} ${k.kpiCode}`).toBe(true);
      expect(body.items.some((i) => i.code === "HR.TAL.FLIGHT_RISK_HIGH"), v.ghost).toBe(false);
      expect(body.items.every((i) => i.missingReason !== "PERIMETRO_NON_SUPPORTATO"), v.ghost).toBe(true);
      expect(body.squads.every((q) => q.nameEn !== null), v.ghost).toBe(true);
      if (v.mode === "AGGANCIATI") {
        // vertice e direzione generale: solo gli obiettivi agganciati, non tutti quelli delle divisioni
        const n = await pool.query<{ n: string }>(
          `SELECT count(*) AS n FROM sys.sys_cockpit_deployment_kpis WHERE cockpit_deployment_id = $1`, [v.dep]);
        expect(new Set(body.unitKpis.map((k) => k.kpiId)).size, v.ghost).toBeLessThanOrEqual(Number(n.rows[0]?.n));
      }
    }
  });

  it("UNITÀ: il Capo filiale guarda le filiali che serve; il cockpit HR resta su tutto il tenant", async () => {
    const filiali = await pool.query<{ n: string }>(
      `SELECT count(DISTINCT f.unit_id) AS n FROM sys.v_ghost_filiali_servite f WHERE f.tenant_id = $1`, [s.tenantId]);
    const capo = await oggiDi("CAPO-FILIALE-DIV-RETAIL");
    if (Number(filiali.rows[0]?.n) > 0) {
      expect(capo.statusCode).toBe(200);
      expect(capo.body.ghost?.unitCount).toBeGreaterThanOrEqual(Number(filiali.rows[0]?.n));
    }
    // DIV-HRO c'è in produzione ma non sempre nel database della CI (vedi DECISIONE): senza
    // l'unità ghost aperta la risposta giusta è 404, come per un codice ignoto.
    const hro = await pool.query(
      `SELECT 1 FROM sys.sys_ghost_units
        WHERE ghost_unit_tenant_id = $1 AND ghost_unit_code = 'DIV-HRO' AND ghost_unit_valid_to IS NULL`, [s.tenantId]);
    const hr = await oggiDi("DIV-HRO");
    expect(hr.statusCode).toBe(hro.rowCount ? 200 : 404);
    if (hr.statusCode === 200 && hr.body.ghost?.modelCode === "RISORSE_UMANE_ORGANIZZAZIONE") {
      expect(hr.body.ghost.scoped).toBe(false);
      expect(hr.body.headcount.activePeople).toBe(oggi.headcount.activePeople);
      expect(hr.body.unitKpis).toEqual([]);
    }
    // gli interventi stanno nel cockpit di tutto il tenant, non in quello di un'unità (N7)
    if (capo.statusCode === 200) expect(capo.body.interventions).toEqual([]);
    expect(oggi.ghost).toBeNull();
    const ignoto = await oggiDi("NON-ESISTE");
    expect(ignoto.statusCode).toBe(404);
  });

  it("GRUPPO PICCOLO: con le valutazioni mascherate, in un'unità di poche persone la loro quota non si mostra", async () => {
    const pa = await csrfLogin(PIATTAFORMA);
    const aperte = await pool.query<{ code: string }>(
      `SELECT ghost_unit_code AS code FROM sys.sys_ghost_units
        WHERE ghost_unit_tenant_id = $1 AND ghost_unit_valid_to IS NULL ORDER BY ghost_unit_code`, [s.tenantId]);
    let piccoli = 0;
    for (const { code } of aperte.rows) {
      const url = `/v1/cockpit/oggi?tenantId=${s.tenantId}&ghost=${encodeURIComponent(code)}`;
      const r = await suite.app.inject({ method: "GET", url, headers: { cookie: pa.cookie } });
      expect(r.statusCode, code).toBe(200);
      const b = r.json() as CockpitTodayResponse;
      if (!b.ghost?.scoped) continue;
      const piccolo = b.headcount.activePeople < 5;
      if (piccolo) piccoli++;
      // chi ha il mandato HR le vede sempre (I20), e da lì si legge quanti casi conta ogni quota
      const hr = await oggiDi(code);
      for (const i of hr.body.items) expect(i.missingReason, `${code} ${i.code}`).not.toBe("GRUPPO_TROPPO_PICCOLO");
      const casi = new Map(hr.body.items.map((x) => [x.code, x.denominator]));
      for (const i of b.items.filter((x) => VALUTAZIONI.has(x.code))) {
        // anche in un'unità grande, una quota con meno di 5 casi parla di poche posizioni (revisione Opus di #810, B1)
        const d = casi.get(i.code);
        const pochiCasi = d !== null && d !== undefined && Number(d) < 5;
        expect(i.missingReason === "GRUPPO_TROPPO_PICCOLO", `${code} ${i.code}`).toBe(piccolo || pochiCasi);
        if (piccolo || pochiCasi) expect(i.value, `${code} ${i.code}`).toBeNull();
      }
    }
    // senza un'unità di poche persone la prova non avrebbe guardato niente (revisione di #810, R9)
    if (piccoli === 0) console.warn("GRUPPO PICCOLO: nessuna unità sotto le 5 persone in questo database, prova debole");
  }, 120_000);

  it("COME LO VEDE: chi tiene il ruolo è chi dirige un'unità in testa al perimetro, e vede la sola sua catena", async () => {
    const capo = await oggiDi("CAPO-FILIALE-DIV-RETAIL");
    if (capo.statusCode !== 200 || !capo.body.ghost) return;
    const g = capo.body.ghost;
    // le persone che tengono il ruolo, contate qui: i responsabili in forza delle filiali servite
    const attesi = await pool.query<{ id: string }>(
      `SELECT DISTINCT o.organization_unit_manager_user_id::text AS id
         FROM sys.v_ghost_filiali_servite f
         JOIN sys.sys_organization_units o ON o.organization_unit_id = f.unit_id
         JOIN sys.sys_users u ON u.user_id = o.organization_unit_manager_user_id
        WHERE f.tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment e
                           WHERE e.user_employment_user_id = u.user_id AND e.user_employment_termination_date <= ${OGGI_A_ROMA_SQL})`,
      [s.tenantId]);
    expect(new Set(g.holders.map((h) => h.userId))).toEqual(new Set(attesi.rows.map((x) => x.id)));
    expect(g.viewedAs).toBeNull();
    // in ordine di cognome, scritti «Cognome, Nome»
    expect(g.holders.map((h) => h.name)).toEqual([...g.holders.map((h) => h.name)].sort((a, b) => a.localeCompare(b, "it")));
    const uno = g.holders[0];
    if (!uno) return;
    const r = await suite.app.inject({
      method: "GET", url: `/v1/cockpit/oggi?ghost=CAPO-FILIALE-DIV-RETAIL&persona=${uno.userId}`, headers: { cookie: ch(s.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const vista = r.json() as CockpitTodayResponse;
    expect(vista.ghost?.viewedAs?.userId).toBe(uno.userId);
    // la sua catena: le unità che dirige e il loro sottoalbero, mai più del ruolo intero
    const catena = await pool.query<{ n: string; p: string }>(
      `WITH RECURSIVE a AS (
         SELECT o.organization_unit_id AS id FROM sys.sys_organization_units o
          WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_manager_user_id = $2
            AND o.organization_unit_id IN (SELECT f.unit_id FROM sys.v_ghost_filiali_servite f WHERE f.tenant_id = $1)
         UNION
         SELECT o.organization_unit_id FROM sys.sys_organization_units o JOIN a ON o.organization_unit_parent_id = a.id
          WHERE o.organization_unit_is_active
            AND (o.organization_unit_effective_to IS NULL OR o.organization_unit_effective_to >= ${OGGI_A_ROMA_SQL}))
       SELECT count(*) AS n,
              (SELECT count(*) FROM sys.sys_positions p WHERE p.position_organization_unit_id IN (SELECT id FROM a) AND p.position_is_active) AS p
         FROM a`, [s.tenantId, uno.userId]);
    expect(vista.ghost?.unitCount).toBe(Number(catena.rows[0]?.n));
    expect(vista.ghost?.unitCount ?? 0).toBeLessThanOrEqual(g.unitCount);
    expect(vista.headcount.activePositions).toBe(Number(catena.rows[0]?.p));
    // una persona che non tiene il ruolo non si sceglie; una persona senza ruolo non vale
    const fuori = await suite.app.inject({
      method: "GET", url: `/v1/cockpit/oggi?ghost=CAPO-FILIALE-DIV-RETAIL&persona=00000000-0000-4000-8000-000000000000`, headers: { cookie: ch(s.cookies) },
    });
    expect(fuori.statusCode).toBe(404);
    const senzaRuolo = await suite.app.inject({ method: "GET", url: `/v1/cockpit/oggi?persona=${uno.userId}`, headers: { cookie: ch(s.cookies) } });
    expect(senzaRuolo.statusCode).toBe(400);
  });

  it("COME LO VEDE: la catena dentro il perimetro scende dalle unità che la persona dirige", () => {
    const u = [
      { id: "a", parent: null, manager: "x" }, { id: "b", parent: "a", manager: "y" },
      { id: "c", parent: "b", manager: null }, { id: "d", parent: "a", manager: null }, { id: "e", parent: null, manager: "y" },
    ];
    expect(new Set(holderScope(u, "x"))).toEqual(new Set(["a", "b", "c", "d"]));
    expect(new Set(holderScope(u, "y"))).toEqual(new Set(["b", "c", "e"]));
    expect(holderScope(u, "z")).toEqual([]);
  });

  it("SPIA DELL'OBIETTIVO: la misura contro l'obiettivo e il suo minimo, nei tre versi", () => {
    expect(spiaObiettivo(null, "HIGHER_IS_BETTER", 10, 8, null)).toBe("NON_MISURATO");
    expect(spiaObiettivo(10, "HIGHER_IS_BETTER", 10, 8, null)).toBe("NORMALE");
    expect(spiaObiettivo(9, "HIGHER_IS_BETTER", 10, 8, null)).toBe("ATTENZIONE");
    expect(spiaObiettivo(7, "HIGHER_IS_BETTER", 10, 8, null)).toBe("AVVISO");
    expect(spiaObiettivo(3, "LOWER_IS_BETTER", 3, 4, null)).toBe("NORMALE");
    expect(spiaObiettivo(3.5, "LOWER_IS_BETTER", 3, 4, null)).toBe("ATTENZIONE");
    expect(spiaObiettivo(4.5, "LOWER_IS_BETTER", 3, 4, null)).toBe("AVVISO");
    expect(spiaObiettivo(100, "TARGET_RANGE", 100, 95, 105)).toBe("NORMALE");
    expect(spiaObiettivo(110, "TARGET_RANGE", 100, 95, 105)).toBe("ATTENZIONE");
    expect(spiaObiettivo(3.2, "TARGET_RANGE", 3, null, null)).toBe("NORMALE");
    expect(spiaObiettivo(3.5, "TARGET_RANGE", 3, null, null)).toBe("ATTENZIONE");
  });
});
