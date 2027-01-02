/**
 * apps/api/test/mandatory-training.integration.test.ts — /v1/mandatory-training (piano pagine mancanti, gruppo 4).
 *
 * La formazione obbligatoria di RTL_BANK letta da `sys_user_learning_assignments`. Le prove: i conteggi per
 * stato tornano col totale e con le righe della tabella; la vista «aperte» non contiene voci completate o
 * esonerate; una scadenza passata costruita nella transazione del file (D-52, rollback alla fine) risulta
 * SCADUTA; fuori dal mandato HR il perimetro non va oltre il proprio.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { MandatoryTrainingResponse } from "@heuresys/shared";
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

describe("/v1/mandatory-training — la formazione obbligatoria", () => {
  it("rifiuta una vista sconosciuta", async () => {
    expect((await get("/v1/mandatory-training?view=x", hr)).statusCode).toBe(400);
  });

  it("i conteggi tornano con il totale e con la tabella", async () => {
    const r = await get("/v1/mandatory-training?view=all", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as MandatoryTrainingResponse;
    expect(b.items.length).toBe(b.totals.all);
    expect(Object.values(b.totals.byState).reduce((a, n) => a + n, 0)).toBe(b.totals.all);
    const db = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_user_learning_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_learning_assignment_user_id AND u.user_tenant_id = $1
        WHERE a.user_learning_assignment_tenant_id = $1 AND a.user_learning_assignment_is_mandatory`,
      [RTL_BANK],
    );
    expect(b.totals.all).toBe(Number(db.rows[0]?.n));
  });

  it("la vista delle aperte non contiene voci completate o esonerate", async () => {
    const b = (await get("/v1/mandatory-training", hr)).json() as MandatoryTrainingResponse;
    expect(b.items.every((v) => v.state !== "COMPLETATA" && v.state !== "ESONERATA")).toBe(true);
    expect(b.items.length).toBe(b.totals.all - b.totals.byState.COMPLETATA - b.totals.byState.ESONERATA);
  });

  it("una scadenza passata e non completata risulta SCADUTA", async () => {
    const p = await pool.query<{ id: string }>(
      `UPDATE sys.sys_user_learning_assignments SET user_learning_assignment_deadline = ${OGGI_A_ROMA_SQL} - 3,
              user_learning_assignment_status = 'IN_PROGRESS'
        WHERE user_learning_assignment_id = (
          SELECT user_learning_assignment_id FROM sys.sys_user_learning_assignments
           WHERE user_learning_assignment_tenant_id = $1 AND user_learning_assignment_is_mandatory
           ORDER BY user_learning_assignment_id LIMIT 1)
        RETURNING user_learning_assignment_id AS id`,
      [RTL_BANK],
    );
    const id = p.rows[0]?.id;
    if (!id) return; // database senza formazione obbligatoria: niente da costruire
    const b = (await get("/v1/mandatory-training", hr)).json() as MandatoryTrainingResponse;
    const v = b.items.find((x) => x.assignmentId === id);
    expect(v?.state).toBe("SCADUTA");
    expect(v?.daysLeft).toBe(-3);
  });

  it("fuori dal mandato HR il perimetro non va oltre il proprio", async () => {
    const r = await get("/v1/mandatory-training?view=all", tl);
    if (r.statusCode === 403) {
      expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
      return;
    }
    expect(r.statusCode).toBe(200);
    const tlB = r.json() as MandatoryTrainingResponse;
    const hrB = (await get("/v1/mandatory-training?view=all", hr)).json() as MandatoryTrainingResponse;
    expect(tlB.totals.all).toBeLessThanOrEqual(hrB.totals.all);
    if (hrB.totals.people > 1) expect(tlB.totals.people).toBeLessThan(hrB.totals.people);
  });
});
