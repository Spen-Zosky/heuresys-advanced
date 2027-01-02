/**
 * apps/api/src/modules/users/repository.ts
 * Raw parameterised SQL for sys.sys_users + sys.sys_user_auth_roles + the
 * MANAGER team lookup via sys.sys_user_position_assignments and
 * sys.sys_positions.position_reports_to_position_id.
 *
 * Per AUTH_SECURITY_PLAN §6 + TARGET_SCHEMA_DESIGN.
 */

import type { Pool, PoolClient } from "pg";
import { personaInForza, soloPersone } from "../../lib/scope/persone.js";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import type {
  User,
  UserListItem,
  UserListQuery,
  CreateUserBody,
  UpdateUserBody,
  RoleGrant,
  UserAccess,
  UserStatus,
  UserType,
} from "@heuresys/shared";

export type DbConnector = Pool | PoolClient;

interface RawUserRow {
  user_id: string;
  user_tenant_id: string;
  user_email: string;
  user_display_name: string;
  user_first_name: string | null;
  user_last_name: string | null;
  user_external_code: string | null;
  user_status: string;
  user_type: string;
  user_locale: string | null;
  user_timezone: string | null;
  user_metadata: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

function rowToUser(r: RawUserRow): User {
  return {
    userId: r.user_id,
    tenantId: r.user_tenant_id,
    email: r.user_email,
    displayName: r.user_display_name,
    firstName: r.user_first_name,
    lastName: r.user_last_name,
    externalCode: r.user_external_code,
    status: r.user_status as UserStatus,
    type: r.user_type as UserType,
    locale: r.user_locale,
    timezone: r.user_timezone,
    metadata: r.user_metadata,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

const USER_COLS = `user_id, user_tenant_id, user_email, user_display_name,
       user_first_name, user_last_name, user_external_code,
       user_status, user_type,
       user_locale, user_timezone, user_metadata,
       created_at, updated_at`;

/* === Listing + scope ===================================================== */

/** R1: cognome, nome; chi non ha cognome (utenze di servizio) va in coda per nome. */
const PERSON_ORDER = `lower(user_last_name) NULLS LAST, lower(user_first_name) NULLS LAST,
                 lower(user_display_name), user_id`;

interface RawUserListRow extends RawUserRow {
  tenant_name: string | null;
  position_title: string | null;
  organization_unit_name: string | null;
  site_name: string | null;
  site_city: string | null;
}

export interface ListFilter {
  /** Restrict to this tenant (TENANT_ADMIN / MANAGER / USER). undefined = no tenant filter (PLATFORM_ADMIN). */
  tenantId?: string;
  /** Restrict to this set of userIds (MANAGER team, USER self). undefined = no id restriction. */
  userIdAllowList?: string[];
  query: UserListQuery;
}

export async function listUsers(
  q: DbConnector,
  filter: ListFilter,
): Promise<{ items: UserListItem[]; total: number }> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filter.tenantId) {
    params.push(filter.tenantId);
    where.push(`user_tenant_id = $${params.length}`);
  }
  if (filter.userIdAllowList) {
    if (filter.userIdAllowList.length === 0) {
      // Empty allow-list = nobody is visible. Short-circuit.
      return { items: [], total: 0 };
    }
    params.push(filter.userIdAllowList);
    where.push(`user_id = ANY($${params.length}::uuid[])`);
  }
  if (filter.query.status) {
    params.push(filter.query.status);
    where.push(`user_status = $${params.length}`);
  }
  if (filter.query.type) {
    params.push(filter.query.type);
    where.push(`user_type = $${params.length}`);
  }
  if (filter.query.presenza) {
    // il predicato chiede l'alias: le colonne di sys.sys_users qui non sono qualificate
    where.push(filter.query.presenza === "IN_FORZA" ? personaInForza("sys_users")
      : `(${soloPersone("sys_users")} AND user_type IS DISTINCT FROM 'GENERATED_INCUMBENT' AND NOT ${personaInForza("sys_users")})`); // gli usciti sono persone, non utenze tecniche
  }
  if (filter.query.search) {
    params.push(`%${filter.query.search}%`);
    where.push(`(user_display_name ILIKE $${params.length} OR user_email ILIKE $${params.length})`);
  }
  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await q.query<{ total: string }>(
    `SELECT count(*)::text AS total FROM sys.sys_users ${whereClause}`,
    params,
  );
  const total = Number(totalRow.rows[0]?.total ?? 0);

  params.push(filter.query.limit);
  const limitIdx = params.length;
  params.push(filter.query.offset);
  const offsetIdx = params.length;

  // R1 del repertorio interfacce: le persone si ordinano per cognome, poi nome.
  // R2: ogni riga porta il contesto che la rende riconoscibile (ruolo, unità,
  // sede, tenant), letto in un solo giro e solo per la pagina richiesta.
  const res = await q.query<RawUserListRow>(
    `WITH page AS (
       SELECT ${USER_COLS}
         FROM sys.sys_users
         ${whereClause}
        ORDER BY ${PERSON_ORDER}
        LIMIT $${limitIdx} OFFSET $${offsetIdx}
     )
     SELECT page.*,
            t.tenant_name,
            pos.position_title,
            pos.organization_unit_name,
            sede.site_name,
            sede.site_city
       FROM page
       LEFT JOIN sys.sys_tenancies t ON t.tenant_id = page.user_tenant_id
       LEFT JOIN LATERAL (
         SELECT p.position_title, p.position_organization_unit_id, ou.organization_unit_name
           FROM sys.sys_user_position_assignments a
           JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
           LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
          WHERE a.user_position_assignment_user_id = page.user_id
            AND a.user_position_assignment_status = 'ACTIVE'
          ORDER BY (a.user_position_assignment_kind = 'PRIMARY') DESC,
                   a.user_position_assignment_start_date DESC NULLS LAST
          LIMIT 1
       ) pos ON true
       LEFT JOIN LATERAL (
         WITH RECURSIVE su AS (
           SELECT ou.organization_unit_id, ou.organization_unit_parent_id, 0 AS depth
             FROM sys.sys_organization_units ou
            WHERE ou.organization_unit_id = pos.position_organization_unit_id
           UNION ALL
           SELECT ou.organization_unit_id, ou.organization_unit_parent_id, su.depth + 1
             FROM sys.sys_organization_units ou
             JOIN su ON ou.organization_unit_id = su.organization_unit_parent_id
            WHERE su.depth < 32
         )
         SELECT COALESCE(b.branch_metadata->>'name', b.branch_city) AS site_name,
                b.branch_city AS site_city
           FROM su
           JOIN sys.sys_branches b ON b.branch_organization_unit_id = su.organization_unit_id
          ORDER BY su.depth
          LIMIT 1
       ) sede ON true
      ORDER BY ${PERSON_ORDER.replace(/user_/g, "page.user_")}`,
    params,
  );

  return {
    items: res.rows.map((r) => ({
      ...rowToUser(r),
      positionTitle: r.position_title,
      organizationUnitName: r.organization_unit_name,
      siteName: r.site_name,
      siteCity: r.site_city,
      tenantName: r.tenant_name,
    })),
    total,
  };
}

export async function findUserById(
  q: DbConnector,
  userId: string,
): Promise<User | null> {
  const res = await q.query<RawUserRow>(
    `SELECT ${USER_COLS} FROM sys.sys_users WHERE user_id = $1`,
    [userId],
  );
  return res.rows[0] ? rowToUser(res.rows[0]) : null;
}

export async function findUserByEmailInTenant(
  q: DbConnector,
  tenantId: string,
  email: string,
): Promise<User | null> {
  const res = await q.query<RawUserRow>(
    `SELECT ${USER_COLS} FROM sys.sys_users
      WHERE user_tenant_id = $1 AND lower(user_email) = lower($2)`,
    [tenantId, email],
  );
  return res.rows[0] ? rowToUser(res.rows[0]) : null;
}

/* === Create ============================================================ */

export async function insertUser(
  q: DbConnector,
  tenantId: string,
  body: CreateUserBody,
): Promise<User> {
  const res = await q.query<RawUserRow>(
    `INSERT INTO sys.sys_users (
        user_tenant_id, user_email, user_display_name,
        user_first_name, user_last_name, user_external_code,
        user_status, user_type,
        user_locale, user_timezone, user_metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
      RETURNING ${USER_COLS}`,
    [
      tenantId,
      body.email,
      body.displayName,
      body.firstName ?? null,
      body.lastName ?? null,
      body.externalCode ?? null,
      body.status,
      body.type,
      body.locale ?? null,
      body.timezone ?? null,
      JSON.stringify(body.metadata ?? {}),
    ],
  );
  return rowToUser(res.rows[0]!);
}

/* === Update (partial) ================================================== */

export async function updateUserPartial(
  q: DbConnector,
  userId: string,
  patch: UpdateUserBody,
): Promise<User | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  const addSet = (col: string, value: unknown) => {
    params.push(value);
    sets.push(`${col} = $${params.length}`);
  };

