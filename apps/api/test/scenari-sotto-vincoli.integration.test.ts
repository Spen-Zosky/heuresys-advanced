import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { ScenarioDetailSchema } from "@heuresys/shared";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { userWithRole } from "./helpers/actors.js";
import { loginRaw } from "./helpers/login.js";
import { pool, closePool } from "../src/db/client.js";
import { EQUITA_METODO } from "../src/lib/equita/index.js";
import { CALCOLATORE_SOTTO_VINCOLI } from "../src/modules/scenari/calcolatori/sotto-vincoli.js";

/**
 * F3b-4 del piano Heuresys AI-driven (ADR-0063 D5): lo scenario sotto vincoli (S-T5) su RTL.
 *
 * Sceglie una posizione di RTL con una tavola di successione attiva e un candidato pronto, e chiede di
 * coprirla. Verifica che:
 *   1. la versione è CALCOLATA con le opzioni A, B, C, risultati del calcolatore con le fonti;
 *   2. il titolare della posizione esce (leva PERSONA_ESCE) e l'ottimo senza vincoli la copre;
 *   3. i vincoli non danno mai più valore dell'ottimo senza vincoli (costo_dei_vincoli ≥ 0);
 *   4. le tabelle vere non cambiano e nessuna opzione è raccomandata;
 *   5. una posizione che non è del tenant è rifiutata.
 * Il file gira in una transazione annullata alla fine (tx-isolation): nessun residuo.
 */
interface S { cookies: Map<string, string>; csrfToken: string }
const hdr = (s: S): Record<string, string> => ({
  cookie: [...s.cookies.entries()].map(([n, v]) => `${n}=${v}`).join("; "),
  "x-csrf-token": s.csrfToken,
  "content-type": "application/json",
});

let t: TestApp;
let hr: S;
let tenantId = "";
let posizione = "";

async function impronteVere(): Promise<string> {
  const r = await pool.query<{ x: string }>(
    `SELECT concat_ws('|',
       (SELECT md5(string_agg(t::text, '|' ORDER BY position_id)) FROM sys.sys_positions t WHERE position_tenant_id = $1),
       (SELECT md5(string_agg(t::text, '|' ORDER BY user_position_assignment_id)) FROM sys.sys_user_position_assignments t WHERE user_position_assignment_tenant_id = $1),
       (SELECT md5(string_agg(t::text, '|' ORDER BY successor_candidate_id)) FROM sys.sys_successor_candidates t WHERE successor_candidate_tenant_id = $1)) AS x`,
    [tenantId],
  );
  return r.rows[0]!.x;
}

beforeAll(async () => {
  t = await buildTestApp();
  const rtl = await pool.query<{ tenant_id: string }>(`SELECT tenant_id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK'`);
  tenantId = rtl.rows[0]!.tenant_id;
  const r = await loginRaw(t.app, (await userWithRole("HRMS_MANAGER", { tenantId })).email);
  const cookies = new Map<string, string>();
  for (const c of r.cookies) cookies.set(c.name, c.value);
  hr = { cookies, csrfToken: (r.json() as { csrfToken: string }).csrfToken };
  // una posizione critica o alta con un candidato pronto subito che non la tiene già
  const p = await pool.query<{ id: string }>(
    `SELECT p.position_id AS id
       FROM sys.sys_positions p
       JOIN sys.sys_succession_pools sp ON sp.succession_pool_position_id = p.position_id AND sp.succession_pool_status = 'ACTIVE'
       JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
        AND sc.successor_candidate_status IN ('CANDIDATE', 'CONFIRMED') AND sc.successor_candidate_readiness_level = 'READY_NOW'
      WHERE p.position_tenant_id = $1 AND p.position_is_active AND p.position_criticality IN ('CRITICAL', 'HIGH')
      ORDER BY p.position_code LIMIT 1`,
    [tenantId],
  );
  if (!p.rows[0]) throw new Error("in RTL non c'è una posizione critica con un candidato pronto: il caso da provare non c'è");
  posizione = p.rows[0].id;
}, 120_000);

afterAll(async () => {
  await t.app.close();
  await closePool();
});

