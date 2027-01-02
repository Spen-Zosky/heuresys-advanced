/**
 * apps/api/src/modules/approvals/service.ts
 * 3.3 slice-D — generic approval runtime service + state machine.
 *
 * Tenant model (I5): a request belongs to ONE tenant, derived from its approvers
 * (all approvers must share a single tenant). A non-platform actor may only create
 * a request whose approvers are in the actor's own tenant. Reads are tenant-filtered
 * (PLATFORM_ADMIN cross-tenant). Decision authority is doubly gated: the approval:decide
 * permission (route) PLUS a data-layer check that the actor owns the PENDING step.
 *
 * Request status is re-derived from the steps on every decision, inside a transaction:
 *   ANY step REJECTED                       → REJECTED (terminal)
 *   ALL_OF AND every step APPROVED          → APPROVED (terminal)
 *   ANY_OF AND ≥1 step APPROVED             → APPROVED (terminal; PENDING siblings → SKIPPED)
 *   otherwise                               → stays PENDING
 *   APPROVED → APPLIED (explicit apply call only)
 *   APPROVED → REJECTED when the effect says it can never take place (the reason is written on the request)
 */
import { pool, withTransaction } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { isPlatform } from "../../lib/actor.js";
import { NotFoundError, ForbiddenError, ConflictError, ValidationError, ApiError } from "../../errors/index.js";
import { emitNotification } from "../../lib/notifications/emit.js";
import type {
  ApprovalRequest,
  ApprovalRequestDetail,
  ApprovalStep,
  ApprovalStepDetail,
  ApprovalRequestListItem,
  ApprovalListResponse,
  ApprovalStatus,
  ApprovalStepStatus,
  ApprovalDecisionPolicy,
  ApprovalPriority,
  CreateApprovalRequestBody,
  DecideApprovalStepBody,
  ApprovalListQuery,
} from "@heuresys/shared";
import * as repo from "./repository.js";
import { getApplyEffect } from "./effects/index.js";
import { decisioneSenzaEffetto } from "./effects/position-assignment.js";
import { messaggioDellAvviso } from "../../lib/notifications/messaggi.js";
import { regolaDi, personeCoinvolte } from "./regole.js";
import { resolveActivityScope } from "../../lib/scope/resolver.js";
import { haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import { isInFunctionalScope } from "../../lib/scope/functional.js";

export type { ActorContext };

const DEFAULT_LIST_LIMIT = 50;

function buildScope(a: ActorContext): repo.ScopeFilter {
  const platform = isPlatform(a);
  return { isPlatform: platform, tenantId: platform ? null : a.tenantId };
}

/**
 * F4 (#24, ADR-0027): the READ scope for approvals — `approval` is ACTIVITY-class, so it is
 * gated by the FUNCTIONAL axis (teams/processes I lead), not by the org chart.
 *
 * Applied to the read surface only (list + detail). The write paths keep their own
 * authorization — you may decide a step because it is ASSIGNED to you, and apply because you
 * hold the permission — so narrowing reads never blocks a legitimate decision. Before F4 the
 * read surface was tenant-wide: any holder of `approval:read` saw every request in the tenant.
 */
async function buildReadScope(a: ActorContext): Promise<repo.ScopeFilter> {
  const base = buildScope(a);
  const scope = await resolveActivityScope(pool, a);
  // `all` (platform) and `tenant` (HR mandate) keep the unrestricted view.
  if (scope.kind === "all" || scope.kind === "tenant") return base;
  return { ...base, visibleCreatorUserIds: scope.userIdAllowList, actorUserId: a.userId };
}

/* --- row → contract mappers ------------------------------------------------ */
const toRequest = (r: repo.ApprovalRequestRow): ApprovalRequest => ({
  approvalRequestId: r.approvalRequestId,
  tenantId: r.tenantId,
  title: r.title,
  body: r.body,
  resourceType: r.resourceType,
  resourceId: r.resourceId,
  status: r.status as ApprovalStatus,
  decisionPolicy: r.decisionPolicy as ApprovalDecisionPolicy,
  priority: r.priority as ApprovalPriority,
  metadata: r.metadata,
  resolvedAt: r.resolvedAt,
  appliedAt: r.appliedAt,
  createdAt: r.createdAt,
  createdBy: r.createdBy,
  updatedAt: r.updatedAt,
});

const toStep = (r: repo.ApprovalStepRow): ApprovalStep => ({
  approvalStepId: r.approvalStepId,
  requestId: r.requestId,
  tenantId: r.tenantId,
  approverUserId: r.approverUserId,
  ordinal: r.ordinal,
  levelPolicy: r.levelPolicy as ApprovalDecisionPolicy | null,
  status: r.status as ApprovalStepStatus,
  decisionComment: r.decisionComment,
  decidedAt: r.decidedAt,
  decidedBy: r.decidedBy,
  actingDelegationId: r.actingDelegationId,
  metadata: r.metadata,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

const toStepDetail = (r: repo.ApprovalStepDetailRow): ApprovalStepDetail => ({
  ...toStep(r),
  approverEmail: r.approverEmail,
  approverName: r.approverName,
  decidedByName: r.decidedByName,
});

const toListItem = (r: repo.ApprovalRequestListRow): ApprovalRequestListItem => ({
  ...toRequest(r),
  stepCount: r.stepCount,
  pendingStepCount: r.pendingStepCount,
  processId: r.processId,
  processName: r.processName,
  processStepId: r.processStepId,
  processStepName: r.processStepName,
  delegatedStepCount: r.delegatedStepCount,
  requesterName: r.requesterName,
});

interface ChainPlan {
  status: "PENDING" | "APPROVED" | "REJECTED";
  activeOrdinal?: number; // PENDING: the first in-progress level (its pending steps get the inbox)
  failedOrdinal?: number; // REJECTED: the level that failed (it + higher → SKIPPED)
}

/** Level-aware re-derivation of the request status (slice-2 ordered chain).
 *  Evaluates levels in ascending ordinal; per-level quorum = the step's level_policy
 *  (falls back to the request policy). A level FAILS (→ REJECTED) on ALL_OF any-reject or
 *  ANY_OF all-reject; SATISFIES on ALL_OF all-approved or ANY_OF any-approved; otherwise it
 *  is the active (in-progress) level. A single level reproduces slice-1 deriveStatus exactly. */
function deriveChain(requestPolicy: string, steps: repo.ApprovalStepRow[]): ChainPlan {
  const ordinals = [...new Set(steps.map((s) => s.ordinal))].sort((a, b) => a - b);
  for (const ord of ordinals) {
    const lvl = steps.filter((s) => s.ordinal === ord);
    const policy = lvl.find((s) => s.levelPolicy)?.levelPolicy ?? requestPolicy;
    const total = lvl.length;
    const approved = lvl.filter((s) => s.status === "APPROVED").length;
    const rejected = lvl.filter((s) => s.status === "REJECTED").length;
    const failed = policy === "ALL_OF" ? rejected > 0 : rejected === total;
    if (failed) return { status: "REJECTED", failedOrdinal: ord };
    const satisfied = policy === "ALL_OF" ? approved === total : approved > 0;
    if (satisfied) continue; // level done → evaluate the next
    return { status: "PENDING", activeOrdinal: ord }; // first level still open
  }
  return { status: "APPROVED" };
}

export const approvalService = {
  async createRequest(
    a: ActorContext,
    body: CreateApprovalRequestBody,
    /** Solo per i moduli che possiedono un tipo con una regola (`regole.ts`): mai dalla rotta generica. */
    interno: { tipoRiservato?: true } = {},
  ): Promise<ApprovalRequest> {
    // Una richiesta di un tipo con una regola (tutti quelli con un effetto) nasce solo dal modulo che ne controlla
    // la forma, sceglie gli approvatori e verifica chi chiede. Dalla rotta generica passano i tipi liberi e, per la
    // sola piattaforma, quelli che lo dichiarano.
    const regola = regolaDi(body.resourceType);
    if (regola && !interno.tipoRiservato && !(regola.creazione === "PIATTAFORMA" && haMandatoPiattaforma(a))) {
      throw new ForbiddenError(`resourceType ${body.resourceType} si crea solo dalla sua rotta dedicata`, "RESOURCE_TYPE_RESERVED");
    }
    // Normalize to canonical ordered levels (slice-1 flat approverUserIds = a single level).
    const rawLevels = body.levels ?? [{ approverUserIds: body.approverUserIds!, policy: undefined }];
    const levels = rawLevels.map((l) => ({ approverUserIds: [...new Set(l.approverUserIds)], policy: l.policy }));
    const allIds = levels.flatMap((l) => l.approverUserIds);
    // The 000132 UNIQUE(request, approver) means an approver may appear in only ONE level.
    if (new Set(allIds).size !== allIds.length) {
      throw new ValidationError({ approverUserIds: "An approver may appear in only one level" }, "Duplicate approver across levels");
    }
    // Resolve approvers + derive the request tenant (all approvers share one tenant — I5).
    const approvers = await repo.resolveApprovers(pool, allIds);
    if (approvers.length !== allIds.length) {
      throw new ValidationError({ approverUserIds: "One or more approvers do not exist" }, "Unknown approver");
    }
    const tenants = new Set(approvers.map((u) => u.tenantId));
    if (tenants.has(null)) {
      throw new ValidationError({ approverUserIds: "An approver has no tenant" }, "Approver without tenant");
    }
    if (tenants.size !== 1) {
      throw new ValidationError({ approverUserIds: "All approvers must belong to a single tenant" }, "Cross-tenant approvers");
    }
    const requestTenant = approvers[0]!.tenantId!;
    // Non-platform actors may only target their own tenant (I5).
    if (!isPlatform(a) && a.tenantId !== requestTenant) {
      throw new ForbiddenError("Approvers must be in your tenant", "CROSS_TENANT_APPROVER");
    }

    // Un passo che il suo approvatore non potrebbe decidere non deve nascere: resterebbe fermo.
    const coinvolte = await personeCoinvolte(pool, regola, {
      createdBy: a.userId, resourceId: body.resourceId ?? null, metadata: body.metadata ?? {},
    });
    if (approvers.some((u) => coinvolte.has(u.userId))) {
      throw new ConflictError("Chi chiede o è il destinatario della richiesta non può esserne l'approvatore", "APPROVER_IS_INVOLVED");
    }

    const requestPolicy = body.decisionPolicy ?? "ALL_OF";
    // Materialize steps: ordinal = 1-based level index; level_policy = explicit per-level
    // policy or NULL (→ falls back to the request policy at derive time).
    const stepInputs: repo.StepInput[] = levels.flatMap((l, i) =>
      l.approverUserIds.map((uid) => ({ approverUserId: uid, ordinal: i + 1, levelPolicy: l.policy ?? null })),
    );

    const request = await withTransaction(async (client) => {
      const req = await repo.insertRequest(client, {
        tenantId: requestTenant,
        title: body.title,
        body: body.body ?? null,
        resourceType: body.resourceType ?? null,
        resourceId: body.resourceId ?? null,
        decisionPolicy: requestPolicy,
        priority: body.priority ?? "MEDIUM",
        metadata: body.metadata ?? {},
        createdBy: a.userId,
      });
      const steps = await repo.insertSteps(client, req.approvalRequestId, requestTenant, stepInputs);
      // Deliver ONLY the first level's steps to their inbox; higher levels open as prior
      // levels are satisfied (slice-2). Single-level requests behave exactly as slice-1.
      for (const step of steps) {
        // approverUserId null (approvatore rimosso, #168) non capita su passi appena
        // creati, ma il tipo lo ammette: un passo orfano non ha nessuno da avvisare.
        if (step.ordinal !== 1 || step.approverUserId == null) continue;
        await emitNotification(client, {
          tenantId: step.tenantId,
          userId: step.approverUserId,
          type: "APPROVAL_REQUEST",
          subject: req.title,
          body: req.body,
          priority: req.priority as ApprovalPriority,
          resourceType: "APPROVAL_STEP",
          resourceId: step.approvalStepId,
          actionUrl: `/approvals/${req.approvalRequestId}?step=${step.approvalStepId}`,
          createdBy: a.userId,
          dedupe: true,
        });
      }
      return req;
    });
    return toRequest(request);
  },

  async listRequests(a: ActorContext, query: ApprovalListQuery): Promise<ApprovalListResponse> {
    const scope = await buildReadScope(a);
    const base = { status: query.status, resourceType: query.resourceType };
    const [page, processes] = await Promise.all([
      repo.listRequests(pool, scope, {
        ...base,
        processId: query.processId,
        processStepId: query.processStepId,
        limit: query.limit ?? DEFAULT_LIST_LIMIT,
        offset: query.offset ?? 0,
      }),
      repo.listProcessFacets(pool, scope, base),
    ]);
    // V-1 (D-27): `total` e' il conteggio dell'insieme filtrato, non la lunghezza della pagina.
    return { items: page.rows.map(toListItem), total: page.total, processes };
  },

  /**
   * ⭐ #143 F3 — il gate qui è PER-RECORD, non una lista.
   *
   * La lista (`buildReadScope`) materializza tutte le persone del proprio ambito funzionale
   * e le passa a SQL come array. Per **un solo** record quella forma dice la cosa giusta nel
   * modo sbagliato: la domanda non è «chi è nel mio ambito», è «questa persona ci sta?». È
   * la firma di `isInFunctionalScope`, che si dichiara «boolean form of
   * functionalScopeUserIds for per-record gates» e fino a qui non aveva un chiamante.
   *
   * ⚠ La regola resta **identica** a quella del frammento SQL che sostituisce, e va letta
   * per intero: si vede una richiesta se il suo autore è nel proprio ambito funzionale
   * **oppure** se si è approvatore di uno dei suoi passi. La seconda metà non è un di più —
   * senza, chi deve decidere non aprirebbe ciò su cui deve decidere.
   *
   * ⚠ E un autore `null` non è nell'ambito di nessuno: `created_by = ANY(array)` in SQL non
   * ha mai fatto passare un `NULL`, e qui la stessa cosa si legge invece di doverla dedurre
   * dalla semantica dei tre valori.
   */
  async getRequest(a: ActorContext, id: string): Promise<ApprovalRequestDetail> {
    const detail = await repo.findRequestDetail(pool, buildScope(a), id);
    if (!detail) throw new NotFoundError("Approval request");

    const scope = await resolveActivityScope(pool, a);
    if (scope.kind !== "all" && scope.kind !== "tenant") {
      const autore = detail.request.createdBy;
      const decidoIo = detail.steps.some((s) => s.approverUserId === a.userId);
      const nelMioAmbito =
        autore !== null && (await isInFunctionalScope(pool, a.userId, autore));
      // Un record fuori ambito non si distingue da uno che non esiste: 404, non 403.
      if (!nelMioAmbito && !decidoIo) throw new NotFoundError("Approval request");
    }

    const senzaEffetto = decisioneSenzaEffetto(detail.request.metadata);
    return {
      ...toRequest(detail.request),
      createdByEmail: detail.createdByEmail,
      steps: detail.steps.map(toStepDetail),
      notApplied: senzaEffetto && {
        text: senzaEffetto.motivo,
        message: messaggioDellAvviso("SYSTEM", senzaEffetto.oggetto, senzaEffetto.motivo),
      },
    };
  },

  /**
   * ADR-0051 — `onBehalf`: il passo si decide PER CONTO DI chi ha delegato. La validità della delega
   * (in vigore, in catena, tipo delegabile, il delegante può ancora decidere) la verifica il servizio
   * delle deleghe PRIMA di chiamare qui, dentro la stessa transazione; qui cambia solo di chi è il
   * passo (del delegante) e che cosa si firma (il delegato decide, la delega è il titolo).
   */
  async decideStep(
    a: ActorContext,
    requestId: string,
    stepId: string,
    body: DecideApprovalStepBody,
    onBehalf?: { delegationId: string; delegatorUserId: string; verifica: (client: import("pg").PoolClient, found: { resourceType: string | null; tenantProcessStepId: string | null }) => Promise<void> },
  ): Promise<ApprovalStep> {
    const scope = buildScope(a);
    const titolare = onBehalf ? onBehalf.delegatorUserId : a.userId;
    const decided = await withTransaction(async (client) => {
      const found = await repo.findStepWithRequest(client, scope, requestId, stepId);
      if (!found) throw new NotFoundError("Approval step");
      // Data-layer authority: you may only decide YOUR OWN step (necessary on top of the perm) —
      // or, with a delegation, the step of the person who delegated you.
      if (found.step.approverUserId !== titolare) {
        throw new ForbiddenError("Not your approval step", "PERMISSION_DENIED");
      }
      if (onBehalf) {
        await onBehalf.verifica(client, {
          resourceType: found.resourceType,
          tenantProcessStepId: found.tenantProcessStepId,
        });
      }
      if (found.requestStatus !== "PENDING") {
        throw new ConflictError("Request already resolved", "REQUEST_RESOLVED");
      }
      // Nessuno decide una richiesta che ha fatto o che lo riguarda, né da sé né attraverso un delegato.
      const richiesta = await repo.findRequestScoped(client, scope, requestId);
      if (!richiesta) throw new NotFoundError("Approval request");
      const coinvolte = await personeCoinvolte(client, regolaDi(richiesta.resourceType), richiesta);
      if (coinvolte.has(a.userId) || coinvolte.has(titolare)) {
        throw new ForbiddenError("Una richiesta che ti riguarda la decide un'altra persona", "OWN_REQUEST_DECISION");
      }
      // slice-2: the step's level must be ACTIVE (the MIN pending ordinal). A higher-level
      // approver cannot pre-decide before the prior levels resolve.
      const active = await repo.activePendingOrdinal(client, requestId);
      if (active !== null && found.step.ordinal !== active) {
        throw new ConflictError("This approval level is not yet active", "LEVEL_NOT_ACTIVE");
      }
      const newStatus = body.decision === "APPROVE" ? "APPROVED" : "REJECTED";
      const step = await repo.decideStepGuarded(
        client, stepId, newStatus, body.comment ?? null, a.userId, onBehalf?.delegationId ?? null,
        a.agente ? { codice: a.agente.codice, compito: a.agente.compito } : null,
      );
      if (!step) throw new ConflictError("This step was already decided", "ALREADY_DECIDED");

      await repo.markInboxReadForStep(client, stepId, titolare);

      // Re-derive the chain (level-aware) from all steps.
      const steps = await repo.loadSteps(client, requestId);
      const plan = deriveChain(found.requestPolicy, steps);
      if (plan.status === "REJECTED") {
        await repo.skipPendingGte(client, requestId, plan.failedOrdinal!); // failed level + higher → SKIPPED
        await repo.setRequestStatus(client, requestId, "REJECTED");
      } else if (plan.status === "APPROVED") {
        await repo.skipPendingGte(client, requestId, 1); // any leftover ANY_OF pending → SKIPPED
        await repo.setRequestStatus(client, requestId, "APPROVED");
      } else {
        // Still PENDING: a higher level may have just opened. Skip satisfied lower-level
        // siblings, then deliver the active level's pending steps to their inbox (dedupe →
        // already-notified steps are never re-notified, so level 1 stays put).
        await repo.skipPendingLt(client, requestId, plan.activeOrdinal!);
        const req = await repo.findRequestScoped(client, scope, requestId);
        const fresh = await repo.loadSteps(client, requestId);
        for (const s of fresh) {
          if (s.status !== "PENDING" || s.ordinal !== plan.activeOrdinal || s.approverUserId == null) continue;
          await emitNotification(client, {
            tenantId: s.tenantId,
            userId: s.approverUserId,
            type: "APPROVAL_REQUEST",
            subject: req?.title ?? "Approval required",
            body: req?.body ?? null,
            priority: (req?.priority as ApprovalPriority) ?? "MEDIUM",
            resourceType: "APPROVAL_STEP",
            resourceId: s.approvalStepId,
            actionUrl: `/approvals/${requestId}?step=${s.approvalStepId}`,
            createdBy: req?.createdBy ?? a.userId,
            dedupe: true,
          });
        }
      }
      return step;
    });
    return toStep(decided);
  },

  async applyRequest(a: ActorContext, id: string): Promise<ApprovalRequest> {
    const scope = buildScope(a);
    const current = await repo.findRequestScoped(pool, scope, id);
    if (!current) throw new NotFoundError("Approval request");
    if (current.status !== "APPROVED") {
      throw new ConflictError("Request is not in APPROVED state", "NOT_APPROVED");
    }
    // Ciò che solo la piattaforma può chiedere, solo la piattaforma lo porta a effetto, anche se la richiesta c'era già.
    const regola = regolaDi(current.resourceType);
    if (regola?.creazione === "PIATTAFORMA" && !haMandatoPiattaforma(a)) {
      throw new ForbiddenError(`resourceType ${current.resourceType} lo applica solo la piattaforma`, "PERMISSION_DENIED");
    }
    // slice-3a: markApplied + the dispatched apply-effect run in ONE transaction — a
    // handler throw rolls back the APPLIED flip (atomic). An unknown/null resource_type
    // has no handler → the apply stays a pure marker (backward-compatible).
    const applied = await withTransaction(async (client) => {
      const row = await repo.markApplied(client, id);
      if (!row) return null;
      // La stessa regola della decisione, ricontrollata prima dell'effetto: vale anche per ciò che è stato
      // approvato prima che la regola esistesse o per una strada diversa da `decideStep`.
      const coinvolte = await personeCoinvolte(client, regola, row);
      if (coinvolte.size > 0) {
        const decisi = (await repo.loadSteps(client, id)).filter((s) => s.status === "APPROVED");
        const daSolo = decisi.some((s) => [s.decidedBy, s.approverUserId].some((u) => u !== null && coinvolte.has(u)));
        if (daSolo || decisi.length === 0) {
          throw new ConflictError("La richiesta non è stata approvata da un'altra persona", "DECISION_NOT_INDEPENDENT");
        }
      }
      const handler = getApplyEffect(row.resourceType);
      if (handler) {
        try {
          if ((await handler(client, row)) === "CHIUSA") return repo.chiudiSenzaEffetto(client, id);
        } catch (err) {
          // Typed errors (e.g. APPLY_EFFECT_FAILED) propagate as-is; any other throw is
          // wrapped so the client gets a stable 409 instead of a leaked 500.
          if (err instanceof ApiError) throw err;
          throw new ConflictError(`Apply effect failed: ${(err as Error).message}`, "APPLY_EFFECT_FAILED");
        }
      }
      return row;
    });
    if (!applied) throw new ConflictError("Request is not in APPROVED state", "NOT_APPROVED");
    return toRequest(applied);
  },
};
