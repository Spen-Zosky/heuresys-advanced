/**
 * apps/api/src/lib/accesso.ts — chi può lavorare adesso: l'utenza è attiva e l'azienda non è chiusa.
 *
 * Il gettone di accesso vive 15 minuti e da solo non sa che nel frattempo l'utenza è stata sospesa o
 * l'azienda chiusa. Il middleware rilegge questo stato a ogni richiesta, così togliere gli accessi vale
 * da subito. Accesso, rinnovo e scelta del profilo usano la stessa regola sull'azienda.
 *
 * La piattaforma non appartiene all'azienda: una sessione di piattaforma (senza tenant) non si ferma
 * quando si chiude l'azienda in cui la persona ha casa, altrimenti nessuno potrebbe riattivarla.
 */
import type { Pool, PoolClient } from "pg";

type Db = Pick<Pool | PoolClient, "query">;

/** Sospesa o archiviata. In attesa di attivazione non è chiusa: qualcuno deve poterla preparare. */
const AZIENDA_CHIUSA = "t.tenant_status IN ('SUSPENDED', 'ARCHIVED')";

export async function aziendaChiusa(db: Db, tenantId: string): Promise<boolean> {
  const r = await db.query(`SELECT 1 FROM sys.sys_tenancies t WHERE t.tenant_id = $1 AND ${AZIENDA_CHIUSA}`, [tenantId]);
  return r.rowCount === 1;
}

/** Se la sessione di questa persona vale ancora. `diAzienda` è falso per una sessione di piattaforma. */
export async function sessioneConsentita(db: Db, userId: string, diAzienda: boolean): Promise<boolean> {
  const r = await db.query<{ attiva: boolean; chiusa: boolean }>(
    `SELECT u.user_status = 'ACTIVE' AS attiva, ${AZIENDA_CHIUSA} AS chiusa
       FROM sys.sys_users u JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
      WHERE u.user_id = $1`,
    [userId],
  );
  const stato = r.rows[0];
  return stato !== undefined && stato.attiva && !(diAzienda && stato.chiusa);
}

/** Chiude le sessioni aperte di un'azienda, tranne quelle di piattaforma di chi ci ha casa. */
export async function chiudiSessioniAzienda(db: Db, tenantId: string): Promise<void> {
  await db.query(
    `UPDATE sys.sys_auth_refresh_tokens s
        SET auth_refresh_token_revoked_at = now(), auth_refresh_token_revoke_reason = 'TENANT_SUSPENDED'
      WHERE s.auth_refresh_token_tenant_id = $1 AND s.auth_refresh_token_revoked_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM sys.sys_user_auth_roles ur
            JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
           WHERE ur.user_auth_role_user_id = s.auth_refresh_token_user_id
             AND ur.user_auth_role_revoked_at IS NULL AND ur.user_auth_role_tenant_id IS NULL
             AND r.auth_role_is_platform AND r.auth_role_code = s.auth_refresh_token_active_role_code)`,
    [tenantId],
  );
}
