/**
 * apps/api/src/modules/agent-access/repository.ts — gli accessi degli agenti, letti dal diario del
 * cancello (`audit.agent_gateway_decisions`, mig. 000452). Sola lettura, SQL parametrizzato. Il
 * diario porta il tenant per codice: `tenantCode` null = tutti i tenant (mandato di piattaforma).
 * La voce di chiusura di una conversazione (`CONVERSAZIONE_CHIUSA`) non è un accesso e resta fuori.
 */
import type { Pool, PoolClient } from "pg";

type Db = Pool | PoolClient;

const NOME_SQL = `COALESCE(NULLIF(concat_ws(', ', NULLIF(trim(u.user_last_name), ''), NULLIF(trim(u.user_first_name), '')), ''), u.user_display_name)`;

/** La famiglia della ragione: il cancello scrive il codice, a volte con un seguito dopo il codice. */
const RAGIONE_SQL = `CASE
    WHEN d.reason LIKE 'READ_AUTO_ALLOW%' THEN 'READ_AUTO_ALLOW'
    WHEN d.reason LIKE 'READ_OVER_THRESHOLD_APPROVED%' THEN 'READ_OVER_THRESHOLD_APPROVED'
    WHEN d.reason LIKE 'READ_OVER_THRESHOLD_CONSENTED%' THEN 'READ_OVER_THRESHOLD_CONSENTED'
    WHEN d.reason LIKE 'READ_OVER_THRESHOLD_DENIED%' THEN 'READ_OVER_THRESHOLD_DENIED'
    WHEN d.reason LIKE 'READ_OVER_THRESHOLD_EXPIRED%' THEN 'READ_OVER_THRESHOLD_EXPIRED'
    WHEN d.reason LIKE 'WRITE_HUMAN_APPROVED%' THEN 'WRITE_HUMAN_APPROVED'
    WHEN d.reason LIKE 'WRITE_DENIED_OR_TIMEOUT%' THEN 'WRITE_DENIED_OR_TIMEOUT'
    WHEN d.reason LIKE 'WRITE_CAPABILITY_LIBERA%' THEN 'WRITE_CAPABILITY_LIBERA'
    WHEN d.reason LIKE 'VIEW_COMMAND%' THEN 'VIEW_COMMAND'
    WHEN d.reason LIKE 'TOOL_NOT_ALLOWLISTED%' THEN 'TOOL_NOT_ALLOWLISTED'
    WHEN d.reason LIKE 'OPERATION_UNRESOLVED%' THEN 'OPERATION_UNRESOLVED'
    WHEN d.reason LIKE 'ACTION_CLASS_UNKNOWN%' THEN 'ACTION_CLASS_UNKNOWN'
    ELSE 'OTHER'
  END`;

const TIPO_SQL = `CASE
    WHEN d.reason LIKE 'READ\\_%' THEN 'READ'
    WHEN d.reason LIKE 'WRITE\\_%' THEN 'WRITE'
    WHEN d.reason LIKE 'VIEW\\_%' THEN 'VIEW'
    ELSE 'REFUSED'
  END`;

/** Le decisioni della finestra, senza le chiusure di conversazione. */
const FINESTRA_SQL = `d.ts >= ($1::date)::timestamp AT TIME ZONE 'Europe/Rome'
        AND d.ts < ($2::date + 1)::timestamp AT TIME ZONE 'Europe/Rome'
        AND ($3::text IS NULL OR d.tenant = $3)
        AND d.reason NOT LIKE 'CONVERSAZIONE_CHIUSA%'`;

/** I confini della finestra in date di Roma: gli ultimi `giorni`, oggi compreso. */
export async function finestra(db: Db, giorni: number): Promise<{ from: string; to: string }> {
  const r = await db.query<{ from: string; to: string }>(
    `SELECT to_char((now() AT TIME ZONE 'Europe/Rome')::date - ($1::int - 1), 'YYYY-MM-DD') AS from,
            to_char((now() AT TIME ZONE 'Europe/Rome')::date, 'YYYY-MM-DD') AS to`,
    [giorni],
  );
  return r.rows[0]!;
}

