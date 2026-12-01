/**
 * apps/api/test/talent-review.integration.test.ts — A/L3 (#29).
 *
 * READ-only API over six dormant talent-intelligence tables. Talent = EVALUATION,
 * org-gated (ADR-0027 F3): PLATFORM_ADMIN → all; HRMS_MANAGER (HR mandate) → whole
 * tenant; MANAGER → transitive org sub-tree; USER → 403 (no self-view by product
 * decision). Critical positions/coverage are position-level (catalog, no org gate).
 * All expectations derive from the LIVE DB.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { orgSubtreeUserIds } from "../src/lib/scope/org.js";
import { EquitaDichiarazioneSchema } from "@heuresys/shared";

const PWD = TEST_PERSONA_PASSWORD;
const BANDS = new Set(["LOW", "MEDIUM", "HIGH"]);

interface S { cookies: Map<string, string>; csrfToken: string }
function ch(c: Map<string, string>) { return [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; "); }
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, PWD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
}
async function liveCount(sql: string, params: unknown[] = []): Promise<number> {
  const r = await pool.query<{ n: string }>(sql, params);
  return Number(r.rows[0]!.n);
}
async function userId(email: string): Promise<string> {
  const r = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM sys.sys_users WHERE user_email = $1`, [email]);
  return r.rows[0]!.user_id;
}

let suite: TestApp;
let admin: S; let federica: S; let paolo: S; let tommaso: S;
let rtlTenantId: string;
let paoloSubtree: string[];

describe("#29 A/L3 talent-review 9-box read", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    admin = await login(suite, "platform-test-admin@collaudo.invalid");
    federica = await login(suite, "responsabile-hr@collaudo.invalid"); // HRMS_MANAGER (HR mandate)
    paolo = await login(suite, "paolo.caputo@rtl-bank.org"); // MANAGER
    tommaso = await login(suite, "tommaso.fiore@rtl-bank.org"); // USER (paolo's report, no talent:read)
    const t = await pool.query<{ user_tenant_id: string }>(
      `SELECT user_tenant_id FROM sys.sys_users WHERE user_email = $1`,
      ["responsabile-hr@collaudo.invalid"]);
    rtlTenantId = t.rows[0]!.user_tenant_id;
    paoloSubtree = await orgSubtreeUserIds(pool, await userId("paolo.caputo@rtl-bank.org"));
  });

  afterAll(async () => {
    await suite.app.close();
    await closePool();
  });

  // ── nine-box: org axis ──────────────────────────────────────────────────────

  it("PLATFORM_ADMIN nine-box total == whole live table + pagination honored", async () => {
    const live = await liveCount(`SELECT count(*)::text AS n FROM sys.sys_talent_scores`);
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/nine-box?limit=1", headers: { cookie: ch(admin.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: unknown[]; total: number };
    expect(body.total).toBe(live);
    expect(body.total).toBeGreaterThan(0);
    expect(body.items.length).toBe(1);
  });

  it("HRMS_MANAGER (HR mandate) nine-box total == own-tenant count (live-derived)", async () => {
    const live = await liveCount(
      `SELECT count(*)::text AS n FROM sys.sys_talent_scores WHERE talent_score_tenant_id = $1`,
      [rtlTenantId]);
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/nine-box?limit=1", headers: { cookie: ch(federica.cookies) },
    });
    expect(r.statusCode).toBe(200);
    expect((r.json() as { total: number }).total).toBe(live);
  });

  it("MANAGER nine-box is scoped to the transitive org sub-tree (I18)", async () => {
    const expected = await liveCount(
      `SELECT count(*)::text AS n FROM sys.sys_talent_scores WHERE talent_score_user_id = ANY($1::uuid[])`,
      [paoloSubtree]);
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/nine-box?limit=200", headers: { cookie: ch(paolo.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: { userId: string }[]; total: number };
    expect(body.total).toBe(expected);
    expect(body.total).toBeGreaterThan(0); // meaningful scope (paolo has reports with talent scores)
    // every returned subject must be inside the manager's sub-tree — no peer leak (I19)
    expect(body.items.every((i) => paoloSubtree.includes(i.userId))).toBe(true);
  });

  it("USER without talent:read → 403 on the nine-box list (no self-view)", async () => {
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/nine-box", headers: { cookie: ch(tommaso.cookies) },
    });
    expect(r.statusCode).toBe(403);
  });

  // #124 D4 (S1054): questa prova riguarda la DERIVAZIONE delle bande dai punteggi,
  // e va fatta con un attore che ha titolo per leggerli. Girava con `admin`
  // (`platform-test-admin@collaudo.invalid`, PLATFORM_ADMIN) ed e' diventata rossa nel momento
  // in cui ADR-0032 ha smesso di mostrargli il giudizio: non un difetto, ma
  // l'invariante nuovo che mordeva un oracolo scritto quando non esisteva ancora.
  // Con `federica` (TENANT_ADMIN, mandato HR — I20) la proprieta' resta verificata
  // sui valori veri; che al platform le bande NON arrivino e' provato altrove
  // (`talent-review-mask.integration.test.ts`).
  it("nine-box rows carry potentialBand/performanceBand ∈ {LOW,MEDIUM,HIGH}", async () => {
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/nine-box?limit=200", headers: { cookie: ch(federica.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: { potentialBand: string; performanceBand: string; potential: number | null }[] };
    expect(body.items.length).toBeGreaterThan(0);
    for (const row of body.items) {
      expect(BANDS.has(row.potentialBand)).toBe(true);
      expect(BANDS.has(row.performanceBand)).toBe(true);
    }
    // derivation sanity: the documented boundary (< 50 LOW, [50,75) MEDIUM, >= 75 HIGH; null → LOW)
    for (const row of body.items) {
      const p = row.potential;
      const expected = p === null ? "LOW" : p < 50 ? "LOW" : p < 75 ? "MEDIUM" : "HIGH";
      expect(row.potentialBand).toBe(expected);
    }
  });

  // ── fit / readiness / succession: org axis (PLATFORM_ADMIN == whole live table) ──

  it("fit/readiness/succession PLATFORM_ADMIN totals match the live tables", async () => {
    const cases: [string, string][] = [
      ["/v1/talent-review/fit", "sys.sys_employee_position_fit_scores"],
      ["/v1/talent-review/readiness", "sys.sys_readiness_scores"],
      ["/v1/talent-review/succession", "sys.sys_succession_scores"],
    ];
    for (const [url, table] of cases) {
      const live = await liveCount(`SELECT count(*)::text AS n FROM ${table}`);
      const r = await suite.app.inject({
        method: "GET", url: `${url}?limit=1`, headers: { cookie: ch(admin.cookies) },
      });
      expect(r.statusCode, url).toBe(200);
      expect((r.json() as { total: number }).total, url).toBe(live);
    }
  });

  it("readiness MANAGER is org-scoped to sub-tree subjects (I18)", async () => {
    const expected = await liveCount(
      `SELECT count(*)::text AS n FROM sys.sys_readiness_scores WHERE readiness_score_user_id = ANY($1::uuid[])`,
      [paoloSubtree]);
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/readiness?limit=200", headers: { cookie: ch(paolo.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: { userId: string }[]; total: number };
    expect(body.total).toBe(expected);
    expect(body.items.every((i) => paoloSubtree.includes(i.userId))).toBe(true);
  });

  // ── critical positions / coverage: catalog (tenant-only, no org gate) ───────

  it("critical-positions catalog: PLATFORM_ADMIN total == whole live table", async () => {
    const live = await liveCount(`SELECT count(*)::text AS n FROM sys.sys_critical_positions JOIN sys.sys_positions ON position_id = critical_position_position_id AND position_is_active`);
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/critical-positions?limit=200", headers: { cookie: ch(admin.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: unknown[]; total: number };
    expect(body.total).toBe(live);
    expect(body.total).toBeGreaterThan(0);
  });

  it("F-3: ogni posizione critica porta il titolo vivo della posizione, non solo l'identificativo", async () => {
    const live = await pool.query<{ id: string; title: string | null }>(
      `SELECT c.critical_position_id AS id, p.position_title AS title
         FROM sys.sys_critical_positions c
         LEFT JOIN sys.sys_positions p ON p.position_id = c.critical_position_position_id`);
    const atteso = new Map(live.rows.map((r) => [r.id, r.title]));
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/critical-positions?limit=200", headers: { cookie: ch(admin.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const items = (r.json() as { items: Array<{ criticalPositionId: string; positionTitle: string | null }> }).items;
    expect(items.length).toBeGreaterThan(0);
    for (const it_ of items) expect(it_.positionTitle).toBe(atteso.get(it_.criticalPositionId));
    expect(items.some((x) => typeof x.positionTitle === "string" && x.positionTitle.length > 0)).toBe(true);
  });

  it("critical-coverage catalog: PLATFORM_ADMIN all; TENANT_ADMIN own-tenant (live-derived)", async () => {
    const liveAll = await liveCount(`SELECT count(*)::text AS n FROM sys.sys_critical_positions JOIN sys.sys_positions ON position_id = critical_position_position_id AND position_is_active`);
    const liveRtl = await liveCount(
      `SELECT count(*)::text AS n FROM sys.sys_critical_positions JOIN sys.sys_positions ON position_id = critical_position_position_id AND position_is_active WHERE critical_position_tenant_id = $1`,
      [rtlTenantId]);
    const rA = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/critical-coverage?limit=200", headers: { cookie: ch(admin.cookies) },
    });
    const rF = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/critical-coverage?limit=200", headers: { cookie: ch(federica.cookies) },
    });
    expect(rA.statusCode).toBe(200);
    expect((rA.json() as { total: number }).total).toBe(liveAll);
    expect(rF.statusCode).toBe(200);
    expect((rF.json() as { total: number }).total).toBe(liveRtl);
  });

  it("D3: la copertura dei ruoli critici riguarda le posizioni critiche, con i candidati dei loro bacini", async () => {
    const [posizioni, candidati] = await Promise.all([
      pool.query<{ position_id: string }>(`SELECT critical_position_position_id AS position_id FROM sys.sys_critical_positions`),
      pool.query<{ position_id: string; livello: string; n: string }>(
        `SELECT sp.succession_pool_position_id AS position_id, sc.successor_candidate_readiness_level AS livello,
                count(DISTINCT sc.successor_candidate_user_id)::text AS n
           FROM sys.sys_succession_pools sp
           JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
           JOIN sys.sys_users su ON su.user_id = sc.successor_candidate_user_id AND su.user_type <> 'SERVICE'
          WHERE sp.succession_pool_position_id IN (SELECT critical_position_position_id FROM sys.sys_critical_positions)
          GROUP BY 1, 2`),
    ]);
    const r = await suite.app.inject({
      method: "GET", url: "/v1/talent-review/critical-coverage?limit=200", headers: { cookie: ch(federica.cookies) },
    });
    expect(r.statusCode).toBe(200);
    const items = (r.json() as { items: Array<{ positionId: string; readyNowCount?: number; ready6moCount?: number; ready1yCount?: number }> }).items;
    // Stesse posizioni delle posizioni critiche: nessuna riga fuori da quell'elenco.
    expect(new Set(items.map((i) => i.positionId))).toEqual(new Set(posizioni.rows.map((x) => x.position_id)));
    const atteso = (pos: string, liv: string) =>
      Number(candidati.rows.find((c) => c.position_id === pos && c.livello === liv)?.n ?? 0);
    for (const i of items) {
      if (i.readyNowCount !== undefined) expect(i.readyNowCount).toBe(atteso(i.positionId, "READY_NOW"));
      if (i.ready6moCount !== undefined) expect(i.ready6moCount).toBe(atteso(i.positionId, "READY_6_MONTHS"));
      if (i.ready1yCount !== undefined) expect(i.ready1yCount).toBe(atteso(i.positionId, "READY_1_YEAR"));
    }
  });

  it("E12: 9-box, prontezza e successione dichiarano l'equità sull'intera popolazione del perimetro, non sulla pagina", async () => {
    const casi = [
      { url: "/v1/talent-review/nine-box?limit=1", tabella: "sys_talent_scores", prefisso: "talent_score", favorevole: "POTENZIALE_ALTO", ingressi: ["latest_overall_rating", "latest_potential_rating"] },
      { url: "/v1/talent-review/readiness?limit=1&horizon=READY_NOW", tabella: "sys_readiness_scores", prefisso: "readiness_score", favorevole: "PRONTO_ENTRO_6_MESI", ingressi: ["readiness_level"] },
      { url: "/v1/talent-review/succession?limit=1", tabella: "sys_succession_scores", prefisso: "succession_score", favorevole: "PRONTO_ENTRO_6_MESI", ingressi: ["readiness_level", "rank_order"] },
    ];
    for (const c of casi) {
      const persone = await liveCount(
        `SELECT count(DISTINCT ${c.prefisso}_user_id)::text AS n FROM sys.${c.tabella} WHERE ${c.prefisso}_tenant_id = $1`,
        [rtlTenantId]);
      const r = await suite.app.inject({ method: "GET", url: c.url, headers: { cookie: ch(federica.cookies) } });
      expect(r.statusCode).toBe(200);
      const body = r.json() as { items: unknown[]; equita: unknown };
      const d = EquitaDichiarazioneSchema.parse(body.equita);
      expect(body.items.length).toBeLessThanOrEqual(1);
      // la pagina è di una riga e il filtro restringe, ma il confronto vale per tutto il tenant
      expect(d.persone).toBe(persone);
      expect(d.esitoFavorevole).toBe(c.favorevole);
      expect(d.ingressi).toEqual(c.ingressi);
      expect(d.ingressiProtetti).toEqual([]);
      expect(d.tratti.map((t) => t.tratto)).toEqual(["GENERE", "ETA", "NAZIONALITA", "STATO_CIVILE"]);
      const testo = JSON.stringify(d);
      expect(testo).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
      expect(testo).not.toMatch(/\b(19|20)\d\d-\d\d-\d\d\b/);
    }
  });

  it("E12: il MANAGER vede la dichiarazione del solo suo sottoalbero", async () => {
    const persone = await liveCount(
      `SELECT count(DISTINCT talent_score_user_id)::text AS n FROM sys.sys_talent_scores WHERE talent_score_user_id = ANY($1::uuid[])`,
      [paoloSubtree]);
    const r = await suite.app.inject({ method: "GET", url: "/v1/talent-review/nine-box?limit=1", headers: { cookie: ch(paolo.cookies) } });
    expect(r.statusCode).toBe(200);
    expect(EquitaDichiarazioneSchema.parse((r.json() as { equita: unknown }).equita).persone).toBe(persone);
  });
});
