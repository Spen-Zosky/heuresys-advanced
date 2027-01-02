/**
 * apps/api/test/benefits.integration.test.ts — /v1/compensation/benefits (piano pagine mancanti, gruppo 4c).
 *
 * Welfare e benefit di RTL_BANK (migrazione 000554). Le prove: i conteggi di ogni piano tornano con le sue
 * adesioni e con la tabella; un'adesione mascherata o non attiva non ha costo e resta fuori dalle somme; ogni
 * segnalazione è vera sul database; fuori dal mandato HR il perimetro non va oltre il proprio.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { BenefitsResponse } from "@heuresys/shared";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";

const RTL_BANK = "86ba7a65-217f-48ba-8ce5-5c09b40a66b0";
const HRMS_MANAGER_EMAIL = "maria.colombo@rtl-bank.org";
const TEAM_LEADER_EMAIL = "marco.rinaldi@rtl-bank.org";

let suite: TestApp;
let hr = "";
let tl = "";

async function cookie(email: string): Promise<string> {
  const r = await loginRaw(suite.app, email, TEST_PERSONA_PASSWORD);
  return r.cookies.map((x) => `${x.name}=${x.value}`).join("; ");
}
const get = (url: string, c: string) => suite.app.inject({ method: "GET", url, headers: { cookie: c } });

beforeAll(async () => {
  suite = await buildTestApp();
  hr = await cookie(HRMS_MANAGER_EMAIL);
  tl = await cookie(TEAM_LEADER_EMAIL);
});

afterAll(async () => {
  await suite?.app.close();
  await closePool();
});

describe("/v1/compensation/benefits — welfare e benefit", () => {
  it("senza sessione è 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/compensation/benefits" });
    expect(r.statusCode).toBe(401);
  });

  it("il catalogo e le adesioni sono quelli della tabella, e i conteggi di ogni piano tornano", async () => {
    const r = await get("/v1/compensation/benefits", hr);
    expect(r.statusCode, r.body).toBe(200);
    const b = r.json() as BenefitsResponse;
    const db = await pool.query<{ piani: string; adesioni: string }>(
      `SELECT (SELECT count(*) FROM sys.sys_benefit_plans WHERE benefit_plan_tenant_id = $1)::text AS piani,
              (SELECT count(*) FROM sys.sys_user_benefit_enrollments e
                 JOIN sys.sys_users u ON u.user_id = e.user_benefit_enrollment_user_id AND u.user_tenant_id = $1
                WHERE e.user_benefit_enrollment_tenant_id = $1)::text AS adesioni`,
      [RTL_BANK],
    );
    expect(b.plans.length).toBe(Number(db.rows[0]?.piani));
    expect(b.enrollments.length).toBe(Number(db.rows[0]?.adesioni));
    expect(b.totals.plans).toBe(b.plans.length);
    expect(b.totals.signals).toBe(b.signals.length);
    for (const p of b.plans) {
      const attive = b.enrollments.filter((e) => e.planId === p.planId && e.status === "ATTIVA");
      expect(attive.length).toBe(p.activeEnrollments);
      expect(attive.filter((e) => e.masked).length).toBe(p.maskedRows);
      const visibili = attive.filter((e) => !e.masked && e.employerCostEur !== null);
      if (visibili.length > 0) {
        expect(p.employerCostEur).toBeCloseTo(visibili.reduce((n, e) => n + (e.employerCostEur ?? 0), 0), 1);
      }
    }
    expect(b.totals.activeEnrollments).toBe(b.enrollments.filter((e) => e.status === "ATTIVA").length);
    expect(b.totals.enrolledPeople).toBe(new Set(b.enrollments.filter((e) => e.status === "ATTIVA").map((e) => e.userId)).size);
  });

  it("un'adesione mascherata o non attiva non ha costo", async () => {
    const b = (await get("/v1/compensation/benefits", hr)).json() as BenefitsResponse;
    for (const e of b.enrollments.filter((x) => x.masked || x.status !== "ATTIVA")) expect(e.employerCostEur).toBeNull();
  });

  it("ogni segnalazione è vera sul database", async () => {
    const b = (await get("/v1/compensation/benefits", hr)).json() as BenefitsResponse;
    for (const s of b.signals.slice(0, 20)) {
      const attive = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM sys.sys_user_benefit_enrollments
          WHERE user_benefit_enrollment_user_id = $1 AND user_benefit_enrollment_plan_id = $2
            AND user_benefit_enrollment_status = 'ATTIVA'`,
        [s.userId, s.planId],
      );
      const contratti = await pool.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM sys.sys_user_contracts
          WHERE user_contract_user_id = $1 AND user_contract_status = 'ACTIVE'
            AND (user_contract_start_date IS NULL OR user_contract_start_date <= ${OGGI_A_ROMA_SQL})
            AND (user_contract_end_date IS NULL OR user_contract_end_date >= ${OGGI_A_ROMA_SQL})`,
        [s.userId],
      );
      if (s.kind === "SENZA_PIANO_SPETTANTE") {
        expect(Number(attive.rows[0]?.n)).toBe(0);
        expect(Number(contratti.rows[0]?.n)).toBeGreaterThan(0);
      } else {
        expect(Number(attive.rows[0]?.n)).toBeGreaterThan(0);
        expect(Number(contratti.rows[0]?.n)).toBe(0);
      }
    }
  });

  it("fuori dal mandato HR il perimetro non va oltre il proprio", async () => {
    const r = await get("/v1/compensation/benefits", tl);
    if (r.statusCode === 403) {
      expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
      return;
    }
    expect(r.statusCode).toBe(200);
    const tlB = r.json() as BenefitsResponse;
    const hrB = (await get("/v1/compensation/benefits", hr)).json() as BenefitsResponse;
    const diHr = new Set(hrB.enrollments.map((e) => e.userId));
    for (const e of tlB.enrollments) expect(diHr.has(e.userId)).toBe(true);
    // il capo di una squadra non vede l'intero tenant: le sue persone sotto contratto sono meno di quelle di HR
    if (hrB.totals.peopleUnderContract > 1) expect(tlB.totals.peopleUnderContract).toBeLessThan(hrB.totals.peopleUnderContract);
    const persone = new Set(tlB.enrollments.map((e) => e.userId));
    if (diHr.size > 1) expect(persone.size).toBeLessThan(diHr.size);
  });
});
