/**
 * apps/api/test/capo-unico.integration.test.ts — ADR-0069 D2, D3, D4 (Enzo, 2027-01-02).
 *
 * 1. Ogni persona ha un capo solo, il responsabile della sua unità, e ogni superficie dice lo stesso:
 *    la rubrica, il profilo, chi approva una nota spese. Prende il posto delle prove di G1-13 (chi
 *    approva può vedere la persona) e D2-01, che partivano dal titolare della posizione superiore.
 * 2. I capi di ufficio (TEAM_LEADER) e di filiale (BRANCH_MANAGER) leggono obiettivi e valutazioni
 *    delle persone sotto di loro, e di nessun altro; carriera e successione restano chiuse.
 * 3. I nomi dei successori li leggono il capo del posto e l'HR: non chi lo occupa.
 *
 * L'oracolo del capo è scritto qui in TypeScript, risalendo le unità lette tali e quali: non usa la
 * risalita SQL che prova. Gli attori si scelgono dal dato; se la caratteristica non c'è, la prova cade.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { attoriDiScena } from "./helpers/attori-di-scena.js";
import { isRealPerson } from "../scripts/derive-access.mjs";
import { capiDellePersone } from "../src/lib/scope/org.js";
import type { MeRequestSubmitted } from "@heuresys/shared";

interface Unita { id: string; padre: string | null; capo: string | null; attiva: boolean }
interface Persona { id: string; email: string; nome: string; attiva: boolean; unita: string | null }

const SUITE = `IT_CAPO_${randomUUID().slice(0, 8).toUpperCase()}`;
let t: TestApp;
let unita: Map<string, Unita>;
let persone: Map<string, Persona>;

/** Le unità dalla propria alla radice. */
function salita(p: Persona): Unita[] {
  const viste = new Map<string, Unita>();
  for (let u = p.unita ? unita.get(p.unita) : undefined; u && !viste.has(u.id); u = u.padre ? unita.get(u.padre) : undefined) viste.set(u.id, u);
  return [...viste.values()];
}
/** L'oracolo: il primo responsabile attivo che non sia la persona stessa. */
const capoAtteso = (p: Persona): string | null =>
  salita(p).find((u) => u.attiva && u.capo && u.capo !== p.id && persone.get(u.capo)?.attiva)?.capo ?? null;
/** Le persone sotto un capo: chi lo incontra risalendo, a qualunque altezza. */
const sotto = (capo: string): Set<string> =>
  new Set([...persone.values()].filter((p) => p.id !== capo && salita(p).some((u) => u.attiva && u.capo === capo)).map((p) => p.id));

async function entra(email: string): Promise<{ cookie: string; csrf: string }> {
  const r = await loginRaw(t.app, email, TEST_PERSONA_PASSWORD);
  return { cookie: r.cookies.map((c) => `${c.name}=${c.value}`).join("; "), csrf: (r.json() as { csrfToken: string }).csrfToken };
}
const get = (url: string, cookie: string) => t.app.inject({ method: "GET", url, headers: { cookie } });

