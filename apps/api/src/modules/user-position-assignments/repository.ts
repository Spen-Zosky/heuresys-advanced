/**
 * apps/api/src/modules/user-position-assignments/repository.ts — Mandato K, G-1.
 * Sola lettura: list/get. Le scritture (assegna/termina/trasferisci) sono un EFFETTO di
 * approvazione (approvals/effects/position-assignment.ts), non passano da qui (D4=B).
 */
import type { Pool, PoolClient } from "pg";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import type { ScheduledPositionDecision, UserPositionAssignmentListQuery } from "@heuresys/shared";
import { FINE_DA_RIMETTERE } from "../approvals/effects/position-assignment.js";
import { OGGI_A_ROMA_SQL, toDateOnly } from "../../lib/date-only.js";
import { personaInForza } from "../../lib/scope/persone.js";

export type DbConnector = Pool | PoolClient;

const SELECT = `
  SELECT a.user_position_assignment_id AS assignment_id,
         a.user_position_assignment_tenant_id AS tenant_id,
         a.user_position_assignment_user_id AS user_id,
         ${cognomeNomeSql('u')} AS user_display_name,
         a.user_position_assignment_position_id AS position_id,
         p.position_title AS position_title,
         a.user_position_assignment_kind AS kind,
         a.user_position_assignment_fte AS fte,
         a.user_position_assignment_start_date AS start_date,
         a.user_position_assignment_end_date AS end_date,
         a.user_position_assignment_status AS status,
         a.user_position_assignment_notes AS notes,
         a.origine_dato AS origine_dato,
         a.created_at AS created_at,
         a.updated_at AS updated_at
    FROM sys.sys_user_position_assignments a
    LEFT JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
    LEFT JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id`;

interface Row {
  assignment_id: string;
  tenant_id: string;
  user_id: string;
  user_display_name: string | null;
  position_id: string;
  position_title: string | null;
  kind: string;
  fte: string;
  start_date: Date | string;
  end_date: Date | string | null;
  status: string;
  notes: string | null;
  origine_dato: string;
  created_at: Date | string;
  updated_at: Date | string;
}

/** Il driver `pg` consegna `date` e `timestamptz` come `Date`; il contratto vuole stringhe
 *  (`startDate` di calendario, `createdAt` ISO). Senza questa conversione ogni lista con
 *  almeno una riga violava il contratto e rispondeva 500 (giro del 2026-11-19). */
