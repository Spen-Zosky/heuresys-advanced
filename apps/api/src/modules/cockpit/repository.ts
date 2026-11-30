/**
 * apps/api/src/modules/cockpit/repository.ts
 *
 * Il cockpit dei ruoli ghost, fase 1 (ADR-0063 D2-D3): il catalogo degli strumenti con la soglia in
 * vigore per il tenant (000528) e il calcolo dal vivo dei sei strumenti principali. SQL grezzo e
 * parametrizzato; ogni calcolo restituisce valore, numeratore e denominatore, così «zero» e «niente
 * dati» restano due cose diverse.
 *
 * Le regole dei calcoli sono quelle scritte nella definizione di ogni strumento (000528), e le
 * persone contano come in personaInForza (lib/scope/persone.ts): non SERVICE, non DEACTIVATED,
 * non cessate.
 */
import type { Pool, PoolClient } from "pg";
import type { CockpitMissingReason } from "@heuresys/shared";

type Queryable = Pool | PoolClient;

export interface CatalogRow {
  indicator_id: string;
  code: string;
  squad: string;
  display_order: number;
  unit: string;
  polarity: string;
  cadence: string;
  is_primary: boolean;
  name: string;
  definition: string;
  name_en: string | null;
  definition_en: string | null;
  sources: string;
  threshold_id: string | null;
  threshold_status: string | null;
  amber_below: string | null;
  red_below: string | null;
  amber_above: string | null;
  red_above: string | null;
  rationale: string | null;
  approved_at: Date | null;
}

export async function tenantExists(q: Queryable, tenantId: string): Promise<boolean> {
  const r = await q.query(`SELECT 1 FROM sys.sys_tenancies WHERE tenant_id = $1`, [tenantId]);
  return (r.rowCount ?? 0) > 0;
}

/**
 * Il catalogo attivo con la soglia in vigore oggi per il tenant: quella approvata se c'è, altrimenti
 * la proposta. Una soglia ritirata o fuori validità non conta.
 */
export async function loadCatalog(q: Queryable, tenantId: string): Promise<CatalogRow[]> {
  const r = await q.query<CatalogRow>(
    `SELECT i.cockpit_indicator_id AS indicator_id, i.cockpit_indicator_code AS code,
            i.cockpit_indicator_squad AS squad, i.cockpit_indicator_display_order AS display_order,
            i.cockpit_indicator_unit AS unit, i.cockpit_indicator_polarity AS polarity,
            i.cockpit_indicator_cadence AS cadence, i.cockpit_indicator_is_primary AS is_primary,
            i.cockpit_indicator_name AS name, i.cockpit_indicator_definition AS definition,
            tn.text AS name_en, td.text AS definition_en, i.cockpit_indicator_sources AS sources,
            s.cockpit_threshold_id AS threshold_id, s.cockpit_threshold_status AS threshold_status,
            s.cockpit_threshold_amber_below AS amber_below, s.cockpit_threshold_red_below AS red_below,
            s.cockpit_threshold_amber_above AS amber_above, s.cockpit_threshold_red_above AS red_above,
            s.cockpit_threshold_rationale AS rationale, s.cockpit_threshold_approved_at AS approved_at
       FROM sys.sys_cockpit_indicators i
       LEFT JOIN sys.sys_reference_translations tn
              ON tn.entity_table = 'sys_cockpit_indicators' AND tn.entity_id = i.cockpit_indicator_id
             AND tn.field = 'name' AND tn.locale = 'en'
       LEFT JOIN sys.sys_reference_translations td
              ON td.entity_table = 'sys_cockpit_indicators' AND td.entity_id = i.cockpit_indicator_id
             AND td.field = 'definition' AND td.locale = 'en'
       LEFT JOIN LATERAL (
         SELECT x.* FROM sys.sys_cockpit_thresholds x
          WHERE x.cockpit_threshold_tenant_id = $1
            AND x.cockpit_threshold_indicator_id = i.cockpit_indicator_id
            AND x.cockpit_threshold_status IN ('APPROVATA', 'PROPOSTA')
            AND x.cockpit_threshold_valid_from <= current_date
            AND (x.cockpit_threshold_valid_to IS NULL OR x.cockpit_threshold_valid_to >= current_date)
          ORDER BY (x.cockpit_threshold_status = 'APPROVATA') DESC, x.cockpit_threshold_valid_from DESC
          LIMIT 1) s ON true
      WHERE i.cockpit_indicator_is_active
      ORDER BY i.cockpit_indicator_display_order, i.cockpit_indicator_code`,
    [tenantId],
  );
  return r.rows;
}

