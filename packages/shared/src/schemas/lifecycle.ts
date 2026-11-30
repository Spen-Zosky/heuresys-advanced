/**
 * packages/shared/src/schemas/lifecycle.ts — il ciclo di vita delle persone nel tenant, in sola
 * lettura (piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3).
 *
 * Tre viste che si ricavano dalla storia degli incarichi (`sys.sys_user_position_assignments`,
 * I1: la storia non si cancella, un incarico finisce con `end_date`) e dallo stato della persona:
 *   · gli ingressi: chi ha il primo incarico nella finestra;
 *   · i cambi di ruolo: chi è passato da una posizione a un'altra nella finestra (incarico
 *     principale), con l'unità di prima e di dopo, così la mobilità interna fra unità si legge da sé;
 *   · le uscite: chi non ha più un incarico attivo ed è uscito nella finestra.
 * Nessuna scrittura: un ingresso, un cambio o un'uscita si propongono dove già si fa
 * (`/v1/user-position-assignments`, che apre una richiesta di approvazione).
 */
import { z } from "zod";

export const LIFECYCLE_WINDOW_MONTHS = [3, 6, 12, 24, 36] as const;

export const LifecycleQuerySchema = z.object({
  /** La finestra, in mesi, fino a oggi. */
  months: z.coerce.number().int().refine((m) => (LIFECYCLE_WINDOW_MONTHS as readonly number[]).includes(m), {
    message: "finestra ammessa: 3, 6, 12, 24 o 36 mesi",
  }).default(12),
});
export type LifecycleQuery = z.infer<typeof LifecycleQuerySchema>;

const Posto = {
  positionId: z.uuid().nullable(),
  positionTitle: z.string().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
};

export const LifecycleEntrySchema = z.object({
  userId: z.uuid(),
  /** «Cognome, Nome», ordine fatto dall'API (R1). */
  userName: z.string().nullable(),
  ...Posto,
  startDate: z.iso.date(),
  /** La persona è ancora nel tenant con un incarico attivo. */
  stillActive: z.boolean(),
});
export type LifecycleEntry = z.infer<typeof LifecycleEntrySchema>;

export const LifecycleChangeSchema = z.object({
  userId: z.uuid(),
  userName: z.string().nullable(),
  fromPositionId: z.uuid().nullable(),
  fromPositionTitle: z.string().nullable(),
  fromUnitId: z.uuid().nullable(),
  fromUnitName: z.string().nullable(),
  toPositionId: z.uuid().nullable(),
  toPositionTitle: z.string().nullable(),
  toUnitId: z.uuid().nullable(),
  toUnitName: z.string().nullable(),
  /** Il giorno in cui comincia l'incarico nuovo. */
  changeDate: z.iso.date(),
  /** Il cambio porta in un'altra unità organizzativa (mobilità interna fra unità). */
  unitChanged: z.boolean(),
  /** L'incarico nuovo è ancora quello attuale. */
  current: z.boolean(),
});
export type LifecycleChange = z.infer<typeof LifecycleChangeSchema>;

export const LifecycleExitSchema = z.object({
  userId: z.uuid(),
  userName: z.string().nullable(),
  ...Posto,
  /** L'ultimo giorno dell'ultimo incarico. */
  endDate: z.iso.date(),
  /** Anni nel tenant, dal primo incarico all'ultimo giorno (una cifra decimale). */
  tenureYears: z.number(),
  /** Lo stato dell'utenza: un'uscita vera è DEACTIVATED; INACTIVE o SUSPENDED si dicono come sono. */
  userStatus: z.string(),
});
export type LifecycleExit = z.infer<typeof LifecycleExitSchema>;

const finestra = { months: z.number().int(), from: z.iso.date(), to: z.iso.date() };

export const LifecycleEntriesResponseSchema = z.object({ ...finestra, items: z.array(LifecycleEntrySchema), total: z.number().int() });
export type LifecycleEntriesResponse = z.infer<typeof LifecycleEntriesResponseSchema>;
export const LifecycleChangesResponseSchema = z.object({ ...finestra, items: z.array(LifecycleChangeSchema), total: z.number().int() });
export type LifecycleChangesResponse = z.infer<typeof LifecycleChangesResponseSchema>;
export const LifecycleExitsResponseSchema = z.object({ ...finestra, items: z.array(LifecycleExitSchema), total: z.number().int() });
export type LifecycleExitsResponse = z.infer<typeof LifecycleExitsResponseSchema>;

/**
 * Il piano della forza lavoro per unità organizzativa: com'è coperta oggi e come si è mossa nella
 * finestra. `net` = ingressi + trasferimenti in entrata − uscite − trasferimenti in uscita.
 */
export const WorkforcePlanUnitSchema = z.object({
  unitId: z.uuid(),
  unitName: z.string(),
  /** Posizioni attive dell'unità. */
  positions: z.number().int(),
  /** Posizioni con un titolare principale attivo. */
  filled: z.number().int(),
  vacant: z.number().int(),
  /** Persone con l'incarico principale attivo nell'unità. */
  headcount: z.number().int(),
  entries: z.number().int(),
  exits: z.number().int(),
  transfersIn: z.number().int(),
  transfersOut: z.number().int(),
  net: z.number().int(),
});
export type WorkforcePlanUnit = z.infer<typeof WorkforcePlanUnitSchema>;
export const WorkforcePlanResponseSchema = z.object({ ...finestra, items: z.array(WorkforcePlanUnitSchema), total: z.number().int() });
export type WorkforcePlanResponse = z.infer<typeof WorkforcePlanResponseSchema>;
