/**
 * db/scripts/password-comune-tenant.ts
 * Una password comune per le utenze di UN tenant demo (richiesta di Enzo, 2026-12-01: giri di
 * verifica sul frontend di RTL Bank senza ricordare 158 password derivate).
 *
 *   RTL_PASSWORD_COMUNE=... pnpm --filter @heuresys/api exec tsx ../../db/scripts/password-comune-tenant.ts \
 *       --tenant=RTL_BANK [--dry-run | --annulla]
 *
 * La password arriva SOLO dall'ambiente (RTL_PASSWORD_COMUNE), mai da un argomento e mai nel log.
 * Tocca le sole utenze del tenant indicato con un'identità LOCAL; salta le utenze SERVICE, le
 * persone vere (REAL_PERSON_EMAILS) e chi porta PLATFORM_ADMIN o SECURITY_ADMIN.
 *
 * Reversibile: la credenziale corrente non si cancella, diventa storia; la nuova nasce corrente.
 * Il giornale `staging.password_comune_undo` lega la nuova credenziale alla precedente, e
 * `--annulla` ripristina le precedenti e toglie le nuove. Idempotente: ri-eseguirla con la stessa
 * password non riscrive chi l'ha già.
 */
import { Client } from "pg";
import argon2 from "argon2";
import { config as dotenvConfig } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { isRealPerson } from "../../apps/api/scripts/derive-access.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
dotenvConfig({ path: resolve(repoRoot, ".env"), quiet: true });

/** Stessi parametri del server (ADR-0005). */
const ARGON2_PARAMS = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4, hashLength: 32 } as const;

const DRY = process.argv.includes("--dry-run");
const ANNULLA = process.argv.includes("--annulla");
const TENANT = process.argv.find((a) => a.startsWith("--tenant="))?.slice("--tenant=".length);

async function main(): Promise<void> {
  if (!TENANT) throw new Error("manca --tenant=<TENANT_CODE>");
  const db = new Client({
    host: process.env.POSTGRES_HOST ?? "localhost",
    port: Number(process.env.POSTGRES_PORT ?? 5433),
    user: process.env.POSTGRES_USER ?? "heuresys",
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB ?? "heuresys_advanced",
  });
  await db.connect();
  try {
    await db.query(`CREATE SCHEMA IF NOT EXISTS staging`);
    await db.query(`CREATE TABLE IF NOT EXISTS staging.password_comune_undo (
      nuova_credenziale_id uuid PRIMARY KEY,
      precedente_credenziale_id uuid,
      tenant_code varchar(64) NOT NULL,
      creata_il timestamptz NOT NULL DEFAULT now(),
      annullata_il timestamptz)`);

    if (ANNULLA) {
      await db.query("BEGIN");
      const { rows } = await db.query<{ nuova: string; prec: string | null }>(
        `SELECT nuova_credenziale_id AS nuova, precedente_credenziale_id AS prec
           FROM staging.password_comune_undo WHERE tenant_code = $1 AND annullata_il IS NULL`,
        [TENANT],
      );
      for (const r of rows) {
        await db.query(`DELETE FROM sys.sys_auth_credentials WHERE auth_credential_id = $1`, [r.nuova]);
        if (r.prec) {
          await db.query(
            `UPDATE sys.sys_auth_credentials SET auth_credential_is_current = true, rotated_at = NULL WHERE auth_credential_id = $1`,
            [r.prec],
          );
        }
        await db.query(`UPDATE staging.password_comune_undo SET annullata_il = now() WHERE nuova_credenziale_id = $1`, [r.nuova]);
      }
      if (DRY) await db.query("ROLLBACK");
      else await db.query("COMMIT");
      console.log(`annullate ${rows.length} credenziali del tenant ${TENANT}${DRY ? " (dry-run, niente scritto)" : ""}`);
      return;
    }

    const password = process.env.RTL_PASSWORD_COMUNE;
    // Minimo 7: la lunghezza del valore scelto da Enzo per il tenant demo (2026-12-01).
    if (!password || password.length < 7) throw new Error("RTL_PASSWORD_COMUNE mancante o troppo corta");

    const { rows: utenti } = await db.query<{
      user_id: string; user_email: string; identity_id: string; cred_id: string | null; cred_hash: string | null;
    }>(
      `SELECT u.user_id, u.user_email, i.auth_identity_id AS identity_id,
              c.auth_credential_id AS cred_id, c.auth_credential_hash AS cred_hash
         FROM sys.sys_users u
         JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
         JOIN sys.sys_auth_identities i ON i.auth_identity_user_id = u.user_id AND i.auth_identity_provider = 'LOCAL'
         LEFT JOIN sys.sys_auth_credentials c ON c.auth_credential_identity_id = i.auth_identity_id AND c.auth_credential_is_current
        WHERE t.tenant_code = $1 AND u.user_status = 'ACTIVE' AND u.user_type <> 'SERVICE'
          AND NOT EXISTS (
            SELECT 1 FROM sys.sys_user_auth_roles ur
              JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
             WHERE ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL AND r.auth_role_code IN ('PLATFORM_ADMIN','SECURITY_ADMIN'))
        ORDER BY u.user_email`,
      [TENANT],
    );

    const stats = { visti: utenti.length, scritti: 0, gia: 0, persone_vere: 0 };
    await db.query("BEGIN");
    for (const u of utenti) {
      if (isRealPerson(u.user_email)) { stats.persone_vere++; continue; }
      if (u.cred_hash && (await argon2.verify(u.cred_hash, password).catch(() => false))) { stats.gia++; continue; }
      stats.scritti++;
      const hash = await argon2.hash(password, ARGON2_PARAMS);
      if (u.cred_id) {
        await db.query(
          `UPDATE sys.sys_auth_credentials SET auth_credential_is_current = false, rotated_at = now() WHERE auth_credential_id = $1`,
          [u.cred_id],
        );
      }
      const ins = await db.query<{ id: string }>(
        `INSERT INTO sys.sys_auth_credentials
           (auth_credential_identity_id, auth_credential_algorithm, auth_credential_hash,
            auth_credential_is_current, auth_credential_must_rotate)
         VALUES ($1, 'ARGON2ID', $2, true, false) RETURNING auth_credential_id AS id`,
        [u.identity_id, hash],
      );
      await db.query(
        `INSERT INTO staging.password_comune_undo (nuova_credenziale_id, precedente_credenziale_id, tenant_code) VALUES ($1, $2, $3)`,
        [ins.rows[0]!.id, u.cred_id, TENANT],
      );
    }
    if (DRY) await db.query("ROLLBACK");
    else await db.query("COMMIT");
    console.log(JSON.stringify({ tenant: TENANT, dryRun: DRY, ...stats }));
  } finally {
    await db.end();
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
