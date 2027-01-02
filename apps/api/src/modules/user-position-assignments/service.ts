/**
 * apps/api/src/modules/user-position-assignments/service.ts — Mandato K, G-1 (D4=B, F6).
 *
 * Le tre scritture (assegna/termina/trasferisci) creano SOLO una richiesta di approvazione
 * (`USER_POSITION_ASSIGNMENT`, approvals/effects/position-assignment.ts); nulla e' scritto in
 * `sys.sys_user_position_assignments` finche' non arriva la firma. Anti-enumerazione (pattern
 * gia' usato in S-4): una posizione o un incarico fuori dal tenant dell'attore rispondono 404,
 * mai 403 — non si conferma l'esistenza di un oggetto di un'altra azienda (I5).
 */
import { pool } from "../../db/client.js";
import { isPlatform, type ActorContext } from "../../lib/actor.js";
import { haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import { NotFoundError, ForbiddenError, ConflictError } from "../../errors/index.js";
import type {
  UserPositionAssignmentListQuery,
  AssignPositionBody,
  TerminatePositionAssignmentBody,
  TransferPositionAssignmentBody,
  CancelScheduledDecisionBody,
  ScheduledPositionDecision,
} from "@heuresys/shared";
import * as repo from "./repository.js";
import { approvalService } from "../approvals/service.js";
import {
  INCARICO_FINITO, NON_IN_ATTESA, PERSONA_USCITA, POSIZIONE_SPENTA, PRIMA_DELL_INIZIO, PRIMARY_GIA_ATTIVO, PRINCIPALE_SOVRAPPOSTO, SUCCESSIVO_APPROVATO,
  USER_POSITION_ASSIGNMENT, principaleCheSegue, principaleFinitoDopo,
} from "../approvals/effects/position-assignment.js";
import { avvisiDiUnaAssegnazione } from "../hierarchy-levels/service.js";

function tenantOf(actor: ActorContext): string {
  if (!actor.tenantId) throw new ForbiddenError("Tenant context required");
  return actor.tenantId;
}

function nessunApprovatore(): never {
  throw new ConflictError(
    "Nessun altro utente puo' approvare: manca chi detiene user_position_assignment:update in questo tenant",
    "POSITION_ASSIGNMENT_NO_APPROVER",
  );
}

async function approversFor(tenantId: string, actor: ActorContext): Promise<string[]> {
  const approvatori = await repo.findApproversInTenant(pool, tenantId, actor.userId);
  return approvatori.length === 0 ? nessunApprovatore() : approvatori;
}

/** Nemmeno la persona di cui si decide l'incarico è un approvatore (`approvals/regole.ts`). */
function tranne(approvatori: string[], personaId: string): string[] {
  const altri = approvatori.filter((id) => id !== personaId.toLowerCase());
  return altri.length === 0 ? nessunApprovatore() : altri;
}

/** L'incarico da cambiare: del proprio tenant, e non ancora finito. */
async function incaricoAttivo(tenantId: string, id: string) {
  const riga = await repo.findAssignmentById(pool, id);
  if (!riga || riga.tenantId !== tenantId) throw new NotFoundError("Assegnazione non trovata", "ASSIGNMENT_NOT_FOUND");
  if (riga.status !== "ACTIVE") throw new ConflictError("L'incarico e' gia' finito", INCARICO_FINITO);
  return riga;
}

const COSA_SI_ANNULLA: Record<ScheduledPositionDecision["action"], string> = {
  ASSIGN: "assegnazione", TERMINATE: "termine incarico", TRANSFER: "trasferimento",
};

export const userPositionAssignmentsService = {
  async list(actor: ActorContext, query: UserPositionAssignmentListQuery) {
    const tenantId = isPlatform(actor) ? undefined : tenantOf(actor);
    const res = await repo.listAssignments(pool, { ...(tenantId ? { tenantId } : {}), query });
    return { items: res.items, total: res.total, limit: query.limit, offset: query.offset };
  },

  /** Le decisioni approvate che aspettano la loro data e toccano questa posizione. */
  async scheduled(actor: ActorContext, positionId: string) {
    return { items: await repo.decisioniInAttesa(pool, haMandatoPiattaforma(actor) ? null : tenantOf(actor), { positionId }) };
  },

  async get(actor: ActorContext, id: string) {
    const row = await repo.findAssignmentById(pool, id);
    if (!row || (!isPlatform(actor) && row.tenantId !== tenantOf(actor))) {
      throw new NotFoundError("Assegnazione non trovata", "ASSIGNMENT_NOT_FOUND");
    }
    return row;
  },

  /** Propone una nuova assegnazione (nessuna riga preesistente). */
  async proposeAssign(actor: ActorContext, body: AssignPositionBody) {
    const tenantId = tenantOf(actor);
    const posizioneTenant = await repo.findPositionTenant(pool, body.positionId);
    if (!posizioneTenant || posizioneTenant !== tenantId) {
      throw new NotFoundError("Posizione non trovata", "POSITION_NOT_FOUND");
    }
    if (!(await repo.posizioneAttiva(pool, body.positionId))) {
      throw new ConflictError("La posizione non e' attiva", POSIZIONE_SPENTA);
    }
    if ((await repo.findUserTenant(pool, body.userId)) !== tenantId) throw new NotFoundError("Persona non trovata", "USER_NOT_FOUND");
    if (!(await repo.inForza(pool, body.userId))) throw new ConflictError("La persona non e' piu' in forza", PERSONA_USCITA);
    // Due incarichi principali negli stessi giorni non si approverebbero mai: si dice adesso.
    if (body.kind === "PRIMARY") {
      const finito = await principaleFinitoDopo(pool, body.userId, body.startDate);
      if (finito) throw new ConflictError(`La persona ha avuto un incarico principale fino al ${finito}`, PRINCIPALE_SOVRAPPOSTO);
      if (await repo.principaleDaChiudere(pool, body.userId, body.startDate)) {
        throw new ConflictError("La persona ha gia' un incarico principale in quei giorni", PRIMARY_GIA_ATTIVO);
      }
    }
    const approvatori = await approversFor(tenantId, actor);
    const richiesta = await approvalService.createRequest(actor, {
      title: `Assegnazione — persona → posizione (dal ${body.startDate})`,
      body: body.notes ?? null,
      resourceType: USER_POSITION_ASSIGNMENT,
      decisionPolicy: "ANY_OF",
      priority: "MEDIUM",
      approverUserIds: tranne(approvatori, body.userId),
      metadata: {
        action: "ASSIGN",
        userId: body.userId,
        positionId: body.positionId,
        kind: body.kind,
        fte: body.fte,
        startDate: body.startDate,
        notes: body.notes ?? null,
      },
    }, { tipoRiservato: true });
    // Principio gerarchia-livelli (#265): cosa succederebbe all'organigramma se la proposta fosse approvata. Avvisa, non blocca.
    const avvisiGerarchiaLivelli = await avvisiDiUnaAssegnazione(tenantId, { userId: body.userId, positionId: body.positionId });
    return { approvalRequestId: richiesta.approvalRequestId, status: richiesta.status, action: "ASSIGN" as const, avvisiGerarchiaLivelli };
  },

  /** Propone la chiusura dell'intervallo (I1: mai una DELETE). */
  async proposeTerminate(actor: ActorContext, id: string, body: TerminatePositionAssignmentBody) {
    const tenantId = tenantOf(actor);
    const riga = await incaricoAttivo(tenantId, id);
    if (body.endDate < riga.startDate) {
      throw new ConflictError(`L'incarico comincia il ${riga.startDate}: non puo' finire prima`, PRIMA_DELL_INIZIO);
    }
    const approvatori = await approversFor(tenantId, actor);
    const richiesta = await approvalService.createRequest(actor, {
      title: `Termine incarico — ${riga.userDisplayName ?? riga.userId} (al ${body.endDate})`,
      body: body.notes ?? null,
      resourceType: USER_POSITION_ASSIGNMENT,
      resourceId: riga.assignmentId,
      decisionPolicy: "ANY_OF",
      priority: "MEDIUM",
      approverUserIds: tranne(approvatori, riga.userId),
      metadata: { action: "TERMINATE", assignmentId: riga.assignmentId, endDate: body.endDate, notes: body.notes ?? null },
    }, { tipoRiservato: true });
    // Terminare un incarico non può introdurre un livello più alto sotto uno più basso: nessun avviso da calcolare.
    return { approvalRequestId: richiesta.approvalRequestId, status: richiesta.status, action: "TERMINATE" as const, avvisiGerarchiaLivelli: [] };
  },

  /** Propone: termina la riga corrente, apre la nuova (kind/fte ereditati dalla riga corrente). */
  async proposeTransfer(actor: ActorContext, id: string, body: TransferPositionAssignmentBody) {
    const tenantId = tenantOf(actor);
    const riga = await incaricoAttivo(tenantId, id);
    const posizioneTenant = await repo.findPositionTenant(pool, body.newPositionId);
    if (!posizioneTenant || posizioneTenant !== tenantId) {
      throw new NotFoundError("Posizione non trovata", "POSITION_NOT_FOUND");
    }
    // Approvata non si potrebbe applicare mai: si dice adesso.
    if (!(await repo.posizioneAttiva(pool, body.newPositionId))) {
      throw new ConflictError("La nuova posizione non e' attiva", POSIZIONE_SPENTA);
    }
    if (body.startDate <= riga.startDate) {
      throw new ConflictError(`L'incarico comincia il ${riga.startDate}: il trasferimento viene dopo`, PRIMA_DELL_INIZIO);
    }
    if (!(await repo.inForza(pool, riga.userId))) {
      throw new ConflictError("La persona non e' piu' in forza", PERSONA_USCITA);
    }
    const programmata = await repo.decisioneProgrammata(pool, riga.assignmentId);
    if (programmata) {
      throw new ConflictError(
        programmata.action === "TERMINATE"
          ? `L'incarico ha una chiusura approvata, con ultimo giorno ${programmata.data}`
          : `L'incarico ha gia' un trasferimento approvato, dal ${programmata.data}`,
        "POSITION_ASSIGNMENT_SCHEDULED");
    }
    const approvatori = await approversFor(tenantId, actor);
    const richiesta = await approvalService.createRequest(actor, {
      title: `Trasferimento — ${riga.userDisplayName ?? riga.userId} (dal ${body.startDate})`,
      body: body.notes ?? null,
      resourceType: USER_POSITION_ASSIGNMENT,
      resourceId: riga.assignmentId,
      decisionPolicy: "ANY_OF",
      priority: "MEDIUM",
      approverUserIds: tranne(approvatori, riga.userId),
      metadata: {
        action: "TRANSFER",
        assignmentId: riga.assignmentId,
        newPositionId: body.newPositionId,
        startDate: body.startDate,
        notes: body.notes ?? null,
      },
    }, { tipoRiservato: true });
    const avvisiGerarchiaLivelli = await avvisiDiUnaAssegnazione(tenantId, { userId: riga.userId, positionId: body.newPositionId, trasferimento: true });
    return { approvalRequestId: richiesta.approvalRequestId, status: richiesta.status, action: "TRANSFER" as const, avvisiGerarchiaLivelli };
  },

  /** Propone di annullare una decisione approvata che aspetta ancora la sua data. La firma un'altra persona, come le
   *  altre: chi l'ha chiesta non la disfa da solo. */
  async proposeCancel(actor: ActorContext, approvalRequestId: string, body: CancelScheduledDecisionBody) {
    const tenantId = tenantOf(actor);
    const [d] = await repo.decisioniInAttesa(pool, tenantId, { approvalRequestId });
    if (!d) throw new NotFoundError("Nessuna decisione in attesa con questa richiesta", "SCHEDULED_DECISION_NOT_FOUND");
    if (!d.canCancel) throw new ConflictError("La data e' arrivata: la decisione non si annulla piu'", NON_IN_ATTESA);
    if (d.cancelRequestId) throw new ConflictError("L'annullamento e' gia' stato proposto", "CANCELLATION_PENDING");
    const incarico = d.action === "ASSIGN" ? null : await repo.incaricoDellaDecisione(pool, approvalRequestId);
    if (incarico && !(await repo.inForza(pool, d.userId))) throw new ConflictError("La persona non e' piu' in forza", PERSONA_USCITA);
    const segue = incarico && (await principaleCheSegue(pool, incarico.assignmentId, incarico.finePrecedente));
    if (segue) throw new ConflictError(`Dal ${segue} la persona ha un nuovo incarico principale approvato: si annulla prima quello`, SUCCESSIVO_APPROVATO);
    const approvatori = await approversFor(tenantId, actor);
    const richiesta = await approvalService.createRequest(actor, {
      title: `Annullamento — ${COSA_SI_ANNULLA[d.action]} di ${d.userDisplayName ?? d.userId} (${d.action === "TERMINATE" ? "al" : "dal"} ${d.date})`,
      body: body.reason,
      resourceType: USER_POSITION_ASSIGNMENT,
      ...(incarico ? { resourceId: incarico.assignmentId } : {}),
      decisionPolicy: "ANY_OF",
      priority: "MEDIUM",
      approverUserIds: tranne(approvatori, d.userId),
      metadata: { action: "CANCEL", scheduledRequestId: approvalRequestId.toLowerCase(), userId: d.userId, reason: body.reason },
    }, { tipoRiservato: true });
    return { approvalRequestId: richiesta.approvalRequestId, status: richiesta.status, action: "CANCEL" as const, avvisiGerarchiaLivelli: [] };
  },
};
