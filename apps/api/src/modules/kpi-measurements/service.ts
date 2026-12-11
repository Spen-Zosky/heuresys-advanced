/**
 * apps/api/src/modules/kpi-measurements/service.ts — l'import mensile delle misure dei KPI di business.
 * Senza rotte HTTP (vedi repository.ts): lo chiama la riga di comando `kpi:importa`.
 */
import { randomUUID } from "node:crypto";
import { pool, withTransaction } from "../../db/client.js";
import { perimetroClienti, type ActorContext } from "../../lib/actor.js";
import { ForbiddenError, ValidationError } from "../../errors/index.js";
import type { KpiMeasurementImportBody, KpiMeasurementImportResponse } from "@heuresys/shared";
import { classify, counts, monthBounds, measurementId, KPI_IMPORT_SOURCE, type ImportContext } from "./import.js";
import type { DbConnector } from "./repository.js";
import * as repo from "./repository.js";

/** Il mese corrente a Roma, AAAA-MM. */
function currentRomePeriod(now = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}`;
}

async function importContext(q: DbConnector, tenantId: string, body: KpiMeasurementImportBody): Promise<ImportContext> {
  const { start, end } = monthBounds(body.period);
  // In sequenza, non con Promise.all: dentro la transazione `q` è un solo client, e pg non accetta
  // query in parallelo sullo stesso client (DeprecationWarning misurato sulla prova su copia dell'8/12).
  const kpis = await repo.findKpisByCodes(q, tenantId, [...new Set(body.rows.map((r) => r.kpiCode))]);
  const positions = await repo.findPositionsByCodes(q, tenantId, [...new Set(body.rows.map((r) => r.positionCode))]);
  const targets = await repo.findTargetsForMonth(q, tenantId, start, end);
  const ids: string[] = [];
  for (const r of body.rows) {
    const k = kpis.get(r.kpiCode); const p = positions.get(r.positionCode);
    if (k && p) ids.push(measurementId(tenantId, k.kpiId, p, body.period));
  }
  const existing = await repo.findMeasurementValues(q, ids);
  return { tenantId, currentPeriod: currentRomePeriod(), kpis, positions, targets, existing };
}

export const kpiMeasurementsService = {
  /**
   * Import mensile delle misure dei KPI di business. Senza `apply` è l'anteprima e non scrive;
   * con `apply` rilegge tutto dentro la stessa transazione in cui scrive, così l'esito
   * restituito è quello vero al momento della scrittura.
   */
  async importMeasurements(actor: ActorContext, body: KpiMeasurementImportBody): Promise<KpiMeasurementImportResponse> {
    let tenantId: string;
    // il mandato di piattaforma (nessun perimetro di clienti) nomina il tenant; gli altri scrivono nel proprio
    if (perimetroClienti(actor) === undefined) {
      if (!body.tenantId) throw new ValidationError({ tenantId: "required for the platform mandate" }, "tenantId is required");
      tenantId = body.tenantId;
    } else {
      if (!actor.tenantId) throw new ForbiddenError("Measurements can be imported only into your own tenant", "PERMISSION_DENIED");
      if (body.tenantId && body.tenantId !== actor.tenantId) throw new ForbiddenError("Measurements can be imported only into your own tenant", "PERMISSION_DENIED");
      tenantId = actor.tenantId;
    }
    const batchId = randomUUID();
    const { start, end } = monthBounds(body.period);
    if (body.recordedAt !== undefined) {
      const quando = Date.parse(body.recordedAt);
      if (quando < Date.parse(`${end}T00:00:00Z`) - 2 * 3600_000 || quando > Date.now() + 60_000) {
        throw new ValidationError({ recordedAt: "not before the last day of the period and not in the future" },
          "recordedAt must fall between the end of the period and now");
      }
    }
    const run = async (q: DbConnector) => {
      const ctx = await importContext(q, tenantId, body);
      const { outcomes, writes } = classify(body, ctx);
      if (body.apply && writes.length > 0) {
        await repo.upsertMeasurements(q, tenantId, start, end, KPI_IMPORT_SOURCE, writes.map((w) => ({
          measurementId: w.measurementId, kpiId: w.kpiId, positionId: w.positionId, value: w.value, unit: w.unit,
          metadata: {
            lotto: batchId, origine: body.origin, importato_da: actor.userId, riga: w.row,
            ...(w.note ? { nota: w.note } : {}),
            ...(w.previousValue !== null ? { valore_precedente: w.previousValue } : {}),
          },
        })), body.recordedAt ?? null);
      }
      return { period: body.period, applied: body.apply && writes.length > 0, batchId, counts: counts(outcomes), rows: outcomes };
    };
    return body.apply ? withTransaction((client) => run(client)) : run(pool);
  },
};
