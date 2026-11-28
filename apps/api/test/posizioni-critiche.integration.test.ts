/**
 * apps/api/test/posizioni-critiche.integration.test.ts — una sola definizione di «posizione critica»:
 * una posizione attiva iscritta nel registro delle posizioni critiche (sys.sys_critical_positions).
 *
 * Difetto del 2026-11-28: il riquadro contava la criticità della posizione, i segnali degli agenti la
 * criticità oppure il registro, l'assistente la rilevanza di successione. La prova fa divergere apposta
 * le dichiarazioni (una posizione con criticità CRITICAL che non è nel registro) e pretende che ogni
 * lettore continui a contare il solo registro.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { pool } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import { leggiQuadro } from "../src/modules/quadro/service.js";
import { posizioniCriticheSenzaSuccessore } from "../src/modules/agent-signals/repository.js";
import { loadEssentialRankInputs, loadVrioInputs } from "../src/modules/capability-composition/repository.js";

describe("«posizione critica» = posizione attiva nel registro", () => {
  let tenantId: string;
  let estranea: { id: string; prima: string | null };

  beforeAll(async () => {
    const t = await pool.query<{ tenant_id: string }>(
      `SELECT user_tenant_id AS tenant_id FROM sys.sys_users WHERE user_email = 'federica.marchetti@rtl-bank.org'`,
    );
    tenantId = t.rows[0]!.tenant_id;
    // una posizione fuori registro, senza successori, con competenze richieste
    const p = await pool.query<{ id: string; prima: string | null }>(
      `SELECT p.position_id::text AS id, p.position_criticality AS prima FROM sys.sys_positions p
        WHERE p.position_tenant_id = $1 AND p.position_is_active AND p.position_criticality IS DISTINCT FROM 'CRITICAL'
          AND NOT EXISTS (SELECT 1 FROM sys.sys_critical_positions c WHERE c.critical_position_position_id = p.position_id)
          AND NOT EXISTS (SELECT 1 FROM sys.sys_succession_pools sp WHERE sp.succession_pool_position_id = p.position_id)
          AND EXISTS (SELECT 1 FROM sys.sys_position_skill_requirements r WHERE r.position_id = p.position_id)
        ORDER BY p.position_code LIMIT 1`,
      [tenantId],
    );
    estranea = p.rows[0]!;
    await pool.query(`UPDATE sys.sys_positions SET position_criticality = 'CRITICAL' WHERE position_id = $1`, [estranea.id]);
  });

  afterAll(async () => {
    if (estranea) {
      await pool.query(`UPDATE sys.sys_positions SET position_criticality = $2 WHERE position_id = $1`, [estranea.id, estranea.prima]);
    }
  });

  it("i riquadri contano il registro; la criticità alta esclude il registro", async () => {
    const atteso = await pool.query<{ senza: number; alta: number }>(
      `WITH p AS (
         SELECT p.position_criticality AS c,
                EXISTS (SELECT 1 FROM sys.sys_critical_positions r WHERE r.critical_position_position_id = p.position_id) AS registro,
                EXISTS (SELECT 1 FROM sys.sys_succession_pools sp
                          JOIN sys.sys_successor_candidates sc ON sc.successor_candidate_pool_id = sp.succession_pool_id
                         WHERE sp.succession_pool_position_id = p.position_id) AS coperta
           FROM sys.sys_positions p WHERE p.position_tenant_id = $1 AND p.position_is_active)
       SELECT count(*) FILTER (WHERE registro AND NOT coperta)::int AS senza,
              count(*) FILTER (WHERE c = 'HIGH' AND NOT registro AND NOT coperta)::int AS alta FROM p`,
      [tenantId],
    );
    const hr = { userId: "00000000-0000-0000-0000-000000000000", tenantId, roles: ["TENANT_ADMIN"] } as ActorContext;
    const b = await leggiQuadro(hr, ["posizioni"], () => {}, "it");
    const valore = (k: string) => b.insight.find((i) => i.chiave === k)?.valore ?? 0;
    expect(valore("critiche-senza-successore")).toBe(atteso.rows[0]!.senza);
    expect(valore("alta-criticita-senza-successore")).toBe(atteso.rows[0]!.alta);
  });

  it("i segnali degli agenti non segnalano una posizione fuori registro", async () => {
    const righe = await posizioniCriticheSenzaSuccessore(pool);
    expect(righe.map((r) => r.position_id)).not.toContain(estranea.id);
    const registro = await pool.query<{ id: string }>(
      `SELECT critical_position_position_id::text AS id FROM sys.sys_critical_positions`,
    );
    const nel = new Set(registro.rows.map((r) => r.id));
    expect(righe.every((r) => nel.has(r.position_id))).toBe(true);
  });

  it("la composizione delle capacità conta fra le critiche le sole posizioni del registro", async () => {
    const dati = await loadVrioInputs(tenantId);
    const atteso = await pool.query<{ gruppo: string; n: number }>(
      `SELECT s.skill_group_id::text AS gruppo,
              count(DISTINCT r.position_id) FILTER (WHERE c.critical_position_position_id IS NOT NULL)::int AS n
         FROM sys.sys_position_skill_requirements r
         JOIN sys.sys_positions p ON p.position_id = r.position_id AND p.position_is_active AND p.position_tenant_id = $1
         JOIN sys.sys_skills s ON s.skill_id = r.skill_id AND s.skill_group_id IS NOT NULL
         LEFT JOIN sys.sys_critical_positions c ON c.critical_position_position_id = p.position_id
        GROUP BY 1`,
      [tenantId],
    );
    const letti = new Map(dati.groups.map((r) => [r.skillGroupId, r.criticalPositions]));
    expect(letti.size).toBeGreaterThan(0);
    for (const a of atteso.rows) if (letti.has(a.gruppo)) expect([a.gruppo, letti.get(a.gruppo)]).toEqual([a.gruppo, a.n]);
  });

  it("anche la graduatoria delle competenze essenziali conta il solo registro", async () => {
    const righe = await loadEssentialRankInputs(tenantId);
    const atteso = await pool.query<{ skill: string; n: number }>(
      `SELECT r.skill_id::text AS skill,
              count(DISTINCT r.position_id) FILTER (WHERE c.critical_position_position_id IS NOT NULL)::int AS n
         FROM sys.sys_position_skill_requirements r
         JOIN sys.sys_positions p ON p.position_id = r.position_id AND p.position_is_active AND p.position_tenant_id = $1
         LEFT JOIN sys.sys_critical_positions c ON c.critical_position_position_id = p.position_id
        GROUP BY 1`,
      [tenantId],
    );
    const letti = new Map(righe.map((r) => [r.skillId, r.criticalPositions]));
    expect(letti.size).toBeGreaterThan(0);
    for (const a of atteso.rows) if (letti.has(a.skill)) expect([a.skill, letti.get(a.skill)]).toEqual([a.skill, a.n]);
  });
});
