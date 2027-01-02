/**
 * apps/api/src/modules/compensation/benefits-repository.ts — welfare e benefit del tenant (piano pagine mancanti,
 * gruppo 4c, migrazione 000554). Sola lettura, SQL parametrizzato, ogni riga filtrata sul tenant (I5: FK più
 * filtro, mai RLS) e, fuori dal mandato HR, sulle persone del perimetro organizzativo (`userIds`, dal risolutore
 * dell'asse, I16-I20).
 *
 * Un contratto è attivo oggi se è ACTIVE, è già iniziato e non è ancora finito: la stessa lettura delle
 * sentinelle sui contratti (000362).
 */
import type { Pool, PoolClient } from "pg";
import type { BenefitCategory, BenefitEnrollmentRule, BenefitEnrollmentState, BenefitPlanState } from "@heuresys/shared";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import { OGGI_A_ROMA_SQL, toDateOnly } from "../../lib/date-only.js";

type Db = Pool | PoolClient;

export interface Perimetro { tenantId: string; userIds: string[] | null }

const num = (x: string | null): number | null => (x === null ? null : Number(x));

/** L'unità della posizione principale attiva di ogni persona del tenant. */
const UNITA = `unita AS (
  SELECT DISTINCT ON (x.user_position_assignment_user_id)
         x.user_position_assignment_user_id AS user_id, o.organization_unit_name AS unit_name
    FROM sys.sys_user_position_assignments x
    JOIN sys.sys_positions ps ON ps.position_id = x.user_position_assignment_position_id AND ps.position_tenant_id = $1
    LEFT JOIN sys.sys_organization_units o ON o.organization_unit_id = ps.position_organization_unit_id
   WHERE x.user_position_assignment_tenant_id = $1
     AND x.user_position_assignment_status = 'ACTIVE'
     AND (x.user_position_assignment_end_date IS NULL OR x.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
   ORDER BY x.user_position_assignment_user_id, (x.user_position_assignment_kind = 'PRIMARY') DESC,
            x.user_position_assignment_start_date DESC
)`;

/** I contratti attivi oggi delle persone del perimetro (persone vere, non utenze di servizio). */
const ATTIVI = `attivi AS (
  SELECT c.user_contract_user_id AS user_id, min(c.user_contract_start_date) AS inizio
    FROM sys.sys_user_contracts c
    JOIN sys.sys_users u ON u.user_id = c.user_contract_user_id AND u.user_tenant_id = $1 AND u.user_type <> 'SERVICE'
   WHERE c.user_contract_tenant_id = $1
     AND c.user_contract_status = 'ACTIVE'
     AND (c.user_contract_start_date IS NULL OR c.user_contract_start_date <= ${OGGI_A_ROMA_SQL})
     AND (c.user_contract_end_date IS NULL OR c.user_contract_end_date >= ${OGGI_A_ROMA_SQL})
     AND ($2::uuid[] IS NULL OR c.user_contract_user_id = ANY($2::uuid[]))
   GROUP BY c.user_contract_user_id
)`;

