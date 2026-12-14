import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool } from "../src/db/client.js";
import { toVectorLiteral, knnOccupationsForUser } from "../src/modules/semantic-matching/repository.js";
import { env } from "../src/config/env.js";
import { FakeEmbedder, fakeVector } from "../src/modules/semantic-matching/voyage-client.js";
import type { SemanticMatchingDeps } from "../src/modules/semantic-matching/service.js";
import type { BackfillSummary } from "../src/modules/semantic-matching/backfill.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { semanticMatchingService } from "../src/modules/semantic-matching/service.js";
import { NotFoundError, ForbiddenError } from "../src/errors/index.js";
import type { ActorContext } from "../src/lib/actor.js";
import type { RoleCode } from "../src/config/constants.js";

// AI ② P1 — semantic-matching API (/v1/matching/*). Real login + live DB (SSH tunnel).
// DATA-CONTENT assertions run on THROWAWAY entities (users/occupations/skills created here and
// deleted in afterAll, cascading their embeddings) so the suite is robust whether the embedding
// tables are EMPTY (normal CI) or POPULATED (after an operator backfill). Persona logins are used
// only for auth/scope status assertions, never for content that a backfill would change.

const PWD = TEST_PERSONA_PASSWORD;
interface S { cookies: Map<string, string>; csrfToken: string; actor: ActorContext }
const ch = (c: Map<string, string>) => [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, PWD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  const body = r.json() as { csrfToken: string; user: { userId: string } };
  const u = await pool.query<{ tenant: string | null; ruoli: string[] }>(
    `SELECT u.user_tenant_id AS tenant,
            coalesce(array_agg(ar.auth_role_code ORDER BY ar.auth_role_code)
                     FILTER (WHERE ar.auth_role_code IS NOT NULL), '{}') AS ruoli
       FROM sys.sys_users u
       LEFT JOIN sys.sys_user_auth_roles uar
              ON uar.user_auth_role_user_id = u.user_id AND uar.user_auth_role_revoked_at IS NULL
       LEFT JOIN sys.sys_auth_roles ar ON ar.auth_role_id = uar.user_auth_role_role_id
      WHERE u.user_id = $1
      GROUP BY u.user_tenant_id`,
    [body.user.userId],
  );
  const actor: ActorContext = { userId: body.user.userId, tenantId: u.rows[0]?.tenant ?? null, roles: (u.rows[0]?.ruoli ?? []) as RoleCode[] };
  return { cookies, csrfToken: body.csrfToken, actor };
}

/**
 * Giro 1, voce G1-18 (docs/piani/ragionamento-piattaforma_20261208/giro1/ESITO.md): le rotte
 * `/v1/matching/users/:userId/positions` e `/job-roles` sono spente (`COMPATIBILI_DI_ALTRI`, 410 per
 * chi le poteva chiamare, provato in `giudizi-spenti.integration.test.ts`). Il servizio resta e
 * tornerà al giro 3 filtrato dalla crescita: le prove del suo contenuto (ordine, perimetro del
 * profilo C4, isolamento dei clienti I5, scala del solo-sé) lo chiamano qui direttamente, con
 * l'attore della stessa persona, e traducono gli errori negli stati che la rotta dava.
 */
async function compatibili(s: S, bersaglio: string, tipo: "positions" | "job-roles", limit = 10): Promise<{ statusCode: number; json: () => unknown }> {
  try {
    const q = { limit };
    const { items, evidenceCount } = tipo === "positions"
      ? await semanticMatchingService.userPositions(s.actor, bersaglio, q)
      : await semanticMatchingService.userJobRoles(s.actor, bersaglio, q);
    const corpo = { items, total: items.length, evidenceCount };
    return { statusCode: 200, json: () => corpo };
  } catch (e) {
    if (e instanceof NotFoundError) return { statusCode: 404, json: () => ({ error: { code: "NOT_FOUND" } }) };
    if (e instanceof ForbiddenError) return { statusCode: 403, json: () => ({ error: { code: "FORBIDDEN" } }) };
    throw e;
  }
}

// 1024-dim unit vector with a 1 at index i (rest 0) — controls cosine ordering deterministically.
const unit = (i: number): number[] => { const v = new Array<number>(1024).fill(0); v[i] = 1; return v; };
const near = (i: number): number[] => { const v = unit(i); v[(i + 1) % 1024] = 0.05; return v; };

const URI_FIN = "http://test/esco/IT_MATCH_finance";
const URI_COOK = "http://test/esco/IT_MATCH_cooking";
const SYNTH = [
  "it.match.uhas@test.invalid", "it.match.unone@test.invalid", "it.match.uother@test.invalid",
  "it.match.upeerrtl@test.invalid", "it.match.upeerheu@test.invalid",
];

