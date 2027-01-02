/**
 * apps/api/src/modules/approvals/effects/position-assignment.ts — Mandato K, G-1 (D4=B, F6).
 *
 * Il gesto "assegna / termina / trasferisci" persona↔posizione, copiato dall'idioma di
 * `applyTenantImportRun`: la firma e' la richiesta di approvazione `USER_POSITION_ASSIGNMENT`
 * (`metadata.action` sceglie fra ASSIGN/TERMINATE/TRANSFER); questo effetto scrive SOLO
 * all'approvazione, tutto nella stessa transazione. Nessuna DELETE mai (I1): terminare un
 * incarico chiude un intervallo (`end_date`), non cancella la riga.
 *
 * Ogni precondizione si RI-VERIFICA al momento dell'esecuzione, mai ereditata dalla proposta
 * (l'approvazione e' asincrona: nel frattempo la posizione puo' essere stata occupata, l'utente
 * disattivato). Le sentinelle che questo effetto rispetta per costruzione (misurate con
 * `chi_sorveglia.py` prima di scrivere, C1): `v_active_primary_assignment_per_user` (mai due
 * PRIMARY ACTIVE per lo stesso utente — TRANSFER chiude la vecchia PRIMA di aprire la nuova,
 * nella stessa transazione) e `v_tenant_boundary_violations` (l'assignment nasce sempre nel
 * tenant di utente e posizione, mai altrove).
 *
 * UN INCARICO NUOVO CON UNA DATA FUTURA non ha ancora una riga: scriverla adesso, ACTIVE, darebbe
 * subito posizione e accessi, e in un altro stato la conterebbero le letture che lo stato non lo
 * guardano. La decisione resta sulla richiesta approvata, in `metadata.programmata`, e la riga
 * nasce quando il giorno arriva, con lo stesso rito.
 *
 * LA DATA VALE. Una chiusura o un trasferimento con una data che deve ancora venire non cambia
 * niente all'approvazione: la riga resta ACTIVE, porta la sua `end_date` e, in
 * `metadata.programmato`, la decisione approvata. La applica quando il giorno arriva
 * `incarichi-programmati.ts`, nel rito orario delle approvazioni (`approvals:sla`). Lo stato non
 * si puo' scrivere in anticipo: quasi tutte le letture, perimetro e accessi compresi, guardano
 * solo `ACTIVE`, e la persona perdeva posizione e accessi il giorno della firma. «Ultimo giorno»
 * e' compreso: una chiusura con la data di oggi vale da domani. Una chiusura sostituisce la
 * decisione programmata, e se era un trasferimento, anche proposto dopo di lei, avvisa chi l'aveva
 * chiesto e approvato; un trasferimento non sostituisce niente, ne' una chiusura (chi se ne va
 * non resta perche' e' stato applicato dopo uno spostamento proposto prima) ne' un altro
 * trasferimento (sparirebbe senza che nessuno lo sappia).
 *
 * UNA DECISIONE CHE ASPETTA SI ANNULLA con un'altra richiesta (`action: CANCEL`), firmata come le altre: la riga
 * riprende la fine che aveva, e chi aveva deciso lo sa. UNA PROPOSTA CHE NON SI PUO' PIU' FARE non resta ferma:
 * `applicaIncaricoOChiudi` la chiude con il motivo, invece di rifiutare l'applicazione per sempre.
 */
import type { Pool, PoolClient } from "pg";
import type { ApprovalRequestRow } from "../repository.js";
import type { EsitoEffetto } from "./registry.js";
import { ConflictError } from "../../../errors/index.js";
import { OGGI_A_ROMA_SQL } from "../../../lib/date-only.js";
import { cognomeNomeSql } from "../../../lib/nome-persona-sql.js";
import { personaInForza } from "../../../lib/scope/persone.js";
import { emitNotification } from "../../../lib/notifications/emit.js";
import {
  testoAnnullamentoImpossibile, testoAssegnazioneAnnullata, testoChiusuraAnnullata, testoChiusuraAnticipata, testoTrasferimentoAnnullato,
  type CausaAssegnazioneAnnullata, type CausaChiusuraAnnullata, type CausaTrasferimentoAnnullato,
} from "../../../lib/notifications/messaggi.js";

type Db = Pick<Pool | PoolClient, "query">;

export const USER_POSITION_ASSIGNMENT = "USER_POSITION_ASSIGNMENT";

/**
 * Punto di sabotaggio dichiarato, per la prova che deve poter fallire (mandato K, G-1, passo
 * 67, "controprova eseguita, non pensata"): chiude la riga vecchia SENZA aprire la nuova, cosi'
 * il conteggio totale resta +0 invece di +1 — il test lo deve VEDERE, non presumerlo. Usato SOLO
 * dai test; in produzione vale sempre `false`.
 */
export const guasti = { transferNonApre: false };

type Action = "ASSIGN" | "TERMINATE" | "TRANSFER";

export interface AssignMeta {
  action: "ASSIGN";
  userId: string;
  positionId: string;
  kind: string;
  fte: number;
  startDate: string;
  notes: string | null;
  /** Presente quando la persona arriva da un'importazione firmata: la riga porta quell'origine, non «nativa». */
  importazione?: { tenantImportRunId: string; sourceExportId: string };
}
interface TerminateMeta {
  action: "TERMINATE";
  assignmentId: string;
  endDate: string;
  notes: string | null;
}
interface TransferMeta {
  action: "TRANSFER";
  assignmentId: string;
  newPositionId: string;
  startDate: string;
  notes: string | null;
}
export type Meta = AssignMeta | TerminateMeta | TransferMeta;

