/**
 * apps/api/src/modules/mandatory-training/routes.ts — /v1/mandatory-training (piano pagine mancanti, gruppo 4).
 * Una lettura: le assegnazioni formative obbligatorie con lo stato di scadenza, con il permesso della
 * formazione (`learning:read`, classe SKILL) e il perimetro dell'asse organizzativo nel service. Nessuna
 * scrittura: un'assegnazione si crea dalle iniziative formative e dai percorsi.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { MandatoryTrainingQuerySchema, MandatoryTrainingResponseSchema } from "@heuresys/shared";
import { actorFromRequest as actor } from "../../lib/actor.js";
import { requirePermission } from "../../middleware/rbac.js";
import { mandatoryTrainingService as svc } from "./service.js";

export const mandatoryTrainingRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/", {
    preHandler: [requirePermission("learning:read")],
    config: { catalogGate: "tenant", orgGate: "service", tenantGate: "service" },
    schema: { querystring: MandatoryTrainingQuerySchema, response: { 200: MandatoryTrainingResponseSchema } },
  }, async (req) => svc.list(actor(req), req.query));
};