let suite: TestApp;
let admin: S;        // platform-test-admin@collaudo.invalid (PLATFORM_ADMIN) — sees all
let tenantAdmin: S;  // federica (RTL TENANT_ADMIN) — elevated, RTL scope
let manager: S;      // paolo.caputo (RTL MANAGER) — elevated
let plainUser: S;    // antonio.parisi (RTL TEAM_MEMBER+USER) — self-only
let antonioId: string;
let uHas: string, uNone: string, uOther: string;   // throwaway users
let uPeerRtl: string, uPeerHeu: string;            // throwaway users WITH profiles (for person↔person similar)
let skillA: string, skillB: string, skillC: string; // throwaway skills: A=input(RTL), B=RTL-visible, C=NULL-tenant(hidden)
let jrNear: string;                                  // throwaway job_role w/ embedding @ dim0 (near uHas)
let jrXtenant: string;                               // job_role referenced ONLY by a cross-tenant position (I5-hidden)
let posRtl: string, posHeu: string, posXtenant: string; // RTL (visible) + Heuresys (cross-tenant) + the Heuresys-only ref for jrXtenant
let jrStart: string, posStart: string;                // la posizione di partenza di uHas (giro 3, G3-11)
const POS_CODES = ["IT_MATCH_POS_RTL", "IT_MATCH_POS_HEU", "IT_MATCH_POS_XT", "IT_MATCH_POS_START"];
const JR_CODES = ["IT_MATCH_JR_NEAR", "IT_MATCH_JR_XT", "IT_MATCH_JR_START"];

// La preparazione inserisce vettori in tabelle con indice HNSW su un database appena copiato dal modello.
// Misurato sulla mule il 2026-11-29 (corsa 46283798298): i due INSERT hanno richiesto 29,2 s e 8,0 s
// con le pagine da rileggere dal disco e un checkpoint in corso, oltre il limite di 30 s dell'hook
// («Hook timed out in 30000ms»); sul linux-pc la stessa preparazione dura 8-10 s. Limite dichiarato
// solo qui, 120 s. Lettura non dimostrata: va cronometrata su una copia fresca della mule.
const TIMEOUT_PREPARAZIONE_VETTORI = 120_000;

