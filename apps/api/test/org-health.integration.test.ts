/**
 * apps/api/test/org-health.integration.test.ts
 *
 * #57 F/F3 — organizational health index: GET /v1/org-health.
 *
 * A health index is acted on: a unit marked CRITICAL gets a manager's attention, one marked
 * STRONG gets left alone. So the suite pins the properties that make it worth acting on:
 *   1. the composite EQUALS the declared weighted mean of the dimensions that have data;
 *   2. a missing dimension leaves the denominator — it is never scored as zero;
 *   3. the index DISCRIMINATES: units must not all land on the same value or the same band.
 * (3) is the lesson of #56, where absolute cuts on uncalibrated scales collapsed a
 * four-axis model onto one. Here it is asserted from the first commit, not after the fact.
 *
 * Expectations are derived from the live database in this file; nothing is hardcoded.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import {
  ORG_HEALTH_WEIGHTS as W,
  ORG_HEALTH_BANDS as B,
  ORG_HEALTH_MIN_COVERAGE,
  ORG_HEALTH_DIMENSIONS,
} from "@heuresys/shared";

const PWD = TEST_PERSONA_PASSWORD;
/** Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026): dimensioni spente per tutti. */
const DIMENSIONI_SPENTE: ReadonlySet<string> = new Set(["retention"]);

interface S { cookies: Map<string, string> }
const ch = (c: Map<string, string>) => [...c.entries()].map(([n, v]) => `${n}=${v}`).join("; ");
async function login(t: TestApp, email: string): Promise<S> {
  const r = await loginRaw(t.app, email, PWD);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  return { cookies };
}

type Status = "STRONG" | "HEALTHY" | "WATCH" | "CRITICAL" | "INSUFFICIENT_DATA";
interface Dim { dimension: string; score: number | null; sampleSize: number; effectiveWeight: number }
type Standing = "LEADING" | "MIDDLE" | "LAGGING" | "UNRANKED";
interface Unit {
  orgUnitId: string; orgUnitName: string; headcount: number;
  index: number | null; status: Status; standing: Standing; percentile: number | null;
  coverage: number; dimensions: Dim[];
}
interface Scorecard {
  units: Unit[]; total: number; organizationIndex: number | null;
  summary: Record<Status, number>;
  weights: Record<string, number>;
  bands: { strong: number; healthy: number; watch: number };
  minCoverage: number;
  distribution: { min: number | null; median: number | null; max: number | null; spread: number | null };
  generatedAt: string;
}

let suite: TestApp;
let tenantAdmin: S; // HRMS_MANAGER di RTL — org_director:read (000560 lo toglie a TENANT_ADMIN)
let plainUser: S; // tommaso.fiore — no org_director:read

const health = (s: S) =>
  suite.app.inject({ method: "GET", url: "/v1/org-health", headers: { cookie: ch(s.cookies) } });

