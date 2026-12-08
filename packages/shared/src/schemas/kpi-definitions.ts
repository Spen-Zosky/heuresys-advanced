/**
 * packages/shared/src/schemas/kpi-definitions.ts
 * Schemas for /v1/kpi-definitions/* (sys.sys_kpi_definitions).
 * Same global+tenant visibility model as skills.
 */

import { z } from "zod";

import { paginationFields } from "./_pagination.js";
import { queryBoolean } from "./_query-boolean.js";
export const KPI_POLARITY_VALUES = ["HIGHER_IS_BETTER", "LOWER_IS_BETTER", "TARGET_RANGE"] as const;
/** Esportato come i pari (UserStatus, PositionCriticality, JobRoleSeniority):
 *  apps/web importa TIPI, non valori. */
export type KpiPolarity = (typeof KPI_POLARITY_VALUES)[number];
export const KpiPolaritySchema = z.enum(KPI_POLARITY_VALUES);

export const KpiDefinitionSchema = z.object({
  kpiDefinitionId: z.uuid(),
  tenantId: z.uuid().nullable(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  formula: z.string().nullable(),
  unit: z.string().nullable(),
  polarity: KpiPolaritySchema,
  isGlobal: z.boolean(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type KpiDefinition = z.infer<typeof KpiDefinitionSchema>;

export const KpiDefinitionListQuerySchema = z.object({
  // #196 — `z.coerce.boolean()` rendeva `?isGlobal=false` equivalente a `true`
  // (`Boolean("false")` e' `true`), quindi il filtro faceva il contrario di quello
  // che diceva. Le due specie di indicatori non erano distinguibili nemmeno
  // chiedendolo. → `_query-boolean.ts`
  isGlobal: queryBoolean().optional(),
  polarity: KpiPolaritySchema.optional(),
  search: z.string().min(1).max(255).optional(),
  ...paginationFields(200, 50),
});
export type KpiDefinitionListQuery = z.infer<typeof KpiDefinitionListQuerySchema>;

export const KpiDefinitionListResponseSchema = z.object({
  items: z.array(KpiDefinitionSchema),
  total: z.number().int().min(0),
});

export const CreateKpiDefinitionBodySchema = z.object({
  code: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
  description: z.string().max(2048).nullable().optional(),
  formula: z.string().max(2048).nullable().optional(),
  unit: z.string().max(64).nullable().optional(),
  polarity: KpiPolaritySchema.optional().default("HIGHER_IS_BETTER"),
  isGlobal: z.boolean().optional().default(false),
  tenantId: z.uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});
export type CreateKpiDefinitionBody = z.infer<typeof CreateKpiDefinitionBodySchema>;

export const UpdateKpiDefinitionBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2048).nullable().optional(),
  formula: z.string().max(2048).nullable().optional(),
  unit: z.string().max(64).nullable().optional(),
  polarity: KpiPolaritySchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type UpdateKpiDefinitionBody = z.infer<typeof UpdateKpiDefinitionBodySchema>;

export const KpiDefinitionIdParamSchema = z.object({ id: z.uuid() });

// ─────────────────────────────────────────────────────────────────────────────
// #31 (S1018) — KPI metrology: READ-only over the 000015 satellites
// (metric definitions, measurements, assessment-method & weighting-rule catalogs).
// CHECK enums mirror migration 000015.
// ─────────────────────────────────────────────────────────────────────────────

export const KpiMetricAggregationEnum = z.enum(["SUM","AVG","MIN","MAX","COUNT","RATIO","CUSTOM"]);
export const KpiMetricDefinitionSchema = z.object({
  metricId: z.uuid(),
  kpiId: z.uuid(),
  code: z.string(),
  name: z.string(),
  unit: z.string().nullable(),
  aggregation: KpiMetricAggregationEnum,
  createdAt: z.iso.datetime(),
});
export type KpiMetricDefinition = z.infer<typeof KpiMetricDefinitionSchema>;
export const KpiMetricListResponseSchema = z.object({
  items: z.array(KpiMetricDefinitionSchema), total: z.number().int().min(0),
});

export const KpiAssessmentMethodCodeEnum = z.enum(["DELTA_VS_TARGET","PERCENTILE","BANDED","LINEAR_SCORE","STEPPED"]);
export const KpiAssessmentMethodSchema = z.object({
  methodId: z.uuid(),
  code: KpiAssessmentMethodCodeEnum,
  name: z.string(),
  description: z.string().nullable(),
});
export type KpiAssessmentMethod = z.infer<typeof KpiAssessmentMethodSchema>;
export const KpiAssessmentMethodListResponseSchema = z.object({
  items: z.array(KpiAssessmentMethodSchema), total: z.number().int().min(0),
});

export const KpiWeightingRuleKindEnum = z.enum(["LINEAR","CAPPED","STEP"]);
export const KpiWeightingRuleSchema = z.object({
  ruleId: z.uuid(),
  code: z.string(),
  name: z.string(),
  kind: KpiWeightingRuleKindEnum,
  payload: z.record(z.string(), z.unknown()),
  description: z.string().nullable(),
});
export type KpiWeightingRule = z.infer<typeof KpiWeightingRuleSchema>;
export const KpiWeightingRuleListResponseSchema = z.object({
  items: z.array(KpiWeightingRuleSchema), total: z.number().int().min(0),
});

export const KpiMeasurementSchema = z.object({
  measurementId: z.uuid(),
  kpiId: z.uuid(),
  userId: z.uuid().nullable(),
  positionId: z.uuid().nullable(),
  periodStart: z.string(),
  periodEnd: z.string(),
  // Opzionali per la MASCHERATURA (#124): una misurazione con `userId` e' il
  // valore di quell'indicatore PER QUELLA PERSONA, classe EVALUATION. Sotto
  // mandato tecnico il valore viene tolto e dichiarato; periodo, indicatore e
  // soggetto restano, cosi' si sa CHE la misura esiste senza leggerla.
  value: z.number().optional(),
  unit: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  masked: z.array(z.string()).optional(),
  recordedAt: z.iso.datetime(),
});
export type KpiMeasurement = z.infer<typeof KpiMeasurementSchema>;
export const KpiMeasurementListQuerySchema = z.object({
  userId: z.uuid().optional(),
  positionId: z.uuid().optional(),
  ...paginationFields(200, 50),
});
export type KpiMeasurementListQuery = z.infer<typeof KpiMeasurementListQuerySchema>;
export const KpiMeasurementListResponseSchema = z.object({
  items: z.array(KpiMeasurementSchema), total: z.number().int().min(0),
});

// ── Import mensile delle misure dei KPI di business (scelta C di Enzo, 2026-12-08) ──
// Una riga = il valore di un indicatore per una posizione in un mese. Il codice
// della posizione e dell'indicatore sono quelli del tenant; il mese è AAAA-MM.
// `applica: false` (il default) è l'anteprima: dice che cosa succederebbe a ogni
// riga e non scrive niente; la scrittura parte solo con `applica: true`, chiesta
// dalla persona che ha visto l'anteprima (ADR-0063: nessuna scrittura senza conferma).
export const KPI_IMPORT_MAX_RIGHE = 2000;
export const KpiMeasurementImportRowSchema = z.object({
  kpiCode: z.string().trim().min(1).max(128),
  positionCode: z.string().trim().min(1).max(128),
  value: z.number().finite(),
  unit: z.string().trim().max(64).optional(),
  note: z.string().trim().max(500).optional(),
});
export type KpiMeasurementImportRow = z.infer<typeof KpiMeasurementImportRowSchema>;
export const KpiMeasurementImportBodySchema = z.object({
  /** Mese di riferimento, AAAA-MM: la misura vale dal primo all'ultimo giorno del mese. */
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  /** Da dove vengono i numeri (sistema, ufficio, file): resta nella misura. */
  origin: z.string().trim().min(1).max(200),
  /** Solo per il mandato di piattaforma, che non ha un tenant proprio. */
  tenantId: z.uuid().optional(),
  apply: z.boolean().default(false),
  /**
   * Quando le misure del lotto sono state registrate, se non adesso: serve a chi carica mesi
   * passati (una storia, un recupero) e vuole che la data di registrazione segua il fatto.
   * Non prima dell'ultimo giorno del mese e non nel futuro; senza, vale l'istante dell'import.
   */
  recordedAt: z.iso.datetime({ offset: true }).optional(),
  rows: z.array(KpiMeasurementImportRowSchema).min(1).max(KPI_IMPORT_MAX_RIGHE),
});
export type KpiMeasurementImportBody = z.infer<typeof KpiMeasurementImportBodySchema>;
export const KPI_IMPORT_ESITI = ["NUOVA", "AGGIORNATA", "UGUALE", "SCARTATA"] as const;
export const KpiMeasurementImportOutcomeSchema = z.object({
  row: z.number().int().min(1),
  kpiCode: z.string(),
  positionCode: z.string(),
  outcome: z.enum(KPI_IMPORT_ESITI),
  /** Codice del motivo per le righe scartate e per gli avvisi (per esempio SENZA_OBIETTIVO). */
  reason: z.string().nullable(),
  previousValue: z.number().nullable(),
  value: z.number(),
  target: z.number().nullable(),
});
export type KpiMeasurementImportOutcome = z.infer<typeof KpiMeasurementImportOutcomeSchema>;
export const KpiMeasurementImportResponseSchema = z.object({
  period: z.string(),
  applied: z.boolean(),
  /** Identificativo del lotto: con `applied` vero resta in ogni misura scritta e permette di annullarlo. */
  batchId: z.uuid(),
  counts: z.object({
    nuove: z.number().int(), aggiornate: z.number().int(), uguali: z.number().int(), scartate: z.number().int(),
  }),
  rows: z.array(KpiMeasurementImportOutcomeSchema),
});
export type KpiMeasurementImportResponse = z.infer<typeof KpiMeasurementImportResponseSchema>;
