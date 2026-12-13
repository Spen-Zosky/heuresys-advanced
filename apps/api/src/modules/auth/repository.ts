/**
 * apps/api/src/modules/auth/repository.ts
 * All SQL against sys.sys_auth_* + sys.sys_users + sys.sys_user_auth_roles
 * for the auth module. Raw parameterised SQL via pg.Pool — Drizzle schemas
 * for sys.* will be introspected post-MVP and queries progressively migrated.
 *
 * Functions are pure data-access: no business decisions, no logging.
 * The service layer composes these calls inside transactions where needed.
 *
 * Per AUTH_SECURITY_PLAN §2, §4, §6, §9 + I5 (tenant isolation in API layer).
 */

import type { Pool, PoolClient } from "pg";
import type { RoleCode } from "../../config/constants.js";
import { RUOLO_DI_OGNI_UTENTE } from "../../lib/scope/mandati.js";
import { recordAuthEvent } from "../observability/prometheus.js";

/** Query connector — pool for autocommit, client for in-transaction work. */
export type DbConnector = Pool | PoolClient;

/* === Login lookups ======================================================= */

export interface LoginCandidate {
  userId: string;
  userTenantId: string;
  userEmail: string;
  userDisplayName: string;
  identityId: string;
  credentialId: string;
  credentialHash: string;
  credentialMustRotate: boolean;
}

/**
 * Resolves a login candidate by email. Returns 0 or more rows — service layer
 * treats >1 as ambiguous (rejected with generic 401, no enumeration).
 * Filters to ACTIVE users with LOCAL provider + active identity + current
 * credential. Case-insensitive email match.
 */
export async function findLoginCandidatesByEmail(
  q: DbConnector,
  email: string,
): Promise<LoginCandidate[]> {
  const { rows } = await q.query<{
    user_id: string;
    user_tenant_id: string;
    user_email: string;
    user_display_name: string;
    auth_identity_id: string;
    auth_credential_id: string;
    auth_credential_hash: string;
    auth_credential_must_rotate: boolean;
  }>(
    `
    SELECT u.user_id, u.user_tenant_id, u.user_email, u.user_display_name,
           i.auth_identity_id,
           c.auth_credential_id, c.auth_credential_hash, c.auth_credential_must_rotate
      FROM sys.sys_users u
      JOIN sys.sys_auth_identities i ON i.auth_identity_user_id = u.user_id
                                    AND i.auth_identity_provider = 'LOCAL'
                                    AND i.auth_identity_is_active = true
      JOIN sys.sys_auth_credentials c ON c.auth_credential_identity_id = i.auth_identity_id
                                     AND c.auth_credential_is_current = true
     WHERE lower(u.user_email) = lower($1)
       AND u.user_status = 'ACTIVE'
    `,
    [email],
  );

  return rows.map((r) => ({
    userId: r.user_id,
    userTenantId: r.user_tenant_id,
    userEmail: r.user_email,
    userDisplayName: r.user_display_name,
    identityId: r.auth_identity_id,
    credentialId: r.auth_credential_id,
    credentialHash: r.auth_credential_hash,
    credentialMustRotate: r.auth_credential_must_rotate,
  }));
}

/**
 * Returns roles granted to a user. Each row indicates platform-scope
 * (tenantId NULL) or tenant-scope (tenantId populated). The service layer
 * chooses the JWT tenant_id claim based on the platform-role presence.
 */
export interface UserRoleGrant {
  roleCode: RoleCode;
  isPlatform: boolean;
  tenantId: string | null;
}