export interface RigaDecisione {
  id: string; at: string; user_id: string | null; person_name: string | null; tenant_name: string;
  kind: string; reason: string; allowed: boolean; concept: string | null; operation: string | null;
  people: number | null; conversation_id: string | null;
}

export async function decisioni(db: Db, from: string, to: string, tenantCode: string | null, limite: number): Promise<RigaDecisione[]> {
  const r = await db.query<RigaDecisione>(
    `SELECT d.decision_id::text AS id,
            to_char(d.ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at,
            u.user_id::text AS user_id, ${NOME_SQL} AS person_name,
            COALESCE(t.tenant_name, d.tenant) AS tenant_name,
            ${TIPO_SQL} AS kind, ${RAGIONE_SQL} AS reason, (d.decision = 'allow') AS allowed,
            d.concept, d.operation, d.persone_distinte AS people,
            d.conversation_id::text AS conversation_id
       FROM audit.agent_gateway_decisions d
       LEFT JOIN sys.sys_users u ON u.user_id::text = d.principal_subject
       LEFT JOIN sys.sys_tenancies t ON t.tenant_code = d.tenant
      WHERE ${FINESTRA_SQL}
      ORDER BY d.ts DESC, d.decision_id DESC
      LIMIT $4`,
    [from, to, tenantCode, limite],
  );
  return r.rows;
}

export interface RigaPersona {
  user_id: string | null; person_name: string | null; tenant_name: string;
  reads: number; writes: number; refused: number; conversations: number; last_at: string;
}

export async function persone(db: Db, from: string, to: string, tenantCode: string | null): Promise<RigaPersona[]> {
  const r = await db.query<RigaPersona>(
    `WITH s AS (
       SELECT d.principal_subject, d.tenant, d.ts, d.conversation_id, d.decision, ${TIPO_SQL} AS kind
         FROM audit.agent_gateway_decisions d
        WHERE ${FINESTRA_SQL}
     )
     SELECT u.user_id::text AS user_id, ${NOME_SQL} AS person_name,
            COALESCE(t.tenant_name, s.tenant) AS tenant_name,
            count(*) FILTER (WHERE s.kind IN ('READ', 'VIEW') AND s.decision = 'allow')::int AS reads,
            count(*) FILTER (WHERE s.kind = 'WRITE' AND s.decision = 'allow')::int AS writes,
            count(*) FILTER (WHERE s.decision = 'deny')::int AS refused,
            count(DISTINCT s.conversation_id)::int AS conversations,
            to_char(max(s.ts) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS last_at
       FROM s
       LEFT JOIN sys.sys_users u ON u.user_id::text = s.principal_subject
       LEFT JOIN sys.sys_tenancies t ON t.tenant_code = s.tenant
      GROUP BY u.user_id, u.user_last_name, u.user_first_name, u.user_display_name, s.principal_subject, s.tenant, t.tenant_name
      ORDER BY (u.user_id IS NULL), lower(u.user_last_name) NULLS LAST, lower(u.user_first_name) NULLS LAST, s.tenant`,
    [from, to, tenantCode],
  );
  return r.rows;
}

export async function totali(db: Db, from: string, to: string, tenantCode: string | null) {
  const r = await db.query<{ decisions: number; allowed: number; refused: number; people: number; conversations: number }>(
    `SELECT count(*)::int AS decisions,
            count(*) FILTER (WHERE d.decision = 'allow')::int AS allowed,
            count(*) FILTER (WHERE d.decision = 'deny')::int AS refused,
            count(DISTINCT (d.tenant, d.principal_subject))::int AS people,
            count(DISTINCT d.conversation_id)::int AS conversations
       FROM audit.agent_gateway_decisions d
      WHERE ${FINESTRA_SQL}`,
    [from, to, tenantCode],
  );
  return r.rows[0]!;
}