  if (patch.email !== undefined) addSet("user_email", patch.email);
  if (patch.displayName !== undefined) addSet("user_display_name", patch.displayName);
  if (patch.firstName !== undefined) addSet("user_first_name", patch.firstName);
  if (patch.lastName !== undefined) addSet("user_last_name", patch.lastName);
  if (patch.externalCode !== undefined) addSet("user_external_code", patch.externalCode);
  if (patch.status !== undefined) addSet("user_status", patch.status);
  if (patch.type !== undefined) addSet("user_type", patch.type);
  if (patch.locale !== undefined) addSet("user_locale", patch.locale);
  if (patch.timezone !== undefined) addSet("user_timezone", patch.timezone);
  if (patch.metadata !== undefined) {
    params.push(JSON.stringify(patch.metadata));
    sets.push(`user_metadata = $${params.length}::jsonb`);
  }

  if (sets.length === 0) return findUserById(q, userId);

  sets.push(`updated_at = now()`);
  params.push(userId);
  const res = await q.query<RawUserRow>(
    `UPDATE sys.sys_users SET ${sets.join(", ")}
      WHERE user_id = $${params.length}
      RETURNING ${USER_COLS}`,
    params,
  );
  return res.rows[0] ? rowToUser(res.rows[0]) : null;
}

