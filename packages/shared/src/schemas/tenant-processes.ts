/**
 * packages/shared/src/schemas/tenant-processes.ts
 *
 * I processi del tenant (sys_tenant_processes) e la loro scheda strutturata: voce V4 del piano
 * docs/piani/PIANO_processi-e-progetti-sistematici_20261118.md.
 *
 * Un solo lessico (V3): il PROCESSO è del tenant, ha un livello (1 = processo, 2 = sottoprocesso,
 * 000498) e contiene ATTIVITÀ ordinate (sys_tenant_process_steps); le UNITÀ partecipano con un ruolo
 * (OWNER/CONTRIBUTOR/CONSULTED/INFORMED, la RACI); il PROCESSO DEL MODELLO è il catalogo da cui il
 * tenant è partito, un altro oggetto. La scheda è la stessa per la pagina e per l'agente (V8).
 */
import { z } from "zod";

export const TenantProcessExecutorKindSchema = z.enum(["POSIZIONE", "RUOLO", "AGENTE"]);
export const TenantProcessUnitRoleSchema = z.enum(["OWNER", "CONTRIBUTOR", "CONSULTED", "INFORMED"]);

export const TenantProcessListQuerySchema = z.object({
  /** 1 = i processi, 2 = i sottoprocessi; senza filtro, tutti e due. */
  level: z.coerce.number().int().min(1).max(2).optional(),
  parentId: z.uuid().optional(),
});
export type TenantProcessListQuery = z.infer<typeof TenantProcessListQuerySchema>;

export const TenantProcessIdParamSchema = z.object({ id: z.uuid() });

export const TenantProcessSummarySchema = z.object({
  processId: z.uuid(),
  tenantId: z.uuid(),
  tenantName: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  level: z.number().int().min(1).max(2),
  parentId: z.uuid().nullable(),
  parentName: z.string().nullable(),
  isActive: z.boolean(),
  /** la posizione che risponde del processo e chi la tiene oggi («Cognome, Nome») */
  ownerPositionId: z.uuid().nullable(),
  ownerPositionTitle: z.string().nullable(),
  ownerName: z.string().nullable(),
  /** il processo del modello da cui viene, se c'è */
  modelProcessName: z.string().nullable(),
  subprocessCount: z.number().int().min(0),
  /** le attività del processo, comprese quelle dei suoi sottoprocessi attivi */
  activityCount: z.number().int().min(0),
  unitCount: z.number().int().min(0),
  /** dalla scheda del catalogo (9/12): l'area (GOVERNO, OPERATIONS, ...) e il tipo (PRIMARIO, ...) */
  area: z.string().nullish(),
  kind: z.string().nullish(),
});
export type TenantProcessSummary = z.infer<typeof TenantProcessSummarySchema>;

export const TenantProcessListResponseSchema = z.object({
  items: z.array(TenantProcessSummarySchema),
  total: z.number().int().min(0),
});
export type TenantProcessListResponse = z.infer<typeof TenantProcessListResponseSchema>;

export const StepApqcKindSchema = z.enum(["ESATTO", "PIU_AMPIO", "PIU_RISTRETTO", "PARZIALE"]);
export const StepApqcMatchSchema = z.object({
  kind: StepApqcKindSchema,
  criterion: z.string(),
  source: z.enum(["PERSONA", "AGENTE"]),
  status: z.enum(["PROPOSTA", "APPROVATA"]),
});
export type StepApqcMatch = z.infer<typeof StepApqcMatchSchema>;

