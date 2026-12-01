/**
 * apps/api/src/modules/ui-structure/routes.ts
 * 8 endpoint sotto /v1/ui-structure (mig. 000542, passo 1 del pennino «Modifica»).
 * Lettura della struttura pubblicata: ogni persona con una sessione (la barra è di tutti).
 * Tutto il resto: `ui_structure:manage`, che ha solo PLATFORM_ADMIN.
 */

import { actorFromRequest as actor } from "../../lib/actor.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import {
  UiStructureDiscardResponseSchema,
  UiStructureDraftResponseSchema,
  UiStructureInterfacesResponseSchema,
  UiStructurePublishedResponseSchema,
  UiStructurePutDraftBodySchema,
  UiStructureRestoreResponseSchema,
  UiStructureVersionSchema,
  UiStructureVersionsResponseSchema,
} from "@heuresys/shared";
import { z } from "zod";
import { uiStructureService } from "./service.js";
import { requirePermission } from "../../middleware/rbac.js";

export const uiStructureRoutes: FastifyPluginAsyncZod = async (app) => {
  const GESTISCE = requirePermission("ui_structure:manage", "UI_STRUCTURE_ADMIN_ONLY");

  app.get("/", {
    schema: { response: { 200: UiStructurePublishedResponseSchema } },
  }, async (req) => uiStructureService.published(actor(req)));

  app.get("/draft", {
    preHandler: [GESTISCE],
    schema: { response: { 200: UiStructureDraftResponseSchema } },
  }, async (req) => uiStructureService.draft(actor(req)));

  app.get("/interfaces", {
    preHandler: [GESTISCE],
    schema: { response: { 200: UiStructureInterfacesResponseSchema } },
  }, async (req) => uiStructureService.interfaces(actor(req)));

  app.get("/versions", {
    preHandler: [GESTISCE],
    schema: { response: { 200: UiStructureVersionsResponseSchema } },
  }, async (req) => uiStructureService.versions(actor(req)));

  app.put("/draft", {
    preHandler: [app.verifyCsrf, GESTISCE],
    schema: { body: UiStructurePutDraftBodySchema, response: { 200: UiStructureVersionSchema } },
  }, async (req) => uiStructureService.putDraft(actor(req), req.body));

  app.post("/draft/publish", {
    preHandler: [app.verifyCsrf, GESTISCE],
    schema: { response: { 200: z.object({ published: UiStructureVersionSchema }) } },
  }, async (req) => uiStructureService.publish(actor(req)));

  app.post("/draft/discard", {
    preHandler: [app.verifyCsrf, GESTISCE],
    schema: { response: { 200: UiStructureDiscardResponseSchema } },
  }, async (req) => uiStructureService.discard(actor(req)));

  app.post("/restore-standard", {
    preHandler: [app.verifyCsrf, GESTISCE],
    schema: { response: { 200: UiStructureRestoreResponseSchema } },
  }, async (req) => uiStructureService.restoreStandard(actor(req)));
};
