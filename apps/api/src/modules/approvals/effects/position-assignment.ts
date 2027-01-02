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
 */
import type { PoolClient } from "pg";
import type { ApprovalRequestRow } from "../repository.js";
import { ConflictError } from "../../../errors/index.js";
import { OGGI_A_ROMA_SQL } from "../../../lib/date-only.js";
import { cognomeNomeSql } from "../../../lib/nome-persona-sql.js";
import { personaInForza } from "../../../lib/scope/persone.js";
import { emitNotification } from "../../../lib/notifications/emit.js";
import {
  testoAssegnazioneAnnullata, testoTrasferimentoAnnullato, type CausaAssegnazioneAnnullata, type CausaTrasferimentoAnnullato,
} from "../../../lib/notifications/messaggi.js";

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
    return { action, userId: userId.toLowerCase(), positionId: positionId.toLowerCase(), kind, fte, startDate, notes: typeof m["notes"] === "string" ? m["notes"] : null };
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
  const utente = await client.query<{ user_status: string; user_tenant_id: string }>(
    `SELECT user_status, user_tenant_id FROM sys.sys_users WHERE user_id = $1 FOR NO KEY UPDATE`,
    [meta.userId],
  );
  if (utente.rowCount !== 1 || utente.rows[0]!.user_tenant_id !== tenantId) fail("l'utente non esiste piu' in questo tenant");
  // Chi è sospeso il giorno in cui comincia prende il posto lo stesso: è in forza, e al rientro lo trova.
  if (quando !== "IL_GIORNO" && utente.rows[0]!.user_status !== "ACTIVE") fail("l'utente non e' ACTIVE: la proposta non descrive piu' la realta'");

  const posizione = await client.query<{ position_tenant_id: string; position_is_active: boolean }>(
    `SELECT position_tenant_id, position_is_active FROM sys.sys_positions WHERE position_id = $1`,
    [meta.positionId],
  );
  if (posizione.rowCount !== 1 || posizione.rows[0]!.position_tenant_id !== tenantId) fail("la posizione non esiste piu' in questo tenant");
  if (!posizione.rows[0]!.position_is_active) fail("la posizione non e' attiva", "POSITION_NOT_ACTIVE");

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
        user_position_assignment_status, user_position_assignment_notes, origine_dato)
     VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', $7, 'NATIVO')`,
    [tenantId, meta.userId, meta.positionId, meta.kind, meta.fte, meta.startDate, meta.notes],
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
export async function concludiAssegnazione(client: PoolClient, richiesta: string, esito: Record<string, string>): Promise<void> {
  await client.query(
    `UPDATE sys.sys_approval_requests
        SET approval_request_metadata = (approval_request_metadata - 'programmata') || jsonb_build_object('esitoProgrammata', $2::jsonb),
            updated_at = now()
      WHERE approval_request_id = $1`,
    [richiesta, JSON.stringify(esito)],
  );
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
  if (r.rowCount !== 1 || r.rows[0]!.user_position_assignment_tenant_id !== tenantId) fail("l'incarico non esiste piu' in questo tenant");
  if (r.rows[0]!.user_position_assignment_status !== "ACTIVE") fail("l'incarico non e' piu' ACTIVE: la proposta non descrive piu' la realta'");
  return r.rows[0]!;
}

/** La richiesta risulta applicata: senza un avviso, chi l'ha proposta e chi l'ha approvata non
 *  saprebbero che la decisione non ha avuto effetto. */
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

/** Torna il testo dell'avviso, per la traccia sulla richiesta. */
export async function avvisaAssegnazioneAnnullata(
  client: PoolClient, tenantId: string, meta: AssignMeta, richiesta: string, causa: CausaAssegnazioneAnnullata,
): Promise<string> {
  const chi = await client.query<{ persona: string | null; posizione: string | null }>(
    `SELECT (SELECT ${cognomeNomeSql("u")} FROM sys.sys_users u WHERE u.user_id = $1) AS persona,
            (SELECT position_title FROM sys.sys_positions WHERE position_id = $2) AS posizione`,
    [meta.userId, meta.positionId],
  );
  const testo = testoAssegnazioneAnnullata(chi.rows[0]?.persona ?? "", chi.rows[0]?.posizione ?? "", meta.startDate, causa);
  await avvisaChiHaDeciso(client, tenantId, richiesta, testo);
  return testo.body;
}