function fail(msg: string, code = "APPLY_EFFECT_FAILED"): never {
  throw new ConflictError(`USER_POSITION_ASSIGNMENT apply failed: ${msg}`, code);
}

export function parseMeta(m: Record<string, unknown>): Meta {
  const action = m["action"] as Action | undefined;
  if (action === "ASSIGN") {
    const { userId, positionId, kind, fte, startDate } = m;
    if (typeof userId !== "string" || typeof positionId !== "string") fail("metadata.userId/positionId missing");
    if (typeof kind !== "string" || typeof fte !== "number" || typeof startDate !== "string") fail("metadata.kind/fte/startDate missing");
    // il contratto accetta gli identificativi anche in maiuscolo, il database li scrive in minuscolo
    const imp = m["importazione"] as AssignMeta["importazione"];
    return {
      action, userId: userId.toLowerCase(), positionId: positionId.toLowerCase(), kind, fte, startDate,
      notes: typeof m["notes"] === "string" ? m["notes"] : null, ...(imp ? { importazione: imp } : {}),
    };
  }
  if (action === "TERMINATE") {
    const { assignmentId, endDate } = m;
    if (typeof assignmentId !== "string" || typeof endDate !== "string") fail("metadata.assignmentId/endDate missing");
    return { action, assignmentId, endDate, notes: typeof m["notes"] === "string" ? m["notes"] : null };
  }
  if (action === "TRANSFER") {
    const { assignmentId, newPositionId, startDate } = m;
    if (typeof assignmentId !== "string" || typeof newPositionId !== "string" || typeof startDate !== "string") {
      fail("metadata.assignmentId/newPositionId/startDate missing");
    }
    return { action, assignmentId, newPositionId, startDate, notes: typeof m["notes"] === "string" ? m["notes"] : null };
  }
  fail(`metadata.action sconosciuta: ${String(action)}`);
}

interface AssignmentRow {
  user_position_assignment_id: string;
  user_position_assignment_tenant_id: string;
  user_position_assignment_user_id: string;
  user_position_assignment_position_id: string;
  user_position_assignment_kind: string;
  user_position_assignment_fte: string;
  user_position_assignment_status: string;
  fine: string | null;
  programmato: (Record<string, unknown> & { action: Action; endDate?: string; startDate?: string }) | null;
}

/** Le assegnazioni principali già approvate che aspettano il loro giorno, per una persona. */
const ASSEGNAZIONI_IN_ATTESA = `sys.sys_approval_requests q
  WHERE q.approval_request_resource_type = '${USER_POSITION_ASSIGNMENT}'
    AND q.approval_request_metadata #>> '{programmata,userId}' = $1 AND q.approval_request_metadata #>> '{programmata,kind}' = 'PRIMARY'`;

/** La persona ha un incarico principale che nessuno ha chiuso: aspettare non serve. */
export const PRIMARY_GIA_ATTIVO = "POSITION_ASSIGNMENT_PRIMARY_ACTIVE";
/** In quei giorni la persona ha già avuto un altro incarico principale, poi finito. */
export const PRINCIPALE_SOVRAPPOSTO = "POSITION_ASSIGNMENT_OVERLAP";
export const PRIMA_DELL_INIZIO = "POSITION_ASSIGNMENT_BEFORE_START";
export const INCARICO_FINITO = "POSITION_ASSIGNMENT_ENDED";
export const PERSONA_USCITA = "POSITION_ASSIGNMENT_PERSON_LEFT";
export const POSIZIONE_SPENTA = "POSITION_NOT_ACTIVE";
export const SUCCESSIVO_APPROVATO = "POSITION_ASSIGNMENT_NEXT_SCHEDULED";
const SUPERATA = "POSITION_ASSIGNMENT_SUPERSEDED";
export const NON_IN_ATTESA = "POSITION_ASSIGNMENT_NOT_SCHEDULED";

/** L'ultimo giorno di un incarico principale già finito che arriva fino a `dal` o oltre; `null` se non ce n'è.
 *  Un incarico disdetto prima di cominciare non ha occupato nessun giorno. */
export async function principaleFinitoDopo(db: Db, userId: string, dal: string): Promise<string | null> {
  const r = await db.query<{ al: string | null }>(
    `SELECT to_char(max(user_position_assignment_end_date), 'YYYY-MM-DD') AS al FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_user_id = $1 AND user_position_assignment_kind = 'PRIMARY'
        AND user_position_assignment_status = 'ENDED' AND user_position_assignment_end_date >= $2::date
        AND NOT user_position_assignment_metadata ? 'disdetto'`,
    [userId, dal],
  );
  return r.rows[0]?.al ?? null;
}

type Quando = "PER_DOPO" | "SUBITO" | "IL_GIORNO";

/**
 * La persona e la posizione, rilette: valgono all'approvazione e il giorno. Un solo incarico
 * principale per volta: il nuovo comincia dopo l'ultimo giorno di quello di adesso.
 * `richiesta` è la richiesta che si sta applicando: la sua decisione in attesa non è un ostacolo.
 */
