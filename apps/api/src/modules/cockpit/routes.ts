/**
 * apps/api/src/modules/cockpit/routes.ts
 * 3 endpoint sotto /v1/cockpit (ADR-0063 D2-D3, fase 1 del cockpit dei ruoli ghost): la vista
 * «Oggi», in sola lettura. Il cockpit sta nel Backstage e ne usa il permesso di lettura
 * (ghost_unit:read, 000526): per ora dei soli ruoli PLATFORM_ADMIN e HRMS_MANAGER.
 */

import { actorFromRequest as actor } from "../../lib/actor.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import {
  CockpitDecisionBodySchema, CockpitDecisionParamsSchema, CockpitQuerySchema, CockpitRolesResponseSchema,
  CockpitTodayResponseSchema,
} from "@heuresys/shared";
import { cockpitService } from "./service.js";
import { requirePermission } from "../../middleware/rbac.js";

export const cockpitRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/oggi", {
    preHandler: [requirePermission("ghost_unit:read")],
    schema: {
      querystring: CockpitQuerySchema,
      response: { 200: CockpitTodayResponseSchema },
    },
  }, async (req) => cockpitService.today(actor(req), req.query.tenantId, req.query.ghost, req.query.persona));
  app.get("/ruoli", {
    preHandler: [requirePermission("ghost_unit:read")],
    schema: {
      querystring: CockpitQuerySchema,
      response: { 200: CockpitRolesResponseSchema },
    },
  }, async (req) => cockpitService.roles(actor(req), req.query.tenantId));

  // Approva, rimette in prova o ritira il cockpit di un ruolo nel tenant (000548): solo chi ha
  // cockpit:approve, oggi il solo PLATFORM_ADMIN (scelta B di Enzo, 30/11/2026).
  app.post("/ruoli/:deploymentId/decisione", {
    preHandler: [app.verifyCsrf, requirePermission("cockpit:approve")],
    schema: {
      params: CockpitDecisionParamsSchema,
      body: CockpitDecisionBodySchema,
      response: { 200: CockpitRolesResponseSchema },
    },
  }, async (req) => cockpitService.decide(actor(req), req.params.deploymentId, req.body));
};