export async function piani(db: Db, tenantId: string) {
  const r = await db.query<{
    plan_id: string; name: string; name_en: string | null; category: BenefitCategory; provider: string | null; provider_en: string | null;
    rule: BenefitEnrollmentRule; employer_eur: string | null; employer_pct: string | null; employee_eur: string | null;
    valid_from: Date | string; valid_to: Date | string | null; status: BenefitPlanState;
  }>(
    `SELECT bp.benefit_plan_id AS plan_id, bp.benefit_plan_name AS name, tn.text AS name_en,
            bp.benefit_plan_category AS category, bp.benefit_plan_provider AS provider, tp.text AS provider_en,
            bp.benefit_plan_enrollment_rule AS rule,
            bp.benefit_plan_employer_annual_eur AS employer_eur, bp.benefit_plan_employer_salary_pct AS employer_pct,
            bp.benefit_plan_employee_annual_eur AS employee_eur,
            bp.benefit_plan_valid_from AS valid_from, bp.benefit_plan_valid_to AS valid_to, bp.benefit_plan_status AS status
       FROM sys.sys_benefit_plans bp
       LEFT JOIN sys.sys_reference_translations tn
              ON tn.entity_table = 'sys_benefit_plans' AND tn.entity_id = bp.benefit_plan_id
             AND tn.field = 'name' AND tn.locale = 'en'
       LEFT JOIN sys.sys_reference_translations tp
              ON tp.entity_table = 'sys_benefit_plans' AND tp.entity_id = bp.benefit_plan_id
             AND tp.field = 'provider' AND tp.locale = 'en'
      WHERE bp.benefit_plan_tenant_id = $1
      ORDER BY (bp.benefit_plan_status = 'ATTIVO') DESC, bp.benefit_plan_enrollment_rule, bp.benefit_plan_category, bp.benefit_plan_name`,
    [tenantId],
  );
  return r.rows.map((x) => ({
    planId: x.plan_id, name: x.name, nameEn: x.name_en, category: x.category, provider: x.provider, providerEn: x.provider_en,
    enrollmentRule: x.rule, employerAnnualEur: num(x.employer_eur), employerSalaryPct: num(x.employer_pct),
    employeeAnnualEur: num(x.employee_eur), validFrom: toDateOnly(x.valid_from)!, validTo: toDateOnly(x.valid_to),
    status: x.status,
  }));
}

/** Le adesioni del perimetro, con il costo annuo per l'azienda calcolato sul contratto dell'adesione. */
export async function adesioni(db: Db, p: Perimetro) {
  if (p.userIds && p.userIds.length === 0) return [];
  const r = await db.query<{
    enrollment_id: string; user_id: string; user_name: string | null; unit_name: string | null; plan_id: string;
    start_date: Date | string; end_date: Date | string | null; cost: string | null; status: BenefitEnrollmentState;
  }>(
    `WITH ${UNITA}
     SELECT e.user_benefit_enrollment_id AS enrollment_id, e.user_benefit_enrollment_user_id AS user_id,
            ${cognomeNomeSql("u")} AS user_name, un.unit_name, e.user_benefit_enrollment_plan_id AS plan_id,
            e.user_benefit_enrollment_start_date AS start_date, e.user_benefit_enrollment_end_date AS end_date,
            CASE WHEN bp.benefit_plan_employer_salary_pct IS NOT NULL AND c.user_contract_gross_annual_salary IS NULL THEN NULL
                 ELSE round(coalesce(bp.benefit_plan_employer_annual_eur, 0)
                          + coalesce(bp.benefit_plan_employer_salary_pct, 0) / 100 * coalesce(c.user_contract_gross_annual_salary, 0), 2)
            END AS cost,
            e.user_benefit_enrollment_status AS status
       FROM sys.sys_user_benefit_enrollments e
       JOIN sys.sys_users u ON u.user_id = e.user_benefit_enrollment_user_id AND u.user_tenant_id = $1
       JOIN sys.sys_benefit_plans bp ON bp.benefit_plan_id = e.user_benefit_enrollment_plan_id AND bp.benefit_plan_tenant_id = $1
       LEFT JOIN sys.sys_user_contracts c ON c.user_contract_id = e.user_benefit_enrollment_contract_id
       LEFT JOIN unita un ON un.user_id = e.user_benefit_enrollment_user_id
      WHERE e.user_benefit_enrollment_tenant_id = $1
        AND ($2::uuid[] IS NULL OR e.user_benefit_enrollment_user_id = ANY($2::uuid[]))
      ORDER BY user_name, u.user_id, bp.benefit_plan_name, e.user_benefit_enrollment_start_date DESC`,
    [p.tenantId, p.userIds],
  );
  return r.rows.map((x) => ({
    enrollmentId: x.enrollment_id, userId: x.user_id, userName: x.user_name, unitName: x.unit_name, planId: x.plan_id,
    startDate: toDateOnly(x.start_date)!, endDate: toDateOnly(x.end_date), cost: num(x.cost), status: x.status,
  }));
}

/** Le persone del perimetro con un contratto attivo oggi. */
export async function personeSottoContratto(db: Db, p: Perimetro): Promise<number> {
  if (p.userIds && p.userIds.length === 0) return 0;
  const r = await db.query<{ n: string }>(`WITH ${ATTIVI} SELECT count(*) AS n FROM attivi`, [p.tenantId, p.userIds]);
  return Number(r.rows[0]?.n ?? 0);
}

