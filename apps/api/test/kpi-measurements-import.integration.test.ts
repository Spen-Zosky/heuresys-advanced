/**
 * apps/api/test/kpi-measurements-import.integration.test.ts
 * POST /v1/kpi-definitions/measurements/import — import mensile delle misure dei KPI
 * di business (scelta C di Enzo, 2026-12-08): anteprima che non scrive, scrittura
 * idempotente, confine del tenant, mandato di piattaforma con il tenant esplicito.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";

const PREFIX = `IT_KPIIMP_${randomUUID().slice(0, 8).toUpperCase()}`;
const URL = "/v1/kpi-definitions/measurements/import";

interface S { cookies: Map<string, string>; csrfToken: string }
function ch(c: Map<string, string>) { return [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; "); }
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
}
interface Res { statusCode: number; json: () => unknown }
async function post(t: TestApp, s: S, payload: unknown): Promise<Res> {
  return t.app.inject({
    method: "POST", url: URL, payload: payload as Record<string, unknown>,
    headers: { cookie: ch(s.cookies), "x-csrf-token": s.csrfToken, "content-type": "application/json" },
  });
}

let suite: TestApp;
let tenantS: S;
let platformS: S;
let tenantId = "";
let kpiId = "";
let positionCode = "";
let positionId = "";
const PERIOD = "2026-01";

async function measuresOfKpi(): Promise<{ v: string; src: string; lotto: string | null }[]> {
  const r = await pool.query<{ v: string; src: string; lotto: string | null }>(
    `SELECT kpi_measurement_value::text AS v, kpi_measurement_source AS src, kpi_measurement_metadata->>'lotto' AS lotto
       FROM sys.sys_kpi_measurements WHERE kpi_measurement_kpi_id = $1`, [kpiId]);
  return r.rows;
}

describe("POST /v1/kpi-definitions/measurements/import", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    tenantS = await login(suite, "governo@collaudo.invalid");
    platformS = await login(suite, "platform-test-admin@collaudo.invalid");
    const u = await pool.query<{ t: string }>(
      `SELECT user_tenant_id AS t FROM sys.sys_users WHERE lower(user_email) = 'governo@collaudo.invalid' AND user_tenant_id IS NOT NULL LIMIT 1`);
    tenantId = u.rows[0]!.t;
    const p = await pool.query<{ id: string; code: string }>(
      `SELECT position_id AS id, position_code AS code FROM sys.sys_positions
        WHERE position_tenant_id = $1 AND position_is_active ORDER BY position_code LIMIT 1`, [tenantId]);
    if (!p.rows[0]) throw new Error("il tenant di governo@collaudo.invalid non ha posizioni attive: la prova non ha dati veri");
    positionId = p.rows[0].id; positionCode = p.rows[0].code;
    const k = await pool.query<{ id: string }>(
      `INSERT INTO sys.sys_kpi_definitions (kpi_definition_tenant_id, kpi_definition_code, kpi_definition_name, kpi_definition_unit, kpi_definition_polarity)
       VALUES ($1, $2, 'Indicatore di prova dell''import', '%', 'LOWER_IS_BETTER') RETURNING kpi_definition_id AS id`, [tenantId, PREFIX]);
    kpiId = k.rows[0]!.id;
    await pool.query(
      `INSERT INTO sys.sys_kpi_targets (kpi_target_tenant_id, kpi_target_kpi_id, kpi_target_position_id, kpi_target_period_start, kpi_target_period_end, kpi_target_target_value, kpi_target_unit)
       VALUES ($1, $2, $3, '2026-01-01', '2026-12-31', 3, '%')`, [tenantId, kpiId, positionId]);
  });

  afterAll(async () => {
    // Le misure e l'obiettivo se ne vanno con l'indicatore (ON DELETE CASCADE).
    if (kpiId) await pool.query(`DELETE FROM sys.sys_kpi_definitions WHERE kpi_definition_id = $1`, [kpiId]);
    await suite.app.close();
    await closePool();
  });

  it("l'anteprima classifica le righe e non scrive niente", async () => {
    const r = await post(suite, tenantS, { period: PERIOD, origin: "prova", rows: [
      { kpiCode: PREFIX, positionCode, value: 3.4 },
      { kpiCode: `${PREFIX}_NO`, positionCode, value: 1 },
    ] });
    expect(r.statusCode).toBe(200);
    const b = r.json() as { applied: boolean; counts: Record<string, number>; rows: { outcome: string; reason: string | null; target: number | null }[] };
    expect(b.applied).toBe(false);
    expect(b.counts).toEqual({ nuove: 1, aggiornate: 0, uguali: 0, scartate: 1 });
    expect(b.rows[0]).toMatchObject({ outcome: "NUOVA", reason: null, target: 3 });
    expect(b.rows[1]).toMatchObject({ outcome: "SCARTATA", reason: "KPI_SCONOSCIUTO" });
    expect(await measuresOfKpi()).toHaveLength(0);
  });

  it("con apply scrive una misura sola, e ripetere il lotto non la duplica", async () => {
    const payload = { period: PERIOD, origin: "prova", apply: true, rows: [{ kpiCode: PREFIX, positionCode, value: 3.4 }] };
    const first = await post(suite, tenantS, payload);
    expect(first.statusCode).toBe(200);
    const fb = first.json() as { applied: boolean; batchId: string };
    expect(fb.applied).toBe(true);
    const rows = await measuresOfKpi();
    expect(rows).toEqual([{ v: "3.4000", src: "IMPORT_MENSILE", lotto: fb.batchId }]);
    const again = await post(suite, tenantS, payload);
    expect((again.json() as { counts: Record<string, number> }).counts).toEqual({ nuove: 0, aggiornate: 0, uguali: 1, scartate: 0 });
    expect(await measuresOfKpi()).toHaveLength(1);
  });

  it("un valore nuovo per lo stesso mese aggiorna la misura e conserva il precedente", async () => {
    const r = await post(suite, tenantS, { period: PERIOD, origin: "prova", apply: true, rows: [{ kpiCode: PREFIX, positionCode, value: 2.9 }] });
    const b = r.json() as { rows: { outcome: string; previousValue: number | null }[] };
    expect(b.rows[0]).toMatchObject({ outcome: "AGGIORNATA", previousValue: 3.4 });
    const m = await pool.query<{ v: string; prev: string }>(
      `SELECT kpi_measurement_value::text AS v, kpi_measurement_metadata->>'valore_precedente' AS prev
         FROM sys.sys_kpi_measurements WHERE kpi_measurement_kpi_id = $1`, [kpiId]);
    expect(m.rows).toEqual([{ v: "2.9000", prev: "3.4" }]);
  });

  it("recordedAt: la registrazione di un mese passato segue il fatto, mai prima della fine del mese né nel futuro", async () => {
    const riga = [{ kpiCode: PREFIX, positionCode, value: 1.5 }];
    const futuro = await post(suite, tenantS, { period: "2026-02", origin: "prova", apply: true, recordedAt: new Date(Date.now() + 86_400_000).toISOString(), rows: riga });
    expect(futuro.statusCode).toBe(400);
    const prima = await post(suite, tenantS, { period: "2026-02", origin: "prova", apply: true, recordedAt: "2026-02-10T10:00:00+01:00", rows: riga });
    expect(prima.statusCode).toBe(400);
    const ok = await post(suite, tenantS, { period: "2026-02", origin: "prova", apply: true, recordedAt: "2026-03-04T10:15:00+01:00", rows: riga });
    expect(ok.statusCode).toBe(200);
    const m = await pool.query<{ t: string }>(
      `SELECT to_char(kpi_measurement_recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI') AS t
         FROM sys.sys_kpi_measurements WHERE kpi_measurement_kpi_id = $1 AND kpi_measurement_period_start = '2026-02-01'`, [kpiId]);
    expect(m.rows).toEqual([{ t: "2026-03-04T09:15" }]);
  });

  it("un tenant che non è il proprio: 403 PERMISSION_DENIED", async () => {
    const other = await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_id <> $1 LIMIT 1`, [tenantId]);
    const r = await post(suite, tenantS, { period: PERIOD, origin: "prova", tenantId: other.rows[0]!.id, rows: [{ kpiCode: PREFIX, positionCode, value: 1 }] });
    expect(r.statusCode).toBe(403);
    expect((r.json() as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
  });

  it("il mandato di piattaforma deve dire il tenant", async () => {
    const senza = await post(suite, platformS, { period: PERIOD, origin: "prova", rows: [{ kpiCode: PREFIX, positionCode, value: 1 }] });
    expect(senza.statusCode).toBe(400);
    const con = await post(suite, platformS, { period: PERIOD, origin: "prova", tenantId, rows: [{ kpiCode: PREFIX, positionCode, value: 2.9 }] });
    expect(con.statusCode).toBe(200);
    expect((con.json() as { rows: { outcome: string }[] }).rows[0]!.outcome).toBe("UGUALE");
  });

  it("senza CSRF la scrittura è rifiutata", async () => {
    const r = await suite.app.inject({ method: "POST", url: URL, headers: { cookie: ch(tenantS.cookies), "content-type": "application/json" },
      payload: { period: PERIOD, origin: "prova", apply: true, rows: [{ kpiCode: PREFIX, positionCode, value: 9 }] } });
    expect(r.statusCode).toBe(403);
    const m = await measuresOfKpi();
    expect(m.map((x) => x.v).sort()).toEqual(["1.5000", "2.9000"]); // gennaio e febbraio, nessun 9
  });
});
