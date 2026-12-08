/**
 * apps/api/src/modules/kpi-definitions/service.ts
 * Mirrors skills service: global vs tenant visibility, PLATFORM_ADMIN
 * editable on globals only, code uniqueness per scope.
 */

import { pool, withTransaction } from "../../db/client.js";
import { deleteInboxNotificationsForResource } from "../../lib/notifications/cleanup.js";
import { isPlatform, perimetroClienti, type ActorContext } from "../../lib/actor.js";
import { masksUnderPlatformMandate, maskFields } from "../../lib/scope/mask.js";
import { localize, localizeOne } from "../../lib/i18n/localize.js";
import type { Locale } from "../../middleware/locale.js";

export type { ActorContext };

// i18n overlay: swap name/description to the requested locale (fallback = IT in-row).
const KPI_DEF_I18N = {
  name: (k: KpiDefinition, t: string) => { k.name = t; },
  description: (k: KpiDefinition, t: string) => { k.description = t; },
};
import { NotFoundError, ConflictError, ForbiddenError, ValidationError } from "../../errors/index.js";
import type {
  KpiDefinition,
  KpiDefinitionListQuery,
  CreateKpiDefinitionBody,
  UpdateKpiDefinitionBody,
  KpiMeasurementListQuery,
  KpiMeasurementImportBody,
  KpiMeasurementImportResponse,
} from "@heuresys/shared";
import { randomUUID } from "node:crypto";
import { classify, counts, monthBounds, measurementId, KPI_IMPORT_SOURCE, type ImportContext } from "./import.js";
import type { DbConnector } from "./repository.js";
import * as repo from "./repository.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";

function visible(actor: ActorContext, k: KpiDefinition): boolean {
  if (k.isGlobal) return true;
  if (isPlatform(actor)) return true;
  return actor.tenantId !== null && k.tenantId === actor.tenantId;
}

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

