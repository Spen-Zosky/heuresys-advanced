/**
 * apps/api/src/modules/shifts/routes.ts — /v1/shifts (piano pagine mancanti, gruppo 4).
 * Una lettura: i turni ricorrenti e l'orario di ogni persona, ricavati dalle presenze, con il permesso di
 * presenze e assenze (`leave:read`, classe PERSONAL) e il perimetro dell'asse organizzativo nel service.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ShiftsQuerySchema, ShiftsResponseSchema } from "@heuresys/shared";
import { actorFromRequest as actor } from "../../lib/actor.js";
import { requirePermission } from "../../middleware/rbac.js";
import { shiftsService as svc } from "./service.js";

export const shiftsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/", {
    preHandler: [requirePermission("leave:read")],
    config: { orgGate: "service", tenantGate: "service" },
    schema: { querystring: ShiftsQuerySchema, response: { 200: ShiftsResponseSchema } },
  }, async (req) => svc.list(actor(req), req.query));
};