export const TenantProcessActivitySchema = z.object({
  activityId: z.uuid(),
  /** il processo (o sottoprocesso) a cui l'attività appartiene */
  processId: z.uuid(),
  ordinal: z.number().int().min(1),
  code: z.string(),
  name: z.string(),
  input: z.string().nullable(),
  output: z.string().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  /** la relazione dell'unità con l'organizzazione, LINEA o STAFF (convenzione line-staff dell'organigramma) */
  unitRelation: z.string().nullish(),
  executorKind: TenantProcessExecutorKindSchema.nullable(),
  /** la posizione, il ruolo o l'agente che esegue, scritto per esteso */
  executorName: z.string().nullable(),
  executorPositionId: z.uuid().nullable(),
  executorJobRoleId: z.uuid().nullable(),
  workNature: z.string().nullable(),
  deliveryModel: z.string().nullable(),
  typicalHoursPerCycle: z.number().nullable(),
  /** ADR-0061 D7: il codice APQC da cui l'attività viene (metadati del riempimento), se c'è */
  apqcCode: z.string().nullable(),
  /** ADR-0061 D7: il tipo di corrispondenza dichiarato; nullo = da dichiarare */
  apqcMatch: StepApqcMatchSchema.nullable(),
  /** dal catalogo (9/12), nella lingua della richiesta: che cosa fa, la natura del passo, liste di
   * ingressi, uscite e sistemi, le unità consultate e informate (codici), la decisione con i suoi
   * esiti (che portano a un'altra attività per codice, o a un processo) e il compito dell'agente. */
  description: z.string().nullish(),
  nature: z.string().nullish(),
  inputs: z.array(z.string()).optional(),
  outputs: z.array(z.string()).optional(),
  systems: z.array(z.string()).optional(),
  consulted: z.array(z.string()).optional(),
  informed: z.array(z.string()).optional(),
  decision: z.object({
    question: z.string(),
    outcomes: z.array(z.object({ outcome: z.string(), next: z.string() })),
  }).nullish(),
  agentTask: z.string().nullish(),
});
export type TenantProcessActivity = z.infer<typeof TenantProcessActivitySchema>;

export const TenantProcessParticipantSchema = z.object({
  userId: z.uuid(),
  fullName: z.string().nullable(),
  role: TenantProcessUnitRoleSchema,
});

export const TenantProcessUnitSchema = z.object({
  unitId: z.uuid(),
  unitName: z.string(),
  role: TenantProcessUnitRoleSchema,
  participants: z.array(TenantProcessParticipantSchema),
});
export type TenantProcessUnit = z.infer<typeof TenantProcessUnitSchema>;

export const TenantProcessKpiSchema = z.object({
  kpiId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  unit: z.string().nullable(),
  defaultTarget: z.number().nullable(),
  defaultWeight: z.number().nullable(),
});

export const TenantProcessSkillSchema = z.object({
  skillId: z.uuid(),
  name: z.string(),
  /** quante posizioni che eseguono attività del processo la richiedono */
  positions: z.number().int().min(0),
});

export const TenantProcessProjectSchema = z.object({
  projectId: z.uuid(),
  code: z.string(),
  name: z.string(),
  status: z.string(),
});

/** La scheda del processo dal catalogo (9/12), nella lingua della richiesta. I codici delle unità
 * si risolvono con `citedUnits` della scheda; i codici dei processi con `relatedProcesses`. */
export const TenantProcessCardSchema = z.object({
  purpose: z.string().nullable(),
  beneficiaries: z.array(z.string()),
  boundaries: z.object({ start: z.string().nullable(), end: z.string().nullable(), excludes: z.array(z.string()) }),
  triggers: z.array(z.string()),
  inputs: z.array(z.string()),
  outputs: z.array(z.string()),
  decisions: z.array(z.object({ decision: z.string(), unitCode: z.string().nullable(), position: z.string().nullable(), basis: z.string().nullable() })),
  risks: z.array(z.object({ risk: z.string(), control: z.string(), level: z.string().nullable(), unitCode: z.string().nullable() })),
  indicators: z.array(z.object({ name: z.string(), formula: z.string().nullable(), measure: z.string().nullable(), frequency: z.string().nullable(), direction: z.string().nullable() })),
  norms: z.array(z.object({ reference: z.string(), requirement: z.string().nullable() })),
  relations: z.array(z.object({ kind: z.string(), processCode: z.string(), what: z.string().nullable() })),
  exceptions: z.array(z.string()),
  skills: z.array(z.string()),
  sources: z.array(z.object({ kind: z.string().nullable(), reference: z.string() })),
});
export type TenantProcessCard = z.infer<typeof TenantProcessCardSchema>;

export const TenantProcessUnitRefSchema = z.object({ unitId: z.uuid(), name: z.string() });
export const TenantProcessRefSchema = z.object({ processId: z.uuid(), code: z.string(), name: z.string() });

