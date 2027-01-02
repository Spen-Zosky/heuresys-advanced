/**
 * packages/shared/src/schemas/shifts.ts — turni e orari del tenant, in sola lettura (piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4).
 *
 * Non esiste una pianificazione dei turni: i turni si ricavano dalle presenze registrate
 * (`sys.sys_attendance`, entrata e uscita), arrotondate alla mezz'ora. Un turno è una coppia entrata-uscita
 * ricorrente; l'orario di una persona è il suo turno più frequente nella finestra, con ore, straordinari,
 * ore notturne e festive. Nessuna scrittura.
 */
import { z } from "zod";

export const SHIFTS_WINDOW_MONTHS = [1, 3, 6, 12] as const;

export const ShiftsQuerySchema = z.object({
  months: z.coerce.number().int().refine((m) => (SHIFTS_WINDOW_MONTHS as readonly number[]).includes(m), {
    message: "finestra ammessa: 1, 3, 6 o 12 mesi",
  }).default(3),
});
export type ShiftsQuery = z.infer<typeof ShiftsQuerySchema>;

/** Un turno: entrata e uscita arrotondate alla mezz'ora, nel formato HH:MM. */
export const ShiftPatternSchema = z.object({
  start: z.string(),
  end: z.string(),
  /** Giorni lavorati con questo turno nella finestra. */
  days: z.number().int(),
  people: z.number().int(),
});
export type ShiftPattern = z.infer<typeof ShiftPatternSchema>;

export const PersonScheduleSchema = z.object({
  userId: z.uuid(),
  /** «Cognome, Nome», ordine fatto dall'API (R1). */
  userName: z.string().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  /** Il turno più frequente della persona nella finestra; null se non ha entrate e uscite registrate. */
  usualStart: z.string().nullable(),
  usualEnd: z.string().nullable(),
  daysWorked: z.number().int(),
  remoteDays: z.number().int(),
  averageHours: z.number().nullable(),
  overtimeHours: z.number(),
  nightHours: z.number(),
  holidayHours: z.number(),
  /** Giorni con un turno diverso da quello abituale. */
  otherShiftDays: z.number().int(),
});
export type PersonSchedule = z.infer<typeof PersonScheduleSchema>;

export const ShiftsResponseSchema = z.object({
  months: z.number().int(),
  from: z.iso.date(),
  to: z.iso.date(),
  patterns: z.array(ShiftPatternSchema),
  people: z.array(PersonScheduleSchema),
});
export type ShiftsResponse = z.infer<typeof ShiftsResponseSchema>;