/** Come sopra, per un trasferimento. Torna il testo, per le note dell'incarico. */
export async function avvisaTrasferimentoAnnullato(
  client: PoolClient, tenantId: string, programmato: Record<string, unknown>, causa: CausaTrasferimentoAnnullato,
): Promise<string> {
  const chi = await client.query<{ persona: string | null; posizione: string | null }>(
    `SELECT (SELECT ${cognomeNomeSql("u")} FROM sys.sys_user_position_assignments a
               JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
              WHERE a.user_position_assignment_id = $1) AS persona,
            (SELECT position_title FROM sys.sys_positions WHERE position_id = $2) AS posizione`,
    [programmato["assignmentId"], programmato["newPositionId"]],
  );
  const testo = testoTrasferimentoAnnullato(
    chi.rows[0]?.persona ?? "", chi.rows[0]?.posizione ?? "", String(programmato["startDate"]), causa);
  await avvisaChiHaDeciso(client, tenantId, programmato["approvalRequestId"], testo);
  return testo.body;
}

async function terminate(client: PoolClient, tenantId: string, meta: TerminateMeta): Promise<void> {
  const riga = await loadActive(client, tenantId, meta.assignmentId);
  const upd = await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = 'ENDED',
            user_position_assignment_end_date = $2,
            user_position_assignment_notes = coalesce($3, user_position_assignment_notes),
            user_position_assignment_metadata = user_position_assignment_metadata - 'programmato',
            updated_at = now()
      WHERE user_position_assignment_id = $1
        AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_start_date <= $2::date`,
    [riga.user_position_assignment_id, meta.endDate, meta.notes],
  );
  if (upd.rowCount !== 1) fail("la chiusura non e' andata a buon fine (guardia CHECK date o stato cambiato nel frattempo)");
}

/** L'incarico da lasciare e la posizione da prendere, riletti: valgono all'approvazione e il giorno. */
async function verificaTrasferimento(client: PoolClient, tenantId: string, meta: TransferMeta): Promise<AssignmentRow> {
  const riga = await loadActive(client, tenantId, meta.assignmentId);
  const posizione = await client.query<{ position_tenant_id: string; position_is_active: boolean }>(
    `SELECT position_tenant_id, position_is_active FROM sys.sys_positions WHERE position_id = $1`,
    [meta.newPositionId],
  );
  if (posizione.rowCount !== 1 || posizione.rows[0]!.position_tenant_id !== tenantId) fail("la nuova posizione non esiste piu' in questo tenant");
  if (!posizione.rows[0]!.position_is_active) fail("la nuova posizione non e' piu' attiva");
  const inForza = await client.query(
    `SELECT 1 FROM sys.sys_users u WHERE u.user_id = $1 AND ${personaInForza("u")}`, [riga.user_position_assignment_user_id]);
  if (inForza.rowCount !== 1) fail("la persona non e' piu' in forza", "POSITION_ASSIGNMENT_PERSON_LEFT");
  return riga;
}

async function transfer(client: PoolClient, tenantId: string, meta: TransferMeta): Promise<void> {
  const riga = await verificaTrasferimento(client, tenantId, meta);

  // Prima si chiude la vecchia riga: cosi' non esiste mai un istante con due PRIMARY ACTIVE
  // per lo stesso utente (v_active_primary_assignment_per_user), nella stessa transazione.
  const chiusa = await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = 'ENDED',
            user_position_assignment_end_date = greatest(user_position_assignment_start_date, $2::date - 1),
            user_position_assignment_metadata = user_position_assignment_metadata - 'programmato',
            updated_at = now()
      WHERE user_position_assignment_id = $1
        AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_start_date <= $2::date`,
    [riga.user_position_assignment_id, meta.startDate],
  );
  if (chiusa.rowCount !== 1) fail("la chiusura del vecchio incarico non e' andata a buon fine (guardia CHECK date)");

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
 *  prima di cominciare altrove, e mai prima di aver cominciato. */
const ULTIMO_GIORNO = {
  TERMINATE: "$2::date",
  TRANSFER: "greatest(user_position_assignment_start_date, $2::date - 1)",
} as const;