beforeAll(async () => {
  suite = await buildTestApp();
  admin = await login(suite, "platform-test-admin@collaudo.invalid");
  tenantAdmin = await login(suite, "responsabile-hr@collaudo.invalid");
  manager = await login(suite, "paolo.caputo@rtl-bank.org");
  plainUser = await login(suite, "antonio.parisi@rtl-bank.org");

  const ids = await pool.query<{ user_id: string; user_tenant_id: string; user_email: string }>(
    `SELECT user_id, user_tenant_id, user_email FROM sys.sys_users
     WHERE user_email IN ('paolo.caputo@rtl-bank.org','antonio.parisi@rtl-bank.org','platform-test-admin@collaudo.invalid')`);
  const by = (e: string) => ids.rows.find((r) => r.user_email === e)!;
  antonioId = by("antonio.parisi@rtl-bank.org").user_id;
  const rtlTenant = by("paolo.caputo@rtl-bank.org").user_tenant_id;
  const heuTenant = by("platform-test-admin@collaudo.invalid").user_tenant_id;

  // Defensive pre-clean (in case a prior run crashed before afterAll).
  await pool.query(
    `DELETE FROM sys.sys_user_position_assignments a USING sys.sys_users u
      WHERE u.user_id = a.user_position_assignment_user_id AND u.user_email = ANY($1)`, [SYNTH]);
  await pool.query(`DELETE FROM sys.sys_users WHERE user_email = ANY($1)`, [SYNTH]);
  await pool.query(`DELETE FROM sys.sys_skills WHERE skill_code IN ('IT_MATCH_A','IT_MATCH_B','IT_MATCH_C')`);
  await pool.query(`DELETE FROM sys.sys_esco_occupation_embeddings WHERE esco_uri IN ($1,$2)`, [URI_FIN, URI_COOK]);
  await pool.query(`DELETE FROM sys.sys_positions WHERE position_code = ANY($1)`, [POS_CODES]);
  await pool.query(`DELETE FROM sys.sys_job_roles WHERE job_role_code = ANY($1)`, [JR_CODES]); // cascades their embeddings

  // Throwaway users (no auth identity → cannot log in; pure /users/:id query targets).
  const mkUser = async (email: string, tenant: string): Promise<string> => {
    const r = await pool.query<{ user_id: string }>(
      `INSERT INTO sys.sys_users (user_tenant_id, user_email, user_display_name)
       VALUES ($1, $2, $2) RETURNING user_id`, [tenant, email]);
    return r.rows[0]!.user_id;
  };
  uHas = await mkUser(SYNTH[0]!, rtlTenant);
  uNone = await mkUser(SYNTH[1]!, rtlTenant);
  uOther = await mkUser(SYNTH[2]!, heuTenant);
  uPeerRtl = await mkUser(SYNTH[3]!, rtlTenant);
  uPeerHeu = await mkUser(SYNTH[4]!, heuTenant);

  // Throwaway skills (A,B RTL-owned; C NULL-tenant → hidden to an RTL actor).
  const mkSkill = async (code: string, tenant: string | null): Promise<string> => {
    const r = await pool.query<{ skill_id: string }>(
      `INSERT INTO sys.sys_skills (skill_code, skill_name, skill_tenant_id, skill_is_global)
       VALUES ($1, $1, $2, false) RETURNING skill_id`, [code, tenant]);
    return r.rows[0]!.skill_id;
  };
  skillA = await mkSkill("IT_MATCH_A", rtlTenant);
  skillB = await mkSkill("IT_MATCH_B", rtlTenant);
  skillC = await mkSkill("IT_MATCH_C", null);

  // Embeddings: 2 occupations (finance @ dim0, cooking @ dim10); uHas profile near finance; 3 skills @ dim0.
  await pool.query(
    `INSERT INTO sys.sys_esco_occupation_embeddings (esco_uri, embedding, label_text, model_id)
     VALUES ($1,$2::vector,'Finance specialist','itmatch'),($3,$4::vector,'Cook','itmatch')`,
    [URI_FIN, toVectorLiteral(unit(0)), URI_COOK, toVectorLiteral(unit(10))]);
  await pool.query(
    `INSERT INTO sys.sys_user_profile_embeddings (user_id, tenant_id, embedding, derived_from_evidence_count, model_id)
     VALUES ($1,$2,$3::vector,4,'itmatch'),($4,$2,$5::vector,3,'itmatch'),($6,$7,$8::vector,2,'itmatch')`,
    [uHas, rtlTenant, toVectorLiteral(near(0)),
     uPeerRtl, toVectorLiteral(unit(0)),     // RTL peer @ dim0 → cosine ≈ 0.999 vs uHas near(0)
     uPeerHeu, heuTenant, toVectorLiteral(unit(0))]); // Heuresys peer @ dim0 (same vector, different tenant)
  await pool.query(
    `INSERT INTO sys.sys_skill_embeddings (skill_id, embedding, model_id)
     VALUES ($1,$4::vector,'itmatch'),($2,$4::vector,'itmatch'),($3,$4::vector,'itmatch')`,
    [skillA, skillB, skillC, toVectorLiteral(unit(0))]);

  // ── AI ②·Fase 3: throwaway job_role @ dim0 (near uHas profile) + its embedding, then two
  // positions pointing to it — one RTL (in-tenant), one Heuresys (cross-tenant). Positions are
  // not embedded; they inherit the role's match score via position_job_role_id (option C).
  const mkJobRole = async (code: string, livello = "SENIOR"): Promise<string> => {
    const r = await pool.query<{ job_role_id: string }>(
      `INSERT INTO sys.sys_job_roles (job_role_code, job_role_name, job_role_seniority_level) VALUES ($1,$1,$2) RETURNING job_role_id`, [code, livello]);
    return r.rows[0]!.job_role_id;
  };
  jrNear = await mkJobRole(JR_CODES[0]!);
  jrXtenant = await mkJobRole(JR_CODES[1]!);
  jrStart = await mkJobRole(JR_CODES[2]!, "ENTRY");

  // ⚠ C4 (2026-09-10) — IL CRITERIO DI VISIBILITA' E' CAMBIATO, e la fixture deve dirlo.
  // Prima bastava che una posizione del cliente usasse il ruolo; ora il motore di somiglianza
  // passa dal PROFILO del cliente (ADR-0039), come gia' /v1/job-roles. Quindi il ruolo
  // "vicino" va messo NEL PROFILO della banca, non solo agganciato a una posizione — e quello
  // cross-tenant resta fuori, che e' cio' che il test deve continuare a distinguere.
  await pool.query(
    `INSERT INTO sys.sys_blueprint_content_job_roles
       (blueprint_content_job_role_version_id, blueprint_content_job_role_code,
        blueprint_content_job_role_name)
     SELECT vv.blueprint_variant_version_id, $1, $1
       FROM sys.sys_blueprint_variant_versions vv
       JOIN sys.sys_blueprint_variants v
         ON v.blueprint_variant_id = vv.blueprint_variant_version_variant_id
      WHERE v.blueprint_variant_code = 'REGIONAL_RETAIL_BANK_MEDIUM'
        AND vv.blueprint_variant_version_status = 'PUBLISHED'
     ON CONFLICT DO NOTHING`, [JR_CODES[0]!]);
  await pool.query(
    `INSERT INTO sys.sys_job_role_embeddings (job_role_id, embedding, model_id)
     VALUES ($1,$3::vector,'itmatch'),($2,$3::vector,'itmatch')`, // both @ unit(0): unit(0) vs near(0) ≈ 0.999
    [jrNear, jrXtenant, toVectorLiteral(unit(0))]);
  const mkPos = async (code: string, tenant: string, jobRole: string): Promise<string> => {
    const r = await pool.query<{ position_id: string }>(
      `INSERT INTO sys.sys_positions (position_tenant_id, position_code, position_title, position_job_role_id)
       VALUES ($1,$2,$2,$3) RETURNING position_id`, [tenant, code, jobRole]);
    return r.rows[0]!.position_id;
  };
  posRtl = await mkPos(POS_CODES[0]!, rtlTenant, jrNear);
  posHeu = await mkPos(POS_CODES[1]!, heuTenant, jrNear);
  posXtenant = await mkPos(POS_CODES[2]!, heuTenant, jrXtenant); // jrXtenant referenced ONLY cross-tenant → I5-hidden from RTL

  // Giro 3, G3-11: per capo e HR le compatibilità di una persona sono solo le sue crescite
  // (crescita.ts). uHas parte da una posizione ENTRY senza fascia, così le posizioni SENIOR della
  // banca sono una crescita per lei e l'ordine, il perimetro e i clienti restano da provare.
  posStart = await mkPos(POS_CODES[3]!, rtlTenant, jrStart);
  await pool.query(
    `INSERT INTO sys.sys_user_position_assignments
       (user_position_assignment_tenant_id, user_position_assignment_user_id, user_position_assignment_position_id,
        user_position_assignment_kind, user_position_assignment_start_date, user_position_assignment_status, origine_dato)
     VALUES ($1, $2, $3, 'PRIMARY', current_date - 10, 'ACTIVE', 'NATIVO')`,
    [rtlTenant, uHas, posStart]);
}, TIMEOUT_PREPARAZIONE_VETTORI);

