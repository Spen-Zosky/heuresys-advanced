/**
 * apps/api/test/posizioni-critiche.integration.test.ts — una sola definizione di «posizione critica»:
 * una posizione attiva iscritta nel registro delle posizioni critiche (sys.sys_critical_positions),
 * tenuta allineata all'anagrafica dal database (000533).
 *
 * Difetti del 2026-11-28: riquadri, segnali degli agenti e assistente usavano tre definizioni diverse;
 * e il registro non aveva un percorso di scrittura, quindi una posizione marcata critica dall'API ne
 * restava fuori. La prova scrive solo su posizioni che crea lei e che toglie alla fine.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { pool } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import { resolveOrgReadScope } from "../src/lib/scope/resolver.js";
import { positionsService } from "../src/modules/positions/service.js";
import { talentReviewService } from "../src/modules/talent-review/service.js";
import { leggiQuadro } from "../src/modules/quadro/service.js";
import { posizioniCriticheSenzaSuccessore } from "../src/modules/agent-signals/repository.js";
import { loadEssentialRankInputs, loadVrioInputs } from "../src/modules/capability-composition/repository.js";

const PREFISSO = "ZZ-CRIT-PROVA";

describe("«posizione critica» = posizione attiva nel registro, allineato all'anagrafica", () => {
  let tenantId: string;
  let hr: ActorContext;
  let n = 0;

  const pulisci = () => pool.query(`DELETE FROM sys.sys_positions WHERE position_code LIKE $1`, [`${PREFISSO}%`]);

  beforeAll(async () => {
    const u = await pool.query<{ tenant_id: string; user_id: string }>(
      `SELECT user_tenant_id AS tenant_id, user_id FROM sys.sys_users WHERE user_email = 'federica.marchetti@rtl-bank.org'`,
    );
    tenantId = u.rows[0]!.tenant_id;
    hr = { userId: u.rows[0]!.user_id, tenantId, roles: ["HRMS_MANAGER"] } as ActorContext;
    await pulisci();
  });
  afterAll(pulisci);

  const crea = (attore: ActorContext, extra: { criticality?: "CRITICAL" | "HIGH"; criticalityRationale?: string }) => {
    n += 1;
    return positionsService.create(attore, {
      code: `${PREFISSO}-${n}`, title: `Posizione di prova ${n}`, isActive: true, metadata: {}, aiHints: {}, ...extra,
    });
  };
  const stato = async (id: string) =>
    (
      await pool.query<{ colonna: string | null; motivo: string | null; autore: string | null; iscritta: boolean; rilevanza: boolean | null }>(
        `SELECT p.position_criticality AS colonna, c.critical_position_rationale AS motivo, c.created_by AS autore,
                c.critical_position_id IS NOT NULL AS iscritta, r.is_critical AS rilevanza
           FROM sys.sys_positions p
           LEFT JOIN sys.sys_critical_positions c ON c.critical_position_position_id = p.position_id
           LEFT JOIN sys.sys_position_succession_relevance r ON r.position_id = p.position_id
          WHERE p.position_id = $1`,
        [id],
      )
    ).rows[0]!;

  it("una persona che marca critica una posizione deve dire perché", async () => {
    await expect(crea(hr, { criticality: "CRITICAL" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const p = await crea(hr, { criticality: "HIGH" });
    await expect(positionsService.update(hr, p.positionId, { criticality: "CRITICAL" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(await stato(p.positionId)).toMatchObject({ colonna: "HIGH", iscritta: false });
  });

  it("marcata critica entra nel registro con la motivazione; smessa, ne esce e resta il giornale", async () => {
    const p = await crea(hr, { criticality: "CRITICAL", criticalityRationale: "Presidia un processo regolato" });
    expect(await stato(p.positionId)).toMatchObject({
      iscritta: true, motivo: "Presidia un processo regolato", autore: hr.userId, rilevanza: true,
    });
    // riscriverla critica (la pagina manda tutti i campi) non chiede di nuovo il perché
    await positionsService.update(hr, p.positionId, { criticality: "CRITICAL", title: "Posizione di prova rinominata" });
    expect((await stato(p.positionId)).motivo).toBe("Presidia un processo regolato");
    await positionsService.update(hr, p.positionId, { criticality: "MEDIUM" });
    expect(await stato(p.positionId)).toMatchObject({ colonna: "MEDIUM", iscritta: false, rilevanza: false });
    const giornale = await pool.query<{ riga: { critical_position_rationale: string } }>(
      `SELECT riga FROM staging.registro_critiche_undo WHERE position_id = $1`,
      [p.positionId],
    );
    expect(giornale.rows.map((r) => r.riga.critical_position_rationale)).toEqual(["Presidia un processo regolato"]);
  });

  it("se scrive l'agente e non porta la motivazione, la registra l'agente", async () => {
    const agente = { ...hr, agente: { codice: "prova" } } as unknown as ActorContext;
    const p = await crea(agente, { criticality: "CRITICAL" });
    const s = await stato(p.positionId);
    expect(s.iscritta).toBe(true);
    expect(s.motivo).toContain("dall'agente");
  });

  it("il legame vale anche per chi scrive fuori dall'API, nei due versi", async () => {
    const p = await crea(hr, {});
    await pool.query(`UPDATE sys.sys_positions SET position_criticality = 'CRITICAL' WHERE position_id = $1`, [p.positionId]);
    expect(await stato(p.positionId)).toMatchObject({ iscritta: true, rilevanza: true });
    await pool.query(`DELETE FROM sys.sys_critical_positions WHERE critical_position_position_id = $1`, [p.positionId]);
    expect(await stato(p.positionId)).toMatchObject({ colonna: null, iscritta: false, rilevanza: false });
    await pool.query(
      `INSERT INTO sys.sys_critical_positions (critical_position_tenant_id, critical_position_position_id) VALUES ($1, $2)`,
      [tenantId, p.positionId],
    );
    expect(await stato(p.positionId)).toMatchObject({ colonna: "CRITICAL", iscritta: true, rilevanza: true });
  });

  it("i ruoli che scrivono posizioni scrivono anche registro, rilevanza e giornale; nessuna funzione cambia diritti", async () => {
    const senza = await pool.query<{ ruolo: string }>(
      `SELECT r.rolname AS ruolo FROM pg_roles r
        WHERE NOT r.rolsuper AND r.rolname !~ '^pg_'
          AND (has_table_privilege(r.oid, 'sys.sys_positions', 'INSERT') OR has_table_privilege(r.oid, 'sys.sys_positions', 'UPDATE'))
          AND NOT (has_table_privilege(r.oid, 'sys.sys_critical_positions', 'INSERT')
               AND has_table_privilege(r.oid, 'sys.sys_critical_positions', 'DELETE')
               AND has_table_privilege(r.oid, 'sys.sys_position_succession_relevance', 'INSERT')
               AND has_table_privilege(r.oid, 'sys.sys_position_succession_relevance', 'UPDATE')
               AND has_table_privilege(r.oid, 'staging.registro_critiche_undo', 'INSERT'))`,
    );
    expect(senza.rows.map((r) => r.ruolo)).toEqual([]);
    const definer = await pool.query<{ nome: string }>(
      `SELECT proname AS nome FROM pg_proc WHERE pronamespace = 'sys'::regnamespace AND prosecdef`,
    );
    expect(definer.rows).toEqual([]);
  });

  it("il registro rifiuta una posizione di un altro tenant", async () => {
    const p = await crea(hr, {});
    const altro = await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_id <> $1 LIMIT 1`, [tenantId]);
    await expect(
      pool.query(
        `INSERT INTO sys.sys_critical_positions (critical_position_tenant_id, critical_position_position_id) VALUES ($1, $2)`,
        [altro.rows[0]!.id, p.positionId],
      ),
    ).rejects.toThrow(/altro tenant/);
  });

  it("i riquadri, i segnali e la composizione delle capacità contano il registro", async () => {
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
    expect(atteso.rows[0]!.senza).toBeGreaterThan(0); // le posizioni di prova marcate critiche non hanno successori
    const b = await leggiQuadro(hr, ["posizioni"], () => {}, "it");
    const valore = (k: string) => b.insight.find((i) => i.chiave === k)?.valore ?? 0;
    expect(valore("critiche-senza-successore")).toBe(atteso.rows[0]!.senza);
    expect(valore("alta-criticita-senza-successore")).toBe(atteso.rows[0]!.alta);

    const registro = await pool.query<{ id: string }>(`SELECT critical_position_position_id::text AS id FROM sys.sys_critical_positions`);
    const nel = new Set(registro.rows.map((r) => r.id));
    expect((await posizioniCriticheSenzaSuccessore(pool)).every((r) => nel.has(r.position_id))).toBe(true);

    const gruppi = await pool.query<{ gruppo: string; n: number }>(
      `SELECT s.skill_group_id::text AS gruppo,
              count(DISTINCT r.position_id) FILTER (WHERE c.critical_position_position_id IS NOT NULL)::int AS n
         FROM sys.sys_position_skill_requirements r
         JOIN sys.sys_positions p ON p.position_id = r.position_id AND p.position_is_active AND p.position_tenant_id = $1
         JOIN sys.sys_skills s ON s.skill_id = r.skill_id AND s.skill_group_id IS NOT NULL
         LEFT JOIN sys.sys_critical_positions c ON c.critical_position_position_id = p.position_id
        GROUP BY 1`,
      [tenantId],
    );
    const perGruppo = new Map((await loadVrioInputs(tenantId)).groups.map((r) => [r.skillGroupId, r.criticalPositions]));
    expect(perGruppo.size).toBeGreaterThan(0);
    for (const a of gruppi.rows) if (perGruppo.has(a.gruppo)) expect([a.gruppo, perGruppo.get(a.gruppo)]).toEqual([a.gruppo, a.n]);

    const competenze = await pool.query<{ skill: string; n: number }>(
      `SELECT r.skill_id::text AS skill,
              count(DISTINCT r.position_id) FILTER (WHERE c.critical_position_position_id IS NOT NULL)::int AS n
         FROM sys.sys_position_skill_requirements r
         JOIN sys.sys_positions p ON p.position_id = r.position_id AND p.position_is_active AND p.position_tenant_id = $1
         LEFT JOIN sys.sys_critical_positions c ON c.critical_position_position_id = p.position_id
        GROUP BY 1`,
      [tenantId],
    );
    const perSkill = new Map((await loadEssentialRankInputs(tenantId)).map((r) => [r.skillId, r.criticalPositions]));
    expect(perSkill.size).toBeGreaterThan(0);
    for (const a of competenze.rows) if (perSkill.has(a.skill)) expect([a.skill, perSkill.get(a.skill)]).toEqual([a.skill, a.n]);
  });

  it("il totale dell'elenco delle critiche sta nel perimetro di chi chiede", async () => {
    const capi = await pool.query<{ user_id: string }>(
      `SELECT DISTINCT organization_unit_manager_user_id AS user_id FROM sys.sys_organization_units
        WHERE organization_unit_tenant_id = $1 AND organization_unit_parent_id IS NOT NULL
          AND organization_unit_manager_user_id IS NOT NULL ORDER BY 1`,
      [tenantId],
    );
    const tutte = (await talentReviewService.listCriticalPositions(hr, { limit: 200, offset: 0 })).total;
    let ristretti = 0;
    for (const { user_id } of capi.rows) {
      const capo = { userId: user_id, tenantId, roles: [] } as ActorContext;
      const scope = await resolveOrgReadScope(pool, capo);
      if (scope.kind !== "subtree" && scope.kind !== "self") continue;
      const attese = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM sys.sys_critical_positions c
           JOIN sys.sys_positions p ON p.position_id = c.critical_position_position_id AND p.position_is_active
          WHERE c.critical_position_tenant_id = $1 AND p.position_organization_unit_id IN (
                SELECT p2.position_organization_unit_id FROM sys.sys_user_position_assignments a
                  JOIN sys.sys_positions p2 ON p2.position_id = a.user_position_assignment_position_id
                 WHERE a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_user_id = ANY($2::uuid[]))`,
        [tenantId, scope.userIdAllowList],
      );
      const { total, items } = await talentReviewService.listCriticalPositions(capo, { limit: 200, offset: 0 });
      expect(total).toBe(attese.rows[0]!.n);
      expect(items.length).toBe(total);
      if (total < tutte) ristretti += 1;
    }
    expect(ristretti).toBeGreaterThan(0);
  });
});
