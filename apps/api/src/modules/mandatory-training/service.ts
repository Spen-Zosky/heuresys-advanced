/**
 * apps/api/src/modules/mandatory-training/service.ts — la formazione obbligatoria del tenant, in sola lettura.
 *
 * Perimetro: chi ha `learning:read`, con il risolutore dell'asse organizzativo (ADR-0036, I16-I22): il mandato
 * HR vede tutto il tenant, chi dirige un'unità il suo sottoalbero, gli altri sé stessi. Il mandato di
 * piattaforma vede il tenant di riferimento, se ne ha uno; senza, riceve TENANT_ID_REQUIRED.
 */
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ForbiddenError } from "../../errors/index.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import { MANDATORY_TRAINING_STATES, type MandatoryTrainingQuery, type MandatoryTrainingResponse, type MandatoryTrainingState } from "@heuresys/shared";
import * as repo from "./repository.js";

const CHIUSE: ReadonlySet<MandatoryTrainingState> = new Set(["COMPLETATA", "ESONERATA"]);

export const mandatoryTrainingService = {
  async list(actor: ActorContext, q: MandatoryTrainingQuery): Promise<MandatoryTrainingResponse> {
    const scope = await resolveOrgReadScope(pool, actor);
    const tenantId = scope.kind === "all" ? actor.tenantId : scope.tenantId;
    if (!tenantId) throw new ForbiddenError("Tenant context required", "TENANT_ID_REQUIRED");
    const userIds = scope.kind === "subtree" || scope.kind === "self" ? scope.userIdAllowList : null;
    const tutte = await repo.voci(pool, { tenantId, userIds });
    const byState = Object.fromEntries(MANDATORY_TRAINING_STATES.map((s) => [s, 0])) as Record<MandatoryTrainingState, number>;
    for (const v of tutte) byState[v.state] += 1;
    return {
      totals: { all: tutte.length, people: new Set(tutte.map((v) => v.userId)).size, byState },
      items: q.view === "all" ? tutte : tutte.filter((v) => !CHIUSE.has(v.state)),
    };
  },
};
