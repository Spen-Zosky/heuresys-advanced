import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "../helpers/build-test-app.js";
import { loginRaw } from "../helpers/login.js";
import { pool } from "../../src/db/client.js";
import { EquitaDichiarazioneSchema } from "@heuresys/shared";
import { TEST_PERSONA_PASSWORD } from "../helpers/personas.js";

// Cap③ data-mining P2 — succession-readiness (slice B) + skill-gap (slice C).
// In-platform-derived over the ② embedding substrate; admin/manager-only (insights:view,
// D-6); recompute = insights:admin + CSRF. Real login + live DB.

const PWD = TEST_PERSONA_PASSWORD;
interface S { cookies: Map<string, string>; csrfToken: string }
function ch(c: Map<string, string>) { return [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; "); }
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, PWD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
}

interface Feature { feature: string; weight: number; normalized: number | null; contribution: number }
interface RItem { userId: string; tenantId: string; positionId: string; value: number; horizon: string; features: Feature[] }
interface GItem { userId: string; tenantId: string; positionId: string; value: number; segment: string; features: Feature[] }

const HORIZONS = ["READY_NOW", "READY_6_MONTHS", "READY_1_YEAR", "READY_2_YEARS", "NOT_READY"];
const SEGMENTS = ["ALIGNED", "MINOR_GAP", "MODERATE_GAP", "MAJOR_GAP"];

let suite: TestApp;
let admin: S, tenantAdmin: S, manager: S, plainUser: S;

function csrf(s: S) { return { cookie: ch(s.cookies), "x-csrf-token": s.csrfToken, "content-type": "application/json" }; }
function recompute(s: S, slice: "succession-readiness" | "skill-gap") {
  return suite.app.inject({ method: "POST", url: `/v1/insights/${slice}/recompute`, headers: csrf(s), payload: {} });
}
function list(s: S, slice: "succession-readiness" | "skill-gap") {
  return suite.app.inject({ method: "GET", url: `/v1/insights/${slice}`, headers: { cookie: ch(s.cookies) } });
}

describe("insights API P2 (cap③ succession-readiness + skill-gap)", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    admin = await login(suite, "platform-test-admin@collaudo.invalid");
    tenantAdmin = await login(suite, "responsabile-hr@collaudo.invalid");
    manager = await login(suite, "paolo.caputo@rtl-bank.org");
    plainUser = await login(suite, "tommaso.fiore@rtl-bank.org");
    // populate both slices once (PLATFORM scope)
    expect((await recompute(admin, "succession-readiness")).statusCode).toBe(200);
    expect((await recompute(admin, "skill-gap")).statusCode).toBe(200);
  });
  afterAll(async () => { await suite.app.close(); });

  it("RBAC: plain USER lacks insights:view → 403 on both lists", async () => {
    expect((await list(plainUser, "succession-readiness")).statusCode).toBe(403);
    expect((await list(plainUser, "skill-gap")).statusCode).toBe(403);
  });

  it("RBAC: MANAGER can view but NOT recompute (insights:admin)", async () => {
    expect((await list(manager, "succession-readiness")).statusCode).toBe(200);
    expect((await recompute(manager, "succession-readiness")).statusCode).toBe(403);
    expect((await recompute(manager, "skill-gap")).statusCode).toBe(403);
  });

  it("slice B: recompute scores subjects → list has valid horizon + explainable features, sorted desc", async () => {
    const rc = await recompute(admin, "succession-readiness");
    expect(rc.statusCode).toBe(200);
    expect((rc.json() as { scored: number }).scored).toBeGreaterThan(0);

    // #124 D4 (S1054): il recompute resta `admin` (serve insights:admin), ma la
    // LETTURA che verifica orizzonte, range e spiegazione passa al mandato HR:
    // al platform quei campi ora non arrivano (ADR-0032), ed e' provato in
    // `insights-mask.integration.test.ts`.
    const b = (await list(tenantAdmin, "succession-readiness")).json() as { items: RItem[]; total: number };
    expect(b.total).toBeGreaterThan(0);
    const it0 = b.items[0]!;
    expect(HORIZONS).toContain(it0.horizon);
    expect(it0.value).toBeGreaterThanOrEqual(0);
    expect(it0.value).toBeLessThanOrEqual(100);
    expect(it0.positionId).toBeTruthy();
    // explainability: position_fit always present, weights re-normalize to sum ~1
    const keys = it0.features.map((f) => f.feature);
    expect(keys).toContain("position_fit");
    const wsum = it0.features.filter((f) => f.normalized !== null).reduce((s, f) => s + f.weight, 0);
    expect(wsum).toBeGreaterThan(0.99);
    expect(wsum).toBeLessThan(1.01);
    // sorted highest readiness first
    expect(b.items[0]!.value).toBeGreaterThanOrEqual(b.items[b.items.length - 1]!.value);
  });

  it("slice B: deterministic — two recomputes yield the same active scores", async () => {
    await recompute(admin, "succession-readiness");
    const a = (await list(admin, "succession-readiness")).json() as { items: RItem[] };
    await recompute(admin, "succession-readiness");
    const c = (await list(admin, "succession-readiness")).json() as { items: RItem[] };
    const key = (i: RItem) => `${i.userId}:${i.positionId}=${i.value}`;
    expect(a.items.map(key).sort()).toEqual(c.items.map(key).sort());
  });

  it("slice C: recompute → list has valid segment + 2 explainable features (role_fit_gap, evidence_sparsity)", async () => {
    const rc = await recompute(admin, "skill-gap");
    expect(rc.statusCode).toBe(200);
    expect((rc.json() as { scored: number }).scored).toBeGreaterThan(0);

    // #124 D4 (S1054): come sopra — il recompute e' admin, la lettura del giudizio no.
    const g = (await list(tenantAdmin, "skill-gap")).json() as { items: GItem[]; total: number };
    expect(g.total).toBeGreaterThan(0);
    const it0 = g.items[0]!;
    expect(SEGMENTS).toContain(it0.segment);
    expect(it0.value).toBeGreaterThanOrEqual(0);
    expect(it0.value).toBeLessThanOrEqual(100);
    const keys = it0.features.map((f) => f.feature).sort();
    expect(keys).toEqual(["evidence_sparsity", "role_fit_gap"]);
  });

  it("D-18: recompute is bounded — one active row per (user[,position]), no accumulation", async () => {
    const stat = async (sql: string) => Number((await pool.query<{ n: string }>(sql)).rows[0]!.n);
    // slice B: one row per (user, target position); a 2nd recompute must not grow the table
    await recompute(admin, "succession-readiness");
    const srRows1 = await stat(`SELECT count(*)::int AS n FROM sys.sys_succession_readiness_scores`);
    const srKeys1 = await stat(
      `SELECT count(DISTINCT (succession_readiness_score_user_id, succession_readiness_score_position_id))::int AS n
         FROM sys.sys_succession_readiness_scores`,
    );
    expect(srRows1).toBe(srKeys1);
    await recompute(admin, "succession-readiness");
    expect(await stat(`SELECT count(*)::int AS n FROM sys.sys_succession_readiness_scores`)).toBe(srRows1);
    // slice C: one row per user
    await recompute(admin, "skill-gap");
    const sgRows1 = await stat(`SELECT count(*)::int AS n FROM sys.sys_skill_gap_scores`);
    const sgUsers1 = await stat(`SELECT count(DISTINCT skill_gap_score_user_id)::int AS n FROM sys.sys_skill_gap_scores`);
    expect(sgRows1).toBe(sgUsers1);
    await recompute(admin, "skill-gap");
    expect(await stat(`SELECT count(*)::int AS n FROM sys.sys_skill_gap_scores`)).toBe(sgRows1);
  });

  it("successione: una riga per destinazione (titolo e unità), mai posti uguali ripetuti", async () => {
    await recompute(admin, "succession-readiness");
    const b = (await list(tenantAdmin, "succession-readiness")).json() as {
      items: (RItem & { positionTitle: string | null; positionOrgUnitName: string | null })[];
    };
    expect(b.items.length).toBeGreaterThan(0);
    const chiavi = b.items.map((i) => `${i.userId}|${i.positionTitle}|${i.positionOrgUnitName}`);
    expect(new Set(chiavi).size).toBe(chiavi.length);
    // a parità di valore l'ordine è per cognome, non per identificativo
    for (let i = 1; i < b.items.length; i++) expect(b.items[i - 1]!.value).toBeGreaterThanOrEqual(b.items[i]!.value);
  });

  it("successione: le posizioni omonime della stessa unità portano ordinale e totale", async () => {
    await recompute(admin, "succession-readiness");
    type Voce = RItem & { positionTitle: string; positionOrgUnitName: string | null; positionSeatNumber: number; positionSeatCount: number };
    const prima = (await list(tenantAdmin, "succession-readiness")).json() as { items: Voce[] };
    // una posizione ritirata, omonima di una mostrata, non deve gonfiare il totale
    const ritirata = await pool.query<{ id: string }>(
      `INSERT INTO sys.sys_positions (position_tenant_id, position_code, position_title, position_organization_unit_id, position_is_active)
       SELECT position_tenant_id, 'ZZ-PROVA-RITIRATA', position_title, position_organization_unit_id, false
         FROM sys.sys_positions WHERE position_id = $1
       RETURNING position_id::text AS id`,
      [prima.items[0]!.positionId],
    );
    let b: { items: Voce[] };
    try {
      b = (await list(tenantAdmin, "succession-readiness")).json() as { items: Voce[] };
    } finally {
      await pool.query(`DELETE FROM sys.sys_positions WHERE position_id = $1`, [ritirata.rows[0]!.id]);
    }
    // l'atteso si ricava dal registro delle posizioni, non da un elenco scritto qui
    const attese = await pool.query<{ id: string; n: number; totale: number }>(
      `SELECT position_id::text AS id,
              row_number() OVER (w ORDER BY position_is_active DESC, position_code)::int AS n,
              count(*) OVER (w)::int AS totale
         FROM sys.sys_positions
        WHERE position_is_active
       WINDOW w AS (PARTITION BY position_tenant_id, COALESCE(position_title, position_code), position_organization_unit_id)`,
    );
    const perId = new Map(attese.rows.map((r) => [r.id, r]));
    for (const i of b.items.filter((x) => perId.has(x.positionId))) {
      expect([i.positionSeatNumber, i.positionSeatCount]).toEqual([perId.get(i.positionId)!.n, perId.get(i.positionId)!.totale]);
    }
    expect(b.items.some((i) => i.positionSeatCount > 1)).toBe(true);
    const aVideo = b.items.map((i) => `${i.userId}|${i.positionTitle}|${i.positionOrgUnitName}|${i.positionSeatNumber}`);
    expect(new Set(aVideo).size).toBe(aVideo.length);
  });

  it("I5: TENANT_ADMIN sees only its own tenant's scores", async () => {
    const b = (await list(tenantAdmin, "succession-readiness")).json() as { scope: { kind: string }; items: RItem[] };
    expect(b.scope.kind).toBe("TENANT");
    const tenants = new Set(b.items.map((i) => i.tenantId));
    expect(tenants.size).toBeLessThanOrEqual(1); // own tenant only (or empty)
  });
  it("E12 (F6b): la lista dei pronti dichiara il controllo di equità, valido e senza tratti fra gli ingressi", async () => {
    const r = await list(tenantAdmin, "succession-readiness");
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: RItem[]; equita: unknown };
    const d = EquitaDichiarazioneSchema.parse(body.equita);
    expect(d.metodo).toBe("equita-quattro-quinti@1.1.0");
    expect(d.persone).toBe(new Set(body.items.map((x) => x.userId)).size);
    expect(d.tratti.map((t) => t.tratto)).toEqual(["GENERE", "ETA", "NAZIONALITA", "STATO_CIVILE"]);
    expect(d.ingressi).toEqual(["position_fit", "kpi", "tenure"]);
    for (const x of body.items) for (const f of x.features ?? []) expect(d.ingressi).toContain(f.feature);
    expect(d.ingressiProtetti).toEqual([]);
    // la dichiarazione non porta né identificativi né date di nascita
    const testo = JSON.stringify(d);
    for (const x of body.items.slice(0, 5)) expect(testo).not.toContain(x.userId);
    expect(testo).not.toMatch(/\b(19|20)\d{2}-\d{2}-\d{2}\b/);
  });
  it("E12 (F6b): anche il divario di competenze dichiara l'equità, con gli ingressi del suo modello", async () => {
    const r = await list(tenantAdmin, "skill-gap");
    expect(r.statusCode).toBe(200);
    const body = r.json() as { items: { userId: string; features?: Feature[] }[]; equita: unknown };
    const d = EquitaDichiarazioneSchema.parse(body.equita);
    expect(d.esitoFavorevole).toBe("DIVARIO_AL_PIU_LIEVE");
    expect(d.persone).toBe(new Set(body.items.map((x) => x.userId)).size);
    for (const x of body.items) for (const f of x.features ?? []) expect(d.ingressi).toContain(f.feature);
    expect(d.ingressiProtetti).toEqual([]);
  });

});
