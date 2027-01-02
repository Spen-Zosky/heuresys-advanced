/**
 * apps/api/test/shifts.integration.test.ts — /v1/shifts (piano pagine mancanti, gruppo 4).
 *
 * Turni e orari ricavati dalle presenze di RTL_BANK. Le prove: la finestra ammessa; i turni sono coppie
 * entrata-uscita alla mezz'ora, con giorni coerenti con la tabella; l'orario abituale di una persona è uno dei
 * turni; fuori dal mandato HR il perimetro non va oltre il proprio.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { closePool, pool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import type { ShiftsResponse } from "@heuresys/shared";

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

describe("/v1/shifts — turni e orari", () => {
  it("rifiuta una finestra fuori dall'elenco", async () => {
    expect((await get("/v1/shifts?months=2", hr)).statusCode).toBe(400);
  });

  it("i turni sono alla mezz'ora e i loro giorni tornano con la tabella delle presenze", async () => {
    const r = await get("/v1/shifts?months=12", hr);
    expect(r.statusCode).toBe(200);
    const b = r.json() as ShiftsResponse;
    expect(b.months).toBe(12);
    for (const p of b.patterns) {
      expect(p.start).toMatch(/^\d{2}:(00|30)$/);
      expect(p.end).toMatch(/^\d{2}:(00|30)$/);
      expect(p.people).toBeLessThanOrEqual(p.days);
    }
    const db = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sys.sys_attendance
        WHERE attendance_tenant_id = $1 AND attendance_date BETWEEN $2::date AND $3::date
          AND attendance_clock_in IS NOT NULL AND attendance_clock_out IS NOT NULL`,
      [RTL_BANK, b.from, b.to],
    );
    expect(b.patterns.reduce((n, p) => n + p.days, 0)).toBe(Number(db.rows[0]?.n));
  });

  it("l'orario abituale di una persona è uno dei turni", async () => {
    const b = (await get("/v1/shifts?months=3", hr)).json() as ShiftsResponse;
    const turni = new Set(b.patterns.map((p) => `${p.start}-${p.end}`));
    for (const o of b.people) {
      if (o.usualStart === null) continue;
      expect(turni.has(`${o.usualStart}-${o.usualEnd}`), `${o.userId}`).toBe(true);
    }
  });

  it("fuori dal mandato HR il perimetro non va oltre il proprio", async () => {
    const r = await get("/v1/shifts?months=3", tl);
    if (r.statusCode === 403) {
      expect((r.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");
      return;
    }
    expect(r.statusCode).toBe(200);
    const tlB = r.json() as ShiftsResponse;
    const hrB = (await get("/v1/shifts?months=3", hr)).json() as ShiftsResponse;
    expect(tlB.people.length).toBeLessThanOrEqual(hrB.people.length);
    if (hrB.people.length > 1) expect(tlB.people.length).toBeLessThan(hrB.people.length);
  });
});