export const kpiDefinitionsService = {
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

  async list(actor: ActorContext, query: KpiDefinitionListQuery, locale: Locale = "it") {
    const tenantId = isPlatform(actor) ? undefined : actor.tenantId ?? undefined;
    const res = await repo.listKpiDefinitions(pool, { tenantId, query });
    await localize(pool, locale, "sys_kpi_definitions", res.items, (k) => k.kpiDefinitionId, KPI_DEF_I18N);
    return res;
  },

  async getById(actor: ActorContext, id: string, locale: Locale = "it"): Promise<KpiDefinition> {
    const target = await repo.findKpiById(pool, id);
    if (!target) throw new NotFoundError("KpiDefinition");
    if (!visible(actor, target)) throw new NotFoundError("KpiDefinition");
    await localizeOne(pool, locale, "sys_kpi_definitions", target, (k) => k.kpiDefinitionId, KPI_DEF_I18N);
    return target;
  },

  async create(actor: ActorContext, body: CreateKpiDefinitionBody): Promise<KpiDefinition> {
    let tenantId: string | null;
    let isGlobal = body.isGlobal;
    if (isPlatform(actor)) {
      if (isGlobal) {
        tenantId = null;
      } else {
        tenantId = body.tenantId ?? actor.tenantId ?? null;
        if (!tenantId) {
          throw new ForbiddenError(
            "PLATFORM_ADMIN must supply body.tenantId for non-global definitions",
            "TENANT_ID_REQUIRED",
          );
        }
      }
    } else {
      if (!actor.tenantId) throw new ForbiddenError("Tenant context required");
      tenantId = actor.tenantId;
      isGlobal = false;
    }
    const dup = await repo.findKpiByCodeInScope(pool, tenantId, body.code);
    if (dup) {
      throw new ConflictError(
        `KPI definition code '${body.code}' already exists in this scope`,
        "KPI_CODE_CONFLICT",
      );
    }
    return repo.insertKpi(pool, tenantId, { ...body, isGlobal }, actor.userId);
  },

  async update(actor: ActorContext, id: string, patch: UpdateKpiDefinitionBody): Promise<KpiDefinition> {
    const target = await repo.findKpiById(pool, id);
    if (!target) throw new NotFoundError("KpiDefinition");
    if (target.isGlobal && !isPlatform(actor)) {
      throw new ForbiddenError(
        "Only PLATFORM_ADMIN may edit global KPI definitions",
        "GLOBAL_KPI_EDIT_FORBIDDEN",
      );
    }
    if (!target.isGlobal && !isPlatform(actor)) {
      if (!actor.tenantId || target.tenantId !== actor.tenantId) {
        throw new NotFoundError("KpiDefinition");
      }
    }
    const updated = await repo.updateKpiPartial(pool, id, patch, actor.userId);
    if (!updated) throw new NotFoundError("KpiDefinition");
    return updated;
  },

  async delete(actor: ActorContext, id: string): Promise<void> {
    const target = await repo.findKpiById(pool, id);
    if (!target) throw new NotFoundError("KpiDefinition");
    if (target.isGlobal && !isPlatform(actor)) {
      throw new ForbiddenError(
        "Only PLATFORM_ADMIN may delete global KPI definitions",
        "GLOBAL_KPI_DELETE_FORBIDDEN",
      );
    }
    if (!target.isGlobal && !isPlatform(actor)) {
      if (!actor.tenantId || target.tenantId !== actor.tenantId) {
        throw new NotFoundError("KpiDefinition");
      }
    }
    // D-54: hard delete → purge the polymorphic inbox notifications pointing at this
    // KPI IN the same transaction (no FK exists; see lib/notifications/cleanup.ts).
    const ok = await withTransaction(async (client) => {
      await deleteInboxNotificationsForResource(client, "KPI", id);
      return repo.deleteKpi(client, id);
    });
    if (!ok) throw new NotFoundError("KpiDefinition");
  },

  // ── #31 (S1018): KPI metrology reads ──
  async listMetrics(actor: ActorContext, kpiId: string) {
    await this.getById(actor, kpiId); // 404 across visibility boundaries (no leak)
    return repo.listMetricsByKpi(pool, kpiId);
  },
  /** Global catalog (no tenant column, 000015 §7) — readable by any kpi:read holder. */
  async listAssessmentMethods() {
    return repo.listAssessmentMethods(pool);
  },
  /** Global catalog (no tenant column, 000015 §8) — readable by any kpi:read holder. */
  async listWeightingRules() {
    return repo.listWeightingRules(pool);
  },
  /**
   * Measurements carry person-level rows (kpi = EVALUATION class): org axis applies —
   * subtree/self scopes see only allow-listed users' rows + NULL-user (org-level) rows.
   */
  async listMeasurements(actor: ActorContext, kpiId: string, query: KpiMeasurementListQuery) {
    await this.getById(actor, kpiId);
    const scope = await resolveOrgReadScope(pool, actor);
    const userIdAllowList =
      scope.kind === "subtree" || scope.kind === "self" ? scope.userIdAllowList : undefined;
    const tenantId = isPlatform(actor) ? undefined : actor.tenantId ?? undefined;
    const page = await repo.listMeasurements(pool, kpiId, tenantId, query, userIdAllowList);

    // #124 (S1055) — una misurazione con `userId` NON e' un dato di catalogo: e'
    // il risultato di quella persona su quell'indicatore, cioe' classe
    // EVALUATION, la stessa che `assessment-results` gia' maschera allo stesso
    // attore. MISURATO 2026-08-12: 248 misurazioni su 248 portano un `userId`.
    // Le righe org-level (`userId` null) non sono di nessuno e restano intere.
    return {
      ...page,
      items: page.items.map((m) =>
        m.userId !== null && masksUnderPlatformMandate(actor, "EVALUATION", m.userId)
          ? maskFields(m, ["source", "unit", "value"])
          : m,
      ),
    };
  },
};
