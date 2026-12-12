/**
 * packages/shared/src/schemas/mandatory-training.ts — la formazione obbligatoria del tenant, in sola lettura
 * (piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4).
 *
 * Le assegnazioni obbligatorie stanno già in `sys.sys_user_learning_assignments` (`is_mandatory`, scadenza,
 * stato): la pagina le legge, con lo stato di scadenza calcolato a oggi. Nessuna scrittura: un'assegnazione si
 * crea dove già si fa (iniziative formative e percorsi).
 */
import { z } from "zod";

/**
 * Lo stato di una voce rispetto alla scadenza, calcolato a oggi:
 * COMPLETATA, ESONERATA (stato WAIVED o CANCELLED), SCADUTA (scadenza passata e non completata),
 * IN_SCADENZA (entro 30 giorni), IN_CORSO, DA_INIZIARE (ancora solo assegnata).
 */
export const MANDATORY_TRAINING_STATES = ["COMPLETATA", "ESONERATA", "SCADUTA", "IN_SCADENZA", "IN_CORSO", "DA_INIZIARE"] as const;
export type MandatoryTrainingState = (typeof MANDATORY_TRAINING_STATES)[number];

/** Quali voci elencare: le aperte (tutto tranne completate ed esonerate), oppure tutte. */
export const MandatoryTrainingQuerySchema = z.object({
  view: z.enum(["open", "all"]).default("open"),
});
export type MandatoryTrainingQuery = z.infer<typeof MandatoryTrainingQuerySchema>;

export const MandatoryTrainingItemSchema = z.object({
  assignmentId: z.uuid(),
  userId: z.uuid(),
  /** «Cognome, Nome», ordine fatto dall'API (R1). */
  userName: z.string().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  /** Il corso o il percorso assegnato (titolo del modulo, o nome del percorso). */
  title: z.string().nullable(),
  kind: z.enum(["MODULO", "PERCORSO"]),
  deadline: z.iso.date().nullable(),
  /** Giorni alla scadenza (negativi se scaduta); null senza scadenza. */
  daysLeft: z.number().int().nullable(),
  state: z.enum(MANDATORY_TRAINING_STATES),
});
export type MandatoryTrainingItem = z.infer<typeof MandatoryTrainingItemSchema>;

export const MandatoryTrainingResponseSchema = z.object({
  /** I conteggi per stato su tutte le voci del perimetro, qualunque sia la vista. */
  totals: z.object({
    all: z.number().int(),
    people: z.number().int(),
    byState: z.record(z.enum(MANDATORY_TRAINING_STATES), z.number().int()),
  }),
  items: z.array(MandatoryTrainingItemSchema),
});
export type MandatoryTrainingResponse = z.infer<typeof MandatoryTrainingResponseSchema>;
