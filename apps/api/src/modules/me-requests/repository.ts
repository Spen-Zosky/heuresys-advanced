/**
 * apps/api/src/modules/me-requests/repository.ts — le richieste della persona (piano pagine mancanti, gruppo 4b).
 *
 * Nessuna tabella propria: una richiesta è una riga di `sys.sys_approval_requests` (migrazione 000132) con
 * `resource_type` EMPLOYEE_REQUEST, oppure TIME_OFF_REQUEST per le ferie. SQL parametrizzato, filtro sul tenant.
 */
import { RUOLO_CHE_DECIDE_LE_RICHIESTE_HR } from "../../lib/scope/mandati.js";
import type { DbConnector } from "../tenant-materialization/build-source.js";

const NOME = `COALESCE(NULLIF(concat_ws(', ', NULLIF(trim(u.user_last_name), ''), NULLIF(trim(u.user_first_name), '')), ''), u.user_display_name, u.user_email)`;

/** I responsabili della Direzione HR del tenant (RUOLO_CHE_DECIDE_LE_RICHIESTE_HR in lib/scope/mandati.ts), persone vere e attive. */
export async function hrManagersOf(q: DbConnector, tenantId: string, escludi: string): Promise<string[]> {
  const r = await q.query<{ id: string }>(
    `SELECT DISTINCT u.user_id AS id, u.user_last_name, u.user_first_name
       FROM sys.sys_user_auth_roles uar
       JOIN sys.sys_auth_roles r ON r.auth_role_id = uar.user_auth_role_role_id AND r.auth_role_code = $3
       JOIN sys.sys_users u ON u.user_id = uar.user_auth_role_user_id
      WHERE uar.user_auth_role_revoked_at IS NULL
        AND u.user_tenant_id = $1
        AND u.user_status = 'ACTIVE'
        AND u.user_type <> 'SERVICE'
        AND u.user_id <> $2
      ORDER BY u.user_last_name, u.user_first_name, u.user_id`,
    [tenantId, escludi, RUOLO_CHE_DECIDE_LE_RICHIESTE_HR],
  );
  return r.rows.map((x) => x.id);
}

/** «Cognome, Nome» di un elenco di persone, nell'ordine dato. */
export async function namesOf(q: DbConnector, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const r = await q.query<{ id: string; nome: string }>(
    `SELECT u.user_id AS id, ${NOME} AS nome FROM sys.sys_users u WHERE u.user_id = ANY($1::uuid[])`,
    [ids],
  );
  const m = new Map(r.rows.map((x) => [x.id, x.nome]));
  return ids.map((id) => m.get(id)).filter((x): x is string => !!x).sort((a, b) => a.localeCompare(b, "it"));
}

export interface MeRequestRow {
  id: string;
  resourceType: string;
  title: string;
  metadata: Record<string, unknown>;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  pendingApprovers: string[];
}

/** Le richieste create dalla persona nel suo tenant, le più recenti prima, con chi deve ancora decidere. */
export async function listOwn(q: DbConnector, tenantId: string, userId: string): Promise<MeRequestRow[]> {
  const r = await q.query<{
    id: string; resource_type: string; title: string; metadata: Record<string, unknown> | null; status: string;
    created_at: Date; resolved_at: Date | null; pending: string[] | null;
  }>(
    `SELECT ar.approval_request_id AS id, ar.approval_request_resource_type AS resource_type,
            ar.approval_request_title AS title, ar.approval_request_metadata AS metadata,
            ar.approval_request_status AS status, ar.created_at, ar.approval_request_resolved_at AS resolved_at,
            (SELECT array_agg(${NOME} ORDER BY u.user_last_name, u.user_first_name)
               FROM sys.sys_approval_steps s
               JOIN sys.sys_users u ON u.user_id = s.approval_step_approver_user_id
              WHERE s.approval_step_request_id = ar.approval_request_id
                AND s.approval_step_status = 'PENDING'
                AND ar.approval_request_status = 'PENDING'
                AND s.approval_step_ordinal = (SELECT min(s2.approval_step_ordinal) FROM sys.sys_approval_steps s2
                                                WHERE s2.approval_step_request_id = ar.approval_request_id
                                                  AND s2.approval_step_status = 'PENDING')) AS pending
       FROM sys.sys_approval_requests ar
      WHERE ar.approval_request_tenant_id = $1
        AND ar.created_by = $2
        AND ar.approval_request_resource_type IN ('EMPLOYEE_REQUEST', 'TIME_OFF_REQUEST')
      ORDER BY ar.created_at DESC, ar.approval_request_id`,
    [tenantId, userId],
  );
  return r.rows.map((x) => ({
    id: x.id,
    resourceType: x.resource_type,
    title: x.title,
    metadata: x.metadata ?? {},
    status: x.status,
    createdAt: x.created_at.toISOString(),
    resolvedAt: x.resolved_at ? x.resolved_at.toISOString() : null,
    pendingApprovers: x.pending ?? [],
  }));
}
