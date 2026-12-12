/**
 * packages/shared/src/schemas/ui-structure.ts
 *
 * La struttura della barra laterale salvata nel database (mig. 000542, passo 1 del pennino «Modifica»).
 * La gestisce SOLO il ruolo PLATFORM_ADMIN (`ui_structure:manage`), vale per tutti i ruoli e per tutti i
 * tenant. Le modifiche nascono in una BOZZA visibile solo a chi gestisce; «Pubblica» le rende valide per
 * tutti. Senza una versione pubblicata la barra è quella del codice (la struttura standard).
 *
 * Chi vede una voce lo decidono sempre i permessi del ruolo (`GET /v1/me/interfaces`): la struttura non dà
 * e non toglie l'accesso a nessuna pagina. «Nascondere» non cancella niente.
 */

import { z } from "zod";

export const UI_NODE_KIND_VALUES = ["GROUP", "BRANCH", "ITEM"] as const;
export const UiNodeKindSchema = z.enum(UI_NODE_KIND_VALUES);
export type UiNodeKind = z.infer<typeof UiNodeKindSchema>;

export const UI_VERSION_STATUS_VALUES = ["DRAFT", "PUBLISHED", "ARCHIVED", "DISCARDED"] as const;
export const UiVersionStatusSchema = z.enum(UI_VERSION_STATUS_VALUES);
export type UiVersionStatus = z.infer<typeof UiVersionStatusSchema>;

/** Profondità massima dell'albero: gruppo, fino a quattro rami annidati, voce. */
export const UI_STRUCTURE_MAX_DEPTH = 6;
export const UI_STRUCTURE_MAX_NODES = 2000;

export const UiStructureNodeSchema = z.object({
  /** Chiave stabile del nodo dentro la versione (una voce copiata ha una chiave sua). */
  nodeKey: z.string().min(1).max(80).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
  kind: UiNodeKindSchema,
  /** Null per un gruppo (radice); la chiave del gruppo o del ramo padre per gli altri. */
  parentKey: z.string().min(1).max(80).nullable(),
  position: z.number().int().min(0).max(9999),
  labelIt: z.string().trim().min(1).max(128),
  labelEn: z.string().trim().min(1).max(128),
  icon: z.string().max(64).nullable(),
  /** «Elimina» dalla barra: il nodo resta nella versione e riappare con «Ripristina». */
  hidden: z.boolean(),
  /** Solo per una voce: il codice della pagina in `sys_ui_interfaces`. Null per gruppi e rami. */
  interfaceCode: z.string().min(1).max(64).nullable(),
});
export type UiStructureNode = z.infer<typeof UiStructureNodeSchema>;

export const UiStructureVersionSchema = z.object({
  versionId: z.uuid(),
  status: UiVersionStatusSchema,
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  publishedAt: z.iso.datetime().nullable(),
  nodes: z.array(UiStructureNodeSchema),
});
export type UiStructureVersion = z.infer<typeof UiStructureVersionSchema>;

export const UiStructureVersionSummarySchema = UiStructureVersionSchema.omit({ nodes: true }).extend({
  nodeCount: z.number().int().nonnegative(),
});
export type UiStructureVersionSummary = z.infer<typeof UiStructureVersionSummarySchema>;

/** La struttura valida per tutti: null = quella del codice. Lo leggono tutti i ruoli. */
export const UiStructurePublishedResponseSchema = z.object({
  published: UiStructureVersionSchema.nullable(),
});
export type UiStructurePublishedResponse = z.infer<typeof UiStructurePublishedResponseSchema>;

export const UiStructureDraftResponseSchema = z.object({
  draft: UiStructureVersionSchema.nullable(),
  published: UiStructureVersionSummarySchema.nullable(),
});
export type UiStructureDraftResponse = z.infer<typeof UiStructureDraftResponseSchema>;

export const UiStructurePutDraftBodySchema = z.object({
  nodes: z.array(UiStructureNodeSchema).min(1).max(UI_STRUCTURE_MAX_NODES),
  note: z.string().max(500).nullable().optional(),
});
export type UiStructurePutDraftBody = z.infer<typeof UiStructurePutDraftBodySchema>;

export const UiStructureVersionsResponseSchema = z.object({
  items: z.array(UiStructureVersionSummarySchema),
  total: z.number().int().nonnegative(),
});
export type UiStructureVersionsResponse = z.infer<typeof UiStructureVersionsResponseSchema>;

export const UiStructureDiscardResponseSchema = z.object({ discarded: z.boolean() });
export type UiStructureDiscardResponse = z.infer<typeof UiStructureDiscardResponseSchema>;

/** Dopo «Ripristina struttura standard» non c'è più una struttura pubblicata: vale quella del codice. */
export const UiStructureRestoreResponseSchema = z.object({
  published: z.null(),
  archivedVersionId: z.uuid().nullable(),
});
export type UiStructureRestoreResponse = z.infer<typeof UiStructureRestoreResponseSchema>;

/**
 * Tutte le pagine attive del registro, per chi gestisce la struttura: la bozza di partenza (la struttura
 * del codice) e la scelta delle voci da aggiungere si costruiscono da qui, non dalle sole voci che il
 * ruolo di chi gestisce vede.
 */
export const UiStructureInterfaceSchema = z.object({
  code: z.string(),
  route: z.string(),
  label: z.string(),
  icon: z.string().nullable(),
  sidebarGroup: z.string(),
  order: z.number().int(),
});
export type UiStructureInterface = z.infer<typeof UiStructureInterfaceSchema>;

export const UiStructureInterfacesResponseSchema = z.object({
  items: z.array(UiStructureInterfaceSchema),
  total: z.number().int().nonnegative(),
});
export type UiStructureInterfacesResponse = z.infer<typeof UiStructureInterfacesResponseSchema>;