export async function getUserRoleGrants(
  q: DbConnector,
  userId: string,
): Promise<UserRoleGrant[]> {
  const { rows } = await q.query<{
    role_code: string;
    is_platform: boolean;
    tenant_id: string | null;
  }>(
    // Il ruolo USER è comune a ogni utente (Enzo, 2026-10-31; invariante I17): con /me ogni
    // persona accede a tutti i propri dati, secondo le regole generali di accesso e
    // visibilità. Non dipende da un'assegnazione che qualcuno deve ricordarsi di fare: se
    // la riga manca, il ruolo si aggiunge qui, nel tenant della persona. L'analisi del
    // 2026-10-31 aveva misurato ruoli funzionali senza USER che perdevano l'area personale
    // (D-09) e un menu che offriva voci /me/* poi negate (D-16).
    `
    SELECT r.auth_role_code        AS role_code,
           r.auth_role_is_platform AS is_platform,
           uar.user_auth_role_tenant_id AS tenant_id
      FROM sys.sys_user_auth_roles uar
      JOIN sys.sys_auth_roles r ON r.auth_role_id = uar.user_auth_role_role_id
     WHERE uar.user_auth_role_user_id = $1
       AND uar.user_auth_role_revoked_at IS NULL
    UNION ALL
    SELECT r.auth_role_code, r.auth_role_is_platform, u.user_tenant_id
      FROM sys.sys_users u
      JOIN sys.sys_auth_roles r ON r.auth_role_code = $2
     WHERE u.user_id = $1
       AND NOT EXISTS (
         SELECT 1 FROM sys.sys_user_auth_roles uar
          WHERE uar.user_auth_role_user_id = u.user_id
            AND uar.user_auth_role_role_id = r.auth_role_id
            AND uar.user_auth_role_revoked_at IS NULL)
    `,
    [userId, RUOLO_DI_OGNI_UTENTE],
  );

  return rows.map((r) => ({
    roleCode: r.role_code as RoleCode,
    isPlatform: r.is_platform,
    tenantId: r.tenant_id,
  }));
}

/* === Credential rotation ================================================= */

export async function markCredentialNotCurrent(
  q: DbConnector,
  credentialId: string,
): Promise<void> {
  await q.query(
    `UPDATE sys.sys_auth_credentials
        SET auth_credential_is_current = false,
            rotated_at = now()
      WHERE auth_credential_id = $1`,
    [credentialId],
  );
}

export async function markAllCredentialsNotCurrentForUser(
  q: DbConnector,
  userId: string,
): Promise<void> {
  await q.query(
    `UPDATE sys.sys_auth_credentials c
        SET auth_credential_is_current = false,
            rotated_at = now()
       FROM sys.sys_auth_identities i
      WHERE c.auth_credential_identity_id = i.auth_identity_id
        AND i.auth_identity_user_id = $1
        AND c.auth_credential_is_current = true`,
    [userId],
  );
}

/** D-14: create a fresh LOCAL identity for a just-created user. Returns its id. */
export async function insertIdentity(q: DbConnector, userId: string): Promise<string> {
  const { rows } = await q.query<{ auth_identity_id: string }>(
    `INSERT INTO sys.sys_auth_identities
        (auth_identity_user_id, auth_identity_provider,
         auth_identity_email_verified, auth_identity_is_active)
      VALUES ($1, 'LOCAL', true, true)
      RETURNING auth_identity_id`,
    [userId],
  );
  return rows[0]!.auth_identity_id;
}

export async function insertCredential(
  q: DbConnector,
  params: { identityId: string; hash: string; mustRotate?: boolean },
): Promise<string> {
  const { rows } = await q.query<{ auth_credential_id: string }>(
    `INSERT INTO sys.sys_auth_credentials
       (auth_credential_identity_id, auth_credential_algorithm,
        auth_credential_hash, auth_credential_is_current,
        auth_credential_must_rotate)
     VALUES ($1, 'ARGON2ID', $2, true, $3)
     RETURNING auth_credential_id`,
    [params.identityId, params.hash, params.mustRotate ?? false],
  );
  return rows[0]!.auth_credential_id;
}

/* === Refresh token rotation chain ======================================== */

