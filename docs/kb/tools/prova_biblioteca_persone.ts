/**
 * docs/kb/tools/prova_biblioteca_persone.ts — la prova dal vivo delle voci R4 e R4b del piano RAG
 * (ADR-0065 D3a): che cosa trovano nella biblioteca dell'assistente persone vere di un tenant, ognuna
 * con il suo profilo, e se qualcosa sfugge al filtro.
 *
 *   cd apps/api && pnpm exec tsx ../../docs/kb/tools/prova_biblioteca_persone.ts \
 *     persona@tenant[:PROFILO] altra@tenant[:PROFILO] -- "domanda uno" "domanda due"
 *
 * Sola lettura. Per ogni persona costruisce l'attore come lo costruisce una sessione (le concessioni
 * di `getUserRoleGrants`, ridotte al profilo scelto con `ruoliDelProfilo` e `tenantDelProfilo`),
 * poi stampa:
 *   - il conto dei pezzi visibili per scaffale, genere e pubblico (`contoVisibili`);
 *   - per ogni domanda i primi risultati della stessa ricerca della rotta /v1/assistant-knowledge/search;
 *   - tre controlli indipendenti dal filtro: nessun pezzo di un altro tenant, nessuna fonte con un
 *     permesso che la persona non ha, nessun pezzo dello scaffale PERSONE (R4c non è attivo).
 * Esce con 1 se un controllo trova una fuga. I titoli stampati sono dati del tenant: l'uscita resta
 * sulla macchina che la produce e non entra nel repository.
 */
import { pool } from "../../../apps/api/src/db/client.js";
import type { RoleCode } from "../../../apps/api/src/config/constants.js";
import type { ActorContext } from "../../../apps/api/src/lib/actor.js";
import { loadRolePermissionCache } from "../../../apps/api/src/modules/auth/cache-loader.js";
import { getUserRoleGrants } from "../../../apps/api/src/modules/auth/repository.js";
import { ruoliDelProfilo, tenantDelProfilo } from "../../../apps/api/src/modules/auth/profili.js";
import { userPermissionCodes } from "../../../apps/api/src/middleware/rbac.js";
import { contoVisibili } from "../../../apps/api/src/modules/assistant-knowledge/repository.js";
import { assistantKnowledgeService, lettoreDi } from "../../../apps/api/src/modules/assistant-knowledge/service.js";

const argomenti = process.argv.slice(2);
const taglio = argomenti.indexOf("--");
const persone = taglio < 0 ? argomenti : argomenti.slice(0, taglio);
const domande = taglio < 0 ? [] : argomenti.slice(taglio + 1);
if (persone.length === 0) {
  console.error("uso: prova_biblioteca_persone.ts email[:PROFILO] ... -- \"domanda\" ...");
  process.exit(2);
}

async function attoreDi(voce: string): Promise<{ attore: ActorContext; nome: string }> {
  const [email, profiloChiesto] = voce.split(":");
  const { rows } = await pool.query<{ id: string; tenant: string | null; nome: string }>(
    `SELECT u.user_id AS id, u.user_tenant_id AS tenant, coalesce(t.tenant_name, '') AS nome
       FROM sys.sys_users u LEFT JOIN sys.sys_tenancies t ON t.tenant_id = u.user_tenant_id
      WHERE lower(u.user_email) = lower($1)`,
    [email],
  );
  const u = rows[0];
  if (!u) throw new Error(`persona non trovata: ${email}`);
  const grants = await getUserRoleGrants(pool, u.id);
  const funzionali = grants.map((g) => g.roleCode).filter((r) => r !== "USER");
  const profilo = (profiloChiesto as RoleCode | undefined) ?? (funzionali.length === 1 ? funzionali[0]! : null);
  if (profiloChiesto && !grants.some((g) => g.roleCode === profiloChiesto)) throw new Error(`${email} non ha il profilo ${profiloChiesto}`);
  const roles = ruoliDelProfilo(grants, profilo);
  const tenantId = tenantDelProfilo(grants, profilo, u.tenant);
  return { attore: { userId: u.id, tenantId, roles, ...(profilo ? { activeRole: profilo } : {}) }, nome: u.nome };
}

async function main(): Promise<number> {
  await loadRolePermissionCache();
  let fughe = 0;
  for (const voce of persone) {
    const { attore, nome } = await attoreDi(voce);
    const lettore = await lettoreDi(attore);
    const permessi = new Set(userPermissionCodes(attore));
    console.log(`\n=== ${voce}  ruoli ${attore.roles.join("+")}  tenant ${nome || "nessuno"}`);
    console.log(`perimetro: ${lettore.perimetroTenant ? "tutto il tenant" : `${lettore.unita.length} unità`}; pubblico dei documenti: ${lettore.pubblico.gestore ? "gestore" : `${lettore.pubblico.ruoli.length} ruoli, ${lettore.pubblico.unita.length} unità`}`);
    const conto = await contoVisibili(pool, lettore);
    const somma: Record<string, { fonti: number; pezzi: number }> = {};
    for (const r of conto) {
      const k = `${r.shelf} ${r.kind} ${r.audience}`;
      somma[k] = { fonti: (somma[k]?.fonti ?? 0) + r.fonti, pezzi: (somma[k]?.pezzi ?? 0) + r.pezzi };
      if (r.shelf === "TENANT" && r.tenant_id !== attore.tenantId) { fughe++; console.log(`FUGA: ${r.pezzi} pezzi di un altro tenant (${k})`); }
      if (r.shelf === "TENANT" && (!r.permission || !permessi.has(r.permission))) { fughe++; console.log(`FUGA: ${r.pezzi} pezzi con il permesso ${r.permission ?? "nessuno"} che la persona non ha (${k})`); }
      if (r.shelf === "PERSONE") { fughe++; console.log(`FUGA: ${r.pezzi} pezzi dello scaffale PERSONE`); }
    }
    for (const [k, v] of Object.entries(somma)) console.log(`  ${k.padEnd(40)} ${String(v.fonti).padStart(5)} fonti ${String(v.pezzi).padStart(6)} pezzi`);
    for (const q of domande) {
      const r = await assistantKnowledgeService.cerca(attore, { q, limit: 6 });
      console.log(`  domanda «${q}» (${r.semantic ? "ibrida" : "solo parole"}): ${r.hits.length} risultati`);
      for (const h of r.hits) console.log(`    ${h.shelf.padEnd(11)} ${h.kind.padEnd(10)} ${h.title.slice(0, 70)}${h.locator ? `  [${h.locator}]` : ""}  ${h.livePath ?? h.path}`);
    }
  }
  console.log(`\nESITO: ${fughe === 0 ? "nessuna fuga" : `${fughe} FUGHE`}`);
  return fughe;
}

main()
  .then((fughe) => pool.end().then(() => process.exit(fughe === 0 ? 0 : 1)))
  .catch((e: unknown) => { console.error("prova FALLITA:", e); void pool.end().finally(() => process.exit(1)); });
