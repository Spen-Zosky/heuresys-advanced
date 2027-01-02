/**
 * apps/api/src/modules/agent-access/routes.ts — `GET /v1/agent-access?days=7|30|90`: gli accessi
 * degli agenti, cioè le decisioni del cancello per conto delle persone (chi ha prestato il proprio
 * perimetro, che cosa l'agente ha letto o proposto di scrivere, che cosa è passato o è stato
 * fermato). Sola lettura, permesso `agent_capability:read` come il riepilogo settimanale.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { AgentAccessQuerySchema, AgentAccessResponseSchema } from "@heuresys/shared";
import { actorFromRequest as actor } from "../../lib/actor.js";
import { requirePermission } from "../../middleware/rbac.js";
import { agentAccessService as svc } from "./service.js";

export const agentAccessRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_capability:read")],
    schema: { querystring: AgentAccessQuerySchema, response: { 200: AgentAccessResponseSchema } },
  }, async (req) => svc.list(actor(req), req.query));
};