export const TenantProcessSchedaSchema = z.object({
  process: TenantProcessSummarySchema,
  subprocesses: z.array(TenantProcessSummarySchema),
  /** le attività del processo e dei suoi sottoprocessi, in ordine di sottoprocesso e di passo */
  activities: z.array(TenantProcessActivitySchema),
  units: z.array(TenantProcessUnitSchema),
  kpis: z.array(TenantProcessKpiSchema),
  skills: z.array(TenantProcessSkillSchema),
  approvals: z.object({ pending: z.number().int().min(0), total: z.number().int().min(0) }),
  projects: z.array(TenantProcessProjectSchema),
  /** la scheda del catalogo, se il processo ne ha una (9/12) */
  card: TenantProcessCardSchema.nullish(),
  /** i codici di unità citati da scheda e attività, risolti nel tenant ("FILIALI" = le filiali, senza riga).
   * Il nome del campo non finisce in «Code»: il glossario inglese salta le chiavi che finiscono così. */
  citedUnits: z.record(z.string(), TenantProcessUnitRefSchema).optional(),
  /** i processi citati dalle relazioni e dagli esiti delle decisioni, per codice */
  relatedProcesses: z.record(z.string(), TenantProcessRefSchema).optional(),
});
export type TenantProcessScheda = z.infer<typeof TenantProcessSchedaSchema>;

// ── Il responsabile del processo (ADR-0060, piano docs/piani/PIANO_applet-assistente_20261118.md,
// voce P3). Prima di questa rotta `tenant_process_owner_position_id` si scriveva solo da script.
// L'annullamento è la stessa rotta con il valore precedente, che la risposta restituisce.
export type TenantProcessIdParam = z.infer<typeof TenantProcessIdParamSchema>;

export const TenantProcessSchema = z.object({
  id: z.uuid(),
  tenantId: z.uuid(),
  code: z.string(),
  name: z.string(),
  isActive: z.boolean(),
  ownerPositionId: z.uuid().nullable(),
  ownerPositionTitle: z.string().nullable(),
  /** Vero se la posizione responsabile ha almeno un titolare con assegnazione `ACTIVE`. */
  ownerCovered: z.boolean(),
});
export type TenantProcess = z.infer<typeof TenantProcessSchema>;

export const UpdateTenantProcessOwnerBodySchema = z.object({
  /** La posizione che risponde del processo, dello stesso tenant; `null` la toglie. */
  ownerPositionId: z.uuid().nullable(),
});
export type UpdateTenantProcessOwnerBody = z.infer<typeof UpdateTenantProcessOwnerBodySchema>;

export const UpdateTenantProcessOwnerResponseSchema = z.object({
  process: TenantProcessSchema,
  /** Il valore di prima: rimandarlo alla stessa rotta annulla la modifica. */
  previousOwnerPositionId: z.uuid().nullable(),
});
export type UpdateTenantProcessOwnerResponse = z.infer<typeof UpdateTenantProcessOwnerResponseSchema>;

/**
 * La matrice processi × unità (GET /v1/processes/matrice): righe = processi (e sottoprocessi sotto il
 * loro processo), colonne = unità che partecipano ad almeno un processo, celle = il ruolo RACI
 * dell'unità nel processo. Stessa mappa della corsa del datastore, sui dati vivi del tenant.
 */
export const TenantProcessMatrixQuerySchema = z.object({
  /** solo per un mandato di piattaforma; gli altri vedono il proprio tenant */
  tenantId: z.uuid().optional(),
});
export type TenantProcessMatrixQuery = z.infer<typeof TenantProcessMatrixQuerySchema>;

export const TenantProcessMatrixResponseSchema = z.object({
  tenantId: z.uuid().nullable(),
  processes: z.array(z.object({
    processId: z.uuid(),
    code: z.string(),
    name: z.string(),
    level: z.number().int().min(1).max(2),
    parentId: z.uuid().nullable(),
  })),
  units: z.array(z.object({ unitId: z.uuid(), name: z.string(), code: z.string().nullable() })),
  cells: z.array(z.object({
    processId: z.uuid(), unitId: z.uuid(), role: TenantProcessUnitRoleSchema,
    /** le attività che l'unità esegue nel processo e nei suoi sottoprocessi (9/12) */
    activityCount: z.number().int().min(0).optional(),
  })),
});
export type TenantProcessMatrixResponse = z.infer<typeof TenantProcessMatrixResponseSchema>;

/**
 * La mappa dei processi del tenant (GET /v1/processes/mappa, 9/12): ogni processo con area, tipo,
 * unità responsabile, sottoprocessi in ordine con le loro attività, quanti indicatori e le relazioni
 * con gli altri processi. Serve alla mappa d'insieme e al grafo delle relazioni.
 */