afterAll(async () => {
  await pool.query(`DELETE FROM sys.sys_esco_occupation_embeddings WHERE esco_uri IN ($1,$2)`, [URI_FIN, URI_COOK]);
  await pool.query(`DELETE FROM sys.sys_skills WHERE skill_id IN ($1,$2,$3)`, [skillA, skillB, skillC]);    // cascades skill embeddings
  await pool.query(`DELETE FROM sys.sys_user_position_assignments WHERE user_position_assignment_user_id = $1`, [uHas]);
  await pool.query(`DELETE FROM sys.sys_positions WHERE position_id IN ($1,$2,$3,$4)`, [posRtl, posHeu, posXtenant, posStart]);
  await pool.query(`DELETE FROM sys.sys_job_roles WHERE job_role_id IN ($1,$2,$3)`, [jrNear, jrXtenant, jrStart]); // cascades job_role embeddings
  await pool.query(`DELETE FROM sys.sys_users WHERE user_id IN ($1,$2,$3,$4,$5)`, [uHas, uNone, uOther, uPeerRtl, uPeerHeu]); // cascades profile embeddings
  await suite.app.close();
});

// Timeout di 60 s (invece dei 20 s di default) solo sui due casi «skills/:id/similar».
// Misura del 2026-11-29 (linux-pc, copie usa-e-getta, 14.032 vettori): la query costa 0,4-0,7 s a caldo
// e 1,5-2,2 s a freddo, stesso piano anche dopo ANALYZE; i due casi in vitest durano 0,5-0,9 s.
// La scansione esatta legge ~73 MB di vettori dal TOAST: sulla mule (7 GB di RAM) sotto contesa di
// disco e CPU ha superato i 20 s (#614, #638). Ipotesi, non dimostrata: alla prossima caduta si
// legge il registro delle istruzioni lente di quel runner. Nessun altro test ha questo timeout.
const TIMEOUT_SCANSIONE_ESATTA = 60_000;

