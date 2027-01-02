/**
 * apps/api/test/kpi-measurements-import.integration.test.ts
 * L'import mensile delle misure dei KPI di business (scelta C di Enzo, 2026-12-08), dallo stesso
 * servizio e con la stessa persona che usa la riga di comando `kpi:importa`: anteprima che non
 * scrive, scrittura idempotente, confine del tenant, mandato di piattaforma con il tenant esplicito.
 * Nessuna rotta HTTP: le misure sono una tabella «importato» (000429) e il mandato K vuole che
 * nessuna rotta di scrittura la tocchi (data-steward, DIF-4); la prova lo controlla.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { KpiMeasurementImportBody } from "@heuresys/shared";
import { KpiMeasurementImportBodySchema } from "@heuresys/shared";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { pool, closePool } from "../src/db/client.js";
import { ForbiddenError, ValidationError } from "../src/errors/index.js";
import { kpiMeasurementsService } from "../src/modules/kpi-measurements/service.js";
import { attoreDaEmail } from "../src/modules/kpi-measurements/import-cli.js";

const PREFIX = `IT_KPIIMP_${randomUUID().slice(0, 8).toUpperCase()}`;
type Attore = Awaited<ReturnType<typeof attoreDaEmail>>;
const importa = (a: Attore, body: Record<string, unknown>) =>
  kpiMeasurementsService.importMeasurements(a, KpiMeasurementImportBodySchema.parse(body) as KpiMeasurementImportBody);

let suite: TestApp;
let tenantA: Attore;
let platformA: Attore;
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

describe("import mensile delle misure dei KPI (kpi:importa)", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    // 000563: kpi:update è del mandato HR, non dell'amministratore del tenant (ADR-0067).
    tenantA = await attoreDaEmail("responsabile-hr@collaudo.invalid");
    platformA = await attoreDaEmail("platform-test-admin@collaudo.invalid");
    const u = await pool.query<{ t: string }>(
      `SELECT user_tenant_id AS t FROM sys.sys_users WHERE lower(user_email) = 'responsabile-hr@collaudo.invalid' AND user_tenant_id IS NOT NULL LIMIT 1`);
    tenantId = u.rows[0]!.t;
    const p = await pool.query<{ id: string; code: string }>(
      `SELECT position_id AS id, position_code AS code FROM sys.sys_positions
        WHERE position_tenant_id = $1 AND position_is_active ORDER BY position_code LIMIT 1`, [tenantId]);
    if (!p.rows[0]) throw new Error("il tenant di responsabile-hr@collaudo.invalid non ha posizioni attive: la prova non ha dati veri");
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

  it("000563: l'amministratore del tenant non importa più (il permesso ritirato non vale)", async () => {
    await expect(attoreDaEmail("governo@collaudo.invalid")).rejects.toThrow(/non ha il permesso kpi:update/);
  });

  it("l'anteprima classifica le righe e non scrive niente", async () => {
    const b = await importa(tenantA, { period: PERIOD, origin: "prova", rows: [
      { kpiCode: PREFIX, positionCode, value: 3.4 },
      { kpiCode: `${PREFIX}_NO`, positionCode, value: 1 },
    ] });
    expect(b.applied).toBe(false);
    expect(b.counts).toEqual({ nuove: 1, aggiornate: 0, uguali: 0, scartate: 1 });
    expect(b.rows[0]).toMatchObject({ outcome: "NUOVA", reason: null, target: 3 });
    expect(b.rows[1]).toMatchObject({ outcome: "SCARTATA", reason: "KPI_SCONOSCIUTO" });
    expect(await measuresOfKpi()).toHaveLength(0);
  });

  it("con apply scrive una misura sola, e ripetere il lotto non la duplica", async () => {
    const payload = { period: PERIOD, origin: "prova", apply: true, rows: [{ kpiCode: PREFIX, positionCode, value: 3.4 }] };
    const fb = await importa(tenantA, payload);
    expect(fb.applied).toBe(true);
    const rows = await measuresOfKpi();
    expect(rows).toEqual([{ v: "3.4000", src: "IMPORT_MENSILE", lotto: fb.batchId }]);
    const again = await importa(tenantA, payload);
    expect(again.counts).toEqual({ nuove: 0, aggiornate: 0, uguali: 1, scartate: 0 });
    expect(await measuresOfKpi()).toHaveLength(1);
  });

  it("un valore nuovo per lo stesso mese aggiorna la misura e conserva il precedente", async () => {
    const b = await importa(tenantA, { period: PERIOD, origin: "prova", apply: true, rows: [{ kpiCode: PREFIX, positionCode, value: 2.9 }] });
    expect(b.rows[0]).toMatchObject({ outcome: "AGGIORNATA", previousValue: 3.4 });
    const m = await pool.query<{ v: string; prev: string }>(
      `SELECT kpi_measurement_value::text AS v, kpi_measurement_metadata->>'valore_precedente' AS prev
         FROM sys.sys_kpi_measurements WHERE kpi_measurement_kpi_id = $1`, [kpiId]);
    expect(m.rows).toEqual([{ v: "2.9000", prev: "3.4" }]);
  });

  it("recordedAt: la registrazione di un mese passato segue il fatto, mai prima della fine del mese né nel futuro", async () => {
    const riga = [{ kpiCode: PREFIX, positionCode, value: 1.5 }];
    await expect(importa(tenantA, { period: "2026-02", origin: "prova", apply: true, recordedAt: new Date(Date.now() + 86_400_000).toISOString(), rows: riga }))
      .rejects.toBeInstanceOf(ValidationError);
    await expect(importa(tenantA, { period: "2026-02", origin: "prova", apply: true, recordedAt: "2026-02-10T10:00:00+01:00", rows: riga }))
      .rejects.toBeInstanceOf(ValidationError);
    const ok = await importa(tenantA, { period: "2026-02", origin: "prova", apply: true, recordedAt: "2026-03-04T10:15:00+01:00", rows: riga });
    expect(ok.applied).toBe(true);
    const m = await pool.query<{ t: string }>(
      `SELECT to_char(kpi_measurement_recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI') AS t
         FROM sys.sys_kpi_measurements WHERE kpi_measurement_kpi_id = $1 AND kpi_measurement_period_start = '2026-02-01'`, [kpiId]);
    expect(m.rows).toEqual([{ t: "2026-03-04T09:15" }]);
  });

  it("un tenant che non è il proprio: PERMISSION_DENIED", async () => {
    const other = await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_id <> $1 LIMIT 1`, [tenantId]);
    const errore = await importa(tenantA, { period: PERIOD, origin: "prova", tenantId: other.rows[0]!.id, rows: [{ kpiCode: PREFIX, positionCode, value: 1 }] })
      .then(() => null, (e: unknown) => e);
    expect(errore).toBeInstanceOf(ForbiddenError);
    expect((errore as ForbiddenError).code).toBe("PERMISSION_DENIED");
  });

  it("il mandato di piattaforma deve dire il tenant", async () => {
    await expect(importa(platformA, { period: PERIOD, origin: "prova", rows: [{ kpiCode: PREFIX, positionCode, value: 1 }] }))
      .rejects.toBeInstanceOf(ValidationError);
    const con = await importa(platformA, { period: PERIOD, origin: "prova", tenantId, rows: [{ kpiCode: PREFIX, positionCode, value: 2.9 }] });
    expect(con.rows[0]!.outcome).toBe("UGUALE");
  });

  it("nessuna rotta HTTP scrive le misure: la porta è solo la riga di comando", async () => {
    const r = await suite.app.inject({ method: "POST", url: "/v1/kpi-definitions/measurements/import", headers: { "content-type": "application/json" },
      payload: { period: PERIOD, origin: "prova", apply: true, rows: [{ kpiCode: PREFIX, positionCode, value: 9 }] } });
    expect(r.statusCode).not.toBe(200);
    const m = await measuresOfKpi();
    expect(m.map((x) => x.v).sort()).toEqual(["1.5000", "2.9000"]); // gennaio e febbraio, nessun 9
  });
});