export interface RefreshTokenRow {
  refreshTokenId: string;
  userId: string;
  tenantId: string;
  familyId: string;
  previousId: string | null;
  usedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
  /** ADR-0050 D5: ultima verifica del secondo fattore della sessione, portata avanti. */
  stepUpAt: Date | null;
  /** ADR-0066 D3: il profilo con cui la sessione lavora (null = sessione nata prima, o con un solo profilo). */
  activeRoleCode: RoleCode | null;
}

export interface InsertRefreshTokenParams {
  userId: string;
  tenantId: string;
  familyId: string;
  previousId: string | null;
  tokenHash: string;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
  /** ADR-0050 D5: ultima verifica del secondo fattore della sessione (null = nessuna). */
  secondoFattoreAt?: Date | null;
  /** ADR-0066 D3: il profilo della sessione (null = la persona ha un solo profilo). */
  activeRoleCode?: RoleCode | null;
}

export async function insertRefreshToken(
  q: DbConnector,
  params: InsertRefreshTokenParams,
): Promise<{ refreshTokenId: string; issuedAt: Date }> {
  const { rows } = await q.query<{
    auth_refresh_token_id: string;
    auth_refresh_token_issued_at: Date;
  }>(
    `INSERT INTO sys.sys_auth_refresh_tokens
       (auth_refresh_token_user_id, auth_refresh_token_tenant_id,
        auth_refresh_token_family_id, auth_refresh_token_previous_id,
        auth_refresh_token_hash, auth_refresh_token_expires_at,
        auth_refresh_token_ip, auth_refresh_token_user_agent,
        auth_refresh_token_step_up_at, auth_refresh_token_active_role_code)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING auth_refresh_token_id, auth_refresh_token_issued_at`,
    [
      params.userId,
      params.tenantId,
      params.familyId,
      params.previousId,
      params.tokenHash,
      params.expiresAt,
      params.ip,
      params.userAgent,
      params.secondoFattoreAt ?? null,
      params.activeRoleCode ?? null,
    ],
  );
  return {
    refreshTokenId: rows[0]!.auth_refresh_token_id,
    issuedAt: rows[0]!.auth_refresh_token_issued_at,
  };
}

export async function findRefreshTokenByHash(
  q: DbConnector,
  tokenHash: string,
): Promise<RefreshTokenRow | null> {
  const { rows } = await q.query<{
    auth_refresh_token_id: string;
    auth_refresh_token_user_id: string;
    auth_refresh_token_tenant_id: string;
    auth_refresh_token_family_id: string;
    auth_refresh_token_previous_id: string | null;
    auth_refresh_token_used_at: Date | null;
    auth_refresh_token_revoked_at: Date | null;
    auth_refresh_token_expires_at: Date;
    auth_refresh_token_step_up_at: Date | null;
    auth_refresh_token_active_role_code: string | null;
  }>(
    `SELECT auth_refresh_token_id, auth_refresh_token_user_id,
            auth_refresh_token_tenant_id, auth_refresh_token_family_id,
            auth_refresh_token_previous_id, auth_refresh_token_used_at,
            auth_refresh_token_revoked_at, auth_refresh_token_expires_at,
            auth_refresh_token_step_up_at, auth_refresh_token_active_role_code
       FROM sys.sys_auth_refresh_tokens
      WHERE auth_refresh_token_hash = $1`,
    [tokenHash],
  );
  if (rows.length === 0) return null;
  const r = rows[0]!;
  return {
    refreshTokenId: r.auth_refresh_token_id,
    userId: r.auth_refresh_token_user_id,
    tenantId: r.auth_refresh_token_tenant_id,
    familyId: r.auth_refresh_token_family_id,
    previousId: r.auth_refresh_token_previous_id,
    usedAt: r.auth_refresh_token_used_at,
    revokedAt: r.auth_refresh_token_revoked_at,
    expiresAt: r.auth_refresh_token_expires_at,
    stepUpAt: r.auth_refresh_token_step_up_at,
    activeRoleCode: (r.auth_refresh_token_active_role_code as RoleCode | null) ?? null,
  };
}