describe("F3b-4 — lo scenario sotto vincoli", () => {
  it("copre la posizione indicata, con e senza vincoli, senza scrivere sui dati veri", async () => {
    const prima = await impronteVere();
    const crea = await t.app.inject({
      method: "POST", url: "/v1/scenari/sotto-vincoli", headers: hdr(hr),
      payload: { positionIds: [posizione], constraints: { maxReadinessMonths: 0, protectCritical: true } },
    });
    expect(crea.statusCode, crea.body).toBe(201);
    const d = ScenarioDetailSchema.parse(crea.json());
    expect(d.scenario.family).toBe("SOTTO_VINCOLI");
    expect(d.scenario.catalogCode).toBe("S-T5");
    const v = d.version!;
    expect(v.status).toBe("CALCOLATA");
    expect(v.options.map((o) => o.code)).toEqual(["A", "B", "C"]);
    const ris = (code: string, metric: string) => v.options.find((o) => o.code === code)!.results.find((r) => r.metricCode === metric)?.value;
    expect(ris("A", "posizioni_da_coprire")).toBe(1);
    expect(ris("A", "posizioni_coperte")).toBe(0);
    expect(ris("B", "posizioni_coperte")).toBe(1);
    expect(ris("C", "costo_dei_vincoli")).toBeGreaterThanOrEqual(0);
    expect(ris("B", "valore_coperto")! >= ris("C", "valore_coperto")!).toBe(true);
    for (const o of v.options) {
      expect(o.recommended).toBe(false);
      if (o.touchesPeople) {
        // F6b: il controllo vero, non più quello provvisorio
        expect(o.equityChecks.length).toBeGreaterThan(0);
        for (const e of o.equityChecks) expect(e.method).toBe(EQUITA_METODO);
      }
      for (const r of o.results) {
        expect(r.computedBy).toBe(CALCOLATORE_SOTTO_VINCOLI);
        expect(r.sources.length).toBeGreaterThan(0);
      }
    }
    const esce = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_scenario_levers l JOIN sys.sys_scenario_options o ON o.scenario_option_id = l.scenario_lever_option_id
        WHERE o.scenario_option_version_id = $1 AND l.scenario_lever_kind = 'PERSONA_ESCE'`,
      [v.id],
    );
    const titolari = await pool.query<{ n: number }>(
      `SELECT count(DISTINCT user_position_assignment_user_id)::int AS n FROM sys.sys_user_position_assignments
        WHERE user_position_assignment_position_id = $1 AND user_position_assignment_kind = 'PRIMARY'
          AND user_position_assignment_status = 'ACTIVE' AND user_position_assignment_start_date <= current_date
          AND (user_position_assignment_end_date IS NULL OR user_position_assignment_end_date >= current_date)`,
      [posizione],
    );
    expect(esce.rows[0]!.n).toBe(3 * titolari.rows[0]!.n); // chi tiene la posizione esce in ogni opzione
    const nuove = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_scenario_shadow_assignments a JOIN sys.sys_scenario_options o ON o.scenario_option_id = a.shadow_assignment_option_id
        WHERE o.scenario_option_version_id = $1 AND o.scenario_option_code = 'B' AND a.shadow_assignment_change = 'NUOVA'`,
      [v.id],
    );
    expect(nuove.rows[0]!.n).toBe(1);
    expect(await impronteVere()).toBe(prima);
  }, 120_000);

  it("senza posizioni indicate copre quelle senza titolare", async () => {
    const r = await t.app.inject({ method: "POST", url: "/v1/scenari/sotto-vincoli", headers: hdr(hr), payload: {} });
    expect(r.statusCode, r.body).toBe(201);
    const v = ScenarioDetailSchema.parse(r.json()).version!;
    expect(v.assumptions.some((a) => a.kind === "VINCOLO" && a.statement.includes("riferimento"))).toBe(true);
  }, 120_000);

  it("una posizione fuori dal tenant è rifiutata", async () => {
    const r = await t.app.inject({
      method: "POST", url: "/v1/scenari/sotto-vincoli", headers: hdr(hr),
      payload: { positionIds: ["00000000-0000-4000-8000-000000000000"] },
    });
    expect(r.statusCode).toBe(422);
    expect(r.json().error.code).toBe("SCENARIO_POSITIONS_NOT_IN_TENANT");
  });
});
