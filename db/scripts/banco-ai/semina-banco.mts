/**
 * db/scripts/banco-ai/semina-banco.mts — il banco isolato del mandato HEURESYS-AI-20261212 (corsia A, X-03).
 *
 * Scrive un file SQL che porta un database usa-e-getta del banco allo stato dichiarato in `fixture-tenant-sintetici.json`:
 * due tenant inventati (BANCO_ALFA, BANCO_BETA) con le stesse scritture del motore di provisioning del prodotto
 * (`apps/api/src/modules/tenants/provisioning.ts`, D-14, senza modello: tenant ACTIVE, amministratore con identità LOCAL e
 * credenziale Argon2id da ruotare, TENANT_ADMIN + USER, politica MFA spenta) e i tre profili delle prove.
 *
 * Perché un file SQL e non il motore stesso: sulla VM il file d'ambiente della CI non si carica (filtro dei segreti del
 * 12/12/2026), mentre `sudo -u postgres psql -p 5436` è ammesso con l'autenticazione locale. Il file non contiene segreti
 * utilizzabili: la parola d'ordine dell'amministratore si genera a caso, se ne scrive solo l'impronta Argon2id e la parola
 * si butta (nel banco non si entra dal login). Se le scritture del motore cambiano, questo file va riallineato: lo dice la
 * prova in testa al piano (sezione 5.1).
 *
 * Il file SQL è una sola transazione e comincia con la guardia: database heuresys_banco_ai_<N>, porta diversa dalla 5432,
 * commento «COPIA banco HEURESYS-AI…»; altrimenti si ferma prima della prima scrittura. È idempotente (ogni INSERT
 * controlla che la riga non ci sia già) e finisce con la post-condizione.
 *
 * Uso:
 *   pnpm --filter @heuresys/api exec tsx ../../db/scripts/banco-ai/semina-banco.mts <uscita.sql>
 *   sudo -u postgres psql -p 5436 -X -v ON_ERROR_STOP=1 -d heuresys_banco_ai_1 -f <uscita.sql>
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { hashPassword } from "../../../apps/api/src/modules/auth/password.js";

type Profilo = { chiave: string; email: string; firstName: string; lastName: string; ruoli: string[]; scopo: string };
type TenantFixture = {
  tenantCode: string; tenantName: string; tenantCountryCode: string; tenantIndustryCode: string;
  amministratore: { email: string; displayName: string }; profili: Profilo[];
};

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const testo = fs.readFileSync(path.join(AQUI, "fixture-tenant-sintetici.json"), "utf8");
const fixture = JSON.parse(testo) as { fixture: string; tenant: TenantFixture[] };
const impronta = crypto.createHash("sha256").update(testo.replace(/\r\n/g, "\n")).digest("hex");
const OUT = process.argv[2];
if (!OUT) throw new Error("uso: semina-banco.mts <uscita.sql>");

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const json = (o: unknown) => `${lit(JSON.stringify(o))}::jsonb`;
// la stessa funzione del prodotto (Argon2id con i parametri di apps/api/src/modules/auth/password.ts)
const impronteAdmin = await Promise.all(fixture.tenant.map(() => hashPassword(crypto.randomBytes(24).toString("base64url"))));

const utente = (tenantCode: string, email: string, display: string, first: string | null, last: string | null, locale: string | null, tz: string | null, meta: object) => `
INSERT INTO sys.sys_users (user_tenant_id, user_email, user_display_name, user_first_name, user_last_name, user_external_code,
                           user_status, user_type, user_locale, user_timezone, user_metadata)
SELECT t.tenant_id, ${lit(email)}, ${lit(display)}, ${first ? lit(first) : "NULL"}, ${last ? lit(last) : "NULL"}, NULL,
       'ACTIVE', 'STANDARD', ${locale ? lit(locale) : "NULL"}, ${tz ? lit(tz) : "NULL"}, ${json(meta)}
  FROM sys.sys_tenancies t
 WHERE t.tenant_code = ${lit(tenantCode)}
   AND NOT EXISTS (SELECT 1 FROM sys.sys_users u WHERE u.user_tenant_id = t.tenant_id AND lower(u.user_email) = lower(${lit(email)}));`;

const ruolo = (tenantCode: string, email: string, codice: string) => `
INSERT INTO sys.sys_user_auth_roles (user_auth_role_user_id, user_auth_role_role_id, user_auth_role_tenant_id, user_auth_role_granted_by)
SELECT u.user_id, r.auth_role_id, t.tenant_id, (SELECT id FROM _banco_attore)
  FROM sys.sys_tenancies t JOIN sys.sys_users u ON u.user_tenant_id = t.tenant_id AND lower(u.user_email) = lower(${lit(email)})
  JOIN sys.sys_auth_roles r ON r.auth_role_code = ${lit(codice)}
 WHERE t.tenant_code = ${lit(tenantCode)}
   AND NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles x WHERE x.user_auth_role_user_id = u.user_id AND x.user_auth_role_role_id = r.auth_role_id
                     AND x.user_auth_role_tenant_id = t.tenant_id AND x.user_auth_role_revoked_at IS NULL);`;

const parti: string[] = [];
parti.push(`-- Generato da db/scripts/banco-ai/semina-banco.mts il ${new Date().toISOString()}
-- fixture ${fixture.fixture}, impronta sha256 ${impronta}
\\set ON_ERROR_STOP on
BEGIN;
DO $guardia$
DECLARE c text := coalesce(shobj_description((SELECT oid FROM pg_database WHERE datname = current_database()), 'pg_database'), '');
BEGIN
  IF current_database() !~ '^heuresys_banco_ai_[0-9]+$' THEN RAISE EXCEPTION 'rifiuto: % non e'' un banco (heuresys_banco_ai_<N>)', current_database(); END IF;
  IF current_setting('port') = '5432' THEN RAISE EXCEPTION 'rifiuto: la porta 5432 e'' la produzione'; END IF;
  IF c NOT LIKE 'COPIA banco HEURESYS-AI%' THEN RAISE EXCEPTION 'rifiuto: % non porta il commento COPIA banco HEURESYS-AI', current_database(); END IF;
END $guardia$;
CREATE TEMP TABLE _banco_attore ON COMMIT DROP AS
SELECT u.user_id AS id FROM sys.sys_users u
  JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
  JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id AND r.auth_role_code = 'PLATFORM_ADMIN'
 WHERE u.user_status = 'ACTIVE' ORDER BY u.created_at LIMIT 1;
DO $attore$ BEGIN IF NOT EXISTS (SELECT 1 FROM _banco_attore) THEN RAISE EXCEPTION 'nessun PLATFORM_ADMIN attivo nella copia'; END IF; END $attore$;`);

fixture.tenant.forEach((t, i) => {
  parti.push(`
-- ===== ${t.tenantCode}: come provisionTenant (D-14), senza modello
INSERT INTO sys.sys_tenancies (tenant_code, tenant_name, tenant_legal_name, tenant_country_code, tenant_industry_code, tenant_size_band, tenant_status, tenant_metadata)
SELECT ${lit(t.tenantCode)}, ${lit(t.tenantName)}, NULL, ${lit(t.tenantCountryCode)}, ${lit(t.tenantIndustryCode)}, NULL, 'ACTIVE',
       jsonb_build_object('provisionedBy', (SELECT id FROM _banco_attore), 'provisionedVia', 'D-14-provision-engine', 'banco', 'HEURESYS-AI-20261212')
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_tenancies WHERE tenant_code = ${lit(t.tenantCode)});`);
  parti.push(utente(t.tenantCode, t.amministratore.email, t.amministratore.displayName, null, null, null, null, {}));
  parti.push(`
INSERT INTO sys.sys_auth_identities (auth_identity_user_id, auth_identity_provider, auth_identity_email_verified, auth_identity_is_active)
SELECT u.user_id, 'LOCAL', true, true
  FROM sys.sys_tenancies t JOIN sys.sys_users u ON u.user_tenant_id = t.tenant_id AND lower(u.user_email) = lower(${lit(t.amministratore.email)})
 WHERE t.tenant_code = ${lit(t.tenantCode)}
   AND NOT EXISTS (SELECT 1 FROM sys.sys_auth_identities i WHERE i.auth_identity_user_id = u.user_id AND i.auth_identity_provider = 'LOCAL');
INSERT INTO sys.sys_auth_credentials (auth_credential_identity_id, auth_credential_algorithm, auth_credential_hash, auth_credential_is_current, auth_credential_must_rotate)
SELECT i.auth_identity_id, 'ARGON2ID', ${lit(impronteAdmin[i]!)}, true, true
  FROM sys.sys_tenancies t JOIN sys.sys_users u ON u.user_tenant_id = t.tenant_id AND lower(u.user_email) = lower(${lit(t.amministratore.email)})
  JOIN sys.sys_auth_identities i ON i.auth_identity_user_id = u.user_id AND i.auth_identity_provider = 'LOCAL'
 WHERE t.tenant_code = ${lit(t.tenantCode)}
   AND NOT EXISTS (SELECT 1 FROM sys.sys_auth_credentials c WHERE c.auth_credential_identity_id = i.auth_identity_id);`);
  for (const r of ["TENANT_ADMIN", "USER"]) parti.push(ruolo(t.tenantCode, t.amministratore.email, r));
  parti.push(`
INSERT INTO sys.sys_auth_mfa_policies (auth_mfa_policy_tenant_id, auth_mfa_policy_enabled, auth_mfa_policy_role_codes, created_by, updated_by)
SELECT t.tenant_id, false, NULL, (SELECT id FROM _banco_attore), (SELECT id FROM _banco_attore)
  FROM sys.sys_tenancies t WHERE t.tenant_code = ${lit(t.tenantCode)}
ON CONFLICT (auth_mfa_policy_tenant_id) DO NOTHING;`);
  parti.push(`\n-- ===== ${t.tenantCode}: profili delle prove`);
  for (const p of t.profili) {
    parti.push(utente(t.tenantCode, p.email, `${p.lastName}, ${p.firstName}`, p.firstName, p.lastName, "it-IT", "Europe/Rome",
      { banco: "HEURESYS-AI-20261212", profilo: p.chiave }));
    for (const r of p.ruoli) parti.push(ruolo(t.tenantCode, p.email, r));
  }
});

const codici = fixture.tenant.map((t) => lit(t.tenantCode)).join(", ");
const attesi = fixture.tenant.reduce((n, t) => n + 1 + t.profili.length, 0);
parti.push(`
-- ===== post-condizione: i tenant ci sono, gli utenti sono quelli dichiarati, nessun profilo del banco sta fuori dai suoi tenant
DO $post$
DECLARE nt int; nu int; fuori int;
BEGIN
  SELECT count(*) INTO nt FROM sys.sys_tenancies WHERE tenant_code IN (${codici}) AND tenant_status = 'ACTIVE';
  SELECT count(*) INTO nu FROM sys.sys_users u JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id WHERE t.tenant_code IN (${codici});
  SELECT count(*) INTO fuori FROM sys.sys_users u JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
   WHERE u.user_metadata->>'banco' = 'HEURESYS-AI-20261212' AND t.tenant_code NOT IN (${codici});
  IF nt <> ${fixture.tenant.length} OR nu <> ${attesi} OR fuori <> 0 THEN
    RAISE EXCEPTION 'post-condizione: tenant %/${fixture.tenant.length}, utenti %/${attesi}, profili fuori %', nt, nu, fuori;
  END IF;
END $post$;
COMMIT;
`);

fs.writeFileSync(OUT, parti.join("\n"));
console.log(JSON.stringify({ scritto: OUT, fixture: fixture.fixture, improntaFixture: impronta, tenant: fixture.tenant.length, utentiAttesi: attesi }));
