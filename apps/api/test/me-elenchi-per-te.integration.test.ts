/**
 * apps/api/test/me-elenchi-per-te.integration.test.ts
 *
 * Il mio spazio (Enzo, 7/12/2026, scelta 2B «Solo per te»): gli elenchi da cui la persona
 * sceglie un obiettivo di carriera, un percorso formativo o una competenza da autovalutare non
 * sono più i cataloghi dell'azienda, ma ciò che discende dalla sua posizione e dal suo profilo.
 *
 *   GET /v1/me/career/target-candidates   passi dei percorsi della mia posizione + compatibili
 *   GET /v1/me/learning/catalogue         percorsi richiesti dalla mia posizione o dalle sue competenze
 *   GET /v1/me/skills/candidates          competenze richieste dalla mia posizione + quelle che ho
 *
 * Le attese si ricavano dal database vivo per la persona, niente numeri scritti qui.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";

interface S { cookies: Map<string, string>; userId: string }
const ch = (c: Map<string, string>) => [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");

async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies, userId: (r.json() as { user: { userId: string } }).user.userId };
}

const MIA_POSIZIONE = `
  SELECT a.user_position_assignment_position_id AS pid
    FROM sys.sys_user_position_assignments a
   WHERE a.user_position_assignment_user_id = $1
     AND a.user_position_assignment_kind = 'PRIMARY'
     AND a.user_position_assignment_status = 'ACTIVE'
   ORDER BY a.user_position_assignment_start_date DESC NULLS LAST
   LIMIT 1`;

let suite: TestApp;
let paolo: S;

async function get<T>(s: S, url: string): Promise<T> {
  const r = await suite.app.inject({ method: "GET", url, headers: { cookie: ch(s.cookies) } });
  expect(r.statusCode).toBe(200);
  return r.json() as T;
}

describe("Il mio spazio, scelta 2B: elenchi solo per la persona collegata", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    paolo = await login(suite, "paolo.caputo@rtl-bank.org");
  }, 60_000);

  afterAll(async () => {
    await suite.app.close();
    await closePool();
  });

  it("GET /v1/me/skills/candidates: tutte e sole le competenze della mia posizione e le mie", async () => {
    const body = await get<{ items: Array<{ skillId: string; requiredProficiency: string | null; currentProficiency: string | null }> }>(
      paolo, "/v1/me/skills/candidates");
    const atteso = await pool.query<{ skill_id: string }>(
      `WITH prim AS (${MIA_POSIZIONE}),
            t AS (SELECT user_tenant_id AS t FROM sys.sys_users WHERE user_id = $1)
       SELECT s.skill_id FROM sys.sys_skills s, t
        WHERE (s.skill_is_global OR s.skill_tenant_id = t.t)
          AND (s.skill_id IN (SELECT psr.skill_id FROM prim JOIN sys.sys_position_skill_requirements psr ON psr.position_id = prim.pid)
               OR s.skill_id IN (SELECT user_skill_skill_id FROM sys.sys_user_skills WHERE user_skill_user_id = $1))`,
      [paolo.userId]);
    expect(new Set(body.items.map((i) => i.skillId))).toEqual(new Set(atteso.rows.map((r) => r.skill_id)));
    for (const i of body.items) expect(i.requiredProficiency !== null || i.currentProficiency !== null).toBe(true);
  });

  it("GET /v1/me/learning/catalogue: ogni percorso è richiesto dalla mia posizione o ne sviluppa le competenze", async () => {
    const body = await get<{ items: Array<{ learningPathId: string; mandatory: boolean | null; skills: string | null }> }>(
      paolo, "/v1/me/learning/catalogue");
    const tutti = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM sys.sys_learning_paths`);
    expect(body.items.length).toBeLessThan(tutti.rows[0]!.n);
    for (const i of body.items) expect(i.mandatory !== null || i.skills !== null).toBe(true);
    const richiesti = await pool.query<{ lpid: string }>(
      `WITH prim AS (${MIA_POSIZIONE})
       SELECT plr.learning_path_id AS lpid FROM prim
         JOIN sys.sys_position_learning_requirements plr ON plr.position_id = prim.pid`, [paolo.userId]);
    const ids = new Set(body.items.map((i) => i.learningPathId));
    for (const r of richiesti.rows) expect(ids.has(r.lpid)).toBe(true);
  });

  it("GET /v1/me/career/target-candidates: solo posizioni della mia azienda, mai la mia", async () => {
    const body = await get<{ items: Array<{ positionId: string; pathStep: number | null; score: number | null }> }>(
      paolo, "/v1/me/career/target-candidates");
    if (body.items.length === 0) return;
    const ids = body.items.map((i) => i.positionId);
    const fuori = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_positions p, sys.sys_users u
        WHERE u.user_id = $1 AND p.position_id = ANY($2::uuid[]) AND p.position_tenant_id <> u.user_tenant_id`,
      [paolo.userId, ids]);
    expect(fuori.rows[0]!.n).toBe(0);
    const mia = await pool.query<{ pid: string }>(MIA_POSIZIONE, [paolo.userId]);
    if (mia.rows[0]) expect(ids).not.toContain(mia.rows[0].pid);
    // I passi dei miei percorsi vengono prima delle posizioni solo compatibili.
    const primoSoloCompatibile = body.items.findIndex((i) => i.pathStep === null);
    if (primoSoloCompatibile >= 0) {
      expect(body.items.slice(primoSoloCompatibile).every((i) => i.pathStep === null)).toBe(true);
    }
  });
});