export interface Measure {
  value: number | null;
  numerator: number | null;
  denominator: number | null;
  reference: string | null;
  dataAsOf: string | null;
  missingReason: CockpitMissingReason | null;
}

interface RawMeasure {
  num: string | null;
  den: string | null;
  val?: string | null;
  ref?: string | null;
  as_of?: string | null;
}

const n = (v: string | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));

function quota(r: RawMeasure | undefined): Measure {
  const num = n(r?.num);
  const den = n(r?.den);
  const value = num !== null && den !== null && den > 0 ? Math.round((num / den) * 10000) / 100 : null;
  return {
    value, numerator: num, denominator: den, reference: r?.ref ?? null, dataAsOf: r?.as_of ?? null,
    missingReason: value === null ? "NESSUNA_BASE" : null,
  };
}

/** Persona in forza oggi, come personaInForza: si usa dentro le query con l'alias `u`. */
const IN_FORZA = `u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
  AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ce
                   WHERE ce.user_employment_user_id = u.user_id
                     AND ce.user_employment_termination_date <= current_date)`;

type Calculator = (q: Queryable, tenantId: string) => Promise<Measure>;

/** Quota delle posizioni critiche (attive) il cui miglior candidato è pronto ora. */
const criticalReadyNow: Calculator = async (q, t) => {
  const r = await q.query<RawMeasure>(
    `SELECT count(*) FILTER (WHERE best_readiness = 'READY_NOW') AS num, count(*) AS den
       FROM sys.v_critical_role_coverage_live WHERE tenant_id = $1`, [t]);
  return quota(r.rows[0]);
};

/**
 * Rapporti cessati negli ultimi 12 mesi sull'organico medio del periodo: la media fra l'organico
 * di un anno fa e quello di oggi, contando i rapporti in corso a quella data (utenze di servizio
 * escluse).
 */
const exitRate12m: Calculator = async (q, t) => {
  const r = await q.query<RawMeasure>(
    `WITH rapporti AS (
       SELECT e.user_employment_hire_date AS dal, e.user_employment_termination_date AS al
         FROM sys.sys_user_employment e
         JOIN sys.sys_users u ON u.user_id = e.user_employment_user_id
        WHERE e.user_employment_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE')
     SELECT (SELECT count(*) FROM rapporti
              WHERE al > current_date - 365 AND al <= current_date) AS num,
            ((SELECT count(*) FROM rapporti
               WHERE (dal IS NULL OR dal <= current_date - 365) AND (al IS NULL OR al > current_date - 365))
           + (SELECT count(*) FROM rapporti
               WHERE (dal IS NULL OR dal <= current_date) AND (al IS NULL OR al > current_date))) / 2.0 AS den`,
    [t]);
  return quota(r.rows[0]);
};

/**
 * Il ciclo annuale in corso (quello che contiene oggi, altrimenti l'ultimo cominciato), non annullato
 * né in bozza: valutazioni concluse sulle valutazioni attese del ciclo.
 */
