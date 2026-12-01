/**
 * apps/api/src/modules/shifts/service.ts — turni e orari del tenant, in sola lettura.
 *
 * Perimetro: chi ha `leave:read` (presenze e assenze, classe PERSONAL), con il risolutore dell'asse
 * organizzativo (ADR-0036, I16-I22): il mandato HR vede tutto il tenant, chi dirige un'unità il suo
 * sottoalbero, gli altri sé stessi. Senza tenant di riferimento: TENANT_ID_REQUIRED.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ForbiddenError } from "../../errors/index.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import type { ShiftsQuery, ShiftsResponse } from "@heuresys/shared";
import * as repo from "./repository.js";

/** Minuti dalla mezzanotte in «HH:MM». */
export function orario(minuti: number | null): string | null {
  if (minuti === null) return null;
  const h = Math.floor(minuti / 60);
  const m = minuti % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const shiftsService = {
  async list(actor: ActorContext, q: ShiftsQuery): Promise<ShiftsResponse> {
    const scope = await resolveOrgReadScope(pool, actor);
    const tenantId = scope.kind === "all" ? actor.tenantId : scope.tenantId;
    if (!tenantId) throw new ForbiddenError("Tenant context required", "TENANT_ID_REQUIRED");
    const userIds = scope.kind === "subtree" || scope.kind === "self" ? scope.userIdAllowList : null;
    const w = await repo.finestra(pool, q.months);
    const f = { tenantId, userIds, ...w };
    const [turni, orari] = await Promise.all([repo.turni(pool, f), repo.orari(pool, f)]);
    return {
      months: q.months,
      from: w.from,
      to: w.to,
      patterns: turni.map((t) => ({ start: orario(t.entra)!, end: orario(t.esce)!, days: t.giorni, people: t.persone })),
      people: orari.map((o) => ({
        userId: o.userId, userName: o.userName, unitId: o.unitId, unitName: o.unitName,
        usualStart: orario(o.entra), usualEnd: orario(o.esce),
        daysWorked: o.giorni, remoteDays: o.remoto, averageHours: o.media,
        overtimeHours: o.straord, nightHours: o.notte, holidayHours: o.festive, otherShiftDays: o.altri,
      })),
    };
  },
};
