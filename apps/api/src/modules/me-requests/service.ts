/**
 * apps/api/src/modules/me-requests/service.ts — le richieste della persona (piano pagine mancanti, gruppo 4b).
 *
 * Una richiesta nasce come richiesta di approvazione (`approvalService.createRequest`, che applica I5): la nota
 * spese va al responsabile diretto, certificati e richieste generiche ai responsabili della Direzione HR: basta
 * che uno di loro approvi, ed è respinta solo se la respingono tutti (ANY_OF di `deriveChain`). Nessun effetto registrato: l'approvazione chiude la richiesta, il lavoro (il certificato, il
 * rimborso) lo fa chi decide. Chi chiede vede solo le proprie richieste (I17).
 */
import {
  EMPLOYEE_REQUEST_RESOURCE_TYPE,
  ME_CERTIFICATE_TYPES,
  ME_EXPENSE_CATEGORIES,
  type CreateMeRequestBody,
  type MeRequestItem,
  type MeRequestListResponse,
  type MeRequestSubmitted,
} from "@heuresys/shared";
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { ConflictError, ForbiddenError, ValidationError } from "../../errors/index.js";
import { approvalService } from "../approvals/service.js";
import { findPersonApproverUserId } from "../time-off/repository.js";
import { TIME_OFF_REQUEST } from "../approvals/effects/time-off-request.js";
import * as repo from "./repository.js";

const CERTIFICATI: Record<string, string> = {
  SERVIZIO: "certificato di servizio",
  RETRIBUZIONE: "certificato retributivo",
  CERTIFICAZIONE_UNICA: "Certificazione Unica",
};

const giornoIt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const euro = (n: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n);

/** Titolo (italiano, la lingua canonica del dato) e testo della richiesta di approvazione. */
function titoloETesto(b: CreateMeRequestBody): { title: string; body: string | null } {
  switch (b.kind) {
    case "CERTIFICATO":
      return { title: `Richiesta di ${CERTIFICATI[b.certificate] ?? "certificato"}`, body: b.note?.trim() || null };
    case "NOTA_SPESE":
      return { title: `Nota spese del ${giornoIt(b.expenseDate)}: ${euro(b.amountEur)}`, body: b.description };
    case "RICHIESTA_GENERICA":
      return { title: b.subject, body: b.description };
  }
}

export const meRequestsService = {
  async submit(actor: ActorContext, body: CreateMeRequestBody): Promise<MeRequestSubmitted> {
    if (!actor.tenantId) throw new ForbiddenError("A personal request needs a tenant", "TENANT_ID_REQUIRED");
    // Un giorno di margine sull'ora UTC: in Italia, subito dopo mezzanotte, «oggi» è già il giorno dopo.
    if (body.kind === "NOTA_SPESE" && body.expenseDate > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) {
      throw new ValidationError({ expenseDate: "an expense cannot be in the future" }, "Future expense date");
    }
    let approvatori: string[];
    if (body.kind === "NOTA_SPESE") {
      const manager = await findPersonApproverUserId(pool, actor.userId);
      approvatori = manager ? [manager] : [];
    } else {
      approvatori = await repo.hrManagersOf(pool, actor.tenantId, actor.userId);
    }
    if (approvatori.length === 0) {
      throw new ConflictError("No approver resolvable for this request", "NO_APPROVER_RESOLVABLE");
    }
    const { title, body: testo } = titoloETesto(body);
    const creata = await approvalService.createRequest(actor, {
      title,
      body: testo,
      resourceType: EMPLOYEE_REQUEST_RESOURCE_TYPE,
      priority: "MEDIUM",
      metadata: { subjectUserId: actor.userId, ...body },
      levels: [{ approverUserIds: approvatori, policy: "ANY_OF" }],
    }, { tipoRiservato: true });
    return {
      approvalRequestId: creata.approvalRequestId,
      status: creata.status,
      approverNames: await repo.namesOf(pool, approvatori),
    };
  },

  async listOwn(actor: ActorContext): Promise<MeRequestListResponse> {
    if (!actor.tenantId) throw new ForbiddenError("Personal requests need a tenant", "TENANT_ID_REQUIRED");
    const righe = await repo.listOwn(pool, actor.tenantId, actor.userId);
    const items: MeRequestItem[] = righe.map((r) => {
      const tipo = r.resourceType === TIME_OFF_REQUEST ? "FERIE_PERMESSI" : r.metadata["kind"];
      const kind = tipo === "CERTIFICATO" || tipo === "NOTA_SPESE" || tipo === "FERIE_PERMESSI" ? tipo : "RICHIESTA_GENERICA";
      const importo = r.metadata["amountEur"];
      const m = r.metadata;
      const testo = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : null);
      const tra = <T extends string>(k: string, ammessi: readonly T[]) => {
        const v = testo(k);
        return v !== null && (ammessi as readonly string[]).includes(v) ? (v as T) : null;
      };
      const giorno = (k: string) => {
        const v = testo(k);
        return v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
      };
      return {
        approvalRequestId: r.id,
        kind,
        title: r.title,
        certificate: kind === "CERTIFICATO" ? tra("certificate", ME_CERTIFICATE_TYPES) : null,
        category: kind === "NOTA_SPESE" ? tra("category", ME_EXPENSE_CATEGORIES) : null,
        expenseDate: kind === "NOTA_SPESE" ? giorno("expenseDate") : null,
        subject: kind === "RICHIESTA_GENERICA" ? testo("subject") : null,
        leaveType: kind === "FERIE_PERMESSI" ? testo("leaveType") : null,
        startDate: kind === "FERIE_PERMESSI" ? giorno("startDate") : null,
        endDate: kind === "FERIE_PERMESSI" ? giorno("endDate") : null,
        createdAt: r.createdAt,
        resolvedAt: r.resolvedAt,
        status: r.status,
        amountEur: kind === "NOTA_SPESE" && typeof importo === "number" ? importo : null,
        pendingApprovers: r.pendingApprovers,
      };
    });
    return { items, totals: { all: items.length, pending: items.filter((i) => i.status === "PENDING").length } };
  },
};