const reviewCycleCompletion: Calculator = async (q, t) => {
  const r = await q.query<RawMeasure>(
    `WITH ciclo AS (
       SELECT c.review_cycle_id, c.review_cycle_name, c.review_cycle_period_end
         FROM sys.sys_review_cycles c
        WHERE c.review_cycle_tenant_id = $1 AND c.review_cycle_type = 'ANNUAL'
          AND c.review_cycle_status NOT IN ('DRAFT', 'CANCELLED')
          AND c.review_cycle_period_start <= current_date
        ORDER BY (current_date BETWEEN c.review_cycle_period_start AND c.review_cycle_period_end) DESC,
                 c.review_cycle_period_start DESC
        LIMIT 1)
     SELECT count(pr.review_id) FILTER (WHERE pr.review_status IN ('FINALIZED', 'COMPLETED')) AS num,
            count(pr.review_id) AS den,
            min(ciclo.review_cycle_name) AS ref,
            to_char(min(ciclo.review_cycle_period_end), 'YYYY-MM-DD') AS as_of
       FROM ciclo
       LEFT JOIN sys.sys_performance_reviews pr
              ON pr.review_cycle_id = ciclo.review_cycle_id AND pr.review_tenant_id = $1
             AND pr.review_status <> 'CANCELLED'`,
    [t]);
  const row = r.rows[0];
  if (row && row.ref !== null) return quota(row);
  // senza un ciclo annuale avviato non c'è niente da misurare: si dice se ce n'è uno in bozza
  const bozza = await q.query<{ name: string; period_end: string }>(
    `SELECT review_cycle_name AS name, to_char(review_cycle_period_end, 'YYYY-MM-DD') AS period_end
       FROM sys.sys_review_cycles
      WHERE review_cycle_tenant_id = $1 AND review_cycle_type = 'ANNUAL' AND review_cycle_status = 'DRAFT'
      ORDER BY (current_date BETWEEN review_cycle_period_start AND review_cycle_period_end) DESC,
               review_cycle_period_start DESC
      LIMIT 1`, [t]);
  const b = bozza.rows[0];
  return {
    value: null, numerator: null, denominator: null,
    reference: b?.name ?? null, dataAsOf: b?.period_end ?? null,
    missingReason: b ? "CICLO_IN_BOZZA" : "NESSUN_CICLO_ANNUALE",
  };
};

/** Quota degli obiettivi aperti con la scadenza già passata. */
const goalsOverdue: Calculator = async (q, t) => {
  const r = await q.query<RawMeasure>(
    `SELECT count(*) FILTER (WHERE g.goal_due_date < current_date) AS num, count(*) AS den
       FROM sys.sys_goals g
      WHERE g.goal_tenant_id = $1 AND g.goal_status NOT IN ('COMPLETED', 'CANCELLED')`, [t]);
  return quota(r.rows[0]);
};

/** Quota delle posizioni attive con un titolare in corso (incarico attivo, una persona in forza). */
const positionsFilled: Calculator = async (q, t) => {
  const r = await q.query<RawMeasure>(
    `SELECT count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM sys.sys_user_position_assignments a
                JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
               WHERE a.user_position_assignment_position_id = p.position_id
                 AND a.user_position_assignment_status = 'ACTIVE'
                 AND a.user_position_assignment_start_date <= current_date
                 AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= current_date)
                 AND ${IN_FORZA})) AS num,
            count(*) AS den
       FROM sys.sys_positions p
      WHERE p.position_tenant_id = $1 AND p.position_is_active`, [t]);
  return quota(r.rows[0]);
};

/**
 * Punteggio medio su dieci dell'ultima rilevazione chiusa con risposte numeriche. La scala della
 * domanda è 10 salvo che la domanda ne dichiari un'altra (come org-health); testo e scelta non
 * sono misurazioni.
 */
const climateScore: Calculator = async (q, t) => {
  const r = await q.query<RawMeasure>(
    `WITH ultima AS (
       SELECT s.survey_id, s.survey_title, s.survey_end_date
         FROM sys.sys_surveys s
        WHERE s.survey_tenant_id = $1 AND s.survey_status = 'closed'
          AND EXISTS (SELECT 1 FROM sys.sys_survey_responses r
                       WHERE r.survey_response_survey_id = s.survey_id AND r.survey_response_rating_value IS NOT NULL)
        ORDER BY s.survey_end_date DESC NULLS LAST, s.created_at DESC
        LIMIT 1)
     SELECT avg(r.survey_response_rating_value::numeric * 10.0 / NULLIF(COALESCE(sc.scala, 10.0), 0)) AS val,
            count(*) AS den,
            min(ultima.survey_title) AS ref,
            to_char(min(ultima.survey_end_date), 'YYYY-MM-DD') AS as_of
       FROM ultima
       JOIN sys.sys_survey_responses r
            ON r.survey_response_survey_id = ultima.survey_id AND r.survey_response_rating_value IS NOT NULL
       JOIN sys.sys_survey_questions qq
            ON qq.survey_question_id = r.survey_response_question_id AND qq.survey_question_type IN ('rating', 'nps')
      CROSS JOIN LATERAL (SELECT CASE WHEN qq.survey_question_options->>'scale' ~ '^[0-9]+$'
                                      THEN (qq.survey_question_options->>'scale')::numeric END AS scala) sc`,
    [t]);
  const row = r.rows[0];
  const val = n(row?.val);
  return {
    value: val === null ? null : Math.round(val * 100) / 100,
    numerator: null,
    denominator: n(row?.den),
    reference: row?.ref ?? null,
    dataAsOf: row?.as_of ?? null,
    missingReason: val === null ? "NESSUNA_RILEVAZIONE_CHIUSA" : null,
  };
};

