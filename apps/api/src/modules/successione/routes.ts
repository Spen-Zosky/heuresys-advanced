/**
 * apps/api/src/modules/successione/routes.ts — 2 endpoint sotto /v1/successione, in sola lettura.
 *
 * GET /tavola: la tavola della successione (giro 3, G3-13, vista 3). Il perimetro lo decide il
 * service (mandato HR o sotto-albero di chi guida una struttura).
 * GET /posti/:positionId: il dettaglio di un posto della tavola (titolari, piani, candidati con il
 * loro posto), nello stesso perimetro: ogni dato della tavola si apre (Enzo, 19/12/2026). «Chi mi succede» (vista 2) sta
 * sotto /v1/me/successione, nel modulo me.
 */
import { actorFromRequest as actor } from "../../lib/actor.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  DettaglioPostoParamSchema, DettaglioPostoSchema, TavolaSuccessioneQuerySchema, TavolaSuccessioneSchema,
} from "@heuresys/shared";
import { requirePermission } from "../../middleware/rbac.js";
import { successioneService } from "./service.js";

export const successioneRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/tavola", {
    // Righe per posizione con soli conteggi, ma il perimetro è per persona-che-guida: lo applica il
    // service con resolveOrgReadScope (ADR-0027 F2, D-51). Il tenant lo filtra il repository.
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("career_succession:read")],
    schema: {
      querystring: TavolaSuccessioneQuerySchema,
      response: { 200: TavolaSuccessioneSchema },
    },
  }, async (req) => successioneService.tavola(actor(req), req.query));

  app.get("/posti/:positionId", {
    // Righe per persona (i candidati): il perimetro lo applica il service con resolveOrgReadScope.
    config: { orgGate: "service", tenantGate: "service" },
    preHandler: [requirePermission("career_succession:read")],
    schema: {
      params: DettaglioPostoParamSchema,
      response: { 200: DettaglioPostoSchema },
    },
  }, async (req) => successioneService.dettaglio(actor(req), req.params.positionId));
};
