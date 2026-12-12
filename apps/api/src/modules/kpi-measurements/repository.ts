/**
 * apps/api/src/modules/kpi-measurements/repository.ts — le letture e la scrittura dell'import mensile
 * delle misure dei KPI di business (scelta C di Enzo, 2026-12-08).
 *
 * Modulo senza rotte, di proposito: `sys_kpi_measurements` è classificata «importato» (000429, X-1:
 * «nessuna rotta API») e il mandato K vuole che nessuna rotta di scrittura tocchi una tabella
 * importata (data-steward, DIF-4). L'import entra solo dalla riga di comando (`kpi:importa`), con i
 * ruoli veri di chi la lancia.
 */
import type { Pool, PoolClient } from "pg";

export type DbConnector = Pool | PoolClient;

/** Gli indicatori per codice: quello del tenant prevale su quello globale con lo stesso codice. */
export async function findKpisByCodes(
  q: DbConnector, tenantId: string, codes: string[],
): Promise<Map<string, { kpiId: string; unit: string | null }>> {
  const res = await q.query<{ code: string; id: string; unit: string | null }>(
    `SELECT DISTINCT ON (kpi_definition_code) kpi_definition_code AS code, kpi_definition_id AS id, kpi_definition_unit AS unit
       FROM sys.sys_kpi_definitions
      WHERE kpi_definition_code = ANY($2::text[])
        AND (kpi_definition_tenant_id = $1 OR kpi_definition_tenant_id IS NULL)
      ORDER BY kpi_definition_code, (kpi_definition_tenant_id IS NULL), kpi_definition_id`, [tenantId, codes]);
  return new Map(res.rows.map((r) => [r.code, { kpiId: r.id, unit: r.unit }]));
}

/** Le posizioni attive del tenant per codice. */
export async function findPositionsByCodes(q: DbConnector, tenantId: string, codes: string[]): Promise<Map<string, string>> {
  const res = await q.query<{ code: string; id: string }>(
    `SELECT position_code AS code, position_id AS id FROM sys.sys_positions
      WHERE position_tenant_id = $1 AND position_is_active AND position_code = ANY($2::text[])`, [tenantId, codes]);
  return new Map(res.rows.map((r) => [r.code, r.id]));
}

/** Gli obiettivi di posizione che coprono il mese, per `${kpiId}|${positionId}`: il più recente se più d'uno. */
export async function findTargetsForMonth(
  q: DbConnector, tenantId: string, start: string, end: string,
): Promise<Map<string, number>> {
  const res = await q.query<{ k: string; v: string }>(
    `SELECT DISTINCT ON (kpi_target_kpi_id, kpi_target_position_id)
            kpi_target_kpi_id || '|' || kpi_target_position_id AS k, kpi_target_target_value AS v
       FROM sys.sys_kpi_targets
      WHERE kpi_target_tenant_id = $1 AND kpi_target_position_id IS NOT NULL AND kpi_target_user_id IS NULL
        AND kpi_target_period_start <= $3::date AND kpi_target_period_end >= $2::date
      ORDER BY kpi_target_kpi_id, kpi_target_position_id, kpi_target_period_start DESC`, [tenantId, start, end]);
  return new Map(res.rows.map((r) => [r.k, Number(r.v)]));
}

export async function findMeasurementValues(q: DbConnector, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const res = await q.query<{ id: string; v: string }>(
    `SELECT kpi_measurement_id AS id, kpi_measurement_value AS v FROM sys.sys_kpi_measurements
      WHERE kpi_measurement_id = ANY($1::uuid[])`, [ids]);
  return new Map(res.rows.map((r) => [r.id, Number(r.v)]));
}

export interface MeasurementWrite {
  measurementId: string; kpiId: string; positionId: string; value: number; unit: string | null;
  metadata: Record<string, unknown>;
}
/**
 * Scrive le misure del lotto: una riga per id deterministico (tenant, indicatore, posizione, mese).
 * Se la misura c'è già ne cambia il valore e conserva il precedente nei metadati del lotto.
 */
export async function upsertMeasurements(
  q: DbConnector, tenantId: string, start: string, end: string, source: string, rows: MeasurementWrite[],
  recordedAt: string | null = null,
): Promise<number> {
  if (rows.length === 0) return 0;
  const res = await q.query(
    `INSERT INTO sys.sys_kpi_measurements (
        kpi_measurement_id, kpi_measurement_tenant_id, kpi_measurement_kpi_id, kpi_measurement_position_id,
        kpi_measurement_period_start, kpi_measurement_period_end, kpi_measurement_value, kpi_measurement_unit,
        kpi_measurement_source, kpi_measurement_metadata, kpi_measurement_recorded_at)
     SELECT r.id, $1, r.kpi, r.pos, $2::date, $3::date, r.val, r.unit, $4, r.meta, COALESCE($6::timestamptz, now())
       FROM jsonb_to_recordset($5::jsonb) AS r(id uuid, kpi uuid, pos uuid, val numeric, unit text, meta jsonb)
     ON CONFLICT (kpi_measurement_id) DO UPDATE
        SET kpi_measurement_value = EXCLUDED.kpi_measurement_value,
            kpi_measurement_unit = EXCLUDED.kpi_measurement_unit,
            kpi_measurement_source = EXCLUDED.kpi_measurement_source,
            kpi_measurement_recorded_at = EXCLUDED.kpi_measurement_recorded_at,
            kpi_measurement_metadata = sys.sys_kpi_measurements.kpi_measurement_metadata || EXCLUDED.kpi_measurement_metadata
      WHERE sys.sys_kpi_measurements.kpi_measurement_tenant_id = EXCLUDED.kpi_measurement_tenant_id`,
    [tenantId, start, end, source, JSON.stringify(rows.map((r) => ({
      id: r.measurementId, kpi: r.kpiId, pos: r.positionId, val: r.value, unit: r.unit, meta: r.metadata,
    }))), recordedAt]);
  return res.rowCount ?? 0;
}
