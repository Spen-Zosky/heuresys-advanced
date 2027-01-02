/**
 * apps/api/src/modules/activity-classification-mappings/service.ts
 */
import { pool } from "../../db/client.js";
import { isPlatform, type ActorContext } from "../../lib/actor.js";
import { tenantDelPerimetroAttivita, voceNelPerimetro } from "../../lib/scope/perimetro.js";

export type { ActorContext };
import { NotFoundError, ConflictError, ForbiddenError } from "../../errors/index.js";
import type {
  ActivityClassificationMapping, ActivityMappingListQuery, CreateActivityMappingBody,
} from "@heuresys/shared";
import * as repo from "./repository.js";

export const activityMappingsService = {
  async list(actor: ActorContext, query: ActivityMappingListQuery) {
    return repo.listMappings(pool, query, tenantDelPerimetroAttivita(actor));
  },
  async getById(actor: ActorContext, id: string): Promise<ActivityClassificationMapping> {
    const t = await repo.findMappingById(pool, id);
    const tenant = tenantDelPerimetroAttivita(actor);
    if (!t || (tenant && !(await voceNelPerimetro(pool, "classi_attivita", t.sourceId, tenant)
                           && await voceNelPerimetro(pool, "classi_attivita", t.targetId, tenant)))) {
      throw new NotFoundError("ActivityClassificationMapping");
    }
    return t;
  },
  async create(actor: ActorContext, body: CreateActivityMappingBody): Promise<ActivityClassificationMapping> {
    if (!isPlatform(actor)) throw new ForbiddenError("PLATFORM_ADMIN required");
    if (!(await repo.acExists(pool, body.sourceId))) throw new NotFoundError("ActivityClassification");
    if (!(await repo.acExists(pool, body.targetId))) throw new NotFoundError("ActivityClassification");
    const dup = await repo.findExistingMapping(pool, body.sourceId, body.targetId);
    if (dup) throw new ConflictError("Mapping already exists for this pair", "ACTIVITY_MAPPING_CONFLICT");
    return repo.insertMapping(pool, body);
  },
  async delete(actor: ActorContext, id: string): Promise<void> {
    if (!isPlatform(actor)) throw new ForbiddenError("PLATFORM_ADMIN required");
    const ok = await repo.deleteMapping(pool, id);
    if (!ok) throw new NotFoundError("ActivityClassificationMapping");
  },
};