/* === Deactivate (soft delete) ========================================== */

export async function deactivateUser(
  q: DbConnector,
  userId: string,
): Promise<boolean> {
  const res = await q.query(
    `UPDATE sys.sys_users
        SET user_status = 'DEACTIVATED', updated_at = now()
      WHERE user_id = $1 AND user_status <> 'DEACTIVATED'`,
    [userId],
  );
  return (res.rowCount ?? 0) === 1;
}

/* === Accessi tolti e ridati ============================================ */

export async function lockUserStatus(client: PoolClient, userId: string): Promise<UserStatus | null> {
  const r = await client.query<{ s: UserStatus }>(
    `SELECT user_status AS s FROM sys.sys_users WHERE user_id = $1 FOR NO KEY UPDATE`, [userId]);
  return r.rows[0]?.s ?? null;
}

export async function setUserStatus(client: PoolClient, userId: string, status: UserStatus): Promise<void> {
  await client.query(`UPDATE sys.sys_users SET user_status = $2, updated_at = now() WHERE user_id = $1`, [userId, status]);
}

/** La traccia sta nel registro degli accessi: `ACCOUNT_LOCKED` con `action` nei dettagli. Gli eventi
 *  senza `action` sono i blocchi che la piattaforma fa da sé. */
const CAMBI_DI_ACCESSO = `FROM sys.sys_auth_login_events e
   WHERE e.auth_login_event_user_id = $1 AND e.auth_login_event_type = 'ACCOUNT_LOCKED'
     AND e.auth_login_event_details ? 'action'`;

export async function listAccessChanges(q: DbConnector, userId: string): Promise<UserAccess["items"]> {
  const r = await q.query<{ action: "REMOVED" | "RESTORED"; reason: string; at: string; by_name: string | null }>(
    `SELECT e.auth_login_event_details ->> 'action' AS action, e.auth_login_event_details ->> 'reason' AS reason,
            e.auth_login_event_details ->> 'at' AS at,
            (SELECT ${cognomeNomeSql("a")} FROM sys.sys_users a
              WHERE a.user_id::text = e.auth_login_event_details ->> 'actorUserId') AS by_name
       ${CAMBI_DI_ACCESSO}
      ORDER BY e.auth_login_event_details ->> 'at' DESC LIMIT 50`,
    [userId],
  );
  return r.rows.map((x) => ({ action: x.action, reason: x.reason, at: x.at, byName: x.by_name }));
}

/** Lo stato che l'utenza aveva quando le sono stati tolti gli accessi; attiva, se non è scritto. */
export async function statusBeforeRemoval(client: PoolClient, userId: string): Promise<UserStatus> {
  const r = await client.query<{ s: UserStatus | null }>(
    `SELECT e.auth_login_event_details ->> 'previousStatus' AS s ${CAMBI_DI_ACCESSO}
       AND e.auth_login_event_details ->> 'action' = 'REMOVED'
      ORDER BY e.auth_login_event_details ->> 'at' DESC LIMIT 1`, [userId]);
  const s = r.rows[0]?.s;
  return s && s !== "SUSPENDED" && s !== "DEACTIVATED" ? s : "ACTIVE";
}

/* === Hard delete (revoca di creazione) ================================= */

