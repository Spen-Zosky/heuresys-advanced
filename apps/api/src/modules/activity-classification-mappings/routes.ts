/**
 * apps/api/src/modules/activity-classification-mappings/routes.ts
 */
import { z } from "zod";
import { actorFromRequest as actor } from "../../lib/actor.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  ActivityClassificationMappingSchema, ActivityMappingListQuerySchema,
  ActivityMappingListResponseSchema, CreateActivityMappingBodySchema,
  ActivityMappingIdParamSchema,
} from "@heuresys/shared";
import { activityMappingsService } from "./service.js";
import { requirePermission } from "../../middleware/rbac.js";

export const activityMappingsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/", {
    // ADR-0046: un tenant vede le corrispondenze fra le attivita' del proprio settore
    config: { catalogGate: "perimeter" },
    preHandler: [requirePermission("enterprise_typing:read")],
    schema: { querystring: ActivityMappingListQuerySchema, response: { 200: ActivityMappingListResponseSchema } },
  }, async (req) => activityMappingsService.list(actor(req), req.query));
  app.get("/:id", {
    // ADR-0046: un tenant vede le corrispondenze fra le attivita' del proprio settore
    config: { catalogGate: "perimeter" },
    preHandler: [requirePermission("enterprise_typing:read")],
    schema: { params: ActivityMappingIdParamSchema, response: { 200: ActivityClassificationMappingSchema } },
  }, async (req) => activityMappingsService.getById(actor(req), req.params.id));
  app.post("/", {
    preHandler: [app.verifyCsrf, requirePermission("enterprise_typing:create")],
    schema: { body: CreateActivityMappingBodySchema, response: { 201: ActivityClassificationMappingSchema } },
  }, async (req, reply) => {
    const m = await activityMappingsService.create(actor(req), req.body);
    reply.code(201).send(m);
  });
  app.delete("/:id", {
    preHandler: [app.verifyCsrf, requirePermission("enterprise_typing:delete")],
    schema: { params: ActivityMappingIdParamSchema, response: { 204: z.null() } },
  }, async (req, reply) => {
    await activityMappingsService.delete(actor(req), req.params.id);
    reply.code(204).send(null);
  });
};