/**
 * ADR-0066 D2: il profilo che la persona ha scelto l'ultima volta, letto dal registro degli
 * accessi. Serve solo a proporlo in cima alla scelta: non si sceglie mai da sé.
 */
export async function lastChosenRole(q: DbConnector, userId: string): Promise<RoleCode | null> {
  const { rows } = await q.query<{ to: string | null }>(
    `SELECT auth_login_event_details->>'to' AS to
       FROM sys.sys_auth_login_events
      WHERE auth_login_event_user_id = $1
        AND auth_login_event_type IN ('ROLE_SELECTED', 'ROLE_SWITCHED')
      ORDER BY created_at DESC
      LIMIT 1`,
    [userId],
  );
  return (rows[0]?.to as RoleCode | null | undefined) ?? null;
}

/** ADR-0066: vero se la famiglia ha già righe di rinnovo (una sessione di scelta si usa una volta). */
export async function familyExists(q: DbConnector, familyId: string): Promise<boolean> {
  const { rowCount } = await q.query(
    `SELECT 1 FROM sys.sys_auth_refresh_tokens WHERE auth_refresh_token_family_id = $1 LIMIT 1`,
    [familyId],
  );
  return (rowCount ?? 0) > 0;
}

/**
 * ADR-0066: vero se dopo `since` le sessioni della persona sono state chiuse d'autorità (revoca
 * dell'amministratore, reset o cambio della password, blocco). Una sessione di sola scelta nata
 * prima non deve poter diventare una sessione piena.
 */
export async function sessionsInvalidatedSince(q: DbConnector, userId: string, since: Date): Promise<boolean> {
  const { rowCount } = await q.query(
    `SELECT 1 FROM sys.sys_auth_login_events
      WHERE auth_login_event_user_id = $1
        AND auth_login_event_type IN ('REVOKED_BY_ADMIN', 'PASSWORD_RESET_COMPLETED',
                                      'PASSWORD_CHANGED_BY_USER', 'ACCOUNT_LOCKED')
        AND created_at >= $2
      LIMIT 1`,
    [userId, since],
  );
  return (rowCount ?? 0) > 0;
}

/**
 * Atomically marks a refresh token used. Returns true on success, false if
 * the token was already used or revoked (race-condition safe via RETURNING).
 */
export async function tryMarkRefreshTokenUsed(
  q: DbConnector,
  refreshTokenId: string,
): Promise<boolean> {
  const { rowCount } = await q.query(
    `UPDATE sys.sys_auth_refresh_tokens
        SET auth_refresh_token_used_at = now()
      WHERE auth_refresh_token_id = $1
        AND auth_refresh_token_used_at IS NULL
        AND auth_refresh_token_revoked_at IS NULL`,
    [refreshTokenId],
  );
  return (rowCount ?? 0) === 1;
}

export async function revokeRefreshFamily(
  q: DbConnector,
  familyId: string,
  reason: string,
): Promise<number> {
  const { rowCount } = await q.query(
    `UPDATE sys.sys_auth_refresh_tokens
        SET auth_refresh_token_revoked_at = now(),
            auth_refresh_token_revoke_reason = $2
      WHERE auth_refresh_token_family_id = $1
        AND auth_refresh_token_revoked_at IS NULL`,
    [familyId, reason],
  );
  return rowCount ?? 0;
}

export async function revokeAllRefreshTokensForUser(
  q: DbConnector,
  userId: string,
  reason: string,
): Promise<number> {
  const { rowCount } = await q.query(
    `UPDATE sys.sys_auth_refresh_tokens
        SET auth_refresh_token_revoked_at = now(),
            auth_refresh_token_revoke_reason = $2
      WHERE auth_refresh_token_user_id = $1
        AND auth_refresh_token_revoked_at IS NULL`,
    [userId, reason],
  );
  return rowCount ?? 0;
}