async function verificaAssegnazione(
  client: PoolClient, tenantId: string, meta: AssignMeta, richiesta: string | null, quando: Quando,
): Promise<void> {
  // Sotto lock: due assegnazioni principali della stessa persona si vedono una dopo l'altra.
  const utente = await client.query<{ user_status: string; user_tenant_id: string; in_forza: boolean }>(
    `SELECT u.user_status, u.user_tenant_id, ${personaInForza("u")} AS in_forza
       FROM sys.sys_users u WHERE u.user_id = $1 FOR NO KEY UPDATE OF u`,
    [meta.userId],
  );
  if (utente.rowCount !== 1 || utente.rows[0]!.user_tenant_id !== tenantId) fail("l'utente non esiste piu' in questo tenant", PERSONA_USCITA);
  if (!utente.rows[0]!.in_forza) fail("la persona non e' piu' in forza", PERSONA_USCITA);
  // Chi è sospeso il giorno in cui comincia prende il posto lo stesso: è in forza, e al rientro lo trova.
  if (quando !== "IL_GIORNO" && utente.rows[0]!.user_status !== "ACTIVE") fail("l'utente non e' ACTIVE: la proposta non descrive piu' la realta'");

  const posizione = await client.query<{ position_tenant_id: string; position_is_active: boolean }>(
    `SELECT position_tenant_id, position_is_active FROM sys.sys_positions WHERE position_id = $1`,
    [meta.positionId],
  );
  if (posizione.rowCount !== 1 || posizione.rows[0]!.position_tenant_id !== tenantId) fail("la posizione non esiste piu' in questo tenant", POSIZIONE_SPENTA);
  if (!posizione.rows[0]!.position_is_active) fail("la posizione non e' attiva", POSIZIONE_SPENTA);

  if (meta.kind !== "PRIMARY") return;
  const gia = await client.query<{ chiusura: string | null; prima: boolean }>(
    `SELECT CASE WHEN user_position_assignment_metadata #>> '{programmato,action}' = 'TERMINATE'
                 THEN to_char(user_position_assignment_end_date, 'YYYY-MM-DD') END AS chiusura,
            coalesce(user_position_assignment_end_date < $2::date, false) AS prima
       FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_user_id = $1
        AND user_position_assignment_kind = 'PRIMARY' AND user_position_assignment_status = 'ACTIVE'`,
    [meta.userId, meta.startDate],
  );
  for (const { chiusura, prima } of gia.rows) {
    if (!chiusura) fail("l'utente ha gia' un incarico PRIMARY attivo: usa TRANSFER, non ASSIGN", PRIMARY_GIA_ATTIVO);
    // Finito ma non ancora chiuso dal rito orario: si riprova al giro dopo.
    if (!prima || quando !== "PER_DOPO") fail(`l'incarico PRIMARY di adesso finisce il ${chiusura}: quello nuovo comincia dal giorno dopo`, "POSITION_ASSIGNMENT_ENDING");
  }
  const finito = await principaleFinitoDopo(client, meta.userId, meta.startDate);
  if (finito) fail(`la persona ha gia' avuto un incarico PRIMARY fino al ${finito}: quello nuovo comincia dal giorno dopo`, PRINCIPALE_SOVRAPPOSTO);
  const attesa = await client.query<{ dal: string }>(
    `SELECT q.approval_request_metadata #>> '{programmata,startDate}' AS dal FROM ${ASSEGNAZIONI_IN_ATTESA}
        AND q.approval_request_id IS DISTINCT FROM $2::uuid LIMIT 1`,
    [meta.userId, richiesta],
  );
  if (attesa.rows[0]) fail(`la persona ha gia' un incarico PRIMARY approvato, dal ${attesa.rows[0].dal}`, "POSITION_ASSIGNMENT_SCHEDULED");
}

async function assign(
  client: PoolClient, tenantId: string, meta: AssignMeta, richiesta: string | null, quando: Quando,
): Promise<void> {
  await verificaAssegnazione(client, tenantId, meta, richiesta, quando);
  await client.query(
    `INSERT INTO sys.sys_user_position_assignments
       (user_position_assignment_tenant_id, user_position_assignment_user_id, user_position_assignment_position_id,
        user_position_assignment_kind, user_position_assignment_fte, user_position_assignment_start_date,
        user_position_assignment_status, user_position_assignment_notes, origine_dato, user_position_assignment_metadata)
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, $8, $9::jsonb)`,
    [tenantId, meta.userId, meta.positionId, meta.kind, meta.fte, meta.startDate, meta.notes,
     meta.importazione ? "IMPORT" : "NATIVO", JSON.stringify(meta.importazione ?? {})],
  );
}

/** Lascia la decisione sulla richiesta approvata, fino al giorno in cui l'incarico comincia. */
async function programmaAssegnazione(
  client: PoolClient, tenantId: string, meta: AssignMeta, request: ApprovalRequestRow,
): Promise<void> {
  await verificaAssegnazione(client, tenantId, meta, request.approvalRequestId, "PER_DOPO");
  const upd = await client.query(
    `UPDATE sys.sys_approval_requests
        SET approval_request_metadata = approval_request_metadata || jsonb_build_object('programmata', $2::jsonb), updated_at = now()
      WHERE approval_request_id = $1`,
    [request.approvalRequestId, JSON.stringify(meta)],
  );
  if (upd.rowCount !== 1) fail("la richiesta non c'e' piu'");
}

/** Il giorno è arrivato, o non arriverà: la decisione esce dalla coda e sulla richiesta resta com'è finita. */
export async function concludiDecisione(client: PoolClient, richiesta: unknown, esito: EsitoDecisione): Promise<void> {
  await client.query(
    `UPDATE sys.sys_approval_requests
        SET approval_request_metadata = (approval_request_metadata - 'programmata') || jsonb_build_object('esitoProgrammata', $2::jsonb),
            updated_at = now()
      WHERE approval_request_id = $1`,
    [richiesta, JSON.stringify(esito)],
  );
}