/** Un capo il cui solo ruolo oltre a USER è `ruolo`, con almeno due persone sotto, che possa entrare. */
async function capoCon(ruolo: "TEAM_LEADER" | "BRANCH_MANAGER"): Promise<Persona> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT u.user_id AS id FROM sys.sys_users u
      WHERE u.user_status = 'ACTIVE'
        AND EXISTS (SELECT 1 FROM sys.sys_auth_mfa_factors f WHERE f.auth_mfa_factor_user_id = u.user_id)
        AND (SELECT array_agg(DISTINCT r.auth_role_code::text) FROM sys.sys_user_auth_roles ur
               JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
              WHERE ur.user_auth_role_user_id = u.user_id AND ur.user_auth_role_revoked_at IS NULL
                AND r.auth_role_code NOT IN ('USER', 'TEAM_MEMBER')) = ARRAY[$1::text]
      ORDER BY u.user_email`, [ruolo]);
  const p = rows.map((r) => persone.get(r.id)).find((x) => x && !isRealPerson(x.email) && sotto(x.id).size >= 2);
  if (!p) throw new Error(`nessun ${ruolo} con almeno due persone sotto: verifica cieca`);
  return p;
}

beforeAll(async () => {
  t = await buildTestApp();
  const u = await pool.query<Unita>(
    `SELECT organization_unit_id AS id, organization_unit_parent_id AS padre,
            organization_unit_manager_user_id AS capo, organization_unit_is_active AS attiva
       FROM sys.sys_organization_units`);
  unita = new Map(u.rows.map((x) => [x.id, x]));
  const p = await pool.query<Persona>(
    `SELECT DISTINCT ON (x.user_id) x.user_id AS id, x.user_email AS email,
            x.user_last_name || ', ' || x.user_first_name AS nome, x.user_status = 'ACTIVE' AS attiva,
            po.position_organization_unit_id AS unita
       FROM sys.sys_users x
       LEFT JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = x.user_id
            AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
       LEFT JOIN sys.sys_positions po ON po.position_id = a.user_position_assignment_position_id
      ORDER BY x.user_id, a.user_position_assignment_start_date DESC NULLS LAST, a.user_position_assignment_id`);
  persone = new Map(p.rows.map((x) => [x.id, x]));
}, 60_000);

// Le righe scritte dalle prove spariscono da sole: ogni file gira in una transazione annullata (tests.md).
afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("ADR-0069 D2 — un capo solo, il responsabile dell'unità", () => {
  it("per tutte le persone il capo è quello dell'oracolo", async () => {
    const capi = await capiDellePersone(pool, [...persone.keys()]);
    expect([...persone.values()].filter((p) => (capi.get(p.id) ?? null) !== capoAtteso(p)).map((p) => p.email)).toEqual([]);
    expect(capi.size).toBeGreaterThan(0);
  });

  it("chi guida la propria unità ha per capo il responsabile di un'unità sopra, mai se stesso", async () => {
    const guide = [...persone.values()].filter((p) => p.unita && unita.get(p.unita)?.capo === p.id && capoAtteso(p));
    expect(guide.length, "nessun responsabile con un'unità sopra: verifica cieca").toBeGreaterThan(0);
    const capi = await capiDellePersone(pool, guide.map((g) => g.id));
    for (const g of guide) {
      expect(capi.get(g.id), g.email).toBeDefined();
      expect(capi.get(g.id), g.email).not.toBe(g.id);
    }
  });

  it("dove la posizione riporta a un altro, rubrica, profilo e approvatore dicono il responsabile dell'unità", async () => {
    const { rows } = await pool.query<{ id: string; riporto: string }>(
      `SELECT a.user_position_assignment_user_id AS id, s.user_position_assignment_user_id AS riporto
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
         JOIN sys.sys_user_position_assignments s ON s.user_position_assignment_position_id = p.position_reports_to_position_id
              AND s.user_position_assignment_status = 'ACTIVE'
        WHERE a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
          AND EXISTS (SELECT 1 FROM sys.sys_auth_mfa_factors f WHERE f.auth_mfa_factor_user_id = a.user_position_assignment_user_id)
        ORDER BY 1`);
    const p = rows.map((r) => ({ p: persone.get(r.id)!, riporto: r.riporto }))
      .find((x) => x.p.attiva && !isRealPerson(x.p.email) && capoAtteso(x.p) && capoAtteso(x.p) !== x.riporto)?.p;
    if (!p) throw new Error("nessuna persona con posizione superiore diversa dal capo dell'unità: verifica cieca");
    const capo = capoAtteso(p)!;
    const { cookie, csrf } = await entra(p.email);

    const rubrica = (await get("/v1/me/rubrica", cookie)).json() as { persone: { id: string; capoId: string | null }[] };
    expect(rubrica.persone.find((x) => x.id === p.id)?.capoId).toBe(capo);

    const profilo = (await get("/v1/me/profile/full", cookie)).json() as { organization: { managerName: string | null } };
    expect(profilo.organization.managerName).toBe(persone.get(capo)!.nome);

    const r = await t.app.inject({
      method: "POST", url: "/v1/me/requests", headers: { cookie, "x-csrf-token": csrf },
      payload: { kind: "NOTA_SPESE", expenseDate: "2026-11-30", category: "TRASFERTA", amountEur: 12.5, description: "Treno, prova ADR-0069" },
    });
    expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    const passi = await pool.query<{ u: string }>(
      "SELECT approval_step_approver_user_id AS u FROM sys.sys_approval_steps WHERE approval_step_request_id = $1",
      [(r.json() as MeRequestSubmitted).approvalRequestId]);
    expect(passi.rows.map((x) => x.u)).toEqual([capo]);
  });
});

describe("ADR-0069 D3 — i capi di ufficio e di filiale leggono obiettivi e valutazioni delle proprie persone", () => {
  for (const ruolo of ["TEAM_LEADER", "BRANCH_MANAGER"] as const) {
    it(`${ruolo}: le persone sotto di sé, e di nessun altro`, async () => {
      const capo = await capoCon(ruolo);
      const sue = sotto(capo.id);
      const sua = [...sue][0]!;
      const estraneo = [...persone.values()].find((p) => p.unita && p.attiva && p.id !== capo.id && !sue.has(p.id))!;
      const { cookie, csrf } = await entra(capo.email);

      for (const [url, tabella, colonna] of [
        ["/v1/performance-reviews", "sys_performance_reviews", "review_subject_user_id"],
        ["/v1/goals", "sys_goals", "goal_subject_user_id"],
      ] as const) {
        const conta = async (ids: string[]) => Number((await pool.query<{ n: string }>(
          `SELECT count(*)::text AS n FROM sys.${tabella} WHERE ${colonna} = ANY($1::uuid[])`, [ids])).rows[0]!.n);
        expect(await conta([...sue]), `${url}: niente da leggere sotto ${capo.email}, verifica cieca`).toBeGreaterThan(0);

        const r = await get(`${url}?limit=100`, cookie);
        expect(r.statusCode, url).toBe(200);
        const soggetti = (r.json() as { items: { subjectUserId: string | null }[] }).items.map((x) => x.subjectUserId);
        expect(soggetti.filter((s) => s !== null && s !== capo.id && !sue.has(s)), url).toEqual([]);

        const totale = async (id: string) => ((await get(`${url}?subjectUserId=${id}`, cookie)).json() as { total: number }).total;
        expect(await totale(sua), url).toBe(await conta([sua]));
        expect(await totale(estraneo.id), url).toBe(0);
      }

      // ciò che la decisione non nomina resta chiuso, e non c'è nessuna scrittura in più
      for (const url of ["/v1/successor-candidates", "/v1/talent-review/nine-box", "/v1/learning-gaps", `/v1/evidence/subject/${sua}`]) {
        expect((await get(url, cookie)).statusCode, url).toBe(403);
      }
      const crea = await t.app.inject({ method: "POST", url: "/v1/goals", headers: { cookie, "x-csrf-token": csrf }, payload: { title: "x", goalType: "INDIVIDUAL" } });
      expect([400, 403]).toContain(crea.statusCode);
      expect((crea.json() as { error: { code: string } }).error.code).toBe("FORBIDDEN");

      // le note di sintesi di una calibrazione parlano anche di persone di altre catene
      const cal = await get("/v1/calibration-sessions?limit=50", cookie);
      expect(cal.statusCode).toBe(200);
      expect((cal.json() as { items: Record<string, unknown>[] }).items.filter((s) => Object.hasOwn(s, "summaryNotes"))).toEqual([]);
    });
  }

  it("un capo legge le discussioni di calibrazione sulle sue persone, mai quella su se stesso", async () => {
    const capo = await capoCon("TEAM_LEADER");
    const sua = [...sotto(capo.id)][0]!;
    const sessione = (await pool.query<{ id: string }>(
      `SELECT s.calibration_session_id AS id FROM sys.sys_calibration_sessions s
         JOIN sys.sys_users u ON u.user_tenant_id = s.calibration_session_tenant_id WHERE u.user_id = $1 ORDER BY 1 LIMIT 1`, [capo.id])).rows[0]!.id;
    for (const chi of [capo.id, sua]) {
      await pool.query(
        `INSERT INTO sys.sys_calibration_discussions (calibration_discussion_session_id, calibration_discussion_tenant_id,
                calibration_discussion_subject_user_id, calibration_discussion_notes)
         SELECT $1, user_tenant_id, user_id, 'prova ADR-0069' FROM sys.sys_users WHERE user_id = $2
         ON CONFLICT DO NOTHING`, [sessione, chi]);
    }
    const { cookie } = await entra(capo.email);
    const d = (await get(`/v1/calibration-sessions/${sessione}/discussions`, cookie)).json() as { items: { subjectUserId: string }[] };
    expect(d.items.map((x) => x.subjectUserId)).toContain(sua);
    expect(d.items.map((x) => x.subjectUserId)).not.toContain(capo.id);
  });
});

describe("ADR-0069 D4 — i nomi dei successori al capo del posto e all'HR, non a chi lo occupa", () => {
  it("il titolare non legge chi è candidato al suo posto; il capo del posto e l'HR sì", async () => {
    const { capo, sottoposto, hr } = await attoriDiScena();
    /** Un piano sul posto di `titolare`, con il sottoposto come candidato e una prontezza rilevata. */
    const candidatura = async (titolare: string): Promise<{ candidato: string; prontezza: string }> => {
      const meta = JSON.stringify({ suite: SUITE });
      const piano = (await pool.query<{ id: string }>(
        `INSERT INTO sys.sys_succession_pools (succession_pool_tenant_id, succession_pool_position_id, succession_pool_code,
                succession_pool_name, succession_pool_status, succession_pool_metadata, created_by)
         SELECT u.user_tenant_id, a.user_position_assignment_position_id, $2, $2, 'ACTIVE', $3::jsonb, u.user_id
           FROM sys.sys_users u JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = u.user_id
                AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
          WHERE u.user_id = $1 LIMIT 1 RETURNING succession_pool_id AS id`,
        [titolare, `${SUITE}_${randomUUID().slice(0, 6)}`, meta])).rows[0]!.id;
      const candidato = (await pool.query<{ id: string }>(
        `INSERT INTO sys.sys_successor_candidates (successor_candidate_pool_id, successor_candidate_tenant_id, successor_candidate_user_id,
                successor_candidate_status, successor_candidate_readiness_level, successor_candidate_metadata)
         SELECT $1, u.user_tenant_id, u.user_id, 'CANDIDATE', 'READY_NOW', $3::jsonb FROM sys.sys_users u WHERE u.user_id = $2
         RETURNING successor_candidate_id AS id`, [piano, sottoposto.userId, meta])).rows[0]!.id;
      const prontezza = (await pool.query<{ id: string }>(
        `INSERT INTO sys.sys_successor_readiness (successor_readiness_candidate_id, successor_readiness_tenant_id,
                successor_readiness_score, successor_readiness_horizon, successor_readiness_payload)
         SELECT $1, u.user_tenant_id, 80, 'READY_NOW', '{}'::jsonb FROM sys.sys_users u WHERE u.user_id = $2
         RETURNING successor_readiness_id AS id`, [candidato, sottoposto.userId])).rows[0]!.id;
      return { candidato, prontezza };
    };
    const alPostoDelCapo = await candidatura(capo.userId);
    const alPostoDelSottoposto = await candidatura(sottoposto.userId);

    const legge = async (cookie: string, x: { candidato: string; prontezza: string }) => {
      const c = (await get(`/v1/successor-candidates?userId=${sottoposto.userId}&limit=100`, cookie)).json() as { items: { successorCandidateId: string }[] };
      const p = (await get(`/v1/successor-readiness?candidateId=${x.candidato}`, cookie)).json() as { total: number };
      return {
        elenco: c.items.some((i) => i.successorCandidateId === x.candidato),
        uno: (await get(`/v1/successor-candidates/${x.candidato}`, cookie)).statusCode,
        prontezze: p.total,
        prontezza: (await get(`/v1/successor-readiness/${x.prontezza}`, cookie)).statusCode,
      };
    };
    const si = { elenco: true, uno: 200, prontezze: 1, prontezza: 200 };
    const no = { elenco: false, uno: 404, prontezze: 0, prontezza: 404 };
    const cookieCapo = (await entra(capo.email)).cookie;
    expect(await legge(cookieCapo, alPostoDelCapo), "il titolare").toEqual(no);
    expect(await legge(cookieCapo, alPostoDelSottoposto), "il capo del posto").toEqual(si);
    expect(await legge((await entra(hr.email)).cookie, alPostoDelCapo), "l'HR").toEqual(si);
  });
});