function toIso(d: Date | string): string {
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

function toDto(r: Row) {
  return {
    assignmentId: r.assignment_id,
    tenantId: r.tenant_id,
    userId: r.user_id,
    userDisplayName: r.user_display_name,
    positionId: r.position_id,
    positionTitle: r.position_title,
    kind: r.kind,
    fte: Number(r.fte),
    startDate: toDateOnly(r.start_date)!,
    endDate: toDateOnly(r.end_date),
    status: r.status,
    notes: r.notes,
    origineDato: r.origine_dato,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export async function listAssignments(
  db: DbConnector,
  params: { tenantId?: string; query: UserPositionAssignmentListQuery },
) {
  const where: string[] = [];
  const args: unknown[] = [];
  if (params.tenantId) { args.push(params.tenantId); where.push(`a.user_position_assignment_tenant_id = $${args.length}`); }
  if (params.query.userId) { args.push(params.query.userId); where.push(`a.user_position_assignment_user_id = $${args.length}`); }
  if (params.query.positionId) { args.push(params.query.positionId); where.push(`a.user_position_assignment_position_id = $${args.length}`); }
  if (params.query.status) { args.push(params.query.status); where.push(`a.user_position_assignment_status = $${args.length}`); }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const countRes = await db.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM sys.sys_user_position_assignments a ${clause}`,
    args,
  );
  args.push(params.query.limit, params.query.offset);
  const res = await db.query<Row>(
    `${SELECT} ${clause}
     ORDER BY a.created_at DESC
     LIMIT $${args.length - 1} OFFSET $${args.length}`,
    args,
  );
  return { items: res.rows.map(toDto), total: Number(countRes.rows[0]?.n ?? 0) };
}

export async function findAssignmentById(db: DbConnector, id: string) {
  const res = await db.query<Row>(`${SELECT} WHERE a.user_position_assignment_id = $1`, [id]);
  return res.rows[0] ? toDto(res.rows[0]) : null;
}

/** Chi puo' approvare una proposta di assegnazione: titolare di `:update` nel tenant, mai il
 *  proponente stesso — "un approvatore approva" nel mandato presuppone una persona diversa. */
export async function findApproversInTenant(db: DbConnector, tenantId: string, excludeUserId: string): Promise<string[]> {
  const r = await db.query<{ user_id: string }>(
    `SELECT DISTINCT u.user_id
       FROM sys.sys_users u
       JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_role_permissions rp ON rp.auth_role_id = ur.user_auth_role_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      WHERE p.auth_permission_code = 'user_position_assignment:update'
        AND u.user_status = 'ACTIVE' AND u.user_tenant_id = $1 AND u.user_id <> $2
      ORDER BY u.user_id`,
    [tenantId, excludeUserId],
  );
  return r.rows.map((x) => x.user_id);
}

/** Le decisioni approvate che aspettano la loro data: le chiusure e i trasferimenti stanno sull'incarico
 *  che cambiano, le assegnazioni nuove sulla richiesta. Un trasferimento si vede dalle due posizioni. */
export async function decisioniInAttesa(
  db: DbConnector, tenantId: string | null, di: { positionId: string } | { approvalRequestId: string },
): Promise<ScheduledPositionDecision[]> {
  const r = await db.query<ScheduledPositionDecision>(
    `WITH attese AS (
       SELECT a.user_position_assignment_tenant_id AS tenant, x.p ->> 'approvalRequestId' AS richiesta, x.p ->> 'action' AS azione,
              a.user_position_assignment_user_id AS persona,
              coalesce((x.p ->> 'newPositionId')::uuid, a.user_position_assignment_position_id) AS posizione,
              CASE WHEN x.p ->> 'action' = 'TRANSFER' THEN a.user_position_assignment_position_id END AS da,
              a.user_position_assignment_kind AS tipo, coalesce(x.p ->> 'endDate', x.p ->> 'startDate') AS data
         FROM sys.sys_user_position_assignments a
        CROSS JOIN LATERAL (SELECT a.user_position_assignment_metadata -> 'programmato' AS p) x
        WHERE a.user_position_assignment_status = 'ACTIVE' AND x.p IS NOT NULL
       UNION ALL
       SELECT q.approval_request_tenant_id, q.approval_request_id::text, 'ASSIGN', (x.p ->> 'userId')::uuid, (x.p ->> 'positionId')::uuid,
              NULL, x.p ->> 'kind', x.p ->> 'startDate'
         FROM sys.sys_approval_requests q
        CROSS JOIN LATERAL (SELECT q.approval_request_metadata -> 'programmata' AS p) x
        WHERE q.approval_request_resource_type = 'USER_POSITION_ASSIGNMENT' AND x.p IS NOT NULL)
     SELECT t.richiesta AS "approvalRequestId", t.azione AS action, t.persona AS "userId", ${cognomeNomeSql("u")} AS "userDisplayName",
            t.posizione AS "positionId", p.position_title AS "positionTitle",
            t.da AS "fromPositionId", d.position_title AS "fromPositionTitle", t.tipo AS kind, t.data AS date,
            CASE WHEN t.azione = 'TERMINATE' THEN t.data::date >= ${OGGI_A_ROMA_SQL} ELSE t.data::date > ${OGGI_A_ROMA_SQL} END AS "canCancel",
            (SELECT c.approval_request_id FROM sys.sys_approval_requests c
              WHERE c.approval_request_resource_type = 'USER_POSITION_ASSIGNMENT' AND c.approval_request_status IN ('PENDING', 'APPROVED')
                AND c.approval_request_metadata ->> 'action' = 'CANCEL' AND c.approval_request_metadata ->> 'scheduledRequestId' = t.richiesta
              ORDER BY c.created_at LIMIT 1) AS "cancelRequestId"
       FROM attese t
       LEFT JOIN sys.sys_users u ON u.user_id = t.persona
       LEFT JOIN sys.sys_positions p ON p.position_id = t.posizione
       LEFT JOIN sys.sys_positions d ON d.position_id = t.da
      WHERE ($1::uuid IS NULL OR t.tenant = $1) AND ($2::uuid IN (t.posizione, t.da) OR $3::uuid = t.richiesta::uuid)
      ORDER BY t.data, "userDisplayName"`,
    [tenantId, "positionId" in di ? di.positionId : null, "approvalRequestId" in di ? di.approvalRequestId : null],
  );
  return r.rows;
}

/** Il giorno in cui comincia su questa posizione un incarico principale già approvato, o `null`. */
export async function posizionePrenotata(db: DbConnector, tenantId: string, positionId: string): Promise<string | null> {
  const attese = await decisioniInAttesa(db, tenantId, { positionId });
  return attese.find((d) => d.action !== "TERMINATE" && d.kind === "PRIMARY" && d.positionId === positionId)?.date ?? null;
}

/** L'incarico su cui aspetta la decisione di una richiesta, e la fine che riprenderebbe se la si annullasse. */
export async function incaricoDellaDecisione(
  db: DbConnector, approvalRequestId: string,
): Promise<{ assignmentId: string; finePrecedente: string | null } | null> {
  const r = await db.query<{ assignmentId: string; finePrecedente: string | null }>(
    `SELECT user_position_assignment_id AS "assignmentId", to_char(${FINE_DA_RIMETTERE}, 'YYYY-MM-DD') AS "finePrecedente"
       FROM sys.sys_user_position_assignments a
      WHERE user_position_assignment_status = 'ACTIVE' AND user_position_assignment_metadata #>> '{programmato,approvalRequestId}' = lower($1)`,
    [approvalRequestId],
  );
  return r.rows[0] ?? null;
}

/** La decisione gia' approvata che aspetta il suo giorno su questo incarico, con la sua data. */
export async function decisioneProgrammata(db: DbConnector, assignmentId: string): Promise<{ action: string; data: string } | null> {
  const r = await db.query<{ action: string; data: string }>(
    `SELECT p ->> 'action' AS action, coalesce(p ->> 'endDate', p ->> 'startDate') AS data
       FROM (SELECT user_position_assignment_metadata -> 'programmato' AS p FROM sys.sys_user_position_assignments
              WHERE user_position_assignment_id = $1) x
      WHERE p IS NOT NULL`,
    [assignmentId],
  );
  return r.rows[0] ?? null;
}

/** L'incarico principale di adesso, se un nuovo principale dal giorno `dal` gli starebbe sopra: nessuno l'ha chiuso
 *  prima di quel giorno, né ha proposto di farlo. */
export async function principaleDaChiudere(db: DbConnector, userId: string, dal: string): Promise<boolean> {
  const r = await db.query(
    `SELECT 1 FROM sys.sys_user_position_assignments a
      WHERE a.user_position_assignment_user_id = $1 AND a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_status = 'ACTIVE'
        AND NOT (a.user_position_assignment_metadata #>> '{programmato,action}' IS NOT DISTINCT FROM 'TERMINATE'
                 AND a.user_position_assignment_end_date < $2::date)
        AND NOT EXISTS (SELECT 1 FROM sys.sys_approval_requests q
                         WHERE q.approval_request_resource_type = 'USER_POSITION_ASSIGNMENT' AND q.approval_request_status IN ('PENDING', 'APPROVED')
                           AND q.approval_request_metadata ->> 'action' = 'TERMINATE'
                           AND lower(q.approval_request_metadata ->> 'assignmentId') = a.user_position_assignment_id::text
                           AND (q.approval_request_metadata ->> 'endDate')::date < $2::date)`,
    [userId, dal],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function posizioneAttiva(db: DbConnector, positionId: string): Promise<boolean> {
  const r = await db.query(`SELECT 1 FROM sys.sys_positions WHERE position_id = $1 AND position_is_active`, [positionId]);
  return r.rowCount === 1;
}

export async function inForza(db: DbConnector, userId: string): Promise<boolean> {
  const r = await db.query(`SELECT 1 FROM sys.sys_users u WHERE u.user_id = $1 AND ${personaInForza("u")}`, [userId]);
  return r.rowCount === 1;
}

export async function findUserTenant(db: DbConnector, userId: string): Promise<string | null> {
  const r = await db.query<{ t: string | null }>(`SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1`, [userId]);
  return r.rows[0]?.t ?? null;
}

export async function findPositionTenant(db: DbConnector, positionId: string): Promise<string | null> {
  const r = await db.query<{ position_tenant_id: string }>(
    `SELECT position_tenant_id FROM sys.sys_positions WHERE position_id = $1`,
    [positionId],
  );
  return r.rows[0]?.position_tenant_id ?? null;
}