describe("#57 F3 — organizational health index", () => {
  beforeAll(async () => {
    suite = await buildTestApp();
    tenantAdmin = await login(suite, "responsabile-hr@collaudo.invalid") /* HRMS_MANAGER: 000560 toglie i contenuti HR a TENANT_ADMIN */;
    plainUser = await login(suite, "tommaso.fiore@rtl-bank.org");
  }, 60_000);

  afterAll(async () => {
    await suite.app.close();
    await closePool();
  });

  it("RBAC: a plain USER without org_director:read is denied", async () => {
    expect((await health(plainUser)).statusCode).toBe(403);
  });

  it("scores every org-unit that has people, echoing the declared model", async () => {
    const r = await health(tenantAdmin);
    expect(r.statusCode).toBe(200);
    const b = r.json() as Scorecard;
    expect(b.total).toBe(b.units.length);
    expect(b.weights).toEqual({ ...W });
    expect(b.bands).toEqual({ ...B });
    expect(b.minCoverage).toBe(ORG_HEALTH_MIN_COVERAGE);

    // One row per ACTIVE org-unit, people or not (15/11/2026): the scorecard has the same
    // structure as the org chart. Before, the Direzione Generale (0 people) was missing.
    const { rows } = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n
         FROM sys.sys_organization_units o
         JOIN sys.sys_tenancies t ON t.tenant_id = o.organization_unit_tenant_id AND t.tenant_name = 'RTL Bank'
        WHERE o.organization_unit_is_active`,
    );
    expect(b.total).toBe(Number(rows[0]?.n));
    // A unit without people stays in the list, with headcount 0 and no band.
    for (const u of b.units) if (u.headcount === 0) expect(u.status).toBe("INSUFFICIENT_DATA");
    // The headcounts add up to the people with a PRIMARY-ACTIVE position in an active unit.
    const persone = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
         JOIN sys.sys_organization_units o ON o.organization_unit_id = p.position_organization_unit_id AND o.organization_unit_is_active
         JOIN sys.sys_tenancies t ON t.tenant_id = p.position_tenant_id AND t.tenant_name = 'RTL Bank'
        WHERE a.user_position_assignment_kind = 'PRIMARY'
          AND a.user_position_assignment_status = 'ACTIVE'`,
    );
    expect(b.units.reduce((s, u) => s + u.headcount, 0)).toBe(Number(persone.rows[0]?.n));
  });

  it("the index EQUALS the declared weighted mean of the dimensions that have data", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    for (const u of b.units) {
      const present = u.dimensions.filter((d) => d.score !== null);
      if (present.length === 0) {
        expect(u.index).toBeNull();
        continue;
      }
      const availableWeight = present.reduce((acc, d) => acc + W[d.dimension as keyof typeof W], 0);
      const weighted = present.reduce(
        (acc, d) => acc + W[d.dimension as keyof typeof W] * (d.score as number), 0,
      );
      expect(u.index).toBeCloseTo(100 * (weighted / availableWeight), 1);
      // the effective weights of the present dimensions must renormalize to 1
      expect(present.reduce((acc, d) => acc + d.effectiveWeight, 0)).toBeCloseTo(1, 3);
    }
  });

  it("a missing dimension leaves the denominator — it is never counted as zero", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    for (const u of b.units) {
      for (const d of u.dimensions) {
        if (d.score === null) {
          expect(d.sampleSize).toBe(0);
          expect(d.effectiveWeight).toBe(0); // carries no weight at all, rather than weight×0
        } else {
          expect(d.sampleSize).toBeGreaterThan(0);
          expect(d.effectiveWeight).toBeGreaterThan(0);
        }
      }
      // coverage is exactly the share of declared weight that had data.
      // Giro 1 (8/12/2026): `retention` era il rischio di uscita calcolato, spento per tutti; una
      // dimensione spenta non è un dato mancante ed esce anche dalla base della copertura.
      const totalW = Object.entries(W).reduce((a, [d, c]) => a + (DIMENSIONI_SPENTE.has(d) ? 0 : c), 0);
      const availW = u.dimensions
        .filter((d) => d.score !== null)
        .reduce((acc, d) => acc + W[d.dimension as keyof typeof W], 0);
      expect(u.coverage).toBeCloseTo(availW / totalW, 3);
    }
  });

  it("giro 1: la dimensione retention è spenta, senza punteggio né peso su ogni unità", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    expect(b.units.length).toBeGreaterThan(0);
    for (const u of b.units) {
      const r = u.dimensions.find((d) => d.dimension === "retention");
      expect(r, `${u.orgUnitName}: la dimensione resta nel contratto`).toBeDefined();
      expect(r!.score).toBeNull();
      expect(r!.sampleSize).toBe(0);
      expect(r!.effectiveWeight).toBe(0);
    }
    // Un'unità con tutte le dimensioni accese misurate ha copertura piena, non ridotta dal peso
    // della dimensione spenta.
    const piene = b.units.filter((u) => u.dimensions.every((d) => DIMENSIONI_SPENTE.has(d.dimension) || d.score !== null));
    for (const u of piene) expect(u.coverage).toBeCloseTo(1, 3);
  });

  it("a unit whose model coverage is too thin gets no band, only the raw number", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    for (const u of b.units) {
      if (u.coverage < ORG_HEALTH_MIN_COVERAGE) expect(u.status).toBe("INSUFFICIENT_DATA");
      else if (u.index !== null) expect(u.status).not.toBe("INSUFFICIENT_DATA");
    }
  });

  it("the band matches the declared cuts", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    for (const u of b.units) {
      if (u.status === "INSUFFICIENT_DATA" || u.index === null) continue;
      const expected =
        u.index >= B.strong ? "STRONG"
        : u.index >= B.healthy ? "HEALTHY"
        : u.index >= B.watch ? "WATCH"
        : "CRITICAL";
      expect(u.status).toBe(expected);
    }
  });

  it("DISCRIMINATES: the index and its dimensions actually vary across units", async () => {
    // The #56 failure mode, asserted up-front: a model that gives every unit the same
    // answer is not measuring the organization, it is measuring its own constants.
    const b = (await health(tenantAdmin)).json() as Scorecard;
    const scored = b.units.filter((u) => u.index !== null).map((u) => u.index as number);
    expect(scored.length).toBeGreaterThan(1);
    expect(new Set(scored).size, "every unit got an identical index").toBeGreaterThan(1);
    expect(Math.max(...scored) - Math.min(...scored), "the index has no spread at all")
      .toBeGreaterThan(0);

    for (const dim of ORG_HEALTH_DIMENSIONS) {
      const vals = b.units
        .map((u) => u.dimensions.find((d) => d.dimension === dim)?.score)
        .filter((v): v is number => v !== null && v !== undefined);
      if (vals.length <= 1) continue; // dimension present for at most one unit — nothing to vary
      expect(new Set(vals).size, `dimension "${dim}" is constant across every unit`).toBeGreaterThan(1);
    }
  });

  it("the relative standing ranks the units — and does NOT collapse into one bucket", async () => {
    // Why this exists: the absolute band is not actionable on its own. Measured live, the
    // index spans a narrow range and every unit lands STRONG/HEALTHY, so "no problem
    // anywhere" would be the whole message. The standing must therefore separate units even
    // when the band does not.
    const b = (await health(tenantAdmin)).json() as Scorecard;
    const ranked = b.units.filter((u) => u.standing !== "UNRANKED");
    expect(ranked.length).toBeGreaterThan(2);

    // Il percentile pubblicato è ARROTONDATO a quattro decimali (round4 nel servizio), mentre
    // la fascia si decide sul valore esatto. Su un confine esatto (un terzo, due terzi: capita
    // quando il numero delle unità meno uno è multiplo di tre, come nella copia di produzione
    // del 2026-11-26) 0,3333 pubblicato vale 1/3 esatto, cioè MIDDLE. Il confronto quindi
    // ammette lo scarto dell'arrotondamento, e solo quello.
    const SCARTO = 0.5e-4;
    const fasceAmmesse = (p: number): Standing[] => {
      const f = (x: number): Standing => (x >= 2 / 3 ? "LEADING" : x >= 1 / 3 ? "MIDDLE" : "LAGGING");
      return [...new Set([f(p - SCARTO), f(p), f(p + SCARTO)])];
    };
    for (const u of ranked) {
      expect(u.percentile).not.toBeNull();
      const p = u.percentile as number;
      expect(fasceAmmesse(p), `unità con percentile ${p}`).toContain(u.standing);
    }
    // an unranked unit carries no percentile, and vice versa
    for (const u of b.units.filter((x) => x.standing === "UNRANKED")) {
      expect(u.percentile).toBeNull();
    }
    // all three buckets must be usable: a ranking that puts everyone in one is not a ranking
    expect(new Set(ranked.map((u) => u.standing)).size).toBeGreaterThan(1);

    // percentile must respect the index order
    for (const a of ranked) {
      for (const c of ranked) {
        if ((a.index as number) > (c.index as number)) {
          expect(a.percentile as number).toBeGreaterThanOrEqual(c.percentile as number);
        }
      }
    }
  });

  it("publishes the observed spread, so a half-point gap is not over-read", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    const scored = b.units
      .filter((u) => u.standing !== "UNRANKED")
      .map((u) => u.index as number)
      .sort((x, y) => x - y);
    if (scored.length === 0) {
      expect(b.distribution.min).toBeNull();
      return;
    }
    expect(b.distribution.min).toBeCloseTo(scored[0] as number, 1);
    expect(b.distribution.max).toBeCloseTo(scored[scored.length - 1] as number, 1);
    expect(b.distribution.spread).toBeCloseTo(
      (scored[scored.length - 1] as number) - (scored[0] as number), 1,
    );
    expect(b.distribution.median).not.toBeNull();
    expect(b.distribution.median as number).toBeGreaterThanOrEqual(b.distribution.min as number);
    expect(b.distribution.median as number).toBeLessThanOrEqual(b.distribution.max as number);
  });

  it("the organization index is the headcount-weighted mean of the banded units", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    const banded = b.units.filter((u) => u.status !== "INSUFFICIENT_DATA" && u.index !== null);
    if (banded.length === 0) {
      expect(b.organizationIndex).toBeNull();
      return;
    }
    const mass = banded.reduce((acc, u) => acc + u.headcount, 0);
    const expected = banded.reduce((acc, u) => acc + u.headcount * (u.index as number), 0) / mass;
    expect(b.organizationIndex).toBeCloseTo(expected, 1);
  });

  it("summary counts match the units, and the weakest unit is listed first", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    const tally: Record<string, number> = {};
    for (const u of b.units) tally[u.status] = (tally[u.status] ?? 0) + 1;
    for (const [status, n] of Object.entries(b.summary)) expect(n).toBe(tally[status] ?? 0);

    const scored = b.units.filter((u) => u.index !== null).map((u) => u.index as number);
    expect(scored).toEqual([...scored].sort((a, c) => a - c));
  });

  /* ------------------------------------------------ #187: da quale clima si misura */

  it("l'engagement viene dalla rilevazione VIVA, non dalla famiglia ferma", async () => {
    const b = (await health(tenantAdmin)).json() as Scorecard;
    const campione = b.units.reduce(
      (acc, u) => acc + (u.dimensions.find((d) => d.dimension === "engagement")?.sampleSize ?? 0),
      0,
    );

    // Atteso derivato dalla fonte: le risposte numeriche dell'ULTIMA rilevazione con dati,
    // limitate a chi ha un incarico primario attivo — le stesse persone che l'indice pesa.
    const { rows: vivo } = await pool.query<{ n: string }>(
      `WITH ultima AS (
         SELECT DISTINCT ON (s.survey_tenant_id) s.survey_id
           FROM sys.sys_surveys s
          WHERE EXISTS (SELECT 1 FROM sys.sys_survey_responses r
                         WHERE r.survey_response_survey_id = s.survey_id
                           AND r.survey_response_rating_value IS NOT NULL)
          ORDER BY s.survey_tenant_id, s.survey_end_date DESC NULLS LAST, s.created_at DESC
       )
       SELECT count(*)::text AS n
         FROM sys.sys_survey_responses r
         JOIN ultima u ON u.survey_id = r.survey_response_survey_id
         JOIN sys.sys_survey_questions q ON q.survey_question_id = r.survey_response_question_id
        WHERE r.survey_response_rating_value IS NOT NULL
          AND q.survey_question_type IN ('rating','nps')
          AND EXISTS (
            SELECT 1 FROM sys.sys_user_position_assignments a
              JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
             WHERE a.user_position_assignment_user_id = r.survey_response_subject_user_id
               AND a.user_position_assignment_kind = 'PRIMARY'
               AND a.user_position_assignment_status = 'ACTIVE'
               AND p.position_organization_unit_id IS NOT NULL)`,
    );
    expect(campione).toBe(Number(vivo[0]?.n));
    expect(campione).toBeGreaterThan(0);

    // E NON dalla famiglia ferma: se qualcuno ri-puntasse indietro la sorgente, il campione
    // tornerebbe a coincidere con quel conteggio e questo test diventerebbe rosso.
    const { rows: fermo } = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n
         FROM sys.sys_engagement_survey_responses r
         CROSS JOIN LATERAL jsonb_array_elements(
           CASE WHEN jsonb_typeof(r.response_answers) = 'array' THEN r.response_answers
                ELSE '[]'::jsonb END) e(elem)
        WHERE r.response_is_complete
          AND (e.elem ? 'rating' OR e.elem ? 'nps'
               OR (e.elem ? 'value' AND e.elem->>'question_type' IN ('rating','nps')))`,
    );
    expect(campione).not.toBe(Number(fermo[0]?.n));
  });

  it("la scala delle risposte è 1..10 dove la domanda non ne dichiara un'altra, e nessun voto la supera", async () => {
    // Fino alla 000497 la scala non era dichiarata da nessuna parte e il codice normalizzava su
    // 1..10 perché è ciò che i dati mostravano. Dalla 000497 i sondaggi del modello vecchio
    // (scala 5) stanno qui con la scala scritta in `survey_question_options.scale`, e la lettura
    // la usa. Le due prove: senza scala dichiarata resta vero 1..10; con la scala, nessun voto la supera.
    const senza = await pool.query<{ titolo: string; massimo: string }>(
      `SELECT s.survey_title AS titolo, max(r.survey_response_rating_value)::text AS massimo
         FROM sys.sys_survey_responses r
         JOIN sys.sys_surveys s ON s.survey_id = r.survey_response_survey_id
         JOIN sys.sys_survey_questions q ON q.survey_question_id = r.survey_response_question_id
        WHERE q.survey_question_type = 'rating' AND r.survey_response_rating_value IS NOT NULL
          AND NOT COALESCE(q.survey_question_options ? 'scale', false)
        GROUP BY s.survey_title
       HAVING max(r.survey_response_rating_value) <= 5`,
    );
    expect(senza.rows.map((r) => `${r.titolo} (max ${r.massimo})`)).toEqual([]);
    const oltre = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n
         FROM sys.sys_survey_responses r
         JOIN sys.sys_survey_questions q ON q.survey_question_id = r.survey_response_question_id
        WHERE q.survey_question_options->>'scale' ~ '^[0-9]+$'
          AND r.survey_response_rating_value > (q.survey_question_options->>'scale')::int`,
    );
    expect(Number(oltre.rows[0]!.n)).toBe(0);
  });

  it("is deterministic: two calls give the same scores", async () => {
    const key = (s: Scorecard) => s.units.map((u) => `${u.orgUnitId}:${u.index}:${u.status}`);
    expect(key((await health(tenantAdmin)).json() as Scorecard))
      .toEqual(key((await health(tenantAdmin)).json() as Scorecard));
  });
});