/** I calcoli che la fase 1 sa fare: i sei strumenti principali del cockpit HRMS_MANAGER. */
export const CALCULATORS: Readonly<Record<string, Calculator>> = {
  "HR.TAL.CRITICAL_READY_NOW": criticalReadyNow,
  "HR.TAL.EXIT_RATE_12M": exitRate12m,
  "HR.OBV.REVIEW_CYCLE_COMPLETION": reviewCycleCompletion,
  "HR.OBV.GOALS_OVERDUE": goalsOverdue,
  "HR.ORG.POSITIONS_FILLED": positionsFilled,
  "HR.ORG.CLIMATE_SCORE": climateScore,
};

export interface HeadcountRow {
  active_people: string; former_employees: string; active_positions: string; vacant_positions: string;
  vacant_over_90: string; active_units: string; unit_levels: string | null; managers: string;
  reports_avg: string | null; reports_median: string | null; reports_max: string | null;
  age_avg: string | null; tenure_avg: string | null; gender_male: string; gender_female: string;
  gender_other: string; fixed_term: string; employments: string;
}

/**
 * La striscia dell'organico: persone in forza ed ex dipendenti, posizioni attive e vacanti, unità e
 * livelli dell'albero, riporti diretti per responsabile, età e anzianità medie, genere, contratti a
 * termine (contratti attivi di tipo `fixed_term`, la stessa regola di `sys.v_quota_contratti_a_termine`). Una query sola, tutta sul tenant.
 */