export type EsitoDecisione = { esito: "APPLICATA" } | { esito: "ANNULLATA"; oggetto: string; motivo: string };

/** Perché una decisione approvata non ha avuto effetto: l'oggetto e il testo dell'avviso, come sono stati scritti. */
export function decisioneSenzaEffetto(metadata: Record<string, unknown>): { oggetto: string; motivo: string } | null {
  const e = metadata["esitoProgrammata"] as Partial<Record<"esito" | "oggetto" | "motivo", unknown>> | undefined;
  return e?.esito === "ANNULLATA" && typeof e.motivo === "string"
    ? { oggetto: typeof e.oggetto === "string" ? e.oggetto : "", motivo: e.motivo } : null;
}

/** Sotto lock: due decisioni applicate insieme si vedono una dopo l'altra. */
async function loadActive(client: PoolClient, tenantId: string, assignmentId: string): Promise<AssignmentRow> {
  const r = await client.query<AssignmentRow>(
    `SELECT user_position_assignment_id, user_position_assignment_tenant_id, user_position_assignment_user_id,
            user_position_assignment_position_id, user_position_assignment_kind, user_position_assignment_fte,
            user_position_assignment_status, to_char(user_position_assignment_end_date, 'YYYY-MM-DD') AS fine,
            user_position_assignment_metadata -> 'programmato' AS programmato
       FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_id = $1
        FOR UPDATE`,
    [assignmentId],
  );
  if (r.rowCount !== 1 || r.rows[0]!.user_position_assignment_tenant_id !== tenantId) fail("l'incarico non esiste piu' in questo tenant", INCARICO_FINITO);
  if (r.rows[0]!.user_position_assignment_status !== "ACTIVE") fail("l'incarico non e' piu' ACTIVE: la proposta non descrive piu' la realta'", INCARICO_FINITO);
  return r.rows[0]!;
}

/** La decisione non avrà effetto: resta scritto sulla richiesta, e lo sanno chi l'ha proposta e chi
 *  l'ha approvata. Torna il testo, per le note dell'incarico. */
async function nonSiFa(
  client: PoolClient, tenantId: string, richiesta: unknown, testo: { subject: string; body: string },
): Promise<string> {
  await concludiDecisione(client, richiesta, { esito: "ANNULLATA", oggetto: testo.subject, motivo: testo.body });
  await avvisaChiHaDeciso(client, tenantId, richiesta, testo);
  return testo.body;
}

/** Lo sanno chi ha proposto la decisione e chi l'ha approvata. */
async function avvisaChiHaDeciso(
  client: PoolClient, tenantId: string, richiesta: unknown, testo: { subject: string; body: string },
): Promise<void> {
  const r = await client.query<{ user_id: string }>(
    `SELECT created_by AS user_id FROM sys.sys_approval_requests WHERE approval_request_id = $1 AND created_by IS NOT NULL
      UNION
     SELECT approval_step_decided_by FROM sys.sys_approval_steps
      WHERE approval_step_request_id = $1 AND approval_step_status = 'APPROVED' AND approval_step_decided_by IS NOT NULL`,
    [richiesta],
  );
  // Niente `resourceType`: il vincolo della tabella non conosce le richieste, solo i loro passi.
  for (const { user_id } of r.rows) {
    await emitNotification(client, {
      tenantId, userId: user_id, type: "SYSTEM", ...testo, priority: "HIGH", actionUrl: `/approvals/${String(richiesta)}`,
    });
  }
}

/** La chiusura si è fatta, ma prima del giorno approvato: la decisione vale, e chi l'ha presa sa quando è finita. */
export async function avvisaChiusuraAnticipata(
  client: PoolClient, tenantId: string, programmato: Record<string, unknown>, finito: string,
): Promise<void> {
  const { persona, posizione } = await titolareE(client, programmato["assignmentId"], null);
  await avvisaChiHaDeciso(client, tenantId, programmato["approvalRequestId"],
    testoChiusuraAnticipata(persona, posizione, String(programmato["endDate"]), finito));
}

export async function avvisaAssegnazioneAnnullata(
  client: PoolClient, tenantId: string, meta: AssignMeta, richiesta: string, causa: CausaAssegnazioneAnnullata,
): Promise<string> {
  const chi = await client.query<{ persona: string | null; posizione: string | null }>(
    `SELECT (SELECT ${cognomeNomeSql("u")} FROM sys.sys_users u WHERE u.user_id = $1) AS persona,
            (SELECT position_title FROM sys.sys_positions WHERE position_id = $2) AS posizione`,
    [meta.userId, meta.positionId],
  );
  return nonSiFa(client, tenantId, richiesta,
    testoAssegnazioneAnnullata(chi.rows[0]?.persona ?? "", chi.rows[0]?.posizione ?? "", meta.startDate, causa));
}

export async function avvisaTrasferimentoAnnullato(
  client: PoolClient, tenantId: string, programmato: Record<string, unknown>, causa: CausaTrasferimentoAnnullato,
): Promise<string> {
  const { persona, posizione } = await titolareE(client, programmato["assignmentId"], programmato["newPositionId"]);
  return nonSiFa(client, tenantId, programmato["approvalRequestId"],
    testoTrasferimentoAnnullato(persona, posizione, String(programmato["startDate"]), causa));
}

