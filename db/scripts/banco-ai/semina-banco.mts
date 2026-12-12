/**
 * db/scripts/banco-ai/semina-banco.mts — il banco isolato del mandato HEURESYS-AI-20261212 (corsia A, X-03).
 *
 * Porta un database usa-e-getta del banco allo stato dichiarato in `fixture-tenant-sintetici.json`: due tenant inventati
 * (BANCO_ALFA, BANCO_BETA) creati con il motore di provisioning del prodotto (`provisionTenant`, D-14) e i tre profili delle
 * prove (decisore e ristretto in ALFA, decisore dell'altro tenant in BETA). Idempotente: ciò che c'è già si riconosce e
 * non si riscrive; la seconda corsa non scrive niente.
 *
 * Guardia, controllata PRIMA della prima scrittura e scritta nel verbale:
 *   - il database si chiama heuresys_banco_ai_<N> (mai heuresys_advanced, heuresys_advanced_anteprima, heuresys_ci);
 *   - la porta non è la 5432 (la produzione);
 *   - current_database() è quel nome e il database porta il commento «COPIA banco HEURESYS-AI…», messo da chi l'ha aperto.
 * Le parole d'ordine degli amministratori si generano a caso e non si conservano né si stampano: nel banco non si entra dal login.
 *
 * Uso (l'ambiente del cluster di prova si carica senza stamparlo, e POSTGRES_DB nomina il banco):
 *   set -a; . <env del cluster di prova>; set +a
 *   POSTGRES_DB=heuresys_banco_ai_1 pnpm --filter @heuresys/api exec tsx ../../db/scripts/banco-ai/semina-banco.mts <uscita.json>
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { env } from "../../../apps/api/src/config/env.js";
import { pool, withTransaction } from "../../../apps/api/src/db/client.js";
import { provisionTenant } from "../../../apps/api/src/modules/tenants/provisioning.js";
import { findTenantByCode } from "../../../apps/api/src/modules/tenants/repository.js";
import { insertUser, findRoleByCode, insertRoleGrant } from "../../../apps/api/src/modules/users/repository.js";
import type { ActorContext } from "../../../apps/api/src/lib/actor.js";

type Profilo = { chiave: string; email: string; firstName: string; lastName: string; ruoli: string[]; scopo: string };
type TenantFixture = {
  tenantCode: string; tenantName: string; tenantCountryCode: string; tenantIndustryCode: string;
  amministratore: { email: string; displayName: string }; profili: Profilo[];
};

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FILE_FIXTURE = path.join(AQUI, "fixture-tenant-sintetici.json");
const OUT = process.argv[2];
if (!OUT) throw new Error("uso: semina-banco.mts <uscita.json>");

const testo = fs.readFileSync(FILE_FIXTURE, "utf8");
const fixture = JSON.parse(testo) as { fixture: string; tenant: TenantFixture[] };
const verbale: Record<string, unknown> = {
  fixture: fixture.fixture,
  improntaFixture: crypto.createHash("sha256").update(testo.replace(/\r\n/g, "\n")).digest("hex"),
  avviato: new Date().toISOString(),
};
const scrivi = () => fs.writeFileSync(OUT, JSON.stringify(verbale, null, 1));

try {
  // ---- guardia: niente si scrive prima che il banco sia riconosciuto come tale
  const nome = env.POSTGRES_DB;
  const identita = (await pool.query<{ db: string; commento: string | null; porta: string }>(
    `SELECT current_database() AS db, shobj_description(d.oid, 'pg_database') AS commento, current_setting('port') AS porta
       FROM pg_database d WHERE d.datname = current_database()`)).rows[0];
  verbale["identita"] = { atteso: nome, ...identita };
  const rifiuti = [
    !/^heuresys_banco_ai_\d+$/.test(nome) && `il database ${nome} non è un banco (heuresys_banco_ai_<N>)`,
    Number(env.POSTGRES_PORT) === 5432 && "la porta 5432 è la produzione",
    identita?.porta === "5432" && "il server risponde sulla 5432, la produzione",
    identita?.db !== nome && `collegato a ${identita?.db}, non a ${nome}`,
    !(identita?.commento ?? "").startsWith("COPIA banco HEURESYS-AI") && "il database non porta il commento «COPIA banco HEURESYS-AI…»",
  ].filter(Boolean);
  if (rifiuti.length > 0) {
    verbale["esito"] = "rifiutato";
    verbale["rifiuti"] = rifiuti;
    throw new Error(`rifiuto: ${rifiuti.join("; ")}`);
  }

  // ---- l'attore: un amministratore di piattaforma già presente nella copia (chi provisiona, come nel prodotto)
  const pa = (await pool.query<{ id: string }>(
    `SELECT u.user_id AS id FROM sys.sys_users u
       JOIN sys.sys_user_auth_roles ur ON ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
       JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id AND r.auth_role_code = 'PLATFORM_ADMIN'
      WHERE u.user_status = 'ACTIVE' ORDER BY u.created_at LIMIT 1`)).rows[0];
  if (!pa) throw new Error("nessun PLATFORM_ADMIN attivo nella copia: il banco non si semina");
  const attore: ActorContext = { userId: pa.id, tenantId: null, roles: ["PLATFORM_ADMIN"] } as ActorContext;

  const esiti: unknown[] = [];
  for (const t of fixture.tenant) {
    let tenant = await findTenantByCode(pool, t.tenantCode);
    let creato = false;
    if (!tenant) {
      await provisionTenant(attore, {
        tenantCode: t.tenantCode, tenantName: t.tenantName, tenantCountryCode: t.tenantCountryCode,
        tenantIndustryCode: t.tenantIndustryCode, adminEmail: t.amministratore.email,
        adminDisplayName: t.amministratore.displayName, adminPassword: crypto.randomBytes(24).toString("base64url"),
      });
      tenant = await findTenantByCode(pool, t.tenantCode);
      creato = true;
    }
    if (!tenant) throw new Error(`${t.tenantCode}: il provisioning non ha lasciato il tenant`);
    const tenantId = tenant.tenantId;

    const profili = await withTransaction(async (c) => {
      const fatti: unknown[] = [];
      for (const p of t.profili) {
        let id = (await c.query<{ id: string }>(
          "SELECT user_id AS id FROM sys.sys_users WHERE user_tenant_id = $1 AND lower(user_email) = lower($2)", [tenantId, p.email])).rows[0]?.id;
        const nuovo = !id;
        if (!id) {
          id = (await insertUser(c, tenantId, {
            email: p.email, displayName: `${p.lastName}, ${p.firstName}`, firstName: p.firstName, lastName: p.lastName,
            externalCode: null, status: "ACTIVE", type: "STANDARD", locale: "it-IT", timezone: "Europe/Rome",
            metadata: { banco: "HEURESYS-AI-20261212", profilo: p.chiave },
          })).userId;
        }
        const ruoliNuovi: string[] = [];
        for (const codice of p.ruoli) {
          const ruolo = await findRoleByCode(c, codice);
          if (!ruolo) throw new Error(`ruolo ${codice} assente nella copia`);
          const c0 = (await c.query<{ n: string }>(
            `SELECT count(*) AS n FROM sys.sys_user_auth_roles WHERE user_auth_role_user_id = $1 AND user_auth_role_role_id = $2
                AND user_auth_role_tenant_id = $3 AND user_auth_role_revoked_at IS NULL`, [id, ruolo.id, tenantId])).rows[0];
          if (c0?.n === "0") {
            await insertRoleGrant(c, { userId: id, roleId: ruolo.id, tenantId, grantedBy: attore.userId });
            ruoliNuovi.push(codice);
          }
        }
        fatti.push({ chiave: p.chiave, userId: id, nuovo, ruoli: p.ruoli, ruoliNuovi });
      }
      return fatti;
    });
    esiti.push({ tenantCode: t.tenantCode, tenantId, creato, profili });
  }

  // ---- post-condizione: i due tenant esistono e nessun profilo del banco sta fuori dal suo tenant
  const fuori = (await pool.query<{ n: string }>(
    `SELECT count(*) AS n FROM sys.sys_users u JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
      WHERE u.user_metadata->>'banco' = 'HEURESYS-AI-20261212' AND t.tenant_code NOT IN ('BANCO_ALFA','BANCO_BETA')`)).rows[0];
  if (fuori?.n !== "0") throw new Error(`post-condizione: ${fuori?.n} profili del banco fuori dai tenant del banco`);

  verbale["esito"] = "seminato";
  verbale["tenant"] = esiti;
  verbale["scritture"] = esiti.some((e) => (e as { creato: boolean }).creato
    || ((e as { profili: { nuovo: boolean; ruoliNuovi: string[] }[] }).profili.some((p) => p.nuovo || p.ruoliNuovi.length > 0)));
} catch (x) {
  verbale["esito"] ??= "errore";
  verbale["errore"] = (x as Error).message;
  process.exitCode = 1;
} finally {
  verbale["finito"] = new Date().toISOString();
  scrivi();
  await pool.end();
}
console.log(JSON.stringify({ esito: verbale["esito"], scritture: verbale["scritture"] ?? null, errore: verbale["errore"] ?? null }));