export async function loadHeadcount(q: Queryable, t: string): Promise<HeadcountRow> {
  const r = await q.query<HeadcountRow>(
    `WITH RECURSIVE persone AS (
       SELECT u.user_id FROM sys.sys_users u WHERE u.user_tenant_id = $1 AND ${IN_FORZA}),
     ex AS (
       SELECT count(*) AS c FROM sys.sys_users u
        WHERE u.user_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE'
          AND (u.user_status = 'DEACTIVATED'
               OR EXISTS (SELECT 1 FROM sys.sys_user_employment ce
                           WHERE ce.user_employment_user_id = u.user_id
                             AND ce.user_employment_termination_date <= current_date))),
     pos AS (
       SELECT p.position_id, p.position_reports_to_position_id AS sopra,
              COALESCE(p.position_effective_from, p.created_at::date) AS dal
         FROM sys.sys_positions p WHERE p.position_tenant_id = $1 AND p.position_is_active),
     titolari AS (
       SELECT DISTINCT a.user_position_assignment_position_id AS position_id
         FROM sys.sys_user_position_assignments a
         JOIN persone pe ON pe.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_status = 'ACTIVE'
          AND a.user_position_assignment_start_date <= current_date
          AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= current_date)),
     vacanti AS (
       SELECT p.position_id,
              COALESCE((SELECT max(a.user_position_assignment_end_date) FROM sys.sys_user_position_assignments a
                         WHERE a.user_position_assignment_position_id = p.position_id
                           AND a.user_position_assignment_end_date < current_date), p.dal) AS vacante_dal
         FROM pos p WHERE NOT EXISTS (SELECT 1 FROM titolari ti WHERE ti.position_id = p.position_id)),
     riporti AS (
       SELECT p.sopra, count(*) AS n FROM pos p
        WHERE p.sopra IS NOT NULL AND EXISTS (SELECT 1 FROM pos s WHERE s.position_id = p.sopra)
        GROUP BY p.sopra),
     unita AS (
       SELECT o.organization_unit_id AS id, o.organization_unit_parent_id AS sopra
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_is_active
          AND (o.organization_unit_effective_to IS NULL OR o.organization_unit_effective_to >= current_date)),
     albero AS (
       SELECT x.id, 1 AS livello FROM unita x
        WHERE x.sopra IS NULL OR NOT EXISTS (SELECT 1 FROM unita y WHERE y.id = x.sopra)
       UNION ALL
       SELECT x.id, a.livello + 1 FROM unita x JOIN albero a ON x.sopra = a.id WHERE a.livello < 50),
     anagrafica AS (
       SELECT upper(btrim(d.user_demographics_gender)) AS genere, d.user_demographics_birth_date AS nascita
         FROM persone pe JOIN sys.sys_user_demographics d ON d.user_demographics_user_id = pe.user_id),
     rapporti AS (
       SELECT DISTINCT ON (e.user_employment_user_id) e.user_employment_hire_date AS assunto
         FROM persone pe JOIN sys.sys_user_employment e ON e.user_employment_user_id = pe.user_id
        ORDER BY e.user_employment_user_id, e.user_employment_hire_date DESC NULLS LAST),
     contratti AS (
       SELECT c.user_contract_type AS tipo FROM persone pe
         JOIN sys.sys_user_contracts c ON c.user_contract_user_id = pe.user_id
        WHERE c.user_contract_status = 'ACTIVE')
     SELECT (SELECT count(*) FROM persone) AS active_people,
            (SELECT c FROM ex) AS former_employees,
            (SELECT count(*) FROM pos) AS active_positions,
            (SELECT count(*) FROM vacanti) AS vacant_positions,
            (SELECT count(*) FROM vacanti WHERE vacante_dal <= current_date - 90) AS vacant_over_90,
            (SELECT count(*) FROM unita) AS active_units,
            (SELECT max(livello) FROM albero) AS unit_levels,
            (SELECT count(*) FROM riporti) AS managers,
            (SELECT round(avg(n), 1) FROM riporti) AS reports_avg,
            (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY n) FROM riporti) AS reports_median,
            (SELECT max(n) FROM riporti) AS reports_max,
            (SELECT round(avg(extract(year FROM age(current_date, nascita)))::numeric, 1) FROM anagrafica WHERE nascita IS NOT NULL) AS age_avg,
            (SELECT round(avg(extract(epoch FROM age(current_date, assunto)) / 31557600.0)::numeric, 1) FROM rapporti WHERE assunto IS NOT NULL) AS tenure_avg,
            (SELECT count(*) FROM anagrafica WHERE genere IN ('MALE', 'M')) AS gender_male,
            (SELECT count(*) FROM anagrafica WHERE genere IN ('FEMALE', 'F')) AS gender_female,
            (SELECT count(*) FROM anagrafica WHERE genere IS NOT NULL AND genere <> '' AND genere NOT IN ('MALE', 'M', 'FEMALE', 'F')) AS gender_other,
            (SELECT count(*) FROM contratti WHERE tipo = 'fixed_term') AS fixed_term,
            (SELECT count(*) FROM contratti) AS employments`,
    [t],
  );
  const row = r.rows[0];
  if (!row) throw new Error("loadHeadcount: nessuna riga");
  return row;
}

export interface InterventionRow {
  id: string; indicator_id: string; title: string; plan: string; expected_effect: string; sources: string;
  affects_people: boolean; equity_check: string | null; alert_level: string | null; status: string;
  created_at: Date; queued_at: Date | null;
}

/** Gli interventi aperti del tenant: preparati dall'agente o in coda per la conferma di una persona. */
export async function loadOpenInterventions(q: Queryable, t: string): Promise<InterventionRow[]> {
  const r = await q.query<InterventionRow>(
    `SELECT cockpit_intervention_id AS id, cockpit_intervention_indicator_id AS indicator_id,
            cockpit_intervention_title AS title, cockpit_intervention_plan AS plan,
            cockpit_intervention_expected_effect AS expected_effect, cockpit_intervention_sources AS sources,
            cockpit_intervention_affects_people AS affects_people, cockpit_intervention_equity_check AS equity_check,
            cockpit_intervention_alert_level AS alert_level, cockpit_intervention_status AS status,
            created_at, cockpit_intervention_queued_at AS queued_at
       FROM sys.sys_cockpit_interventions
      WHERE cockpit_intervention_tenant_id = $1 AND cockpit_intervention_status IN ('PREPARATO', 'IN_CODA')
      ORDER BY created_at DESC`,
    [t],
  );
  return r.rows;
}