async function avvisaChiusuraAnnullata(
  client: PoolClient, tenantId: string, programmato: Record<string, unknown>, causa: CausaChiusuraAnnullata,
): Promise<string> {
  const { persona, posizione } = await titolareE(client, programmato["assignmentId"], null);
  return nonSiFa(client, tenantId, programmato["approvalRequestId"],
    testoChiusuraAnnullata(persona, posizione, String(programmato["endDate"]), causa));
}

/** Il titolare di un incarico e una posizione, per nome: quella dell'incarico, se non se ne indica un'altra. */
async function titolareE(client: PoolClient, incarico: unknown, posizione: unknown): Promise<{ persona: string; posizione: string }> {
  const r = await client.query<{ persona: string | null; posizione: string | null }>(
    `SELECT ${cognomeNomeSql("u")} AS persona, p.position_title AS posizione
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
       LEFT JOIN sys.sys_positions p ON p.position_id = coalesce($2::uuid, a.user_position_assignment_position_id)
      WHERE a.user_position_assignment_id = $1`,
    [incarico, posizione],
  );
  return { persona: r.rows[0]?.persona ?? "", posizione: r.rows[0]?.posizione ?? "" };
}

async function terminate(client: PoolClient, tenantId: string, meta: TerminateMeta): Promise<void> {
  const riga = await loadActive(client, tenantId, meta.assignmentId);
  const upd = await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = 'ENDED',
            user_position_assignment_end_date = $2,
            user_position_assignment_notes = coalesce($3, user_position_assignment_notes),
            user_position_assignment_metadata = (user_position_assignment_metadata - 'programmato')
              || CASE WHEN user_position_assignment_start_date > ${OGGI_A_ROMA_SQL} THEN '{"disdetto": true}'::jsonb ELSE '{}'::jsonb END,
            updated_at = now()
      WHERE user_position_assignment_id = $1
        AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_start_date <= $2::date`,
    [riga.user_position_assignment_id, meta.endDate, meta.notes],
  );
  // lo stato e' gia' stato riletto sotto lock: resta la data
  if (upd.rowCount !== 1) fail("l'ultimo giorno precede l'inizio dell'incarico", PRIMA_DELL_INIZIO);
}

/** L'incarico da lasciare e la posizione da prendere, riletti: valgono all'approvazione e il giorno. */
async function verificaTrasferimento(client: PoolClient, tenantId: string, meta: TransferMeta): Promise<AssignmentRow> {
  const riga = await loadActive(client, tenantId, meta.assignmentId);
  // Prima la persona, come nel rito: chi è uscito libera il posto, qualunque cosa sia della posizione nuova.
  const inForza = await client.query(
    `SELECT 1 FROM sys.sys_users u WHERE u.user_id = $1 AND ${personaInForza("u")}`, [riga.user_position_assignment_user_id]);
  if (inForza.rowCount !== 1) fail("la persona non e' piu' in forza", PERSONA_USCITA);
  const posizione = await client.query<{ position_tenant_id: string; position_is_active: boolean }>(
    `SELECT position_tenant_id, position_is_active FROM sys.sys_positions WHERE position_id = $1`,
    [meta.newPositionId],
  );
  if (posizione.rowCount !== 1 || posizione.rows[0]!.position_tenant_id !== tenantId) fail("la nuova posizione non esiste piu' in questo tenant", POSIZIONE_SPENTA);
  if (!posizione.rows[0]!.position_is_active) fail("la nuova posizione non e' piu' attiva", POSIZIONE_SPENTA);
  return riga;
}

async function transfer(client: PoolClient, tenantId: string, meta: TransferMeta): Promise<void> {
  const riga = await verificaTrasferimento(client, tenantId, meta);

  // Prima si chiude la vecchia riga: cosi' non esiste mai un istante con due PRIMARY ACTIVE
  // per lo stesso utente (v_active_primary_assignment_per_user), nella stessa transazione.
  const chiusa = await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = 'ENDED',
            user_position_assignment_end_date = $2::date - 1,
            user_position_assignment_metadata = user_position_assignment_metadata - 'programmato',
            updated_at = now()
      WHERE user_position_assignment_id = $1
        AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_start_date < $2::date`,
    [riga.user_position_assignment_id, meta.startDate],
  );
  if (chiusa.rowCount !== 1) fail("il trasferimento deve cominciare dopo il primo giorno dell'incarico che si lascia", PRIMA_DELL_INIZIO);

  if (guasti.transferNonApre) return; // sabotaggio dichiarato: chiude senza aprire (solo test)

  await client.query(
    `INSERT INTO sys.sys_user_position_assignments
       (user_position_assignment_tenant_id, user_position_assignment_user_id, user_position_assignment_position_id,
        user_position_assignment_kind, user_position_assignment_fte, user_position_assignment_start_date,
        user_position_assignment_status, user_position_assignment_notes, origine_dato)
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, 'NATIVO')`,
    [tenantId, riga.user_position_assignment_user_id, meta.newPositionId, riga.user_position_assignment_kind,
     riga.user_position_assignment_fte, meta.startDate, meta.notes],
  );
}

/** La data della decisione se deve ancora venire, altrimenti `null`: si applica adesso. L'ultimo giorno
 *  di un incarico che finisce si lavora ancora; il primo di uno che comincia e' gia' il nuovo.
 *  Chiudere un incarico futuro nel giorno in cui comincerebbe e' disdirlo: vale subito. */
