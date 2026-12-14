/**
 * apps/api/src/modules/agent-signals/routes.ts — ADR-0063, voce F4a (E6); giro 3, G3-14.
 *
 * `GET /v1/agent-signals?status=APERTA`: le segnalazioni degli agenti per chi chiede, e solo le sue
 * (il destinatario è sempre l'attore). Sola lettura, stesso permesso della casella degli avvisi
 * (`notification:read:self`): ogni persona ha la sua casella.
 * `GET /v1/agent-signals/agenda`: l'agenda della settimana del Capo HR ghost, al massimo tre cose.
 * `POST /v1/agent-signals/:id/esito`: l'esito che la persona dà a una SUA segnalazione (accettata,
 * scartata con il motivo, corretta). Scrive solo sulla segnalazione di chi chiede, come segnare letto un avviso.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  AgentAgendaSchema, AgentSignalListSchema, AgentSignalOutcomeBodySchema, AgentSignalSchema, AgentSignalsQuerySchema,
} from "@heuresys/shared";
import { actorFromRequest as actor } from "../../lib/actor.js";
import { requirePermission } from "../../middleware/rbac.js";
import { agentSignalsService as svc } from "./service.js";

export const agentSignalsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("notification:read:self")],
    schema: { querystring: AgentSignalsQuerySchema, response: { 200: AgentSignalListSchema } },
  }, async (req) => svc.mie(actor(req), req.query.status));

  app.get("/agenda", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("notification:read:self")],
    schema: { response: { 200: AgentAgendaSchema } },
  }, async (req) => svc.agenda(actor(req)));

  app.post("/:id/esito", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [app.verifyCsrf, requirePermission("notification:mark_read:self")],
    schema: {
      params: z.object({ id: z.uuid() }),
      body: AgentSignalOutcomeBodySchema,
      response: { 200: AgentSignalSchema, 404: z.object({ error: z.string() }) },
    },
  }, async (req, reply) => {
    const r = await svc.esito(actor(req), req.params.id, req.body);
    if (!r) return reply.code(404).send({ error: "segnalazione_sconosciuta" });
    return r;
  });
};
