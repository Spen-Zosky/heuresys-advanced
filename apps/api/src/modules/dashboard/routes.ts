/**
 * apps/api/src/modules/dashboard/routes.ts
 * 4 endpoint: GET /v1/dashboard/widgets (role-gated) · /catalog · /catalog/:code
 * · /catalog/:code/data (#142 F3b — i dati dentro le viste) · /qualita e /qualita/dettaglio/:code
 * (la salute dei dati della Panoramica, 6/12/2026).
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { actorFromRequest as actor } from "../../lib/actor.js";

import {
  DashboardCatalogResponseSchema,
  DashboardCodeParamSchema,
  DashboardDataResponseSchema,
  DashboardDetailResponseSchema,
  DashboardQualitaDettaglioParamsSchema,
  DashboardQualitaDettaglioResponseSchema,
  DashboardQualitaQuerySchema,
  DashboardQualitaResponseSchema,
  DashboardWidgetsResponseSchema,
} from "@heuresys/shared";
import { dashboardService } from "./service.js";
import { qualitaService } from "./qualita.js";
import { requirePermission } from "../../middleware/rbac.js";

export const dashboardRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/widgets", {
    preHandler: [requirePermission("dashboard:view")],
    schema: { response: { 200: DashboardWidgetsResponseSchema } },
  }, async (req) => dashboardService.getWidgets(actor(req)));

  // #142 F3a — il catalogo. SENZA `requirePermission`, e la ragione sta nel modello: non
  // esiste UN permesso per «vedere il catalogo». Ogni famiglia porta il proprio e il
  // Self-Service non ne ha (I17), quindi il filtro è per-riga dentro il service e ciò che
  // esce è già solo dell'attore. Un permesso unico qui sarebbe una porta in più da tenere
  // allineata alle otto vere — e il giorno che divergesse, nessuna delle due sarebbe fidata.
  app.get("/catalog", {
    schema: { response: { 200: DashboardCatalogResponseSchema } },
  }, async (req) => dashboardService.getCatalog(actor(req)));

  app.get("/catalog/:code", {
    schema: {
      params: DashboardCodeParamSchema,
      response: { 200: DashboardDetailResponseSchema },
    },
  }, async (req) => dashboardService.getDashboard(actor(req), req.params.code));

  // #142 F3b — i dati dentro le viste. Stessa assenza di `requirePermission` e stessa
  // ragione: il permesso e' quello della FAMIGLIA richiesta, quindi dipende dal parametro
  // e non puo' stare in un middleware statico. Il service lo applica e nega con `FORBIDDEN`,
  // lo stesso codice che `requirePermission` userebbe.
  app.get("/catalog/:code/data", {
    schema: {
      params: DashboardCodeParamSchema,
      response: { 200: DashboardDataResponseSchema },
    },
  }, async (req) => dashboardService.getDashboardData(actor(req), req.params.code));

  // La salute dei dati della Panoramica (6/12/2026): chi vedeva «Panoramica azienda» (Amministratore
  // di Sistema, Direttore HR, Amministratore del tenant, Amministratore delegato) vede la qualità dei
  // dati del suo tenant; il mandato di piattaforma nomina il tenant.
  app.get("/qualita", {
    preHandler: [requirePermission("dashboard_company:view")],
    schema: { querystring: DashboardQualitaQuerySchema, response: { 200: DashboardQualitaResponseSchema } },
  }, async (req) => qualitaService.panoramica(actor(req), req.query.tenantId));

  app.get("/qualita/dettaglio/:code", {
    preHandler: [requirePermission("dashboard_company:view")],
    schema: {
      params: DashboardQualitaDettaglioParamsSchema,
      querystring: DashboardQualitaQuerySchema,
      response: { 200: DashboardQualitaDettaglioResponseSchema },
    },
  }, async (req) => qualitaService.dettaglio(actor(req), req.params.code, req.query.tenantId));
};