describe("semantic-matching API", () => {
  // ── kNN content (throwaway entities; robust to a populated table) ──
  // Giro 1 (decisione di Enzo dell'8/12/2026): le occupazioni ESCO non sono più una proposta di
  // carriera, e le due rotte `/occupations` rispondono 410 a chi ha il permesso (GIUDIZI_SPENTI).
  // Il MOTORE resta (il catalogo europeo descrive ancora le posizioni): il suo ordinamento si prova
  // chiamando il repository, non la rotta spenta.
  it("motore: l'occupazione più vicina al profilo esce prima (repository, senza la rotta spenta)", async () => {
    const r = await knnOccupationsForUser(pool, uHas, 10);
    expect(r.items[0]?.escoUri).toBe(URI_FIN); // unit(0) vs near(0) ≈ 0.999 → always rank 1
    expect(r.items[0]!.score).toBeGreaterThan(0.9);
    expect(r.evidenceCount).toBe(4);
  });

  it("motore: un utente senza profilo ha un elenco vuoto dichiarato", async () => {
    const r = await knnOccupationsForUser(pool, uNone, 10);
    expect(r.items).toHaveLength(0);
    expect(r.evidenceCount).toBe(0);
  });

  it("giro 1: le occupazioni per persona rispondono 410 JUDGMENT_SWITCHED_OFF, anche dentro il perimetro e su sé", async () => {
    const casi: Array<[string, S, string]> = [
      ["piattaforma", admin, uHas],
      ["mandato HR", tenantAdmin, uHas],
      ["utente su sé", plainUser, antonioId],
    ];
    for (const [chi, s, target] of casi) {
      const r = await suite.app.inject({ method: "GET", url: `/v1/matching/users/${target}/occupations`, headers: { cookie: ch(s.cookies) } });
      expect(r.statusCode, chi).toBe(410);
      const b = r.json() as { error: { code: string; details: { spento: string; alternativa: null } } };
      expect(b.error.code, chi).toBe("JUDGMENT_SWITCHED_OFF");
      expect(b.error.details.spento, chi).toBe("OCCUPAZIONI_COMPATIBILI");
      expect(b.error.details.alternativa, chi).toBeNull();
    }
  });

  it("giro 1: GET /me/occupations risponde 410 JUDGMENT_SWITCHED_OFF", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/matching/me/occupations", headers: { cookie: ch(manager.cookies) } });
    expect(r.statusCode).toBe(410);
    expect((r.json() as { error: { code: string } }).error.code).toBe("JUDGMENT_SWITCHED_OFF");
  });

  it("unauthenticated request → 401 (la rotta spenta tiene la sua autenticazione)", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/matching/me/occupations" });
    expect(r.statusCode).toBe(401);
  });

  // ── skill-similar tenant isolation (I5) ──
  it("GET /skills/:id/similar — RTL user is NOT shown a non-visible (NULL-tenant) skill (I5)", async () => {
    const r = await suite.app.inject({ method: "GET", url: `/v1/matching/skills/${skillA}/similar?limit=20`, headers: { cookie: ch(manager.cookies) } });
    expect(r.statusCode).toBe(200);
    const ids = (r.json() as { items: { skillId: string }[] }).items.map((x) => x.skillId);
    expect(ids).toContain(skillB);      // RTL-owned → visible (cosine 1.0 → present even among real skills)
    expect(ids).not.toContain(skillC);  // NULL-tenant non-global → hidden cross-tenant
    expect(ids).not.toContain(skillA);  // self excluded
  }, TIMEOUT_SCANSIONE_ESATTA);

  it("GET /skills/:id/similar — PLATFORM_ADMIN sees across tenants (incl. the NULL-tenant skill)", async () => {
    const r = await suite.app.inject({ method: "GET", url: `/v1/matching/skills/${skillA}/similar?limit=20`, headers: { cookie: ch(admin.cookies) } });
    expect(r.statusCode).toBe(200);
    const ids = (r.json() as { items: { skillId: string }[] }).items.map((x) => x.skillId);
    expect(ids).toContain(skillB);
    expect(ids).toContain(skillC);
  }, TIMEOUT_SCANSIONE_ESATTA);

  // ── person → positions (AI ②·Fase 3, "option C"): role-match score via position_job_role_id ──
  it("ranks the near-role position first for a user's profile + carries the role score", async () => {
    // Query as an RTL HR-mandated actor (TENANT_ADMIN). Post-F3 (ADR-0027) the per-target matching
    // endpoints are org-gated (matching = SKILL/sensitive), so only self / HR-mandate / org sub-tree
    // may target uHas; federica's HR mandate keeps the legitimate tenant-wide reach a plain MANAGER
    // no longer has. Only the RTL throwaway position is visible (the Heuresys one is cross-tenant).
    // unit(0) role vs near(0) profile ≈ 0.999, far above any real position's score, so it ranks first.
    const r = await compatibili(tenantAdmin, uHas, "positions", 50);
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: { positionId: string; positionCode: string; jobRoleId: string | null; score: number }[]; evidenceCount: number };
    expect(body.items[0]?.positionCode).toBe("IT_MATCH_POS_RTL");
    expect(body.items[0]!.score).toBeGreaterThan(0.9);
    expect(body.items[0]!.jobRoleId).toBe(jrNear);
    expect(body.evidenceCount).toBe(4);
  });

  it("returns an honest empty-state (positions) for a user with no profile", async () => {
    const r = await compatibili(admin, uNone, "positions");
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: unknown[]; evidenceCount: number };
    expect(body.items).toHaveLength(0);
    expect(body.evidenceCount).toBe(0);
  });

  it("positions are tenant-scoped (I5): an HR-mandated actor sees the in-tenant position but NOT the cross-tenant one", async () => {
    // Post-F3 (ADR-0027) per-target endpoints are org-gated; an HR-mandated actor (TENANT_ADMIN)
    // retains tenant-wide reach, so this still exercises the I5 tenant filter on the results.
    const r = await compatibili(tenantAdmin, uHas, "positions", 50);
    expect(r.statusCode).toBe(200);
    const codes = (r.json() as { items: { positionCode: string }[] }).items.map((x) => x.positionCode);
    expect(codes).toContain("IT_MATCH_POS_RTL");      // RTL-owned → visible to the RTL manager
    expect(codes).not.toContain("IT_MATCH_POS_HEU");  // Heuresys-owned → hidden cross-tenant
  });

  it("PLATFORM_ADMIN sees positions across tenants (both throwaway positions)", async () => {
    const r = await compatibili(admin, uHas, "positions", 50);
    expect(r.statusCode).toBe(200);
    const codes = (r.json() as { items: { positionCode: string }[] }).items.map((x) => x.positionCode);
    expect(codes).toContain("IT_MATCH_POS_RTL");
    expect(codes).toContain("IT_MATCH_POS_HEU");
  });

  it("TENANT_ADMIN positions: in-tenant 200, cross-tenant user 404 (no enumeration)", async () => {
    const inT = await compatibili(tenantAdmin, uHas, "positions");
    expect(inT.statusCode).toBe(200);
    const xT = await compatibili(tenantAdmin, uOther, "positions");
    expect(xT.statusCode).toBe(404);
  });

  it("a plain USER may only target its own positions (peer → 404, self → 200) [option b]", async () => {
    const peer = await compatibili(plainUser, uHas, "positions");
    expect(peer.statusCode).toBe(404);
    const self = await compatibili(plainUser, antonioId, "positions");
    expect(self.statusCode).toBe(200);
  });

  it("GET /me/positions — wired + authed, returns the response shape", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/matching/me/positions", headers: { cookie: ch(manager.cookies) } });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: unknown[]; total: number; evidenceCount: number };
    expect(Array.isArray(body.items)).toBe(true);
    expect(typeof body.evidenceCount).toBe("number");
  });

  it("unauthenticated request to /me/positions → 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/matching/me/positions" });
    expect(r.statusCode).toBe(401);
  });

  // ── AI ②·Fase 2: person → job_roles ──
  it("ranks the near job_role first for a user's profile + carries code/score (job-roles)", async () => {
    const r = await compatibili(tenantAdmin, uHas, "job-roles", 50);
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: { jobRoleId: string; jobRoleCode: string; score: number }[]; evidenceCount: number };
    expect(body.items[0]?.jobRoleCode).toBe("IT_MATCH_JR_NEAR"); // unit(0) vs near(0) ≈ 0.999 → rank 1
    expect(body.items[0]!.score).toBeGreaterThan(0.9);
    expect(body.items[0]!.jobRoleId).toBe(jrNear);
    expect(body.evidenceCount).toBe(4);
  });

  it("job-roles passano dal PROFILO del cliente (C4): l'attore vede il ruolo del proprio profilo, non quello fuori", async () => {
    const r = await compatibili(tenantAdmin, uHas, "job-roles", 50);
    expect(r.statusCode).toBe(200);
    const codes = (r.json() as { items: { jobRoleCode: string }[] }).items.map((x) => x.jobRoleCode);
    expect(codes).toContain("IT_MATCH_JR_NEAR");      // nel PROFILO della banca → visibile
    expect(codes).not.toContain("IT_MATCH_JR_XT");    // fuori dal profilo → nascosto (C4)
  });

  it("PLATFORM_ADMIN sees both throwaway job_roles (incl. the cross-tenant-only one)", async () => {
    const r = await compatibili(admin, uHas, "job-roles", 50);
    expect(r.statusCode).toBe(200);
    const codes = (r.json() as { items: { jobRoleCode: string }[] }).items.map((x) => x.jobRoleCode);
    expect(codes).toContain("IT_MATCH_JR_NEAR");
    expect(codes).toContain("IT_MATCH_JR_XT");
  });

  // ══════════════════════════════════════════════════════════════════════════════════════
  // C4 (S1096) — I 34 RUOLI FUORI PROFILO NON SONO PIU' PROPONIBILI ALLA BANCA.
  //
  // Il fatto misurato il 2026-09-10, prima della correzione: il filtro di visibilita' di
  // questo modulo faceva uscire un ruolo se NESSUNA posizione lo usava. I 34 ruoli di altri
  // settori (pasticcere, operatore di reattore nucleare, le direzioni QSE e R&D) sono tutti
  // «non usati da nessuna posizione»: passavano quel filtro 34 su 34, e 34 su 34 hanno un
  // embedding. La porta chiusa da B21 su /v1/job-roles era rimasta aperta qui.
  //
  // La prova si ri-deriva dal database vivo — mai un elenco cablato — e sa fallire: se il
  // perimetro tornasse a essere il vecchio predicato, i 34 ricomparirebbero.
  // ══════════════════════════════════════════════════════════════════════════════════════
  it("C4 — nessuno dei ruoli fuori dal profilo della banca e' proponibile a un suo utente", async () => {
    const fuori = await pool.query<{ code: string }>(
      `SELECT jr.job_role_code AS code
         FROM sys.sys_job_roles jr
         JOIN sys.sys_job_role_embeddings e ON e.job_role_id = jr.job_role_id
        WHERE jr.job_role_tenant_id IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM sys.sys_blueprint_content_job_roles ct
              JOIN sys.sys_blueprint_variant_versions vv
                ON vv.blueprint_variant_version_id = ct.blueprint_content_job_role_version_id
               AND vv.blueprint_variant_version_status = 'PUBLISHED'
              JOIN sys.sys_blueprint_activations a
                ON a.blueprint_activation_variant_id = vv.blueprint_variant_version_variant_id
               AND a.blueprint_activation_status = 'ACTIVE'
              JOIN sys.sys_tenancies t
                ON t.tenant_id = a.blueprint_activation_tenant_id AND t.tenant_code = 'RTL_BANK'
             WHERE ct.blueprint_content_job_role_code = jr.job_role_code)`,
    );
    expect(
      fuori.rowCount,
      "nessun ruolo fuori profilo con embedding: la prova non puo' discriminare",
    ).toBeGreaterThan(0);
    const codiciFuori = new Set(fuori.rows.map((r) => r.code));

    const banca = await compatibili(tenantAdmin, uHas, "job-roles", 50);
    expect(banca.statusCode).toBe(200);
    const visti = (banca.json() as { items: { jobRoleCode: string }[] }).items.map((x) => x.jobRoleCode);
    const trapelati = visti.filter((c) => codiciFuori.has(c));
    expect(trapelati, `ruoli fuori profilo proposti alla banca: ${trapelati.join(", ")}`).toEqual([]);

    // L'esito OPPOSTO sulla stessa domanda, ed e' cio' che rende la prima meta' una prova e
    // non un artefatto del taglio: con lo STESSO limite (50, il massimo del contratto) chi
    // amministra la piattaforma ne vede comunque almeno uno. Se non ne vedesse nessuno, lo
    // zero della banca potrebbe venire dall'ordinamento invece che dal filtro.
    const piattaforma = await compatibili(admin, uHas, "job-roles", 50);
    expect(piattaforma.statusCode).toBe(200);
    const daPiattaforma = new Set(
      (piattaforma.json() as { items: { jobRoleCode: string }[] }).items.map((x) => x.jobRoleCode),
    );
    expect([...codiciFuori].some((c) => daPiattaforma.has(c)),
      "chi amministra la piattaforma non vede piu' nessuno dei ruoli fuori profilo: il filtro e' troppo largo",
    ).toBe(true);
  });

  it("a plain USER may only target its own job-roles (peer → 404, self → 200) [option b]", async () => {
    const peer = await compatibili(plainUser, uHas, "job-roles");
    expect(peer.statusCode).toBe(404);
    const self = await compatibili(plainUser, antonioId, "job-roles");
    expect(self.statusCode).toBe(200);
  });

  it("GET /me/job-roles — wired + authed, returns the response shape", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/matching/me/job-roles", headers: { cookie: ch(manager.cookies) } });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: unknown[]; total: number; evidenceCount: number };
    expect(Array.isArray(body.items)).toBe(true);
    expect(typeof body.evidenceCount).toBe("number");
  });

  it("unauthenticated request to /me/job-roles → 401", async () => {
    const r = await suite.app.inject({ method: "GET", url: "/v1/matching/me/job-roles" });
    expect(r.statusCode).toBe(401);
  });

  // ── AI ②·Fase 2: person ↔ person similar-users (ELEVATED-ROLE only; self-excluded; I5) ──
  it("returns peers most-similar to a profile, SELF-EXCLUDED", async () => {
    const r = await suite.app.inject({ method: "GET", url: `/v1/matching/users/${uHas}/similar?limit=50`, headers: { cookie: ch(tenantAdmin.cookies) } });
    expect(r.statusCode).toBe(200);
    const ids = (r.json() as { items: { userId: string }[] }).items.map((x) => x.userId);
    expect(ids).toContain(uPeerRtl);   // RTL peer @ unit(0) ≈ 0.999 vs uHas near(0) → present
    expect(ids).not.toContain(uHas);   // self excluded
  });

  it("similar-users is tenant-isolated (I5): an RTL HR-mandated actor does NOT see the cross-tenant peer", async () => {
    const r = await suite.app.inject({ method: "GET", url: `/v1/matching/users/${uHas}/similar?limit=50`, headers: { cookie: ch(tenantAdmin.cookies) } });
    expect(r.statusCode).toBe(200);
    const ids = (r.json() as { items: { userId: string }[] }).items.map((x) => x.userId);
    expect(ids).toContain(uPeerRtl);     // same tenant → visible
    expect(ids).not.toContain(uPeerHeu); // Heuresys tenant → hidden cross-tenant
  });

  it("PLATFORM_ADMIN similar-users crosses tenants (sees the Heuresys peer too)", async () => {
    const r = await suite.app.inject({ method: "GET", url: `/v1/matching/users/${uHas}/similar?limit=50`, headers: { cookie: ch(admin.cookies) } });
    expect(r.statusCode).toBe(200);
    const ids = (r.json() as { items: { userId: string }[] }).items.map((x) => x.userId);
    expect(ids).toContain(uPeerRtl);
    expect(ids).toContain(uPeerHeu);
  });

  it("similar-users is ELEVATED-ROLE only: a plain USER is FORBIDDEN (403), even for itself", async () => {
    const self = await suite.app.inject({ method: "GET", url: `/v1/matching/users/${antonioId}/similar`, headers: { cookie: ch(plainUser.cookies) } });
    expect(self.statusCode).toBe(403);
    expect((self.json() as { error: { code: string } }).error.code).toBe("PERMISSION_DENIED");
  });

  it("similar-users: TENANT_ADMIN cross-tenant target → 404 (no enumeration)", async () => {
    const xT = await suite.app.inject({ method: "GET", url: `/v1/matching/users/${uOther}/similar`, headers: { cookie: ch(tenantAdmin.cookies) } });
    expect(xT.statusCode).toBe(404);
  });

  // ── AI ②·Fase 2: free-text search (flag-gated) ──
  it("free-text search with flag OFF → 404 MATCHING_FREETEXT_DISABLED", async () => {
    // S1018 (#40): the PROD .env now ships MATCHING_FREETEXT_ENABLED=true (Enzo authorized
    // runtime Voyage), so the old "default-OFF invariant" assertion is machine-dependent.
    // The schema default in env.ts stays "false"; here we pin the BEHAVIOR of the OFF
    // branch by flipping the call-time flag, same pattern as the flag-ON test below.
    const prev = env.MATCHING_FREETEXT_ENABLED;
    try {
      (env as { MATCHING_FREETEXT_ENABLED: boolean }).MATCHING_FREETEXT_ENABLED = false;
      const r = await suite.app.inject({ method: "GET", url: "/v1/matching/search?q=finance", headers: { cookie: ch(manager.cookies) } });
      expect(r.statusCode).toBe(404);
      expect((r.json() as { error: { code: string } }).error.code).toBe("MATCHING_FREETEXT_DISABLED");
    } finally {
      (env as { MATCHING_FREETEXT_ENABLED: boolean }).MATCHING_FREETEXT_ENABLED = prev;
    }
  });

  it("free-text search, flag ON + FakeEmbedder, returns ranked occupations + skills (no Voyage)", async () => {
    // Build a SEPARATE app instance with the flag ON and a FakeEmbedder injected via the DI seam, so
    // the request-time embedding is offline+deterministic (never hits Voyage). The query text is chosen
    // so its fakeVector lands on dim0, matching the throwaway finance occupation + skills seeded @ unit(0).
    const seed = "IT_MATCH_QUERY_DIM0";
    // sanity: the FakeEmbedder maps this text to a vector whose dominant component is at dim0.
    const fv = fakeVector(seed);
    let maxIdx = 0; for (let i = 1; i < fv.length; i++) if (fv[i]! > fv[maxIdx]!) maxIdx = i;
    const flagApp = await buildTestApp({ matchingDeps: makeFakeDeps() });
    const prev = env.MATCHING_FREETEXT_ENABLED;
    try {
      // The service reads env.MATCHING_FREETEXT_ENABLED at call time → flip it for this assertion only.
      (env as { MATCHING_FREETEXT_ENABLED: boolean }).MATCHING_FREETEXT_ENABLED = true;
      const r = await flagApp.app.inject({
        method: "GET", url: `/v1/matching/search?q=${encodeURIComponent(seed)}&limit=20`,
        headers: { cookie: ch(admin.cookies) },
      });
      expect(r.statusCode).toBe(200);
      const body = r.json() as { occupations: { escoUri: string }[]; skills: { skillId: string }[] };
      expect(Array.isArray(body.occupations)).toBe(true);
      expect(Array.isArray(body.skills)).toBe(true);
      // The query embeds offline; results are ranked real rows. If the fake landed on dim0 our throwaway
      // finance occupation/skill should be near the top — assert presence (admin sees all tenants/skills).
      if (maxIdx === 0) {
        expect(body.occupations.map((o) => o.escoUri)).toContain(URI_FIN);
        expect(body.skills.map((s) => s.skillId)).toContain(skillA);
      }
    } finally {
      (env as { MATCHING_FREETEXT_ENABLED: boolean }).MATCHING_FREETEXT_ENABLED = prev;
      await flagApp.app.close();
    }
  });

  // ── AI ②·Fase 2: reindex (matching:admin + CSRF). NON-DESTRUCTIVE: the backfill is STUBBED to a
  //    no-op summary via the DI seam, so the real embedding tables are never touched by this suite. ──
  it("POST /reindex — a non-admin (manager) is FORBIDDEN (403)", async () => {
    const r = await suite.app.inject({
      method: "POST", url: "/v1/matching/reindex",
      headers: { cookie: ch(manager.cookies), "x-csrf-token": manager.csrfToken },
    });
    expect(r.statusCode).toBe(403);
  });

  it("POST /reindex — PLATFORM_ADMIN with CSRF → 200 summary (backfill stubbed, no real re-embed)", async () => {
    let called = 0;
    const adminApp = await buildTestApp({ matchingDeps: makeFakeDeps(() => { called++; }) });
    try {
      const r = await adminApp.app.inject({
        method: "POST", url: "/v1/matching/reindex",
        headers: { cookie: ch(admin.cookies), "x-csrf-token": admin.csrfToken },
      });
      expect(r.statusCode).toBe(200);
      const body = r.json() as { accepted: boolean; profilesWritten: number; skills: { embedded: number } };
      expect(body.accepted).toBe(true);
      expect(typeof body.profilesWritten).toBe("number");
      expect(typeof body.skills.embedded).toBe("number");
      expect(called).toBe(1); // the stub ran; the REAL runBackfill did not (no table mutation)
    } finally {
      await adminApp.app.close();
    }
  });

  it("POST /reindex — missing CSRF token → 403 (CSRF enforced before the admin check)", async () => {
    const r = await suite.app.inject({
      method: "POST", url: "/v1/matching/reindex",
      headers: { cookie: ch(admin.cookies) }, // no x-csrf-token
    });
    expect(r.statusCode).toBe(403);
  });
});

// A FakeEmbedder + a STUB backfill that returns a static summary WITHOUT touching the DB. Injected via
// the DI seam so the reindex/free-text tests are fully non-destructive (the real embedding tables —
// 14093 skills / 3040 occupations / 227 job_roles / 156 profiles — are never re-embedded by the suite).
function makeFakeDeps(onBackfill?: () => void): SemanticMatchingDeps {
  const summary: BackfillSummary = {
    skills: { embedded: 0, skipped: 0 },
    jobRoles: { embedded: 0, skipped: 0 },
    occupations: { embedded: 0, skipped: 0 },
    profilesWritten: 0,
  };
  return {
    backfill: async () => { onBackfill?.(); return summary; },
    makeEmbedder: () => new FakeEmbedder(),
  };
}
