/**
 * @heuresys/shared — 3.3 BPM runtime, Slice D: generic approval runtime schemas.
 * Backs /v1/approvals/* over sys.sys_approval_requests + sys.sys_approval_steps.
 *
 * A generic, domain-agnostic approval runtime: an actor opens a request for a
 * polymorphic subject (resource_type/resource_id) and a list of approvers; one
 * step is materialized per approver; each pending step is delivered to the
 * approver's inbox (3.4 notification center) as an actionable task; on quorum
 * (ALL_OF / ANY_OF) the request reaches a terminal status and may be APPLIED.
 * All categorical fields are varchar+CHECK on the DB side (RD-08, never ENUM);
 * the enums below mirror those CHECK domains. Zod v4 API (z.uuid()/z.iso.datetime()).
 */
import { z } from "zod";
import { paginationFields } from "./_pagination.js";
import { StructuredMessageSchema } from "./me.js";

const META = z.record(z.string(), z.unknown());

/* --- enums (mirror DB CHECK domains) --------------------------------------- */
export const ApprovalStatusEnum = z.enum(["PENDING", "APPROVED", "REJECTED", "APPLIED"]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusEnum>;

export const ApprovalStepStatusEnum = z.enum(["PENDING", "APPROVED", "REJECTED", "SKIPPED"]);
export type ApprovalStepStatus = z.infer<typeof ApprovalStepStatusEnum>;

export const ApprovalDecisionPolicyEnum = z.enum(["ALL_OF", "ANY_OF"]);
export type ApprovalDecisionPolicy = z.infer<typeof ApprovalDecisionPolicyEnum>;

/** Aligns to the inbox priority domain so it passes straight to emitNotification. */
export const ApprovalPriorityEnum = z.enum(["INFO", "MEDIUM", "HIGH", "CRITICAL"]);
export type ApprovalPriority = z.infer<typeof ApprovalPriorityEnum>;

/* --- request / step rows --------------------------------------------------- */
export const ApprovalRequestSchema = z.object({
  approvalRequestId: z.uuid(),
  tenantId: z.uuid(),
  title: z.string(),
  body: z.string().nullable(),
  resourceType: z.string().nullable(),
  resourceId: z.uuid().nullable(),
  status: ApprovalStatusEnum,
  decisionPolicy: ApprovalDecisionPolicyEnum,
  priority: ApprovalPriorityEnum,
  metadata: META,
  resolvedAt: z.iso.datetime().nullable(),
  appliedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  createdBy: z.uuid().nullable(),
  updatedAt: z.iso.datetime(),
});
export type ApprovalRequest = z.infer<typeof ApprovalRequestSchema>;

/** The base step row (returned by the decide endpoint). */
export const ApprovalStepSchema = z.object({
  approvalStepId: z.uuid(),
  requestId: z.uuid(),
  tenantId: z.uuid(),
  // #168: null quando l'account dell'approvatore e' stato rimosso (FK SET NULL).
  // Il passo e' storia e sopravvive; l'identita' resta nel tombstone lato DB e
  // riaffiora in ApprovalStepDetail.approverEmail (COALESCE sullo snapshot).
  approverUserId: z.uuid().nullable(),
  ordinal: z.number().int(),
  levelPolicy: ApprovalDecisionPolicyEnum.nullable(), // slice-2: per-level quorum (null → request policy)
  status: ApprovalStepStatusEnum,
  decisionComment: z.string().nullable(),
  decidedAt: z.iso.datetime().nullable(),
  decidedBy: z.uuid().nullable(),
  /** ADR-0051 §5: la delega in forza della quale il passo è stato deciso («per conto di»); null se ha deciso l'approvatore. */
  actingDelegationId: z.uuid().nullable(),
  metadata: META,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ApprovalStep = z.infer<typeof ApprovalStepSchema>;

/** A step enriched with the approver's identity (for the ledger UI). */
export const ApprovalStepDetailSchema = ApprovalStepSchema.extend({
  approverEmail: z.string().nullable(),
  approverName: z.string().nullable(),
  /** V-3 (ADR-0051): chi ha deciso davvero; diverso dall'approvatore quando ha deciso un delegato «per conto di». */
  decidedByName: z.string().nullable(),
});
export type ApprovalStepDetail = z.infer<typeof ApprovalStepDetailSchema>;

/** Request + its full step ledger (GET /:id). */
export const ApprovalRequestDetailSchema = ApprovalRequestSchema.extend({
  createdByEmail: z.string().nullable(),
  steps: z.array(ApprovalStepDetailSchema),
  /** Perché la richiesta si è chiusa senza effetto, anche dopo l'approvazione; null se l'ha avuto o se aspetta ancora. */
  notApplied: z.object({ text: z.string(), message: StructuredMessageSchema.nullable() }).nullable(),
});
export type ApprovalRequestDetail = z.infer<typeof ApprovalRequestDetailSchema>;

/** List item: the request + derived step counts for the status badge. */
export const ApprovalRequestListItemSchema = ApprovalRequestSchema.extend({
  stepCount: z.number().int(),
  pendingStepCount: z.number().int(),
  /** V-3 (ADR-0049): il processo e l'attività a cui la richiesta appartiene; null se non nasce da un processo. */
  processId: z.uuid().nullable(),
  processName: z.string().nullable(),
  processStepId: z.uuid().nullable(),
  processStepName: z.string().nullable(),
  /** V-3 (ADR-0051): quanti passi ha deciso un delegato «per conto di» l'approvatore. */
  delegatedStepCount: z.number().int(),
  /** D3-02: chi ha chiesto, scritto «Cognome, Nome»; null se l'autore non c'è più. */
  requesterName: z.string().nullable(),
});
export type ApprovalRequestListItem = z.infer<typeof ApprovalRequestListItemSchema>;

/** V-3: un processo presente fra le richieste visibili (con lo stato filtrato), con le sue attività. */
export const ApprovalProcessFacetSchema = z.object({
  processId: z.uuid(),
  processName: z.string(),
  count: z.number().int().min(0),
  steps: z.array(z.object({ processStepId: z.uuid(), processStepName: z.string(), count: z.number().int().min(0) })),
});
export type ApprovalProcessFacet = z.infer<typeof ApprovalProcessFacetSchema>;

/**
 * V-1 (D-27): `total` è il numero di TUTTE le richieste che rispondono ai filtri, non la
 * lunghezza della pagina; `items` è la pagina chiesta con `limit` e `offset`.
 */
export const ApprovalListResponseSchema = z.object({
  items: z.array(ApprovalRequestListItemSchema),
  total: z.number().int().min(0),
  processes: z.array(ApprovalProcessFacetSchema),
});
export type ApprovalListResponse = z.infer<typeof ApprovalListResponseSchema>;

/* --- request bodies / params ----------------------------------------------- */
/** slice-2: one ordered level of an approval chain. policy falls back to the request decisionPolicy. */
export const ApprovalLevelInputSchema = z.object({
  approverUserIds: z.array(z.uuid()).min(1).max(50),
  policy: ApprovalDecisionPolicyEnum.optional(),
});
export type ApprovalLevelInput = z.infer<typeof ApprovalLevelInputSchema>;

export const CreateApprovalRequestBodySchema = z
  .object({
    title: z.string().min(1).max(255),
    body: z.string().max(8192).nullable().optional(),
    resourceType: z.string().max(64).nullable().optional(),
    resourceId: z.uuid().nullable().optional(),
    priority: ApprovalPriorityEnum.optional(),
    decisionPolicy: ApprovalDecisionPolicyEnum.optional(),
    /** B3 (#34): payload consumed by the apply-effect handler registered for
     *  `resourceType` (e.g. `{ archetypeKey }` for TENANT_MATERIALIZATION). The row and
     *  the read schema always had it; only the create path dropped it. */
    metadata: META.optional(),
    // slice-1 sugar: a single level of approvers. Mutually exclusive with `levels`.
    approverUserIds: z.array(z.uuid()).min(1).max(50).optional(),
    // slice-2: ordered multi-level chain (level 1 first; a level opens only once the prior is satisfied).
    levels: z.array(ApprovalLevelInputSchema).min(1).max(10).optional(),
  })
  .refine((b) => (b.approverUserIds ? 1 : 0) + (b.levels ? 1 : 0) === 1, {
    error: "Provide exactly one of approverUserIds (single level) or levels (ordered chain)",
  });
export type CreateApprovalRequestBody = z.infer<typeof CreateApprovalRequestBodySchema>;

/**
 * HEURESYS-AI-20261212, O1 — la proposta di modifica di un indicatore (`POST /v1/approvals/kpi-proposals`).
 * La crea la persona nella sua sessione, mai un gettone d'agente (decisione D-8, ADR-0050 D6); diventa una richiesta
 * con un solo passo assegnato a lei, applicata da un effetto deterministico. `versioneVista` è la versione
 * dell'indicatore che la persona aveva davanti quando ha consentito: se nel frattempo è cambiato, 409.
 */
export const CreateKpiProposalBodySchema = z.object({
  kpiDefinitionId: z.uuid(),
  modifiche: z
    .object({
      name: z.string().min(1).max(255).optional(),
      description: z.string().max(8192).nullable().optional(),
      formula: z.string().max(8192).nullable().optional(),
      unit: z.string().max(64).nullable().optional(),
      polarity: z.enum(["HIGHER_IS_BETTER", "LOWER_IS_BETTER", "TARGET_RANGE"]).optional(),
    })
    .strict(),
  motivo: z.string().min(1).max(2000),
  durataMinuti: z.number().int().min(1).max(7 * 24 * 60).optional(),
  versioneVista: z.string().min(1).max(64).optional(),
  origine: z.string().min(1).max(128).optional(),
});
export type CreateKpiProposalBody = z.infer<typeof CreateKpiProposalBodySchema>;

export const DecideApprovalStepBodySchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  comment: z.string().max(2000).nullable().optional(),
});
export type DecideApprovalStepBody = z.infer<typeof DecideApprovalStepBodySchema>;

export const ApprovalIdParamSchema = z.object({ id: z.uuid() });
export const ApprovalDecideParamsSchema = z.object({ id: z.uuid(), stepId: z.uuid() });

/** GET / list filter (admin tracking, tenant-scoped server-side). */
export const ApprovalListQuerySchema = z.object({
  status: ApprovalStatusEnum.optional(),
  resourceType: z.string().max(64).optional(),
  /** V-3: solo le richieste di un processo, o di una sua attività. */
  processId: z.uuid().optional(),
  processStepId: z.uuid().optional(),
  ...paginationFields(200, 50),
});
export type ApprovalListQuery = z.infer<typeof ApprovalListQuerySchema>;
