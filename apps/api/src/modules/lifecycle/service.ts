/**
 * apps/api/src/modules/lifecycle/service.ts — il ciclo di vita delle persone del tenant
 * (ingressi, cambi di ruolo, uscite) e il piano della forza lavoro per unità, in sola lettura.
 *
 * Perimetro: le stesse persone dell'elenco delle persone (`user:list`, classe PERSONAL), con il
 * risolutore dell'asse organizzativo (ADR-0036, I16-I22): il mandato HR vede tutto il tenant, chi
 * dirige un'unità il suo sottoalbero, gli altri sé stessi. Il mandato di piattaforma vede il tenant
 * di riferimento, se ne ha uno; senza, riceve TENANT_ID_REQUIRED come i livelli gerarchici: le tre
 * viste hanno senso dentro un'azienda.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ForbiddenError } from "../../errors/index.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import type { LifecycleQuery } from "@heuresys/shared";
import * as repo from "./repository.js";

async function contesto(actor: ActorContext, q: LifecycleQuery) {
  const scope = await resolveOrgReadScope(pool, actor);
  const tenantId = scope.kind === "all" ? actor.tenantId : scope.tenantId;
  if (!tenantId) throw new ForbiddenError("Tenant context required", "TENANT_ID_REQUIRED");
  const userIds = scope.kind === "subtree" || scope.kind === "self" ? scope.userIdAllowList : null;
  const f = await repo.finestra(pool, q.months);
  return { tenantId, userIds, months: q.months, ...f };
}

export const lifecycleService = {
  async onboarding(actor: ActorContext, q: LifecycleQuery) {
    const c = await contesto(actor, q);
    const items = await repo.ingressi(pool, c);
    return { months: c.months, from: c.from, to: c.to, items, total: items.length };
  },
  async changes(actor: ActorContext, q: LifecycleQuery) {
    const c = await contesto(actor, q);
    const items = await repo.cambi(pool, c);
    return { months: c.months, from: c.from, to: c.to, items, total: items.length };
  },
  async offboarding(actor: ActorContext, q: LifecycleQuery) {
    const c = await contesto(actor, q);
    const items = await repo.uscite(pool, c);
    return { months: c.months, from: c.from, to: c.to, items, total: items.length };
  },
  async plan(actor: ActorContext, q: LifecycleQuery) {
    const c = await contesto(actor, q);
    const items = await repo.piano(pool, c);
    return { months: c.months, from: c.from, to: c.to, items, total: items.length };
  },
};