/**
 * Revoke a single family, GUARDED by user_id (self-service: a user can only revoke
 * their OWN family — prevents cross-user revoke). rowCount 0 => not owned / already
 * fully revoked => the service treats it as a 404.
 */
export async function revokeRefreshFamilyForUser(
  q: DbConnector,
  familyId: string,
  userId: string,
  reason: string,
): Promise<number> {
  const { rowCount } = await q.query(
    `UPDATE sys.sys_auth_refresh_tokens
        SET auth_refresh_token_revoked_at = now(),
            auth_refresh_token_revoke_reason = $3
      WHERE auth_refresh_token_family_id = $1
        AND auth_refresh_token_user_id = $2
        AND auth_refresh_token_revoked_at IS NULL`,
    [familyId, userId, reason],
  );
  return rowCount ?? 0;
}

/**
 * Revoke all of a user's active families EXCEPT one (log-out-everywhere-else). A NULL
 * exceptFamilyId revokes every family. Only ever touches the caller's own families, so
 * a foreign exceptFamilyId simply revokes everything. Returns DISTINCT families revoked.
 */
export async function revokeOtherRefreshFamiliesForUser(
  q: DbConnector,
  userId: string,
  exceptFamilyId: string | null,
  reason: string,
): Promise<number> {
  const { rows } = await q.query<{ n: number }>(
    `WITH revoked AS (
       UPDATE sys.sys_auth_refresh_tokens
          SET auth_refresh_token_revoked_at = now(),
              auth_refresh_token_revoke_reason = $3
        WHERE auth_refresh_token_user_id = $1
          AND ($2::uuid IS NULL OR auth_refresh_token_family_id <> $2)
          AND auth_refresh_token_revoked_at IS NULL
        RETURNING auth_refresh_token_family_id
     )
     SELECT count(DISTINCT auth_refresh_token_family_id)::int AS n FROM revoked`,
    [userId, exceptFamilyId, reason],
  );
  return rows[0]?.n ?? 0;
}

/* === Login event log ===================================================== */

export interface InsertLoginEventParams {
  userId: string | null;
  tenantId: string | null;
  type: string;
  ip: string | null;
  userAgent: string | null;
  details?: Record<string, unknown>;
}