export const TenantProcessMapResponseSchema = z.object({
  tenantId: z.uuid().nullable(),
  processes: z.array(z.object({
    processId: z.uuid(),
    code: z.string(),
    name: z.string(),
    area: z.string().nullable(),
    kind: z.string().nullable(),
    ownerUnitName: z.string().nullable(),
    ownerPositionTitle: z.string().nullable(),
    activityCount: z.number().int().min(0),
    indicatorCount: z.number().int().min(0),
    subprocesses: z.array(z.object({ processId: z.uuid(), code: z.string(), name: z.string(), activityCount: z.number().int().min(0) })),
    relations: z.array(z.object({ kind: z.string(), processCode: z.string(), what: z.string().nullable() })),
  })),
});
export type TenantProcessMapResponse = z.infer<typeof TenantProcessMapResponseSchema>;

// ---------------------------------------------------------------------------------------------
// ADR-0061 D4, passo 2 (000507): le faccette di un processo del tenant. Vocabolario chiuso di
// piattaforma; ogni valore assegnato porta il criterio, la fonte (persona o agente) e lo stato
// (proposta dell'agente o approvata da chi ha il potere).
// ---------------------------------------------------------------------------------------------
export const ProcessFacetSchema = z.enum(["FINALITA", "BENEFICIARIO", "PERIMETRO", "MODALITA", "ATTIVAZIONE", "TECNOLOGIA", "STANDARDIZZAZIONE"]);
export type ProcessFacet = z.infer<typeof ProcessFacetSchema>;
export const ProcessFacetSourceSchema = z.enum(["PERSONA", "AGENTE"]);
export const ProcessFacetStatusSchema = z.enum(["PROPOSTA", "APPROVATA"]);

export const ProcessFacetValueSchema = z.object({
  facet: ProcessFacetSchema,
  code: z.string(),
  ordinal: z.number().int(),
  /** Il nome in italiano; `labelEn` è lo stesso in inglese: la pagina sceglie quello della sua lingua (N2). */
  label: z.string(),
  labelEn: z.string(),
  description: z.string(),
  descriptionEn: z.string(),
});
export type ProcessFacetValue = z.infer<typeof ProcessFacetValueSchema>;

export const ProcessFacetVocabularyResponseSchema = z.object({ items: z.array(ProcessFacetValueSchema) });
export type ProcessFacetVocabularyResponse = z.infer<typeof ProcessFacetVocabularyResponseSchema>;

export const TenantProcessFacetSchema = z.object({
  facet: ProcessFacetSchema,
  code: z.string(),
  /** Il nome del valore in italiano; `labelEn` in inglese (N2). */
  label: z.string(),
  labelEn: z.string(),
  criterion: z.string(),
  source: ProcessFacetSourceSchema,
  status: ProcessFacetStatusSchema,
  updatedAt: z.string(),
});
export type TenantProcessFacet = z.infer<typeof TenantProcessFacetSchema>;

export const TenantProcessFacetsResponseSchema = z.object({
  processId: z.uuid(),
  canEdit: z.boolean(),
  items: z.array(TenantProcessFacetSchema),
});
export type TenantProcessFacetsResponse = z.infer<typeof TenantProcessFacetsResponseSchema>;

export const TenantProcessFacetParamSchema = z.object({ id: z.uuid(), facet: ProcessFacetSchema });
export type TenantProcessFacetParam = z.infer<typeof TenantProcessFacetParamSchema>;

/** Sostituisce i valori di una faccetta: la lista vuota la toglie. Il criterio è obbligatorio se ci sono valori. */
export const PutTenantProcessFacetBodySchema = z.object({
  codes: z.array(z.string().min(1).max(32)).max(10),
  criterion: z.string().trim().max(2000).default(""),
}).refine((b) => b.codes.length === 0 || b.criterion.length > 0, { message: "Il criterio è obbligatorio", path: ["criterion"] });
export type PutTenantProcessFacetBody = z.infer<typeof PutTenantProcessFacetBodySchema>;

// ADR-0061 D7, passo 4 (000509): dichiarare il tipo di corrispondenza di un'attività con APQC.
export const StepApqcParamSchema = z.object({ id: z.uuid(), stepId: z.uuid() });
export type StepApqcParam = z.infer<typeof StepApqcParamSchema>;
export const PutStepApqcBodySchema = z.object({
  kind: StepApqcKindSchema,
  criterion: z.string().trim().min(1).max(2000),
});
export type PutStepApqcBody = z.infer<typeof PutStepApqcBodySchema>;
export const PutStepApqcResponseSchema = z.object({
  activityId: z.uuid(),
  apqcCode: z.string(),
  apqcMatch: StepApqcMatchSchema,
});
export type PutStepApqcResponse = z.infer<typeof PutStepApqcResponseSchema>;
