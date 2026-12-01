/**
 * packages/shared/src/schemas/benefits.ts — welfare e benefit del tenant, in sola lettura
 * (piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4c).
 *
 * Il catalogo dei piani sta in `sys.sys_benefit_plans` e le adesioni delle persone in
 * `sys.sys_user_benefit_enrollments` (migrazione 000553). La pagina legge i piani con le adesioni e il costo
 * per l'azienda, le adesioni persona per persona e le segnalazioni che l'agente ricava dal confronto con i
 * contratti: chi ha un contratto attivo e non ha un piano che spetta a tutti, chi ha un'adesione attiva e il
 * contratto cessato. Gli importi seguono la maschera della retribuzione (classe COMPENSATION).
 */
import { z } from "zod";

/** La natura di un piano: sanità integrativa, previdenza, pasti, assicurazione, mobilità, benessere, famiglia. */
export const BENEFIT_CATEGORIES = ["SANITA", "PREVIDENZA", "PASTI", "ASSICURAZIONE", "MOBILITA", "BENESSERE", "FAMIGLIA"] as const;
export type BenefitCategory = (typeof BENEFIT_CATEGORIES)[number];

/** AUTOMATICA: spetta a chi ha un contratto attivo; SU_ADESIONE: la persona sceglie se aderire. */
export const BENEFIT_ENROLLMENT_RULES = ["AUTOMATICA", "SU_ADESIONE"] as const;
export type BenefitEnrollmentRule = (typeof BENEFIT_ENROLLMENT_RULES)[number];

export const BENEFIT_ENROLLMENT_STATES = ["ATTIVA", "CESSATA", "RINUNCIATA"] as const;
export type BenefitEnrollmentState = (typeof BENEFIT_ENROLLMENT_STATES)[number];

export const BENEFIT_PLAN_STATES = ["ATTIVO", "RITIRATO"] as const;
export type BenefitPlanState = (typeof BENEFIT_PLAN_STATES)[number];

/** Le segnalazioni dell'agente: un piano che spetta e manca, un'adesione che sopravvive al contratto. */
export const BENEFIT_SIGNAL_KINDS = ["SENZA_PIANO_SPETTANTE", "ADESIONE_DOPO_CESSAZIONE"] as const;
export type BenefitSignalKind = (typeof BENEFIT_SIGNAL_KINDS)[number];

export const BenefitPlanSchema = z.object({
  planId: z.uuid(),
  /** Nome del piano in italiano e in inglese: la pagina mostra quello della lingua scelta. */
  name: z.string(),
  nameEn: z.string().nullable(),
  category: z.enum(BENEFIT_CATEGORIES),
  provider: z.string().nullable(),
  providerEn: z.string().nullable(),
  enrollmentRule: z.enum(BENEFIT_ENROLLMENT_RULES),
  /** Quota annua fissa a carico dell'azienda, per persona. */
  employerAnnualEur: z.number().nullable(),
  /** Quota a carico dell'azienda in percentuale della retribuzione annua lorda del contratto. */
  employerSalaryPct: z.number().nullable(),
  /** Quota annua a carico della persona. */
  employeeAnnualEur: z.number().nullable(),
  validFrom: z.iso.date(),
  validTo: z.iso.date().nullable(),
  activeEnrollments: z.number().int(),
  /** Costo annuo per l'azienda delle adesioni attive, senza le righe mascherate; null se non ce n'è nessuna visibile. */
  employerCostEur: z.number().nullable(),
  maskedRows: z.number().int(),
  status: z.enum(BENEFIT_PLAN_STATES),
});
export type BenefitPlan = z.infer<typeof BenefitPlanSchema>;

export const BenefitEnrollmentSchema = z.object({
  enrollmentId: z.uuid(),
  userId: z.uuid(),
  /** «Cognome, Nome», ordine fatto dall'API (R1). */
  userName: z.string().nullable(),
  unitName: z.string().nullable(),
  planId: z.uuid(),
  startDate: z.iso.date(),
  endDate: z.iso.date().nullable(),
  /** Costo annuo per l'azienda di questa adesione; null se mascherato o se l'adesione non è attiva. */
  employerCostEur: z.number().nullable(),
  masked: z.boolean(),
  status: z.enum(BENEFIT_ENROLLMENT_STATES),
});
export type BenefitEnrollment = z.infer<typeof BenefitEnrollmentSchema>;

export const BenefitSignalSchema = z.object({
  kind: z.enum(BENEFIT_SIGNAL_KINDS),
  userId: z.uuid(),
  userName: z.string().nullable(),
  unitName: z.string().nullable(),
  planId: z.uuid(),
  /** Data del fatto: inizio del contratto attivo, oppure cessazione del contratto. */
  since: z.iso.date().nullable(),
});
export type BenefitSignal = z.infer<typeof BenefitSignalSchema>;

export const BenefitsResponseSchema = z.object({
  totals: z.object({
    plans: z.number().int(),
    /** Persone del perimetro con un contratto attivo. */
    peopleUnderContract: z.number().int(),
    /** Persone con almeno un'adesione attiva. */
    enrolledPeople: z.number().int(),
    activeEnrollments: z.number().int(),
    employerCostEur: z.number().nullable(),
    maskedRows: z.number().int(),
    signals: z.number().int(),
  }),
  plans: z.array(BenefitPlanSchema),
  enrollments: z.array(BenefitEnrollmentSchema),
  signals: z.array(BenefitSignalSchema),
});
export type BenefitsResponse = z.infer<typeof BenefitsResponseSchema>;
