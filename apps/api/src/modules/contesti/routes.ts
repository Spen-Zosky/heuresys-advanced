/**
 * apps/api/src/modules/contesti/routes.ts — 1 endpoint sotto /v1/contesti, in sola lettura.
 *
 * GET /risorse-umane: la sezione «Risorse Umane» delle pagine di contesto (Enzo, 7/12/2026). Il
 * permesso dipende dalla pagina che la mostra (Contesto Generale, Filiali, le pagine delle unità),
 * quindi basta uno dei permessi dei contesti: il service lo controlla e nega con `FORBIDDEN`, lo
 * stesso codice che darebbe `requirePermission` (come `dashboard/:code`).
 */
import { actorFromRequest as actor } from "../../lib/actor.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import { RisorseUmaneQuerySchema, RisorseUmaneResponseSchema } from "@heuresys/shared";
import { contestiService } from "./service.js";

export const contestiRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/risorse-umane", {
    schema: {
      querystring: RisorseUmaneQuerySchema,
      response: { 200: RisorseUmaneResponseSchema },
    },
  }, async (req) => contestiService.risorseUmane(actor(req), req.query));
};
