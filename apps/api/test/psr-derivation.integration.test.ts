import { describe, it, expect, afterAll } from "vitest";
import { pool, closePool } from "../src/db/client.js";

// ② Fase 3 — PSR-population invariants. The rows were first derived by mig 000096
// (peer-group-prevalence-v1); the RTL set was later REPLACED by the banking-domain
// seed (banking-seed-v1, S1024/S1025). The durable invariant: every PSR row declares
// its derivation engine via metadata->>'derived_by' from the known-marker set.

const MARKERS = ["peer-group-prevalence-v1", "banking-seed-v1"];
const PROFS = ["NOVICE", "BASIC", "COMPETENT", "PROFICIENT", "EXPERT", "MASTER"];
const CRITS = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

afterAll(async () => {
  await closePool();
});

describe("② Fase 3 PSR derivation invariants", () => {
  it("requirement rows exist and every row carries a known provenance marker", async () => {
    // [2026-11-26] La provenienza si dichiara in due modi: il motore di derivazione nel
    // metadata, oppure il GIORNALE dello script che ha scritto la riga. Lo script D1 di
    // db/scripts/rtl-allinea (11/11/2026, i requisiti di competenza della corsa applicati a
    // RTL) non scrive derived_by ma giornalizza ogni riga in staging.rtl_allinea_skill_undo.
    // Una riga senza né l'uno né l'altro resta un difetto, come prima. Su una copia che
    // precede quello script il giornale non c'è, e conta solo il marcatore. [2026-12-13] Il giro 2
    // del ragionamento (db/scripts/rtl-giro2, onda 2c) dichiara la provenienza in metadata.giro2.
    const giornale = await pool.query<{ c: string | null }>(
      `SELECT to_regclass('staging.rtl_allinea_skill_undo')::text AS c`);
    const nelGiornale = giornale.rows[0]?.c
      ? `EXISTS (SELECT 1 FROM staging.rtl_allinea_skill_undo j
                  WHERE j.tabella = 'sys_position_skill_requirements'
                    AND j.chiave = r.position_skill_requirement_id)`
      : "false";
    const { rows } = await pool.query<{ derived: string; declared: string; total: string }>(
      `SELECT count(*) FILTER (WHERE r.position_skill_requirement_metadata->>'derived_by' = ANY($1))::text AS derived,
              count(*) FILTER (WHERE r.position_skill_requirement_metadata->>'derived_by' = ANY($1)
                                  OR r.position_skill_requirement_metadata ? 'giro2'
                                  OR ${nelGiornale})::text AS declared,
              count(*)::text AS total
         FROM sys.sys_position_skill_requirements r`,
      [MARKERS],
    );
    // [2026-12-13] Dopo l'onda 2c del giro 2 nessuna riga porta più derived_by (RTL segue il modello
    // della banca, l'altro tenant non ha gruppi di pari): si pretende che i requisiti esistano, non che
    // siano derivati. Prima dell'onda i derivati ci sono, e la loro forma la controllano le prove sotto.
    expect(Number(rows[0]!.total)).toBeGreaterThan(0);
    if (rows[0]!.derived === "0") {
      const segno = await pool.query<{ c: string | null }>(
        `SELECT to_regclass('staging.rtl_giro2_requisiti')::text AS c`);
      expect(segno.rows[0]?.c).toBeTruthy();
    }
    // every row must declare where it comes from (no silently-unprovenanced rows).
    expect(Number(rows[0]!.total)).toBe(Number(rows[0]!.declared));
  });

  it("giro 2 onda 2c: where the marker exists, RTL requirements follow the bank model and none is derived", async () => {
    // Prova del ramo con il segno della 000096 (staging.rtl_giro2_requisiti, db/scripts/rtl-giro2).
    // Senza il segno (copia precedente all'onda) non c'è niente da controllare.
    const segno = await pool.query<{ c: string | null }>(
      `SELECT to_regclass('staging.rtl_giro2_requisiti')::text AS c`);
    if (!segno.rows[0]?.c) return;
    const { rows } = await pool.query<{ modello: string; derivati: string }>(
      `SELECT count(*) FILTER (WHERE r.position_skill_requirement_metadata ? 'giro2')::text AS modello,
              count(*) FILTER (WHERE r.position_skill_requirement_metadata ? 'derived_by')::text AS derivati
         FROM sys.sys_position_skill_requirements r
         JOIN sys.sys_positions p ON p.position_id = r.position_id
        WHERE r.position_skill_requirement_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
          AND p.position_is_active`,
    );
    expect(Number(rows[0]!.modello)).toBeGreaterThan(0);
    expect(Number(rows[0]!.derivati)).toBe(0);
  });

  it("every derived row has a valid proficiency, criticality, weight and (peer-group) >=2 holders", async () => {
    const { rows } = await pool.query<{
      bad_prof: string; bad_crit: string; bad_weight: string; bad_holders: string;
    }>(
      `SELECT
         count(*) FILTER (WHERE required_proficiency <> ALL($2))::text AS bad_prof,
         count(*) FILTER (WHERE criticality <> ALL($3))::text AS bad_crit,
         count(*) FILTER (WHERE weight < 0.34 OR weight > 1)::text AS bad_weight,
         count(*) FILTER (WHERE (position_skill_requirement_metadata->>'holders')::int < 2)::text AS bad_holders
       FROM sys.sys_position_skill_requirements
       WHERE position_skill_requirement_metadata->>'derived_by' = ANY($1)`,
      [MARKERS, PROFS, CRITS],
    );
    expect(Number(rows[0]!.bad_prof)).toBe(0);
    expect(Number(rows[0]!.bad_crit)).toBe(0);
    expect(Number(rows[0]!.bad_weight)).toBe(0);
    expect(Number(rows[0]!.bad_holders)).toBe(0);
  });

  it("criticality band matches the weight (prevalence) it was derived from (peer-group rows only)", async () => {
    // the weight→criticality rule is specific to the peer-group engine; the
    // banking engine derives criticality from the required proficiency instead.
    const { rows } = await pool.query<{ mismatched: string }>(
      `SELECT count(*)::text AS mismatched
         FROM sys.sys_position_skill_requirements
         WHERE position_skill_requirement_metadata->>'derived_by' = 'peer-group-prevalence-v1'
           AND criticality <> CASE WHEN weight >= 0.8 THEN 'CRITICAL' WHEN weight >= 0.6 THEN 'HIGH'
                                   WHEN weight >= 0.4 THEN 'MEDIUM' ELSE 'LOW' END`,
    );
    expect(Number(rows[0]!.mismatched)).toBe(0);
  });

  it("no duplicate (position, skill) pairs (UQ invariant)", async () => {
    const { rows } = await pool.query<{ dups: string }>(
      `SELECT count(*)::text AS dups FROM (
         SELECT position_id, skill_id FROM sys.sys_position_skill_requirements
         GROUP BY 1, 2 HAVING count(*) > 1) d`,
    );
    expect(Number(rows[0]!.dups)).toBe(0);
  });

  it("I5: every requirement's tenant equals its position's tenant (no cross-tenant leak)", async () => {
    const { rows } = await pool.query<{ leaked: string }>(
      `SELECT count(*)::text AS leaked
         FROM sys.sys_position_skill_requirements r
         JOIN sys.sys_positions p ON p.position_id = r.position_id
        WHERE r.position_skill_requirement_tenant_id <> p.position_tenant_id`,
    );
    expect(Number(rows[0]!.leaked)).toBe(0);
  });

  it("the reconciliation registry resolves PSR to POPULATED", async () => {
    const { rows } = await pool.query<{ resolved: string }>(
      `SELECT resolved_status AS resolved FROM sys.v_reconciliation_status
        WHERE table_name = 'sys_position_skill_requirements'`,
    );
    expect(rows[0]!.resolved).toBe("POPULATED");
  });
});
