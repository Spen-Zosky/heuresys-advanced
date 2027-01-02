/**
 * docs/kb/tools/prova_biblioteca_persone.ts — la prova dal vivo delle voci R4, R4b e R4c del piano RAG
 * (ADR-0065 D3a): che cosa trovano nella biblioteca dell'assistente persone vere di un tenant, ognuna
 * con il suo profilo, e se qualcosa sfugge al filtro.
 *
 *   cd apps/api && pnpm exec tsx ../../docs/kb/tools/prova_biblioteca_persone.ts \
 *     persona@tenant[:PROFILO] altra@tenant[:PROFILO] [--fuori=estranea@tenant,...] -- "domanda uno" "domanda due"
 *
 * Sola lettura. Per ogni persona costruisce l'attore come lo costruisce una sessione (le concessioni
 * di `getUserRoleGrants`, ridotte al profilo scelto con `ruoliDelProfilo` e `tenantDelProfilo`),
 * poi stampa:
 *   - il conto dei pezzi visibili per scaffale, genere e pubblico (`contoVisibili`);
 *   - per ogni domanda i primi risultati della stessa ricerca della rotta /v1/assistant-knowledge/search;
 *   - i controlli sul filtro: nessun pezzo di un altro tenant, nessuna fonte con un permesso che la
 *     persona non ha; e per lo scaffale PERSONE (R4c), persona per persona del testo: stesso tenant,
 *     i propri testi con il permesso della pagina o dell'area personale, gli altri solo dentro il
 *     perimetro del risolutore unico (`resolveOrgReadScope`), solo con il permesso della pagina e mai
 *     in una classe mascherata (`masksSensitiveClass`);
 *   - con `--fuori=` le persone di una catena sorella: nessun loro testo deve essere visibile (I19).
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
import { resolveOrgReadScope } from "../../../apps/api/src/lib/scope/resolver.js";
import { masksSensitiveClass } from "../../../apps/api/src/lib/scope/mask.js";
import { personeVisibili } from "../../../apps/api/src/modules/assistant-knowledge/repository.js";
import { PERMESSI_DI_SE, assistantKnowledgeService, lettoreDi } from "../../../apps/api/src/modules/assistant-knowledge/service.js";

const argomenti = process.argv.slice(2);
const taglio = argomenti.indexOf("--");
const prima = taglio < 0 ? argomenti : argomenti.slice(0, taglio);
const fuori = prima.filter((a) => a.startsWith("--fuori=")).flatMap((a) => a.slice(8).split(",")).filter(Boolean);
const persone = prima.filter((a) => !a.startsWith("--fuori="));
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

const idDi = new Map<string, string>();
async function idDellaPersona(email: string): Promise<string> {
  if (!idDi.has(email)) {
    const { rows } = await pool.query<{ id: string }>(`SELECT user_id AS id FROM sys.sys_users WHERE lower(user_email) = lower($1)`, [email]);
    if (!rows[0]) throw new Error(`persona non trovata: ${email}`);
    idDi.set(email, rows[0].id);
  }
  return idDi.get(email)!;
}

/** Lo scaffale PERSONE contro il perimetro, persona per persona del testo (R4c, I16-I22). */
async function controllaPersone(attore: ActorContext, lettore: Awaited<ReturnType<typeof lettoreDi>>, permessi: Set<string>): Promise<number> {
  let fughe = 0;
  const scope = await resolveOrgReadScope(pool, attore);
  const tutto = scope.kind === "all" || scope.kind === "tenant";
  const ammessi = new Set(scope.kind === "subtree" || scope.kind === "self" ? scope.userIdAllowList : []);
  const righe = await personeVisibili(pool, lettore);
  const altri = new Set<string>();
  const perGenere: Record<string, number> = {};
  for (const r of righe) {
    const k = `${r.kind} di ${r.subject === attore.userId ? "sé" : "altri"}`;
    perGenere[k] = (perGenere[k] ?? 0) + r.fonti;
    if (r.tenant_id !== attore.tenantId) { fughe++; console.log(`FUGA: ${r.fonti} testi PERSONE di un altro tenant`); }
    if (r.subject === attore.userId) {
      const se = r.permission ? PERMESSI_DI_SE[r.permission] : undefined;
      if (!r.permission || !(permessi.has(r.permission) || (se && permessi.has(se)))) { fughe++; console.log(`FUGA: ${r.fonti} propri testi con il permesso ${r.permission ?? "nessuno"} che la persona non ha`); }
      continue;
    }
    altri.add(r.subject);
    if (!r.permission || !permessi.has(r.permission)) { fughe++; console.log(`FUGA: ${r.fonti} testi di altri con il permesso ${r.permission ?? "nessuno"} che la persona non ha`); }
    if (!tutto && !ammessi.has(r.subject)) { fughe++; console.log(`FUGA: ${r.fonti} testi di una persona fuori dal perimetro (${r.kind})`); }
    if (r.data_class && masksSensitiveClass(attore, r.data_class as never, null)) { fughe++; console.log(`FUGA: ${r.fonti} testi ${r.data_class} che per questa persona sono mascherati`); }
  }
  console.log(`  PERSONE: testi di sé e di ${altri.size} altre persone (perimetro: ${tutto ? "tutto il tenant" : `${ammessi.size} persone`})`);
  for (const [k, v] of Object.entries(perGenere)) console.log(`    ${k.padEnd(36)} ${String(v).padStart(6)} fonti`);
  for (const email of fuori) {
    const id = await idDellaPersona(email);
    if (id === attore.userId) continue;
    const n = righe.filter((r) => r.subject === id).reduce((t, r) => t + r.fonti, 0);
    if (n > 0) { fughe++; console.log(`FUGA: ${n} testi di ${email}, che deve restare fuori`); }
    else console.log(`  fuori: nessun testo di ${email}`);
  }
  return fughe;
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
    }
    fughe += await controllaPersone(attore, lettore, permessi);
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