export interface BlockingHistoryRef {
  schema: string;
  table: string;
  column: string;
  rows: number;
}

/** Gli identificatori arrivano dal catalogo di Postgres, non dall'utente; il
 *  controllo è comunque esplicito perché finiscono interpolati in SQL. */
const SAFE_IDENT = /^[a-z_][a-z0-9_]*$/;

/**
 * Le tabelle che IMPEDISCONO la cancellazione fisica di una persona, derivate
 * dal catalogo a ogni chiamata — mai un elenco scritto a mano, che invecchia
 * in silenzio alla prima migrazione che ne aggiunge una.
 *
 * `ON DELETE RESTRICT` / `NO ACTION` verso `sys_users` sono la dichiarazione,
 * fatta a livello di database, che quella riga è storia operativa e non può
 * sparire con il soggetto. Sono l'APPLICAZIONE della policy, non un ostacolo:
 * questa funzione le legge per poter dare un errore comprensibile invece di
 * lasciare che sia Postgres a rispondere con una violazione di vincolo.
 */
export async function findBlockingHistory(
  q: DbConnector,
  userId: string,
): Promise<BlockingHistoryRef[]> {
  const fks = await q.query<{ sch: string; tbl: string; col: string }>(
    `SELECT n.nspname AS sch, src.relname AS tbl, att.attname AS col
       FROM pg_constraint con
       JOIN pg_class src     ON src.oid = con.conrelid
       JOIN pg_namespace n   ON n.oid = src.relnamespace
       JOIN pg_class tgt     ON tgt.oid = con.confrelid
       JOIN pg_namespace tn  ON tn.oid = tgt.relnamespace
       JOIN unnest(con.conkey) WITH ORDINALITY k(attnum, ord) ON true
       JOIN pg_attribute att ON att.attrelid = src.oid AND att.attnum = k.attnum
      WHERE con.contype = 'f'
        AND tgt.relname = 'sys_users' AND tn.nspname = 'sys'
        AND con.confdeltype IN ('r', 'a')
      ORDER BY 1, 2, 3`,
  );
  if (fks.rows.length === 0) return [];

  const parts: string[] = [];
  for (const f of fks.rows) {
    if (!SAFE_IDENT.test(f.sch) || !SAFE_IDENT.test(f.tbl) || !SAFE_IDENT.test(f.col)) {
      throw new Error(`identificatore non sicuro dal catalogo: ${f.sch}.${f.tbl}.${f.col}`);
    }
    parts.push(
      `SELECT '${f.sch}' AS sch, '${f.tbl}' AS tbl, '${f.col}' AS col,
              count(*)::int AS n FROM ${f.sch}.${f.tbl} WHERE ${f.col} = $1`,
    );
  }
  const res = await q.query<{ sch: string; tbl: string; col: string; n: number }>(
    parts.join(" UNION ALL "),
    [userId],
  );
  return res.rows
    .filter((r) => r.n > 0)
    .map((r) => ({ schema: r.sch, table: r.tbl, column: r.col, rows: r.n }));
}

export async function hardDeleteUser(q: DbConnector, userId: string): Promise<boolean> {
  const res = await q.query(`DELETE FROM sys.sys_users WHERE user_id = $1`, [userId]);
  return (res.rowCount ?? 0) === 1;
}

/* === Role grants ======================================================= */

interface RawGrantRow {
  user_auth_role_id: string;
  role_code: string;
  user_auth_role_tenant_id: string | null;
  user_auth_role_granted_at: Date;
  user_auth_role_granted_by: string | null;
  user_auth_role_act_id: string | null;
  review_by: string | null;
}

function rowToGrant(r: RawGrantRow): RoleGrant {
  return {
    grantId: r.user_auth_role_id,
    roleCode: r.role_code as RoleGrant["roleCode"],
    tenantId: r.user_auth_role_tenant_id,
    grantedAt: r.user_auth_role_granted_at.toISOString(),
    grantedBy: r.user_auth_role_granted_by,
    actId: r.user_auth_role_act_id,
    reviewBy: r.review_by,
  };
}

export async function listRoleGrantsForUser(
  q: DbConnector,
  userId: string,
): Promise<RoleGrant[]> {
  const res = await q.query<RawGrantRow>(
    `SELECT uar.user_auth_role_id, r.auth_role_code AS role_code,
            uar.user_auth_role_tenant_id, uar.user_auth_role_granted_at,
            uar.user_auth_role_granted_by, uar.user_auth_role_act_id,
            to_char(uar.user_auth_role_review_by, 'YYYY-MM-DD') AS review_by
       FROM sys.sys_user_auth_roles uar
       JOIN sys.sys_auth_roles r ON r.auth_role_id = uar.user_auth_role_role_id
      WHERE uar.user_auth_role_user_id = $1
        AND uar.user_auth_role_revoked_at IS NULL
      ORDER BY uar.user_auth_role_granted_at`,
    [userId],
  );
  return res.rows.map(rowToGrant);
}