async function dataFutura(client: PoolClient, meta: Meta): Promise<string | null> {
  const [data, confronto] = meta.action === "TERMINATE" ? [meta.endDate, ">="] : [meta.startDate, ">"];
  const r = await client.query<{ data: string; futura: boolean }>(
    `SELECT to_char($1::date, 'YYYY-MM-DD') AS data,
            $1::date ${confronto} ${OGGI_A_ROMA_SQL}
              AND NOT ($2 AND EXISTS (SELECT 1 FROM sys.sys_user_position_assignments
                                       WHERE user_position_assignment_id = $3::uuid AND user_position_assignment_start_date = $1::date
                                         AND user_position_assignment_start_date > ${OGGI_A_ROMA_SQL})) AS futura`,
    [data, meta.action === "TERMINATE", meta.action === "ASSIGN" ? null : meta.assignmentId],
  );
  return r.rows[0]!.futura ? r.rows[0]!.data : null;
}

/** L'ultimo giorno della riga, dalla data della decisione (`$2`): chi si trasferisce finisce il giorno
 *  prima di cominciare altrove. */
const ULTIMO_GIORNO = { TERMINATE: "$2::date", TRANSFER: "$2::date - 1" } as const;

/** Scrive la decisione sulla riga e la lascia ACTIVE fino a quel giorno. */
async function programma(
  client: PoolClient, tenantId: string, meta: TerminateMeta | TransferMeta, data: string, request: ApprovalRequestRow,
): Promise<void> {
  // Una decisione che salta, o che qualcuno annulla, rimette la fine che l'incarico aveva gia': quella di prima
  // di ogni decisione, non quella scritta dalla decisione che questa sostituisce.
  const riga = meta.action === "TERMINATE" ? await loadActive(client, tenantId, meta.assignmentId) : await verificaTrasferimento(client, tenantId, meta);
  const finePrecedente = riga.programmato ? riga.programmato["finePrecedente"] ?? null : riga.fine;
  const decisione = meta.action === "TERMINATE" ? { ...meta, endDate: data, finePrecedente } : { ...meta, startDate: data, finePrecedente };
  const upd = await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_end_date = ${ULTIMO_GIORNO[meta.action]},
            user_position_assignment_metadata = user_position_assignment_metadata || jsonb_build_object('programmato', $3::jsonb),
            updated_at = now()
      WHERE user_position_assignment_id = $1
        AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_start_date <= ${ULTIMO_GIORNO[meta.action]}`,
    [meta.assignmentId, data, JSON.stringify({ ...decisione, approvalRequestId: request.approvalRequestId, propostaIl: request.createdAt })],
  );
  if (upd.rowCount !== 1) fail("la data precede l'inizio dell'incarico", PRIMA_DELL_INIZIO);
}

/** La fine che l'incarico `a` aveva prima della decisione programmata. Una fine gia' passata non si rimette: chi
 *  resta ne uscirebbe senza che nessuno l'abbia chiuso. */
export const FINE_DA_RIMETTERE = `CASE WHEN (a.user_position_assignment_metadata #>> '{programmato,finePrecedente}')::date >= ${OGGI_A_ROMA_SQL}
  THEN (a.user_position_assignment_metadata #>> '{programmato,finePrecedente}')::date END`;

/** Una decisione che non si fa: esce dalla coda e il motivo resta nelle note. Chi non e' piu' in forza
 *  lascia comunque la posizione (`chiudiAl`); chi lo e' resta dov'e', con la fine che aveva. */
export async function rinunciaAllaDecisione(
  client: PoolClient, tenantId: string, assignmentId: string, motivo: string, chiudiAl: string | null,
): Promise<void> {
  await loadActive(client, tenantId, assignmentId);
  await client.query(
    `UPDATE sys.sys_user_position_assignments a
        SET user_position_assignment_status = CASE WHEN $3::date IS NULL THEN 'ACTIVE' ELSE 'ENDED' END,
            user_position_assignment_end_date = coalesce($3::date, ${FINE_DA_RIMETTERE}),
            user_position_assignment_notes = concat_ws(' | ', user_position_assignment_notes, $2::text),
            user_position_assignment_metadata = user_position_assignment_metadata - 'programmato',
            updated_at = now()
      WHERE user_position_assignment_id = $1`,
    [assignmentId, motivo, chiudiAl],
  );
}

/** Il giorno in cui comincia un nuovo incarico principale, gia' approvato, della persona che tiene questo:
 *  solo se questo, finendo il giorno `fine` (`null`: mai), gli starebbe sopra. */
export async function principaleCheSegue(db: Db, assignmentId: string, fine: string | null): Promise<string | null> {
  const r = await db.query<{ dal: string }>(
    `SELECT q.approval_request_metadata #>> '{programmata,startDate}' AS dal
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_approval_requests q ON q.approval_request_resource_type = '${USER_POSITION_ASSIGNMENT}'
        AND q.approval_request_metadata #>> '{programmata,userId}' = a.user_position_assignment_user_id::text
        AND q.approval_request_metadata #>> '{programmata,kind}' = 'PRIMARY'
      WHERE a.user_position_assignment_id = $1 AND a.user_position_assignment_kind = 'PRIMARY'
        AND (q.approval_request_metadata #>> '{programmata,startDate}')::date <= coalesce($2::date, 'infinity'::date)
      LIMIT 1`,
    [assignmentId, fine],
  );
  return r.rows[0]?.dal ?? null;
}

/** Spostare in avanti la fine di un incarico principale oltre l'inizio del nuovo, gia' approvato, ne
 *  lascerebbe due negli stessi giorni, e il nuovo non partirebbe mai. */
async function nonScavalca(client: PoolClient, assignmentId: string, fine: string | null): Promise<void> {
  // lo stesso lock di chi assegna (`verificaAssegnazione`): le due decisioni si vedono una dopo l'altra
  await client.query(
    `SELECT 1 FROM sys.sys_users WHERE user_id = (SELECT user_position_assignment_user_id FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_id = $1) FOR NO KEY UPDATE`, [assignmentId]);
  const dal = await principaleCheSegue(client, assignmentId, fine);
  if (dal) fail(`la persona ha gia' un nuovo incarico PRIMARY approvato, dal ${dal}`, SUCCESSIVO_APPROVATO);
}

/** Annulla una decisione che aspetta ancora la sua data. Il giorno arrivato, anche se il rito orario non e'
 *  ancora passato, non si annulla piu' niente: si propone una decisione nuova. */
async function annulla(client: PoolClient, tenantId: string, richiesta: unknown): Promise<void> {
  const tardi = (): never => fail("la decisione non aspetta piu' la sua data", NON_IN_ATTESA);
  if (typeof richiesta !== "string") fail("metadata.scheduledRequestId missing");
  const incarico = await client.query<{ id: string }>(
    `SELECT user_position_assignment_id AS id FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_tenant_id = $1 AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_metadata #>> '{programmato,approvalRequestId}' = $2`,
    [tenantId, richiesta],
  );
  if (incarico.rows[0]) {
    const { user_position_assignment_id: id, programmato } = await loadActive(client, tenantId, incarico.rows[0].id);
    // fra la ricerca e il lock può essere arrivata una decisione nuova
    if (programmato?.["approvalRequestId"] !== richiesta || !(await dataFutura(client, parseMeta(programmato)))) return tardi();
    // Chi intanto è uscito non torna in servizio perché la sua uscita si annulla.
    const r = await client.query<{ in_forza: boolean; fine: string | null }>(
      `SELECT ${personaInForza("u")} AS in_forza, to_char(${FINE_DA_RIMETTERE}, 'YYYY-MM-DD') AS fine
         FROM sys.sys_user_position_assignments a JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_id = $1`, [id]);
    if (!r.rows[0]!.in_forza) fail("la persona non e' piu' in forza", PERSONA_USCITA);
    await nonScavalca(client, id, r.rows[0]!.fine);
    const motivo = programmato.action === "TERMINATE"
      ? await avvisaChiusuraAnnullata(client, tenantId, programmato, "ANNULLATA")
      : await avvisaTrasferimentoAnnullato(client, tenantId, programmato, "ANNULLATA");
    return rinunciaAllaDecisione(client, tenantId, id, motivo, null);
  }
  const nuova = await client.query<{ programmata: Record<string, unknown> }>(
    `SELECT approval_request_metadata -> 'programmata' AS programmata FROM sys.sys_approval_requests
      WHERE approval_request_id = $1 AND approval_request_tenant_id = $2 AND approval_request_metadata ? 'programmata' FOR UPDATE`,
    [richiesta, tenantId],
  );
  const meta = nuova.rows[0] && parseMeta(nuova.rows[0].programmata);
  if (meta?.action !== "ASSIGN" || !(await dataFutura(client, meta))) return tardi();
  await avvisaAssegnazioneAnnullata(client, tenantId, meta, richiesta, "ANNULLATA");
}

/** I rifiuti che nessuna attesa cambierà, e la causa da dire. Gli altri (persona sospesa, un'altra decisione in
 *  attesa, un incarico principale ancora da chiudere) si sciolgono: la richiesta resta da applicare. */
const DEFINITIVI = {
  ASSIGN: new Map<string, CausaAssegnazioneAnnullata>([
    [PERSONA_USCITA, "PERSONA"], [POSIZIONE_SPENTA, "POSIZIONE"], [PRINCIPALE_SOVRAPPOSTO, "SOVRAPPOSTO"]]),
  TRANSFER: new Map<string, CausaTrasferimentoAnnullato>([
    [PERSONA_USCITA, "PERSONA"], [POSIZIONE_SPENTA, "POSIZIONE"], [INCARICO_FINITO, "FINITO"], [PRIMA_DELL_INIZIO, "DATA"]]),
  TERMINATE: new Map<string, CausaChiusuraAnnullata>([
    [INCARICO_FINITO, "FINITO"], [SUPERATA, "SUPERATA"], [PRIMA_DELL_INIZIO, "DATA"]]),
};

/** Chiude la richiesta con il motivo. `false`: il rifiuto non è definitivo. */
async function chiudiSenzaEffetto(client: PoolClient, tenantId: string, request: ApprovalRequestRow, codice: string): Promise<boolean> {
  const richiesta = request.approvalRequestId;
  if (request.metadata["action"] === "CANCEL") {
    const causa = codice === NON_IN_ATTESA ? "TARDI" : codice === PERSONA_USCITA ? "PERSONA" : null;
    if (!causa) return false;
    const chi = await client.query<{ persona: string | null }>(
      `SELECT ${cognomeNomeSql("u")} AS persona FROM sys.sys_users u WHERE u.user_id = $1`, [request.metadata["userId"]]);
    await nonSiFa(client, tenantId, richiesta, testoAnnullamentoImpossibile(chi.rows[0]?.persona ?? "", causa));
    return true;
  }
  const meta = parseMeta(request.metadata);
  if (meta.action === "ASSIGN") {
    const causa = DEFINITIVI.ASSIGN.get(codice);
    if (causa) await avvisaAssegnazioneAnnullata(client, tenantId, meta, richiesta, causa);
    return causa !== undefined;
  }
  if (meta.action === "TERMINATE") {
    const causa = DEFINITIVI.TERMINATE.get(codice);
    if (causa) await avvisaChiusuraAnnullata(client, tenantId, { ...meta, approvalRequestId: richiesta }, causa);
    return causa !== undefined;
  }
  const causa = DEFINITIVI.TRANSFER.get(codice);
  if (!causa) return false;
  // Il savepoint ha lasciato il lock: se intanto è arrivata un'altra decisione, questa richiesta aspetta.
  if (causa === "PERSONA" && (await loadActive(client, tenantId, meta.assignmentId)).programmato) return false;
  const motivo = await avvisaTrasferimentoAnnullato(client, tenantId, { ...meta, approvalRequestId: richiesta }, causa);
  if (causa === "PERSONA") {
    // come nel rito: chi non è più in forza lascia comunque la posizione
    const oggi = await client.query<{ d: string }>(
      `SELECT to_char(greatest(user_position_assignment_start_date, ${OGGI_A_ROMA_SQL}), 'YYYY-MM-DD') AS d
         FROM sys.sys_user_position_assignments WHERE user_position_assignment_id = $1`, [meta.assignmentId]);
    await rinunciaAllaDecisione(client, tenantId, meta.assignmentId, motivo, oggi.rows[0]!.d);
  }
  return true;
}

/** L'effetto dell'approvazione: applica la decisione o, se non si potrà fare mai, chiude la richiesta. */
export async function applicaIncaricoOChiudi(client: PoolClient, request: ApprovalRequestRow): Promise<EsitoEffetto> {
  await client.query("SAVEPOINT incarico");
  try {
    await applyPositionAssignment(client, request);
  } catch (err) {
    if (!(err instanceof ConflictError) || !request.tenantId) throw err;
    await client.query("ROLLBACK TO SAVEPOINT incarico");
    if (await chiudiSenzaEffetto(client, request.tenantId, request, err.code)) return "CHIUSA";
    throw err;
  }
}

export async function applyPositionAssignment(client: PoolClient, request: ApprovalRequestRow): Promise<void> {
  const tenantId = request.tenantId;
  if (!tenantId) fail("la richiesta non ha un tenant");
  if (request.metadata["action"] === "CANCEL") return annulla(client, tenantId, request.metadata["scheduledRequestId"]);
  const meta = parseMeta(request.metadata);
  if (meta.action === "TRANSFER") {
    const { programmato } = await loadActive(client, tenantId, meta.assignmentId);
    if (programmato?.action === "TERMINATE") fail(`l'incarico ha una chiusura approvata, con ultimo giorno ${programmato.endDate}`, "POSITION_ASSIGNMENT_SCHEDULED");
    if (programmato) fail(`l'incarico ha gia' un trasferimento approvato, dal ${programmato.startDate}`, "POSITION_ASSIGNMENT_SCHEDULED");
  }
  if (meta.action === "TERMINATE") {
    const { programmato } = await loadActive(client, tenantId, meta.assignmentId);
    if (programmato?.action === "TRANSFER") await avvisaTrasferimentoAnnullato(client, tenantId, programmato, "CHIUSURA");
    // Fra due chiusure vale quella proposta dopo, anche quando le si applica nell'ordine contrario.
    const propostaIl = programmato?.["propostaIl"];
    if (programmato?.action === "TERMINATE" && typeof propostaIl === "string" && Date.parse(request.createdAt) < Date.parse(propostaIl)) {
      fail(`questa proposta e' precedente alla chiusura gia' approvata, con ultimo giorno ${programmato.endDate}: se la data cambia, va riproposta`, SUPERATA);
    }
  }
  const data = await dataFutura(client, meta);
  if (meta.action === "TERMINATE") await nonScavalca(client, meta.assignmentId, meta.endDate);
  if (!data) return applicaAdesso(client, tenantId, meta);
  if (meta.action === "ASSIGN") return programmaAssegnazione(client, tenantId, { ...meta, startDate: data }, request);
  return programma(client, tenantId, meta, data, request);
}

/** Scrive l'effetto senza guardare la data: l'hanno gia' guardata l'approvazione o il rito orario. */
export async function applicaAdesso(
  client: PoolClient, tenantId: string, meta: Meta, programmata: { richiesta: string } | null = null,
): Promise<void> {
  if (meta.action === "ASSIGN") await assign(client, tenantId, meta, programmata?.richiesta ?? null, programmata ? "IL_GIORNO" : "SUBITO");
  else if (meta.action === "TERMINATE") await terminate(client, tenantId, meta);
  else await transfer(client, tenantId, meta);

  // POST-CONDIZIONE: nessun utente con due PRIMARY ACTIVE nel tenant appena toccato (protegge
  // cio' che NON doveva cambiare — la stessa sentinella di produzione, in transazione).
  const doppi = await client.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM (
        SELECT user_position_assignment_user_id
          FROM sys.sys_user_position_assignments
         WHERE user_position_assignment_tenant_id = $1
           AND user_position_assignment_kind = 'PRIMARY' AND user_position_assignment_status = 'ACTIVE'
         GROUP BY user_position_assignment_user_id
        HAVING count(*) > 1
     ) x`,
    [tenantId],
  );
  if (Number(doppi.rows[0]?.n ?? 0) !== 0) fail("post-condizione violata: un utente risulta con due incarichi PRIMARY attivi");
}
