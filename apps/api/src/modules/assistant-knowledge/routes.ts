/**
 * apps/api/src/modules/assistant-knowledge/routes.ts — la biblioteca dell'assistente (ADR-0065, R2).
 *
 *   GET /v1/assistant-knowledge/search?q=…&limit=…  ricerca ibrida, al più 8 pezzi con la fonte
 *   GET /v1/assistant-knowledge/sources/:id         la fonte intera, se la persona può vederla
 *   GET /v1/assistant-knowledge/web?q=…            R5b: la ricerca sul web (assistant_web_search:use; spenta per difetto)
 *   GET /v1/assistant-knowledge/concepts?q=…        R3: i concetti dell'assistente per rango (solo id)
 *   POST /v1/assistant-knowledge/question-routes    R3b: la strada di un giro (solo il gettone dell'agente)
 *   GET /v1/assistant-knowledge/coverage            R3b: la copertura per settimana (mandato tecnico)
 *   GET /v1/assistant-knowledge/proposals           R3b: le proposte della settimana (mandato di piattaforma)
 *   POST /v1/assistant-knowledge/proposals/:id/decision  R3b: approva o rifiuta una proposta
 *
 * Sola lettura, con il permesso di chi usa l'assistente (`agent_conversation:use:self`, dato a
 * ogni ruolo di tenant e a PLATFORM_ADMIN). Che cosa si vede lo decide il servizio (D8). Sono GET
 * anche per l'assistente: in lettura il gettone d'agente porta i ruoli pieni della persona
 * (ADR-0050 D6 emendato), quindi il mandato HR vede la conoscenza tecnica come a schermo.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { DecideKnowledgeProposalBodySchema, KnowledgeCoverageQuerySchema, KnowledgeCoverageResultSchema, KnowledgeProposalListSchema, KnowledgeProposalSchema, KnowledgeProposalsQuerySchema, RecordQuestionRouteBodySchema, RecordQuestionRouteResultSchema, KnowledgeConceptsQuerySchema, KnowledgeConceptsResultSchema, KnowledgeSearchQuerySchema, KnowledgeSearchResultSchema, KnowledgeSourceSchema, KnowledgeWebSearchQuerySchema, KnowledgeWebSearchResultSchema } from "@heuresys/shared";
import { actorFromRequest as actor } from "../../lib/actor.js";
import { requirePermission } from "../../middleware/rbac.js";
import { assistantKnowledgeService as svc, type AssistantKnowledgeDeps } from "./service.js";

export interface AssistantKnowledgeRoutesOptions {
  /** Le prove iniettano un embedder senza rete. */
  deps?: AssistantKnowledgeDeps;
}

export const assistantKnowledgeRoutes: FastifyPluginAsyncZod<AssistantKnowledgeRoutesOptions> = async (app, opts) => {
  app.get("/search", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { querystring: KnowledgeSearchQuerySchema, response: { 200: KnowledgeSearchResultSchema } },
  }, async (req) => svc.cerca(actor(req), req.query, opts.deps));

  // R5b (D5): GET come la ricerca nella biblioteca, perché l'assistente legge con il gettone della
  // persona; il permesso per ruolo è `assistant_web_search:use`, l'interruttore lo guarda il servizio.
  app.get("/web", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("assistant_web_search:use")],
    schema: { querystring: KnowledgeWebSearchQuerySchema, response: { 200: KnowledgeWebSearchResultSchema } },
  }, async (req) => svc.cercaSulWeb(actor(req), req.query, opts.deps));

  app.get("/concepts", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { querystring: KnowledgeConceptsQuerySchema, response: { 200: KnowledgeConceptsResultSchema } },
  }, async (req) => svc.concetti(req.query, opts.deps));

  app.post("/question-routes", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [app.verifyCsrf, requirePermission("agent_conversation:use:self")],
    schema: { body: RecordQuestionRouteBodySchema, response: { 201: RecordQuestionRouteResultSchema } },
  }, async (req, reply) => reply.code(201).send(await svc.registraStrada(actor(req), req.body)));

  app.get("/coverage", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { querystring: KnowledgeCoverageQuerySchema, response: { 200: KnowledgeCoverageResultSchema } },
  }, async (req) => svc.copertura(actor(req), req.query));

  app.get("/proposals", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { querystring: KnowledgeProposalsQuerySchema, response: { 200: KnowledgeProposalListSchema } },
  }, async (req) => svc.proposte(actor(req), req.query));

  app.post("/proposals/:id/decision", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [app.verifyCsrf, requirePermission("agent_conversation:use:self")],
    schema: { params: z.object({ id: z.uuid() }), body: DecideKnowledgeProposalBodySchema, response: { 200: KnowledgeProposalSchema } },
  }, async (req) => svc.decidiProposta(actor(req), req.params.id, req.body));

  app.get("/sources/:id", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { params: z.object({ id: z.uuid() }), response: { 200: KnowledgeSourceSchema } },
  }, async (req) => svc.fonte(actor(req), req.params.id));
};