export async function insertLoginEvent(
  q: DbConnector,
  params: InsertLoginEventParams,
): Promise<void> {
  await q.query(
    `INSERT INTO sys.sys_auth_login_events
       (auth_login_event_user_id, auth_login_event_tenant_id,
        auth_login_event_type, auth_login_event_ip,
        auth_login_event_user_agent, auth_login_event_details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      params.userId,
      params.tenantId,
      params.type,
      params.ip,
      params.userAgent,
      JSON.stringify(params.details ?? {}),
    ],
  );
  // D-09: mirror this persisted auth event onto the Prometheus counter
  // (no-op unless PROM_METRICS_ENABLED; never throws).
  recordAuthEvent(params.type);
}

/* === /auth/me lookup ===================================================== */

export interface MeRecord {
  userId: string;
  email: string;
  userTenantId: string;
  firstName: string | null;
  lastName: string | null;
  displayName: string | null;
}

export async function findUserForMe(
  q: DbConnector,
  userId: string,
): Promise<MeRecord | null> {
  const { rows } = await q.query<{
    user_id: string;
    user_email: string;
    user_tenant_id: string;
    user_first_name: string | null;
    user_last_name: string | null;
    user_display_name: string | null;
  }>(
    `SELECT user_id, user_email, user_tenant_id, user_first_name, user_last_name, user_display_name
       FROM sys.sys_users
      WHERE user_id = $1
        AND user_status = 'ACTIVE'`,
    [userId],
  );
  if (rows.length === 0) return null;
  const r = rows[0]!;
  return {
    userId: r.user_id,
    email: r.user_email,
    userTenantId: r.user_tenant_id,
    firstName: r.user_first_name,
    lastName: r.user_last_name,
    displayName: r.user_display_name,
  };
}

/* === Password reset ====================================================== */

export interface InsertPasswordResetTokenParams {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  requesterIp: string | null;
}

export async function insertPasswordResetToken(
  q: DbConnector,
  params: InsertPasswordResetTokenParams,
): Promise<string> {
  const { rows } = await q.query<{ auth_password_reset_token_id: string }>(
    `INSERT INTO sys.sys_auth_password_reset_tokens
       (auth_password_reset_user_id, auth_password_reset_token_hash,
        auth_password_reset_expires_at, auth_password_reset_requester_ip)
     VALUES ($1, $2, $3, $4)
     RETURNING auth_password_reset_token_id`,
    [params.userId, params.tokenHash, params.expiresAt, params.requesterIp],
  );
  return rows[0]!.auth_password_reset_token_id;
}

export interface PasswordResetTokenRow {
  tokenId: string;
  userId: string;
  expiresAt: Date;
}

export async function findActivePasswordResetByHash(
  q: DbConnector,
  tokenHash: string,
): Promise<PasswordResetTokenRow | null> {
  const { rows } = await q.query<{
    auth_password_reset_token_id: string;
    auth_password_reset_user_id: string;
    auth_password_reset_expires_at: Date;
  }>(
    `SELECT auth_password_reset_token_id, auth_password_reset_user_id,
            auth_password_reset_expires_at
       FROM sys.sys_auth_password_reset_tokens
      WHERE auth_password_reset_token_hash = $1
        AND auth_password_reset_used_at IS NULL
        AND auth_password_reset_expires_at > now()`,
    [tokenHash],
  );
  if (rows.length === 0) return null;
  const r = rows[0]!;
  return {
    tokenId: r.auth_password_reset_token_id,
    userId: r.auth_password_reset_user_id,
    expiresAt: r.auth_password_reset_expires_at,
  };
}

/**
 * Atomically marks a password-reset token used. Returns true on success,
 * false if the token was already used (race-condition safe via WHERE clause).
 */
export async function tryMarkPasswordResetUsed(
  q: DbConnector,
  tokenId: string,
): Promise<boolean> {
  const { rowCount } = await q.query(
    `UPDATE sys.sys_auth_password_reset_tokens
        SET auth_password_reset_used_at = now()
      WHERE auth_password_reset_token_id = $1
        AND auth_password_reset_used_at IS NULL`,
    [tokenId],
  );
  return (rowCount ?? 0) === 1;
}

/**
 * Returns the LOCAL identity for a user (single row expected by schema's
 * partial unique index). Used by password-reset complete to know which
 * identity to attach the new credential to.
 */
export async function findLocalIdentityForUser(
  q: DbConnector,
  userId: string,
): Promise<{ identityId: string } | null> {
  const { rows } = await q.query<{ auth_identity_id: string }>(
    `SELECT auth_identity_id
       FROM sys.sys_auth_identities
      WHERE auth_identity_user_id = $1
        AND auth_identity_provider = 'LOCAL'
        AND auth_identity_is_active = true
      LIMIT 1`,
    [userId],
  );
  if (rows.length === 0) return null;
  return { identityId: rows[0]!.auth_identity_id };
}

/**
 * Lookup user by email for password-reset request. Returns rows (0..N) —
 * service layer returns 204 regardless of count (no enumeration).
 */
export async function findUsersByEmailForReset(
  q: DbConnector,
  email: string,
): Promise<Array<{ userId: string; tenantId: string }>> {
  const { rows } = await q.query<{ user_id: string; user_tenant_id: string }>(
    `SELECT user_id, user_tenant_id
       FROM sys.sys_users
      WHERE lower(user_email) = lower($1)
        AND user_status = 'ACTIVE'`,
    [email],
  );
  return rows.map((r) => ({ userId: r.user_id, tenantId: r.user_tenant_id }));
}

/* --- Active session listing (MVP-3 Tappa E admin endpoint) ------------ */

export interface ActiveSessionRow {
  familyId: string;
  tenantId: string;
  firstIssuedAt: Date;
  lastIssuedAt: Date;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
}

/**
 * Lists the active refresh-token families (≈ "sessions") for a user.
 *
 * A family represents one continuous login chain (initial login + subsequent
 * rotations). The active set is defined as: at least one token in the family
 * is not used, not revoked, and not expired. We expose the family-level
 * aggregate, not the individual rotation rows, since the rotated token is the
 * implementation detail of the rotation chain.
 */
export async function listActiveRefreshTokenFamiliesForUser(
  q: DbConnector,
  userId: string,
  limit?: number,
): Promise<ActiveSessionRow[]> {
  const { rows } = await q.query<{
    family_id: string;
    tenant_id: string;
    first_issued_at: Date;
    last_issued_at: Date;
    expires_at: Date;
    ip: string | null;
    user_agent: string | null;
  }>(
    `SELECT
        auth_refresh_token_family_id   AS family_id,
        MAX(auth_refresh_token_tenant_id::text)::uuid AS tenant_id,
        MIN(auth_refresh_token_issued_at)  AS first_issued_at,
        MAX(auth_refresh_token_issued_at)  AS last_issued_at,
        MAX(auth_refresh_token_expires_at) AS expires_at,
        (ARRAY_AGG(auth_refresh_token_ip
                    ORDER BY auth_refresh_token_issued_at DESC))[1]::text AS ip,
        (ARRAY_AGG(auth_refresh_token_user_agent
                    ORDER BY auth_refresh_token_issued_at DESC))[1] AS user_agent
       FROM sys.sys_auth_refresh_tokens
      WHERE auth_refresh_token_user_id = $1
        AND auth_refresh_token_family_id IN (
          SELECT auth_refresh_token_family_id
            FROM sys.sys_auth_refresh_tokens
           WHERE auth_refresh_token_user_id = $1
             AND auth_refresh_token_used_at    IS NULL
             AND auth_refresh_token_revoked_at IS NULL
             AND auth_refresh_token_expires_at > now()
        )
      GROUP BY auth_refresh_token_family_id
      ORDER BY MAX(auth_refresh_token_issued_at) DESC${limit !== undefined ? " LIMIT $2" : ""}`,
    limit !== undefined ? [userId, limit] : [userId],
  );
  return rows.map((r) => ({
    familyId: r.family_id,
    tenantId: r.tenant_id,
    firstIssuedAt: r.first_issued_at,
    lastIssuedAt: r.last_issued_at,
    expiresAt: r.expires_at,
    ip: r.ip,
    userAgent: r.user_agent,
  }));
}

/* --- Role × Permission matrix (read-only, MVP-2a /admin/roles) -------- */

export async function listRolePermissions(
  q: DbConnector,
): Promise<Array<{
  roleCode: string;
  permissionCode: string;
  permissionResource: string;
  permissionAction: string;
}>> {
  const res = await q.query<{
    role_code: string;
    permission_code: string;
    permission_resource: string;
    permission_action: string;
  }>(
    `SELECT r.auth_role_code        AS role_code,
            p.auth_permission_code  AS permission_code,
            p.auth_permission_resource AS permission_resource,
            p.auth_permission_action   AS permission_action
       FROM sys.sys_auth_role_permissions rp
       JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
       JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      -- [collaudo B, P1.4] Lo stesso filtro della cache dei permessi (auth/cache-loader.ts):
      -- un legame ritirato (ADR-0035, 000420) resta come riga di storia ma non è concesso.
      -- Senza il filtro la matrice mostrava come concessi i permessi ritirati (per esempio
      -- gdpr:erase a HRMS_MANAGER, ritirato da 000423) e chi governa gli accessi decideva su
      -- un quadro falso.
      WHERE rp.revoked_at IS NULL
        AND r.retired_at IS NULL
      ORDER BY r.auth_role_code, p.auth_permission_code`,
  );
  return res.rows.map((row) => ({
    roleCode: row.role_code,
    permissionCode: row.permission_code,
    permissionResource: row.permission_resource,
    permissionAction: row.permission_action,
  }));
}

/* === Mandatory-MFA policy (MVP-4 par.2.5 #4) ============================== */

export interface MfaPolicyRow {
  policyId: string;
  tenantId: string;
  enabled: boolean;
  roleCodes: string[] | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The tenant's mandatory-MFA policy row, or null when none exists (gate OFF). */
export async function findMfaPolicyForTenant(
  db: DbConnector,
  tenantId: string,
): Promise<MfaPolicyRow | null> {
  const result = await db.query<{
    policy_id: string;
    tenant_id: string;
    enabled: boolean;
    role_codes: string[] | null;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT auth_mfa_policy_id         AS policy_id,
            auth_mfa_policy_tenant_id  AS tenant_id,
            auth_mfa_policy_enabled    AS enabled,
            auth_mfa_policy_role_codes AS role_codes,
            created_at, updated_at
       FROM sys.sys_auth_mfa_policies
      WHERE auth_mfa_policy_tenant_id = $1`,
    [tenantId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    policyId: row.policy_id,
    tenantId: row.tenant_id,
    enabled: row.enabled,
    roleCodes: row.role_codes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/* === MFA exemptions (#9 WI-A) ============================================= */

/**
 * True when the user has an ACTIVE per-user MFA exemption
 * (sys.sys_auth_mfa_exemptions, mig 000116). Used by the login §3b gate to let a
 * headless service account (Agent SDK, PLATFORM_ADMIN) bypass the mandatory-MFA
 * requirement. Invariant I7: the exemption is an auth-only table, never a flag on
 * sys_users. Empty table -> returns false for everyone (login behaviour unchanged).
 * ADR-0050 D3 (mig 000474): un'esenzione scaduta vale come assente.
 */
export async function isUserMfaExempt(
  db: DbConnector,
  userId: string,
): Promise<boolean> {
  const result = await db.query<{ exempt: boolean }>(
    `SELECT EXISTS (
        SELECT 1 FROM sys.sys_auth_mfa_exemptions
         WHERE auth_mfa_exemption_user_id = $1
           AND auth_mfa_exemption_enabled = true
           AND auth_mfa_exemption_expires_at > now()
      ) AS exempt`,
    [userId],
  );
  return result.rows[0]?.exempt ?? false;
}

/* ── ADR-0050 D5 — la conferma recente del secondo fattore, per sessione ─────────────── */

/**
 * Segna sulla sessione (famiglia di rinnovo) una verifica del secondo fattore adesso.
 * Tocca solo le righe vive della famiglia e di quella persona: una famiglia chiusa
 * (logout, replay) non si riapre con una conferma. Restituisce quante righe ha segnato.
 */
export async function segnaConfermaDiSessione(
  q: DbConnector,
  familyId: string,
  userId: string,
  quando: Date,
): Promise<number> {
  // Tutte le righe vive della famiglia: quella non ancora usata porta la conferma al
  // prossimo rinnovo, le altre la tengono come storia della sessione.
  const { rowCount } = await q.query(
    `UPDATE sys.sys_auth_refresh_tokens
        SET auth_refresh_token_step_up_at = $3
      WHERE auth_refresh_token_family_id = $1
        AND auth_refresh_token_user_id = $2
        AND auth_refresh_token_revoked_at IS NULL
        AND auth_refresh_token_expires_at > now()`,
    [familyId, userId, quando],
  );
  return rowCount ?? 0;
}