/** Scrive la decisione sulla riga e la lascia ACTIVE fino a quel giorno. */
async function programma(
  client: PoolClient, tenantId: string, meta: TerminateMeta | TransferMeta, data: string, request: ApprovalRequestRow,
): Promise<void> {
  // Un trasferimento che salta rimette la fine che l'incarico aveva gia'.
  const decisione = meta.action === "TERMINATE"
    ? { ...meta, endDate: data }
    : { ...meta, startDate: data, finePrecedente: (await verificaTrasferimento(client, tenantId, meta)).fine };
  const upd = await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_end_date = ${ULTIMO_GIORNO[meta.action]},
            user_position_assignment_metadata = user_position_assignment_metadata || jsonb_build_object('programmato', $3::jsonb),
            updated_at = now()
      WHERE user_position_assignment_id = $1
        AND user_position_assignment_status = 'ACTIVE'
        AND user_position_assignment_start_date <= $2::date`,
    [meta.assignmentId, data, JSON.stringify({ ...decisione, approvalRequestId: request.approvalRequestId, propostaIl: request.createdAt })],
  );
  if (upd.rowCount !== 1) fail("la data non si e' potuta programmare (precede l'inizio dell'incarico, o lo stato e' cambiato nel frattempo)");
}

/** Un trasferimento che quel giorno non si puo' fare: la decisione esce dalla coda e il motivo resta
 *  nelle note. Chi non e' piu' in forza lascia comunque la posizione; chi lo e' resta dov'e'. */
export async function rinunciaAlTrasferimento(
  client: PoolClient, tenantId: string, assignmentId: string, motivo: string, chiudiAl: string | null,
): Promise<void> {
  const { programmato } = await loadActive(client, tenantId, assignmentId);
  await client.query(
    `UPDATE sys.sys_user_position_assignments
        SET user_position_assignment_status = CASE WHEN $3::date IS NULL THEN 'ACTIVE' ELSE 'ENDED' END,
            -- una fine gia' passata non si rimette: chi resta ne uscirebbe senza che nessuno l'abbia chiuso
            user_position_assignment_end_date = coalesce($3::date, CASE WHEN $4::date >= ${OGGI_A_ROMA_SQL} THEN $4::date END),
            user_position_assignment_notes = concat_ws(' | ', user_position_assignment_notes, $2::text),
            user_position_assignment_metadata = user_position_assignment_metadata - 'programmato',
            updated_at = now()
      WHERE user_position_assignment_id = $1`,
    [assignmentId, motivo, chiudiAl, programmato?.["finePrecedente"] ?? null],
  );
}

/** Spostare in avanti la fine di un incarico principale oltre l'inizio del nuovo, gia' approvato, ne
 *  lascerebbe due negli stessi giorni, e il nuovo non partirebbe mai. */
async function nonScavalca(client: PoolClient, meta: TerminateMeta): Promise<void> {
  // lo stesso lock di chi assegna (`verificaAssegnazione`): le due decisioni si vedono una dopo l'altra
  await client.query(
    `SELECT 1 FROM sys.sys_users WHERE user_id = (SELECT user_position_assignment_user_id FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_id = $1) FOR NO KEY UPDATE`, [meta.assignmentId]);
  const r = await client.query<{ dal: string }>(
    `SELECT q.approval_request_metadata #>> '{programmata,startDate}' AS dal
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_approval_requests q ON q.approval_request_resource_type = '${USER_POSITION_ASSIGNMENT}'
        AND q.approval_request_metadata #>> '{programmata,userId}' = a.user_position_assignment_user_id::text
        AND q.approval_request_metadata #>> '{programmata,kind}' = 'PRIMARY'
      WHERE a.user_position_assignment_id = $1 AND a.user_position_assignment_kind = 'PRIMARY'
        AND (q.approval_request_metadata #>> '{programmata,startDate}')::date <= $2::date
      LIMIT 1`,
    [meta.assignmentId, meta.endDate],
  );
  if (r.rows[0]) fail(`la persona ha gia' un nuovo incarico PRIMARY approvato, dal ${r.rows[0].dal}`, "POSITION_ASSIGNMENT_SCHEDULED");
}

export async function applyPositionAssignment(client: PoolClient, request: ApprovalRequestRow): Promise<void> {
  const tenantId = request.tenantId;
  if (!tenantId) fail("la richiesta non ha un tenant");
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
      fail(`questa proposta e' precedente alla chiusura gia' approvata, con ultimo giorno ${programmato.endDate}: se la data cambia, va riproposta`, "POSITION_ASSIGNMENT_SUPERSEDED");
    }
  }
  const data = await dataFutura(client, meta);
  if (meta.action === "TERMINATE") await nonScavalca(client, meta);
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
