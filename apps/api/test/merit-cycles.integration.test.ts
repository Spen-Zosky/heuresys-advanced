/**
 * apps/api/test/merit-cycles.integration.test.ts — /v1/compensation/merit-cycles (piano pagine mancanti, gruppo 4).
 *
 * I cicli di revisione salariale di RTL_BANK, cioè le raccomandazioni retributive per periodo. Le prove: i
 * conteggi di ogni ciclo tornano con le sue proposte e con la tabella; una riga mascherata non ha importo e
 * resta fuori dalle somme; fuori dal mandato HR il perimetro non va oltre il proprio.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { MeritCyclesResponse } from "@heuresys/shared";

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

describe("/v1/compensation/merit-cycles — i cicli di revisione salariale", () => {
  it("i conteggi di ogni ciclo tornano con le sue proposte e con la tabella", async () => {
    const r = await get("/v1/compensation/merit-cycles", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as MeritCyclesResponse;
    for (const c of b.cycles) {
      const sue = b.proposals.filter((p) => p.periodStart === c.periodStart && p.periodEnd === c.periodEnd);
      expect(sue.length).toBe(c.proposals);
      expect(new Set(sue.map((p) => p.userId)).size).toBe(c.people);
      expect(c.approved + c.rejected + c.pending).toBe(c.proposals);
      const visibili = sue.filter((p) => !p.masked && p.amountEur !== null);
      const somma = visibili.reduce((n, p) => n + (p.amountEur ?? 0), 0);
      if (visibili.length > 0) expect(c.proposedAmountEur).toBeCloseTo(somma, 2);
      expect(sue.filter((p) => p.masked).length).toBe(c.maskedRows);
    }
    const db = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_compensation_recommendations c
         JOIN sys.sys_users u ON u.user_id = c.compensation_recommendation_user_id AND u.user_tenant_id = $1
        WHERE c.compensation_recommendation_tenant_id = $1`,
      [RTL_BANK],
    );
    expect(b.proposals.length).toBe(Number(db.rows[0]?.n));
  });

  it("una proposta mascherata non ha importo", async () => {
    const b = (await get("/v1/compensation/merit-cycles", hr)).json() as MeritCyclesResponse;
    for (const p of b.proposals.filter((x) => x.masked)) expect(p.amountEur).toBeNull();
  });

  it("fuori dal mandato HR il perimetro non va oltre il proprio", async () => {
    const r = await get("/v1/compensation/merit-cycles", tl);
    if (r.statusCode === 403) {
      expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
      return;
    }
    expect(r.statusCode).toBe(200);
    const tlB = r.json() as MeritCyclesResponse;
    const hrB = (await get("/v1/compensation/merit-cycles", hr)).json() as MeritCyclesResponse;
    expect(tlB.proposals.length).toBeLessThanOrEqual(hrB.proposals.length);
  });
});