/**
 * Le segnalazioni dell'agente, dal confronto fra adesioni e contratti:
 *  · SENZA_PIANO_SPETTANTE: contratto attivo oggi e nessuna adesione ATTIVA (né una rinuncia della persona) a un
 *    piano AUTOMATICA in vigore;
 *  · ADESIONE_DOPO_CESSAZIONE: adesione ATTIVA e nessun contratto attivo oggi.
 */
export async function segnalazioni(db: Db, p: Perimetro) {
  if (p.userIds && p.userIds.length === 0) return [];
  const r = await db.query<{
    kind: "SENZA_PIANO_SPETTANTE" | "ADESIONE_DOPO_CESSAZIONE"; user_id: string; user_name: string | null;
    unit_name: string | null; plan_id: string; since: Date | string | null;
  }>(
    `WITH ${UNITA}, ${ATTIVI},
     mancanti AS (
       SELECT 'SENZA_PIANO_SPETTANTE'::text AS kind, a.user_id, bp.benefit_plan_id AS plan_id, a.inizio AS since,
              bp.benefit_plan_name AS plan_name
         FROM attivi a
         JOIN sys.sys_benefit_plans bp ON bp.benefit_plan_tenant_id = $1
        WHERE bp.benefit_plan_enrollment_rule = 'AUTOMATICA' AND bp.benefit_plan_status = 'ATTIVO'
          AND bp.benefit_plan_valid_from <= ${OGGI_A_ROMA_SQL}
          AND (bp.benefit_plan_valid_to IS NULL OR bp.benefit_plan_valid_to >= ${OGGI_A_ROMA_SQL})
          AND NOT EXISTS (SELECT 1 FROM sys.sys_user_benefit_enrollments e
                           WHERE e.user_benefit_enrollment_user_id = a.user_id
                             AND e.user_benefit_enrollment_plan_id = bp.benefit_plan_id
                             AND e.user_benefit_enrollment_status IN ('ATTIVA', 'RINUNCIATA'))
     ),
     sopravvissute AS (
       SELECT DISTINCT 'ADESIONE_DOPO_CESSAZIONE'::text AS kind, e.user_benefit_enrollment_user_id AS user_id,
              e.user_benefit_enrollment_plan_id AS plan_id,
              (SELECT max(coalesce(c.user_contract_termination_date, c.user_contract_end_date))
                 FROM sys.sys_user_contracts c
                WHERE c.user_contract_user_id = e.user_benefit_enrollment_user_id AND c.user_contract_tenant_id = $1) AS since,
              bp.benefit_plan_name AS plan_name
         FROM sys.sys_user_benefit_enrollments e
         JOIN sys.sys_users u ON u.user_id = e.user_benefit_enrollment_user_id AND u.user_tenant_id = $1
         JOIN sys.sys_benefit_plans bp ON bp.benefit_plan_id = e.user_benefit_enrollment_plan_id
        WHERE e.user_benefit_enrollment_tenant_id = $1
          AND e.user_benefit_enrollment_status = 'ATTIVA'
          AND ($2::uuid[] IS NULL OR e.user_benefit_enrollment_user_id = ANY($2::uuid[]))
          AND NOT EXISTS (SELECT 1 FROM attivi a WHERE a.user_id = e.user_benefit_enrollment_user_id)
     ),
     tutte AS (SELECT * FROM mancanti UNION ALL SELECT * FROM sopravvissute)
     SELECT s.kind, s.user_id, ${cognomeNomeSql("u")} AS user_name, un.unit_name, s.plan_id, s.since
       FROM tutte s
       JOIN sys.sys_users u ON u.user_id = s.user_id
       LEFT JOIN unita un ON un.user_id = s.user_id
      ORDER BY s.kind, user_name, s.user_id, s.plan_name`,
    [p.tenantId, p.userIds],
  );
  return r.rows.map((x) => ({
    kind: x.kind, userId: x.user_id, userName: x.user_name, unitName: x.unit_name, planId: x.plan_id,
    since: toDateOnly(x.since),
  }));
}
