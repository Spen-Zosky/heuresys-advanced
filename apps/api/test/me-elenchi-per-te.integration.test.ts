/**
 * apps/api/test/me-elenchi-per-te.integration.test.ts
 *
 * Il mio spazio (Enzo, 7/12/2026, scelta 2B «Solo per te»): gli elenchi da cui la persona
 * sceglie un obiettivo di carriera, un percorso formativo o una competenza da autovalutare non
 * sono più i cataloghi dell'azienda, ma ciò che discende dalla sua posizione e dal suo profilo.
 *
 *   GET /v1/me/career/target-candidates   solo crescite: superiore, successione, passi, compatibili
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
let alessio: S;

async function get<T>(s: S, url: string): Promise<T> {
  const r = await suite.app.inject({ method: "GET", url, headers: { cookie: ch(s.cookies) } });
  expect(r.statusCode).toBe(200);
  return r.json() as T;
}

describe("Il mio spazio, scelta 2B: elenchi solo per la persona collegata", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    paolo = await login(suite, "paolo.caputo@rtl-bank.org");
    alessio = await login(suite, "alessio.costa@rtl-bank.org");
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

  it("GET /v1/me/career/target-candidates: solo crescite, nella mia azienda, mai la mia posizione (PC-12)", async () => {
    for (const s of [paolo, alessio]) {
      const body = await get<{
        leadership: boolean;
        items: Array<{ positionId: string; reason: string; payIncreasePct: number | null; seniorityUp: boolean }>;
      }>(s, "/v1/me/career/target-candidates");
      const ids = body.items.map((i) => i.positionId);
      const fuori = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM sys.sys_positions p, sys.sys_users u
          WHERE u.user_id = $1 AND p.position_id = ANY($2::uuid[])
            AND (p.position_tenant_id <> u.user_tenant_id OR NOT p.position_is_active)`,
        [s.userId, ids]);
      expect(fuori.rows[0]!.n).toBe(0);
      const mia = await pool.query<{ pid: string }>(MIA_POSIZIONE, [s.userId]);
      if (mia.rows[0]) expect(ids).not.toContain(mia.rows[0].pid);
      // Ogni proposta è una crescita: più retribuzione, oppure stessa fascia con un ruolo più alto
      // e solo per chi non guida una struttura.
      for (const i of body.items) {
        if (i.payIncreasePct !== null) {
          expect(i.payIncreasePct > 0 || (i.payIncreasePct === 0 && i.seniorityUp && !body.leadership)).toBe(true);
        } else {
          expect(i.seniorityUp).toBe(true);
        }
      }
      // Chi guida una struttura riceve solo superiore, successione e passi verso l'alto.
      if (body.leadership) expect(body.items.every((i) => i.reason !== "COMPATIBILE")).toBe(true);
      // Ordine dei motivi: superiore, successione, passo, compatibile.
      const ordine = ["SUPERIORE", "SUCCESSIONE", "PASSO", "COMPATIBILE"];
      const rango = body.items.map((i) => ordine.indexOf(i.reason));
      expect(rango).toEqual([...rango].sort((x, y) => x - y));
    }
  });

  // Giro 3 (ONDA3D, regole di lettura): un requisito senza la rilevazione sulla persona non è un
  // divario. Si conta a parte, non entra fra le coperte e non diventa il primo passo.
  it("GET /v1/me/career/target-candidates: le competenze non rilevate non sono un divario", async () => {
    for (const s of [paolo, alessio]) {
      const body = await get<{
        items: Array<{ positionId: string; skillsCovered: number; skillsRequired: number; skillsNotAssessed: number;
          firstStepSkill: string | null }>;
      }>(s, "/v1/me/career/target-candidates");
      for (const i of body.items) {
        const atteso = await pool.query<{ richieste: number; coperte: number; non_rilevate: number; sotto: string[] }>(
          `SELECT count(*)::int AS richieste,
                  count(*) FILTER (WHERE lu.skill_proficiency_level_rank >= lr.skill_proficiency_level_rank)::int AS coperte,
                  count(*) FILTER (WHERE us.user_skill_id IS NULL OR lu.skill_proficiency_level_rank IS NULL)::int AS non_rilevate,
                  COALESCE(array_agg(sk.skill_name) FILTER (WHERE lu.skill_proficiency_level_rank < lr.skill_proficiency_level_rank), '{}') AS sotto
             FROM sys.sys_position_skill_requirements psr
             JOIN sys.sys_skills sk ON sk.skill_id = psr.skill_id
             LEFT JOIN sys.sys_user_skills us ON us.user_skill_skill_id = psr.skill_id AND us.user_skill_user_id = $1
             LEFT JOIN sys.sys_skill_proficiency_levels lu ON lu.skill_proficiency_level_code = us.user_skill_proficiency
             LEFT JOIN sys.sys_skill_proficiency_levels lr ON lr.skill_proficiency_level_code = psr.required_proficiency
            WHERE psr.position_id = $2`, [s.userId, i.positionId]);
        const a = atteso.rows[0]!;
        expect(i.skillsRequired).toBe(a.richieste);
        expect(i.skillsCovered).toBe(a.coperte);
        expect(i.skillsNotAssessed).toBe(a.non_rilevate);
        if (i.firstStepSkill !== null) expect(a.sotto).toContain(i.firstStepSkill);
        else expect(a.sotto).toEqual([]);
      }
    }
  });

  // Giro 3, G3-12: il contesto della persona. Ogni sezione dichiara quanto dato ha e di che età;
  // le valutazioni sono solo quelle comunicate; un requisito non rilevato non è un divario; il
  // «da quando» non si ferma al riordino del 4/8/2026 se il lavoro è lo stesso.
  it("GET /v1/me/contesto: quanto dato, di che età, e solo ciò che la persona può leggere", async () => {
    for (const s of [paolo, alessio]) {
      type Sez<T> = { dati: T; al: string | null; quanti: number };
      const body = await get<{
        dove: Sez<{ positionSince: string | null; positionId: string | null }>;
        valutazioni: Sez<Array<{ periodEnd: string | null }>>;
        competenze: Sez<{ required: number; covered: number; below: number; notAssessed: number }>;
        obiettivi: Sez<unknown>; dichiarato: Sez<unknown[]>; obblighi: Sez<unknown>; successione: Sez<unknown[]>;
      }>(s, "/v1/me/contesto");
      for (const sez of Object.values(body)) {
        if (sez.quanti === 0) expect(sez.al).toBeNull();
      }
      const comunicate = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM sys.sys_performance_reviews
          WHERE review_subject_user_id = $1 AND (review_shared_at IS NOT NULL OR review_acknowledged_at IS NOT NULL)`, [s.userId]);
      expect(body.valutazioni.quanti).toBe(comunicate.rows[0]!.n);
      expect(body.valutazioni.dati.length).toBe(Math.min(4, comunicate.rows[0]!.n));
      const c = body.competenze.dati;
      expect(c.covered + c.below + c.notAssessed).toBe(c.required);
      expect(body.competenze.quanti).toBe(c.required - c.notAssessed);
      const attivo = await pool.query<{ inizio: string }>(
        `SELECT to_char(min(user_position_assignment_start_date), 'YYYY-MM-DD') AS inizio
           FROM sys.sys_user_position_assignments
          WHERE user_position_assignment_user_id = $1 AND user_position_assignment_kind = 'PRIMARY'
            AND user_position_assignment_status = 'ACTIVE'`, [s.userId]);
      if (body.dove.quanti > 0 && attivo.rows[0]?.inizio) {
        expect(body.dove.dati.positionSince! <= attivo.rows[0].inizio).toBe(true);
      }
      // La posizione si apre (Enzo, 19/12/2026): l'identificativo è quello di un incarico primario attivo.
      if (body.dove.quanti > 0) {
        const primari = await pool.query<{ pid: string }>(
          `SELECT user_position_assignment_position_id AS pid FROM sys.sys_user_position_assignments
            WHERE user_position_assignment_user_id = $1 AND user_position_assignment_kind = 'PRIMARY'
              AND user_position_assignment_status = 'ACTIVE'`, [s.userId]);
        expect(primari.rows.map((x) => x.pid)).toContain(body.dove.dati.positionId);
      }
    }
  });

  // Giro 3, G3-11 (ADR-0069 D6): chi sta in una funzione di controllo non riceve come crescita
  // una posizione fuori dalle funzioni di controllo. La prova discrimina: le proposte di prima ci
  // sono, spariscono quando la sua posizione diventa di controllo, e torna solo quella che
  // diventa di controllo anche lei.
  it("G3-11 — una funzione di controllo riceve solo crescite dentro le funzioni di controllo", async () => {
    type Corpo = { items: Array<{ positionId: string }> };
    const prima = await get<Corpo>(paolo, "/v1/me/career/target-candidates");
    expect(prima.items.length, "senza proposte la prova non discrimina").toBeGreaterThan(0);
    const mia = await pool.query<{ pid: string }>(MIA_POSIZIONE, [paolo.userId]);
    const pid = mia.rows[0]!.pid;
    const marca = (id: string, cf: string) => pool.query(
      `UPDATE sys.sys_positions
          SET position_metadata = coalesce(position_metadata, '{}'::jsonb)
              || jsonb_build_object('giro2_regolamentare',
                   coalesce(position_metadata -> 'giro2_regolamentare', '{}'::jsonb)
                   || jsonb_build_object('funzione_controllo', $2::text))
        WHERE position_id = $1`, [id, cf]);
    const controllo = async (ids: string[]) => (await pool.query<{ id: string }>(
      `SELECT p.position_id AS id FROM sys.sys_positions p
         LEFT JOIN sys.sys_organization_units u ON u.organization_unit_id = p.position_organization_unit_id
        WHERE p.position_id = ANY($1::uuid[])
          AND COALESCE(NULLIF(p.position_metadata -> 'giro2_regolamentare' ->> 'funzione_controllo', ''),
                       u.organization_unit_control_function) IS NOT NULL`, [ids])).rows.map((r) => r.id);

    await marca(pid, "COMPLIANCE");
    const dopo = await get<Corpo>(paolo, "/v1/me/career/target-candidates");
    const ids = dopo.items.map((i) => i.positionId);
    expect((await controllo(ids)).length, "una proposta fuori dalle funzioni di controllo").toBe(ids.length);
    const fuori = prima.items.map((i) => i.positionId).filter((id) => !ids.includes(id));
    expect(fuori.length, "il vincolo non ha tolto niente: la prova non discrimina").toBeGreaterThan(0);

    const torna = fuori[0]!;
    await marca(torna, "COMPLIANCE");
    const ancora = await get<Corpo>(paolo, "/v1/me/career/target-candidates");
    expect(ancora.items.map((i) => i.positionId)).toContain(torna);
  });

  it("GET /v1/me/career-paths: i passi mostrati sono solo crescite, gli stessi dell'obiettivo (PC-12)", async () => {
    for (const s of [paolo, alessio]) {
      const percorsi = await get<{ paths: Array<{ steps: Array<{ targetPositionTitle: string | null }> }> }>(
        s, "/v1/me/career-paths");
      const obiettivi = await get<{ items: Array<{ positionTitle: string }> }>(s, "/v1/me/career/target-candidates");
      const titoli = new Set(obiettivi.items.map((i) => i.positionTitle));
      for (const p of percorsi.paths) {
        expect(p.steps.length).toBeGreaterThan(0);
        for (const st of p.steps) expect(titoli.has(st.targetPositionTitle ?? "")).toBe(true);
      }
    }
  });
});
