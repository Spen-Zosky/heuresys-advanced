/**
 * apps/api/src/modules/lifecycle/routes.ts — /v1/lifecycle/* (piano pagine mancanti, gruppo 3).
 * Tre letture sulla storia degli incarichi: ingressi, cambi di ruolo, uscite, con il permesso e il
 * perimetro dell'elenco delle persone (`user:list`, asse organizzativo nel service). Nessuna scrittura:
 * un incarico si propone in /v1/user-position-assignments, che apre una richiesta di approvazione.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  LifecycleQuerySchema,
  LifecycleEntriesResponseSchema,
  LifecycleChangesResponseSchema,
  LifecycleExitsResponseSchema,
  WorkforcePlanResponseSchema,
} from "@heuresys/shared";
import { actorFromRequest as actor } from "../../lib/actor.js";
import { requirePermission } from "../../middleware/rbac.js";
import { lifecycleService as svc } from "./service.js";

export const lifecycleRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/onboarding", {
    preHandler: [requirePermission("user:list")],
    config: { orgGate: "service", tenantGate: "service" },
    schema: { querystring: LifecycleQuerySchema, response: { 200: LifecycleEntriesResponseSchema } },
  }, async (req) => svc.onboarding(actor(req), req.query));

  app.get("/changes", {
    preHandler: [requirePermission("user:list")],
    config: { orgGate: "service", tenantGate: "service" },
    schema: { querystring: LifecycleQuerySchema, response: { 200: LifecycleChangesResponseSchema } },
  }, async (req) => svc.changes(actor(req), req.query));

  app.get("/offboarding", {
    preHandler: [requirePermission("user:list")],
    config: { orgGate: "service", tenantGate: "service" },
    schema: { querystring: LifecycleQuerySchema, response: { 200: LifecycleExitsResponseSchema } },
  }, async (req) => svc.offboarding(actor(req), req.query));
  app.get("/plan", {
    preHandler: [requirePermission("user:list")],
    config: { orgGate: "service", tenantGate: "service" },
    schema: { querystring: LifecycleQuerySchema, response: { 200: WorkforcePlanResponseSchema } },
  }, async (req) => svc.plan(actor(req), req.query));
};