export async function findRoleByCode(
  q: DbConnector,
  code: string,
): Promise<{ id: string; isPlatform: boolean } | null> {
  const res = await q.query<{ id: string; is_platform: boolean }>(
    `SELECT auth_role_id AS id, auth_role_is_platform AS is_platform
       FROM sys.sys_auth_roles WHERE auth_role_code = $1`,
    [code],
  );
  if (!res.rows[0]) return null;
  return { id: res.rows[0].id, isPlatform: res.rows[0].is_platform };
}

export async function findActiveGrant(
  q: DbConnector,
  userId: string,
  roleId: string,
  tenantId: string | null,
): Promise<{ grantId: string } | null> {
  const where =
    tenantId === null
      ? `user_auth_role_tenant_id IS NULL`
      : `user_auth_role_tenant_id = $3`;
  const params = tenantId === null ? [userId, roleId] : [userId, roleId, tenantId];
  const res = await q.query<{ user_auth_role_id: string }>(
    `SELECT user_auth_role_id FROM sys.sys_user_auth_roles
      WHERE user_auth_role_user_id = $1
        AND user_auth_role_role_id = $2
        AND ${where}
        AND user_auth_role_revoked_at IS NULL`,
    params,
  );
  return res.rows[0] ? { grantId: res.rows[0].user_auth_role_id } : null;
}

export async function insertRoleGrant(
  q: DbConnector,
  params: {
    userId: string;
    roleId: string;
    tenantId: string | null;
    grantedBy: string | null;
  },
): Promise<RoleGrant> {
  const res = await q.query<RawGrantRow>(
    `INSERT INTO sys.sys_user_auth_roles
        (user_auth_role_user_id, user_auth_role_role_id,
         user_auth_role_tenant_id, user_auth_role_granted_by)
      VALUES ($1, $2, $3, $4)
      RETURNING user_auth_role_id,
                (SELECT auth_role_code FROM sys.sys_auth_roles WHERE auth_role_id = $2) AS role_code,
                user_auth_role_tenant_id, user_auth_role_granted_at,
                user_auth_role_granted_by, user_auth_role_act_id,
                to_char(user_auth_role_review_by, 'YYYY-MM-DD') AS review_by`,
    [params.userId, params.roleId, params.tenantId, params.grantedBy],
  );
  return rowToGrant(res.rows[0]!);
}

export async function revokeRoleGrant(
  q: DbConnector,
  grantId: string,
): Promise<boolean> {
  const res = await q.query(
    `UPDATE sys.sys_user_auth_roles
        SET user_auth_role_revoked_at = now()
      WHERE user_auth_role_id = $1 AND user_auth_role_revoked_at IS NULL`,
    [grantId],
  );
  return (res.rowCount ?? 0) === 1;
}

export async function findGrantById(
  q: DbConnector,
  grantId: string,
): Promise<{
  grantId: string; userId: string; tenantId: string | null; revokedAt: Date | null;
  roleId: string; roleCode: string;
} | null> {
  const res = await q.query<{
    user_auth_role_id: string;
    user_auth_role_user_id: string;
    user_auth_role_tenant_id: string | null;
    user_auth_role_revoked_at: Date | null;
    user_auth_role_role_id: string;
    role_code: string;
  }>(
    `SELECT g.user_auth_role_id, g.user_auth_role_user_id,
            g.user_auth_role_tenant_id, g.user_auth_role_revoked_at,
            g.user_auth_role_role_id, r.auth_role_code AS role_code
       FROM sys.sys_user_auth_roles g
       JOIN sys.sys_auth_roles r ON r.auth_role_id = g.user_auth_role_role_id
      WHERE g.user_auth_role_id = $1`,
    [grantId],
  );
  if (!res.rows[0]) return null;
  return {
    grantId: res.rows[0].user_auth_role_id,
    userId: res.rows[0].user_auth_role_user_id,
    tenantId: res.rows[0].user_auth_role_tenant_id,
    revokedAt: res.rows[0].user_auth_role_revoked_at,
    roleId: res.rows[0].user_auth_role_role_id,
    roleCode: res.rows[0].role_code,
  };
}
