/**
 * apps/api/src/modules/cockpit/service.ts
 *
 * Tenant-scoped, sola lettura. Il cockpit sta nel Backstage e ne segue l'accesso (ghost_unit:read,
 * per ora PLATFORM_ADMIN e HRMS_MANAGER, Enzo 28/11/2026): il ruolo che governa il perimetro legge
 * gli strumenti del suo tenant, chi ha il mandato di piattaforma nomina il tenant. Gli strumenti
 * di fase 1 sono aggregati: nessuno porta un dato di una persona singola.
 */

import { pool } from "../../db/client.js";
import { puoVedereCliente, type ActorContext } from "../../lib/actor.js";
import { ForbiddenError, NotFoundError } from "../../errors/index.js";
import type { CockpitIndicator, CockpitLight, CockpitThreshold, CockpitTodayResponse } from "@heuresys/shared";
import * as repo from "./repository.js";

async function resolveTenant(actor: ActorContext, requested?: string): Promise<string> {
  const t = requested ?? actor.tenantId;
  if (!t) throw new ForbiddenError("A tenantId is required", "TENANT_ID_REQUIRED");
  if (!puoVedereCliente(actor, t)) {
    throw new ForbiddenError("The cockpit of another tenant is not visible", "PERMISSION_DENIED");
  }
  if (!(await repo.tenantExists(pool, t))) throw new NotFoundError("Tenant");
  return t;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

/**
 * La spia: AVVISO oltre il rosso, ATTENZIONE oltre l'ambra, NORMALE dentro; NON_MISURATO senza
 * valore o senza soglia. «Oltre» è stretto, come dice 000528: un valore uguale al limite è dentro.
 */
export function spia(value: number | null, s: CockpitThreshold | null): CockpitLight {
  if (value === null || s === null) return "NON_MISURATO";
  if ((s.redBelow !== null && value < s.redBelow) || (s.redAbove !== null && value > s.redAbove)) return "AVVISO";
  if ((s.amberBelow !== null && value < s.amberBelow) || (s.amberAbove !== null && value > s.amberAbove)) return "ATTENZIONE";
  return "NORMALE";
}

function soglia(r: repo.CatalogRow): CockpitThreshold | null {
  if (r.threshold_id === null || r.threshold_status === null) return null;
  return {
    thresholdId: r.threshold_id,
    status: r.threshold_status as CockpitThreshold["status"],
    amberBelow: num(r.amber_below),
    redBelow: num(r.red_below),
    amberAbove: num(r.amber_above),
    redAbove: num(r.red_above),
    rationale: r.rationale,
    approvedAt: r.approved_at ? r.approved_at.toISOString() : null,
  };
}

export const cockpitService = {
  async today(actor: ActorContext, tenantId?: string): Promise<CockpitTodayResponse> {
    const t = await resolveTenant(actor, tenantId);
    const catalog = await repo.loadCatalog(pool, t);
    const items: CockpitIndicator[] = await Promise.all(catalog.map(async (r) => {
      const calc = repo.CALCULATORS[r.code];
      const m: repo.Measure = calc
        ? await calc(pool, t)
        : { value: null, numerator: null, denominator: null, reference: null, dataAsOf: null,
            missingReason: "CALCOLO_NON_DISPONIBILE" as const };
      const s = soglia(r);
      return {
        indicatorId: r.indicator_id,
        code: r.code,
        squad: r.squad as CockpitIndicator["squad"],
        order: r.display_order,
        unit: r.unit as CockpitIndicator["unit"],
        polarity: r.polarity as CockpitIndicator["polarity"],
        cadence: r.cadence as CockpitIndicator["cadence"],
        isPrimary: r.is_primary,
        name: r.name,
        definition: r.definition,
        nameEn: r.name_en,
        definitionEn: r.definition_en,
        sources: r.sources,
        computed: calc !== undefined,
        ...m,
        threshold: s,
        light: spia(m.value, s),
      };
    }));
    return {
      tenantId: t,
      computedAt: new Date().toISOString(),
      items,
      total: items.length,
      computedCount: items.filter((i) => i.computed).length,
    };
  },
};
