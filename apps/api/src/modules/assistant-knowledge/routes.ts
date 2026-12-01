/**
 * apps/api/src/modules/assistant-knowledge/routes.ts — la biblioteca dell'assistente (ADR-0065, R2).
 *
 *   GET /v1/assistant-knowledge/search?q=…&limit=…  ricerca ibrida, al più 8 pezzi con la fonte
 *   GET /v1/assistant-knowledge/sources/:id         la fonte intera, se la persona può vederla
 *   GET /v1/assistant-knowledge/concepts?q=…        R3: i concetti dell'assistente per rango (solo id)
 *
 * Sola lettura, con il permesso di chi usa l'assistente (`agent_conversation:use:self`, dato a
 * ogni ruolo di tenant e a PLATFORM_ADMIN). Che cosa si vede lo decide il servizio (D8). Sono GET
 * anche per l'assistente: in lettura il gettone d'agente porta i ruoli pieni della persona
 * (ADR-0050 D6 emendato), quindi il mandato HR vede la conoscenza tecnica come a schermo.
 */
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { KnowledgeConceptsQuerySchema, KnowledgeConceptsResultSchema, KnowledgeSearchQuerySchema, KnowledgeSearchResultSchema, KnowledgeSourceSchema } from "@heuresys/shared";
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

  app.get("/concepts", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { querystring: KnowledgeConceptsQuerySchema, response: { 200: KnowledgeConceptsResultSchema } },
  }, async (req) => svc.concetti(req.query, opts.deps));

  app.get("/sources/:id", {
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("agent_conversation:use:self")],
    schema: { params: z.object({ id: z.uuid() }), response: { 200: KnowledgeSourceSchema } },
  }, async (req) => svc.fonte(actor(req), req.params.id));
};
