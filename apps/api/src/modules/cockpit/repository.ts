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
import { personaInForza } from "../../lib/scope/persone.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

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
/**
 * Il catalogo degli strumenti. Con un modello (000564): gli strumenti del modello, con la squadra,
 * l'ordine e il parametro di volo del modello. Senza modello: gli strumenti dei codici dati, con la
 * squadra della loro colonna (il ruolo ghost che non ha ancora un cockpit).
 */
export async function loadCatalog(
  q: Queryable, tenantId: string, sel: { modelCode: string } | { codes: readonly string[] },
): Promise<CatalogRow[]> {
  const modelCode = "modelCode" in sel ? sel.modelCode : null;
  const codes = "codes" in sel ? [...sel.codes] : null;
  const r = await q.query<CatalogRow>(
    `SELECT i.cockpit_indicator_id AS indicator_id, i.cockpit_indicator_code AS code,
            COALESCE(sq.cockpit_squad_code, i.cockpit_indicator_squad) AS squad,
            COALESCE(mi.cockpit_model_indicator_order, i.cockpit_indicator_display_order) AS display_order,
            i.cockpit_indicator_unit AS unit, i.cockpit_indicator_polarity AS polarity,
            i.cockpit_indicator_cadence AS cadence,
            COALESCE(mi.cockpit_model_indicator_is_primary, i.cockpit_indicator_is_primary) AS is_primary,
            i.cockpit_indicator_name AS name, i.cockpit_indicator_definition AS definition,
            tn.text AS name_en, td.text AS definition_en, i.cockpit_indicator_sources AS sources,
            s.cockpit_threshold_id AS threshold_id, s.cockpit_threshold_status AS threshold_status,
            s.cockpit_threshold_amber_below AS amber_below, s.cockpit_threshold_red_below AS red_below,
            s.cockpit_threshold_amber_above AS amber_above, s.cockpit_threshold_red_above AS red_above,
            s.cockpit_threshold_rationale AS rationale, s.cockpit_threshold_approved_at AS approved_at
       FROM sys.sys_cockpit_indicators i
       LEFT JOIN sys.sys_cockpit_models cm ON cm.cockpit_model_code = $3
       LEFT JOIN sys.sys_cockpit_model_indicators mi
              ON mi.cockpit_model_id = cm.cockpit_model_id AND mi.cockpit_indicator_id = i.cockpit_indicator_id
       LEFT JOIN sys.sys_cockpit_squads sq ON sq.cockpit_squad_id = mi.cockpit_model_indicator_squad_id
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
            AND x.cockpit_threshold_valid_from <= ${OGGI_A_ROMA_SQL}
            AND (x.cockpit_threshold_valid_to IS NULL OR x.cockpit_threshold_valid_to >= ${OGGI_A_ROMA_SQL})
          ORDER BY (x.cockpit_threshold_status = 'APPROVATA') DESC, x.cockpit_threshold_valid_from DESC
          LIMIT 1) s ON true
      WHERE i.cockpit_indicator_is_active
        AND ($2::text[] IS NULL OR i.cockpit_indicator_code = ANY($2::text[]))
        AND ($3::text IS NULL OR mi.cockpit_indicator_id IS NOT NULL)
      ORDER BY sq.cockpit_squad_display_order NULLS FIRST, 4, i.cockpit_indicator_code`,
    [tenantId, codes, modelCode],
  );
  return r.rows;
}

export interface SquadRow { code: string; kind: string; name: string; name_en: string | null; display_order: number }

/** Le squadre di un modello di cockpit (000564), nell'ordine del modello, con l'inglese. */
export async function loadSquads(q: Queryable, modelCode: string): Promise<SquadRow[]> {
  const r = await q.query<SquadRow>(
    `SELECT s.cockpit_squad_code AS code, s.cockpit_squad_kind AS kind, s.cockpit_squad_name AS name,
            tn.text AS name_en, s.cockpit_squad_display_order AS display_order
       FROM sys.sys_cockpit_squads s
       JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = s.cockpit_squad_model_id
       LEFT JOIN sys.sys_reference_translations tn
              ON tn.entity_table = 'sys_cockpit_squads' AND tn.entity_id = s.cockpit_squad_id
             AND tn.field = 'name' AND tn.locale = 'en'
      WHERE m.cockpit_model_code = $1
      ORDER BY s.cockpit_squad_display_order, s.cockpit_squad_code`, [modelCode]);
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
                     AND ce.user_employment_termination_date <= ${OGGI_A_ROMA_SQL})`;

/**
 * Il perimetro di un cockpit di unità (C1 della costruzione, 2026-12-08): l'elenco delle unità
 * organizzative che guarda. `null` vuol dire tutto il tenant, ed è il cockpit HR.
 */
export type Scope = readonly string[] | null;

type Calculator = (q: Queryable, tenantId: string, scope: Scope) => Promise<Measure>;

/** Il perimetro nelle query: sempre il secondo parametro. */
const S = "$2::uuid[]";
/**
 * I filtri del perimetro con una sottoquery vogliono la colonna esterna qualificata con il suo
 * alias: un nome nudo che esiste anche nella sottoquery verrebbe letto come la colonna di quella
 * (revisione di #810, R11).
 */
function qualificata(filtro: string, col: string): true {
  if (!col.includes(".")) throw new Error(`${filtro}: colonna non qualificata (${col})`);
  return true;
}
/** La persona ha oggi un incarico attivo su una posizione di un'unità del perimetro. */
const PERSONA_IN = (col: string) => qualificata("PERSONA_IN", col) && `(${S} IS NULL OR EXISTS (
  SELECT 1 FROM sys.sys_user_position_assignments pa
    JOIN sys.sys_positions pp ON pp.position_id = pa.user_position_assignment_position_id
   WHERE pa.user_position_assignment_user_id = ${col} AND pa.user_position_assignment_status = 'ACTIVE'
     AND pa.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
     AND (pa.user_position_assignment_end_date IS NULL OR pa.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
     AND pp.position_organization_unit_id = ANY(${S})))`;
/** L'ultimo incarico della persona, anche chiuso, era nel perimetro: serve per chi è uscito. */
const ULTIMO_INCARICO_IN = (col: string) => qualificata("ULTIMO_INCARICO_IN", col) && `(${S} IS NULL OR (
  SELECT pp.position_organization_unit_id FROM sys.sys_user_position_assignments pa
    JOIN sys.sys_positions pp ON pp.position_id = pa.user_position_assignment_position_id
   WHERE pa.user_position_assignment_user_id = ${col}
   ORDER BY pa.user_position_assignment_start_date DESC NULLS LAST LIMIT 1) = ANY(${S}))`;
/**
 * La posizione sta in un'unità del perimetro. La colonna va sempre qualificata con l'alias della
 * tabella esterna: un `position_id` nudo, dentro la sottoquery, si legge come `sp.position_id` e il
 * filtro diventa vero per ogni riga (difetto visto dal vivo il 13/12/2026: quattro strumenti con i
 * numeri di tutta la banca in ogni cockpit di unità).
 */
const POSIZIONE_IN = (col: string) => {
  qualificata("POSIZIONE_IN", col);
  return `(${S} IS NULL OR EXISTS (
  SELECT 1 FROM sys.sys_positions sp WHERE sp.position_id = ${col} AND sp.position_organization_unit_id = ANY(${S})))`;
};
/** La colonna è l'unità della posizione. */
const UNITA_IN = (col: string) => `(${S} IS NULL OR ${col} = ANY(${S}))`;
/** Parametri della query: il perimetro solo quando la query lo usa. */
const par = (sql: string, t: string, s: Scope): unknown[] => (sql.includes("$2") ? [t, s] : [t]);

/** Quota delle posizioni critiche (attive) il cui miglior candidato è pronto ora. */
const criticalReadyNow: Calculator = async (q, t, s) => {
  const r = await q.query<RawMeasure>(
    `SELECT count(*) FILTER (WHERE best_readiness = 'READY_NOW') AS num, count(*) AS den
       FROM sys.v_critical_role_coverage_live v WHERE v.tenant_id = $1 AND ${POSIZIONE_IN("v.position_id")}`, [t, s]);
  return quota(r.rows[0]);
};

/**
 * Rapporti cessati negli ultimi 12 mesi sull'organico medio del periodo: la media fra l'organico
 * di un anno fa e quello di oggi, contando i rapporti in corso a quella data (utenze di servizio
 * escluse).
 */
const exitRate12m: Calculator = async (q, t, s) => {
  const r = await q.query<RawMeasure>(
    `WITH rapporti AS (
       SELECT e.user_employment_hire_date AS dal, e.user_employment_termination_date AS al
         FROM sys.sys_user_employment e
         JOIN sys.sys_users u ON u.user_id = e.user_employment_user_id
        WHERE e.user_employment_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE'
          AND ${ULTIMO_INCARICO_IN("u.user_id")})
     SELECT (SELECT count(*) FROM rapporti
              WHERE al > ${OGGI_A_ROMA_SQL} - 365 AND al <= ${OGGI_A_ROMA_SQL}) AS num,
            ((SELECT count(*) FROM rapporti
               WHERE (dal IS NULL OR dal <= ${OGGI_A_ROMA_SQL} - 365) AND (al IS NULL OR al > ${OGGI_A_ROMA_SQL} - 365))
           + (SELECT count(*) FROM rapporti
               WHERE (dal IS NULL OR dal <= ${OGGI_A_ROMA_SQL}) AND (al IS NULL OR al > ${OGGI_A_ROMA_SQL}))) / 2.0 AS den`,
    [t, s]);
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
          AND c.review_cycle_period_start <= ${OGGI_A_ROMA_SQL}
        ORDER BY (${OGGI_A_ROMA_SQL} BETWEEN c.review_cycle_period_start AND c.review_cycle_period_end) DESC,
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
      ORDER BY (${OGGI_A_ROMA_SQL} BETWEEN review_cycle_period_start AND review_cycle_period_end) DESC,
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
const goalsOverdue: Calculator = async (q, t, s) => {
  const r = await q.query<RawMeasure>(
    `SELECT count(*) FILTER (WHERE g.goal_due_date < ${OGGI_A_ROMA_SQL}) AS num, count(*) AS den
       FROM sys.sys_goals g
      WHERE g.goal_tenant_id = $1 AND g.goal_status NOT IN ('COMPLETED', 'CANCELLED')
        AND ${PERSONA_IN("g.goal_owner_user_id")}`, [t, s]);
  return quota(r.rows[0]);
};

/** Quota delle posizioni attive con un titolare in corso (incarico attivo, una persona in forza). */
const positionsFilled: Calculator = async (q, t, s) => {
  const r = await q.query<RawMeasure>(
    `SELECT count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM sys.sys_user_position_assignments a
                JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
               WHERE a.user_position_assignment_position_id = p.position_id
                 AND a.user_position_assignment_status = 'ACTIVE'
                 AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
                 AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
                 AND ${IN_FORZA})) AS num,
            count(*) AS den
       FROM sys.sys_positions p
      WHERE p.position_tenant_id = $1 AND p.position_is_active
        AND ${UNITA_IN("p.position_organization_unit_id")}`, [t, s]);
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

/** Un conteggio: zero è un valore vero, non una mancanza. La base, quando c'è, dice su quanti. */
function conto(r: RawMeasure | undefined): Measure {
  const num = n(r?.num) ?? 0;
  return {
    value: num, numerator: num, denominator: n(r?.den), reference: r?.ref ?? null, dataAsOf: r?.as_of ?? null,
    missingReason: null,
  };
}

/** Una media (giorni, riporti): senza niente da mediare il valore manca, non vale zero. */
function media(r: RawMeasure | undefined, decimali = 1): Measure {
  const val = n(r?.val);
  const f = 10 ** decimali;
  return {
    value: val === null ? null : Math.round(val * f) / f, numerator: null, denominator: n(r?.den),
    reference: r?.ref ?? null, dataAsOf: r?.as_of ?? null,
    missingReason: val === null ? "NESSUNA_BASE" : null,
  };
}

const uno = async (q: Queryable, sql: string, t: string, s: Scope = null): Promise<RawMeasure | undefined> =>
  (await q.query<RawMeasure>(sql, par(sql, t, s))).rows[0];

// ── Talenti e rimpiazzo ────────────────────────────────────────────────────────────────────

/** Posizioni critiche (attive) senza nessun candidato nel pool, a qualsiasi orizzonte. */
const criticalNoSuccessor: Calculator = async (q, t, s) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE candidates = 0) AS num, count(*) AS den
     FROM sys.v_critical_role_coverage_live v WHERE v.tenant_id = $1 AND ${POSIZIONE_IN("v.position_id")}`, t, s));

/** Giorni dall'ultimo calcolo salvato della copertura dei ruoli critici. */
const coverageCalcAge: Calculator = async (q, t) => media(await uno(q,
  `SELECT (${OGGI_A_ROMA_SQL} - (max(critical_role_coverage_computed_at) AT TIME ZONE 'Europe/Rome')::date) AS val, count(*) AS den,
          to_char(max(critical_role_coverage_computed_at) AT TIME ZONE 'Europe/Rome', 'YYYY-MM-DD') AS as_of
     FROM sys.sys_critical_role_coverage_status WHERE critical_role_coverage_status_tenant_id = $1`, t), 0);

/**
 * Persone in forza con rischio di uscita alto: SPENTO (giro 1 del ragionamento, decisione di Enzo
 * dell'8/12/2026). Il rischio calcolato non arrivava mai ad «alto»: l'indicatore dichiara di essere
 * spento invece di contare zero.
 */
const flightRiskHigh: Calculator = async () => ({
  value: null, numerator: null, denominator: null, reference: null, dataAsOf: null, missingReason: "GIUDIZIO_SPENTO",
});

/**
 * La matrice prestazione e potenziale dell'ultimo ciclo chiuso: le valutazioni concluse con le due
 * caselle, del periodo più recente già finito, delle persone oggi in forza.
 */
const nineBox = (prest: number, pot: number): Calculator => async (q, t) => conto(await uno(q,
  `WITH concluse AS (
     SELECT r.review_subject_user_id AS chi, r.review_performance_box AS pr, r.review_potential_box AS po,
            r.review_period_end AS fine
       FROM sys.sys_performance_reviews r
       JOIN sys.sys_users u ON u.user_id = r.review_subject_user_id
      WHERE r.review_tenant_id = $1 AND r.review_status IN ('COMPLETED', 'FINALIZED')
        AND r.review_performance_box IS NOT NULL AND r.review_potential_box IS NOT NULL
        AND r.review_period_end <= ${OGGI_A_ROMA_SQL} AND ${IN_FORZA}),
   ultimo AS (SELECT max(fine) AS fine FROM concluse)
   SELECT count(DISTINCT c.chi) FILTER (WHERE c.pr = ${prest} AND c.po = ${pot}) AS num,
          count(DISTINCT c.chi) AS den,
          to_char(min(ultimo.fine), 'YYYY') AS ref, to_char(min(ultimo.fine), 'YYYY-MM-DD') AS as_of
     FROM ultimo LEFT JOIN concluse c ON c.fine = ultimo.fine`, t));

// ── Competenze e formazione ────────────────────────────────────────────────────────────────

/** Quota delle posizioni coperte con requisiti critici il cui titolare ne manca almeno uno. */
const criticalGapPositions: Calculator = async (q, t, s) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE NOT cieca AND requisiti_critici_mancanti > 0) AS num,
          count(*) FILTER (WHERE NOT cieca) AS den
     FROM sys.v_positions_with_critical_skill_gap v WHERE v.tenant_id = $1 AND ${POSIZIONE_IN("v.position_id")}`, t, s));

/** Posizioni coperte senza requisiti critici: la lacuna lì non si può misurare. */
const positionsWithoutRequirements: Calculator = async (q, t, s) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE cieca) AS num, count(*) AS den
     FROM sys.v_positions_with_critical_skill_gap v WHERE v.tenant_id = $1 AND ${POSIZIONE_IN("v.position_id")}`, t, s));

/** Assegnazioni obbligatorie aperte, di persone in forza, oltre la scadenza. */
const mandatoryOverdue: Calculator = async (q, t, s) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE a.user_learning_assignment_deadline < ${OGGI_A_ROMA_SQL}) AS num, count(*) AS den
     FROM sys.sys_user_learning_assignments a
     JOIN sys.sys_users u ON u.user_id = a.user_learning_assignment_user_id
    WHERE a.user_learning_assignment_tenant_id = $1 AND a.user_learning_assignment_is_mandatory
      AND a.user_learning_assignment_status NOT IN ('COMPLETED', 'CANCELLED') AND ${IN_FORZA}
      AND ${PERSONA_IN("u.user_id")}`, t, s));

/** Certificazioni valide delle persone in forza che scadono nei prossimi 90 giorni. */
const certExpiring90d: Calculator = async (q, t, s) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE c.user_certification_expires_date <= ${OGGI_A_ROMA_SQL} + 90) AS num, count(*) AS den
     FROM sys.sys_user_certifications c
     JOIN sys.sys_users u ON u.user_id = c.user_certification_user_id
    WHERE c.user_certification_tenant_id = $1 AND ${IN_FORZA} AND ${PERSONA_IN("u.user_id")}
      AND (c.user_certification_expires_date IS NULL OR c.user_certification_expires_date >= ${OGGI_A_ROMA_SQL})`, t, s));

/** Quota delle assegnazioni formative completate sul totale (annullate escluse). */
const trainingCompletion: Calculator = async (q, t, s) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE la.user_learning_assignment_status = 'COMPLETED') AS num, count(*) AS den
     FROM sys.sys_user_learning_assignments la
    WHERE la.user_learning_assignment_tenant_id = $1 AND la.user_learning_assignment_status <> 'CANCELLED'
      AND ${PERSONA_IN("la.user_learning_assignment_user_id")}`, t, s));

// ── Obiettivi e valutazioni ────────────────────────────────────────────────────────────────

/** Sessioni di calibrazione con la data passata e mai chiuse. */
const calibrationsPastDate: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE calibration_session_scheduled_at < now()) AS num, count(*) AS den
     FROM sys.sys_calibration_sessions
    WHERE calibration_session_tenant_id = $1 AND calibration_session_status IN ('SCHEDULED', 'IN_PROGRESS')`, t));

/** Quota degli obiettivi numerici dell'anno in corso con almeno una misura nel loro periodo. */
const kpiMeasured: Calculator = async (q, t, s) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE EXISTS (
            SELECT 1 FROM sys.sys_kpi_measurements m
             WHERE m.kpi_measurement_tenant_id = k.kpi_target_tenant_id
               AND m.kpi_measurement_kpi_id = k.kpi_target_kpi_id
               AND m.kpi_measurement_position_id IS NOT DISTINCT FROM k.kpi_target_position_id
               AND m.kpi_measurement_user_id IS NOT DISTINCT FROM k.kpi_target_user_id
               AND m.kpi_measurement_period_start <= k.kpi_target_period_end
               AND m.kpi_measurement_period_end >= k.kpi_target_period_start)) AS num,
          count(*) AS den, to_char(${OGGI_A_ROMA_SQL}, 'YYYY') AS ref
     FROM sys.sys_kpi_targets k
    WHERE k.kpi_target_tenant_id = $1
      AND k.kpi_target_period_start <= make_date(extract(year FROM ${OGGI_A_ROMA_SQL})::int, 12, 31)
      AND k.kpi_target_period_end >= make_date(extract(year FROM ${OGGI_A_ROMA_SQL})::int, 1, 1)
      AND (${S} IS NULL OR ${POSIZIONE_IN("k.kpi_target_position_id")} OR ${PERSONA_IN("k.kpi_target_user_id")})`, t, s));

/** Quota degli obiettivi chiave attivi il cui periodo comprende oggi. */
const okrCurrent: Calculator = async (q, t) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE ${OGGI_A_ROMA_SQL} BETWEEN okr_period_start AND okr_period_end) AS num, count(*) AS den
     FROM sys.sys_okrs WHERE okr_tenant_id = $1 AND okr_status = 'ACTIVE'`, t));

// ── Selezione ──────────────────────────────────────────────────────────────────────────────

/** Giorni medi dall'apertura delle richieste di personale ancora aperte. */
const openRequisitionsAge: Calculator = async (q, t) => media(await uno(q,
  `SELECT avg(${OGGI_A_ROMA_SQL} - requisition_opened_on) AS val, count(*) AS den
     FROM sys.sys_job_requisitions
    WHERE requisition_tenant_id = $1 AND requisition_status = 'OPEN' AND requisition_opened_on IS NOT NULL`, t));

/** Posizioni attive senza titolare da oltre 90 giorni: lo stesso conto della striscia dell'organico. */
const vacantOver90d: Calculator = async (q, t, s) => {
  const h = await loadHeadcount(q, t, s);
  return conto({ num: h.vacant_over_90, den: h.vacant_positions });
};

/** Giorni medi fra apertura e chiusura delle richieste di personale coperte. */
const timeToFill: Calculator = async (q, t) => media(await uno(q,
  `SELECT avg(requisition_closed_on - requisition_opened_on) AS val, count(*) AS den
     FROM sys.sys_job_requisitions
    WHERE requisition_tenant_id = $1 AND requisition_status = 'FILLED'
      AND requisition_opened_on IS NOT NULL AND requisition_closed_on IS NOT NULL`, t));

/** Quota delle offerte concluse (accettate, rifiutate, scadute) che sono state accettate. */
const offerAcceptance: Calculator = async (q, t) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE offer_status = 'ACCEPTED') AS num, count(*) AS den
     FROM sys.sys_job_offers
    WHERE offer_tenant_id = $1 AND offer_status IN ('ACCEPTED', 'DECLINED', 'EXPIRED')`, t));

/** Candidature in corso: in screening, a colloquio o in offerta. */
const applicationsInProgress: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE application_stage IN ('SCREENING', 'INTERVIEWING', 'OFFER')) AS num, count(*) AS den
     FROM sys.sys_candidate_applications WHERE application_tenant_id = $1`, t));

// ── Organizzazione, cambiamento e clima ────────────────────────────────────────────────────

/** Riporti diretti medi dei responsabili con almeno un riporto: lo stesso conto della striscia. */
const spanOfControl: Calculator = async (q, t) => {
  const h = await loadHeadcount(q, t);
  return media({ num: null, den: h.managers, val: h.reports_avg });
};

/** Segnalazioni aperte degli agenti con gravità alta, contate per soggetto. */
const agentSignalsHigh: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(DISTINCT (agent_signal_subject_type, agent_signal_subject_id)) AS num, NULL::bigint AS den
     FROM sys.sys_agent_signals
    WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA' AND agent_signal_severity = 'HIGH'`, t));

/** Proposte dell'agente ancora in attesa oltre la scadenza (il tenant viene dalla conversazione). */
const agentProposalsExpired: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE p.agent_proposal_expires_at < now()) AS num, count(*) AS den
     FROM sys.sys_agent_proposals p
     JOIN sys.sys_agent_activities a ON a.agent_activity_id = p.agent_proposal_activity_id
     JOIN sys.sys_agent_conversations c ON c.agent_conversation_id = a.agent_activity_conversation_id
    WHERE c.agent_conversation_tenant_id = $1 AND p.agent_proposal_status = 'IN_ATTESA'`, t));

/** Scenari what-if aperti nel tenant. */
const openScenarios: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE scenario_status = 'APERTO') AS num, count(*) AS den
     FROM sys.sys_scenarios WHERE scenario_tenant_id = $1`, t));

/** Quota delle persone invitate che hanno risposto all'ultima rilevazione chiusa (la stessa del clima). */
const climateResponseRate: Calculator = async (q, t) => {
  const r = quota(await uno(q,
    `WITH ultima AS (
       SELECT s.survey_id, s.survey_title, s.survey_end_date, s.survey_total_invitations
         FROM sys.sys_surveys s
        WHERE s.survey_tenant_id = $1 AND s.survey_status = 'closed'
          AND EXISTS (SELECT 1 FROM sys.sys_survey_responses r
                       WHERE r.survey_response_survey_id = s.survey_id AND r.survey_response_rating_value IS NOT NULL)
        ORDER BY s.survey_end_date DESC NULLS LAST, s.created_at DESC
        LIMIT 1)
     SELECT (SELECT count(DISTINCT r.survey_response_subject_user_id) FROM sys.sys_survey_responses r
              WHERE r.survey_response_survey_id = ultima.survey_id) AS num,
            ultima.survey_total_invitations AS den, ultima.survey_title AS ref,
            to_char(ultima.survey_end_date, 'YYYY-MM-DD') AS as_of
       FROM ultima`, t));
  return r.denominator === null && r.reference === null ? { ...r, missingReason: "NESSUNA_RILEVAZIONE_CHIUSA" } : r;
};

// ── Processi e progetti ────────────────────────────────────────────────────────────────────

/** Processi attivi senza una posizione attiva che ne risponda. */
const processesWithoutOwner: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE NOT EXISTS (
            SELECT 1 FROM sys.sys_positions p
             WHERE p.position_id = tp.tenant_process_owner_position_id AND p.position_is_active)) AS num,
          count(*) AS den
     FROM sys.sys_tenant_processes tp WHERE tp.tenant_process_tenant_id = $1 AND tp.tenant_process_is_active`, t));

/** Processi attivi senza alcun KPI di riferimento nel modello da cui vengono. */
const processesWithoutKpi: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE NOT EXISTS (
            SELECT 1 FROM sys.sys_process_kpi_templates k
             WHERE k.process_kpi_template_process_id = tp.tenant_process_source_blueprint_process_id)) AS num,
          count(*) AS den
     FROM sys.sys_tenant_processes tp WHERE tp.tenant_process_tenant_id = $1 AND tp.tenant_process_is_active`, t));

/** Quota dei progetti attivi con la data di fine e almeno una fase. */
const projectsPlanned: Calculator = async (q, t, s) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE pr.project_ends_on IS NOT NULL AND EXISTS (
            SELECT 1 FROM sys.sys_project_phases f WHERE f.project_phase_project_id = pr.project_id)) AS num,
          count(*) AS den
     FROM sys.sys_projects pr WHERE pr.project_tenant_id = $1 AND pr.project_status = 'ACTIVE'
      AND ${UNITA_IN("pr.project_organization_unit_id")}`, t, s));

// ── Strumenti dei cockpit di unità (costruzione del 2026-12-08) ─────────────────────────────

/** Processi attivi del tenant il cui responsabile è una posizione del perimetro; la base è il tenant. */
const processesOwned: Calculator = async (q, t, s) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE ${POSIZIONE_IN("tp.tenant_process_owner_position_id")}) AS num, count(*) AS den
     FROM sys.sys_tenant_processes tp WHERE tp.tenant_process_tenant_id = $1 AND tp.tenant_process_is_active`, t, s));

/**
 * Ore di straordinario approvate (o già esportate e pagate) degli ultimi 90 giorni, divise per le
 * persone in forza del perimetro.
 */
const overtime90dPerHead: Calculator = async (q, t, s) => media(await uno(q,
  `WITH persone AS (
     SELECT u.user_id FROM sys.sys_users u WHERE u.user_tenant_id = $1 AND ${IN_FORZA} AND ${PERSONA_IN("u.user_id")})
   SELECT (SELECT COALESCE(sum(o.overtime_hours), 0) FROM sys.sys_overtime o JOIN persone pe ON pe.user_id = o.overtime_subject_user_id
            WHERE o.overtime_status IN ('APPROVED', 'EXPORTED', 'PAID')
              AND o.overtime_date > ${OGGI_A_ROMA_SQL} - 90 AND o.overtime_date <= ${OGGI_A_ROMA_SQL})
          / NULLIF((SELECT count(*) FROM persone), 0) AS val,
          (SELECT count(*) FROM persone) AS den`, t, s));

// ── Amministrazione e retribuzioni ─────────────────────────────────────────────────────────

/** Richieste di assenza ancora in attesa con la data di inizio già passata. */
const leavePendingStarted: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE request_start_date < ${OGGI_A_ROMA_SQL}) AS num, count(*) AS den
     FROM sys.sys_time_off_requests WHERE request_tenant_id = $1 AND request_status = 'PENDING'`, t));

/** Richieste approvate il cui effetto non è mai stato applicato. */
const approvedNotApplied: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) FILTER (WHERE approval_request_applied_at IS NULL) AS num, count(*) AS den
     FROM sys.sys_approval_requests WHERE approval_request_tenant_id = $1 AND approval_request_status = 'APPROVED'`, t));

/** Retribuzione del contratto attivo e fascia della posizione oggi tenuta, per le persone in forza. */
const RETRIBUZIONI = `
  WITH retribuzioni AS (
    SELECT DISTINCT ON (u.user_id) u.user_id, c.user_contract_gross_annual_salary AS lordo,
           c.user_contract_ccnl_level AS livello, b.compensation_band_min_eur AS minimo,
           upper(btrim(d.user_demographics_gender)) AS genere
      FROM sys.sys_users u
      JOIN sys.sys_user_contracts c ON c.user_contract_user_id = u.user_id AND c.user_contract_status = 'ACTIVE'
      LEFT JOIN sys.sys_user_demographics d ON d.user_demographics_user_id = u.user_id
      LEFT JOIN sys.sys_user_position_assignments a
             ON a.user_position_assignment_user_id = u.user_id AND a.user_position_assignment_status = 'ACTIVE'
            AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
            AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
      LEFT JOIN sys.sys_position_compensation_profiles pcp ON pcp.position_id = a.user_position_assignment_position_id
      LEFT JOIN sys.sys_compensation_bands b ON b.compensation_band_id = pcp.compensation_band_id
     WHERE u.user_tenant_id = $1 AND ${IN_FORZA} AND c.user_contract_gross_annual_salary > 0
     ORDER BY u.user_id, c.user_contract_start_date DESC NULLS LAST, b.compensation_band_min_eur DESC NULLS LAST)`;

/** Quota delle persone in forza pagate sotto il minimo della fascia della posizione. */
const payBelowBand: Calculator = async (q, t) => quota(await uno(q,
  `${RETRIBUZIONI}
   SELECT count(*) FILTER (WHERE lordo < minimo) AS num, count(*) AS den
     FROM retribuzioni WHERE minimo IS NOT NULL`, t));

/**
 * Divario retributivo uomini-donne, media dei livelli contrattuali pesata sulle persone: per ogni
 * livello con uomini e donne, (media uomini - media donne) / media uomini. Negativo: donne più alte.
 */
const genderPayGap: Calculator = async (q, t) => media(await uno(q,
  `${RETRIBUZIONI},
   livelli AS (
     SELECT livello, count(*) AS persone,
            avg(lordo) FILTER (WHERE genere IN ('MALE', 'M')) AS uomini,
            avg(lordo) FILTER (WHERE genere IN ('FEMALE', 'F')) AS donne
       FROM retribuzioni WHERE livello IS NOT NULL AND genere IN ('MALE', 'M', 'FEMALE', 'F')
      GROUP BY livello)
   SELECT sum((uomini - donne) / uomini * 100 * persone) / NULLIF(sum(persone), 0) AS val,
          sum(persone) AS den
     FROM livelli WHERE uomini > 0 AND donne IS NOT NULL`, t), 2);

/** Concessioni di ruolo con mandato senza un atto che le riconfermi. */
const mandatesToReconfirm: Calculator = async (q, t) => conto(await uno(q,
  `SELECT count(*) AS num, NULL::bigint AS den FROM sys.v_mandato_da_riconfermare WHERE tenant = $1`, t));

/**
 * Le eccezioni di conformità aperte: buste paga incoerenti con il contratto, straordinari non
 * autorizzati, persone senza secondo fattore, richieste privacy aperte. Le segnalazioni di illeciti
 * non entrano: sono in isolamento assoluto (ADR-0036 §5, #99 F4) e il loro numero lo conosce solo
 * la custodia; il cockpit non le legge, nemmeno per contarle.
 */
const complianceExceptions: Calculator = async (q, t) => conto(await uno(q,
  `SELECT (SELECT count(*) FROM sys.v_payslip_contract_mismatch v
             JOIN sys.sys_users u ON u.user_email = v.user_email WHERE u.user_tenant_id = $1)
        + (SELECT count(*) FROM sys.v_straordinari_non_autorizzati WHERE tenant_id = $1)
        + (SELECT count(*) FROM sys.v_persona_senza_secondo_fattore v
             JOIN sys.sys_users u ON u.user_id = v.user_id WHERE u.user_tenant_id = $1)
        + (SELECT count(*) FROM sys.sys_gdpr_requests
            WHERE gdpr_request_tenant_id = $1 AND gdpr_request_status NOT IN ('COMPLETED', 'DRY_RUN')) AS num,
          NULL::bigint AS den`, t));

/** Quota dei giorni persona degli ultimi 30 giorni in malattia, ferie o permesso. */
const absenceRate30d: Calculator = async (q, t, s) => quota(await uno(q,
  `SELECT count(*) FILTER (WHERE sa.attendance_status IN ('SICK', 'VACATION', 'PAID_LEAVE')) AS num, count(*) AS den,
          to_char(max(sa.attendance_date), 'YYYY-MM-DD') AS as_of
     FROM sys.sys_attendance sa
    WHERE sa.attendance_tenant_id = $1 AND sa.attendance_date > ${OGGI_A_ROMA_SQL} - 30 AND sa.attendance_date <= ${OGGI_A_ROMA_SQL}
      AND ${PERSONA_IN("sa.attendance_subject_user_id")}`, t, s));

/** I calcoli del cockpit HRMS_MANAGER: tutti i 39 strumenti del catalogo. */
export const CALCULATORS: Readonly<Record<string, Calculator>> = {
  "HR.TAL.CRITICAL_READY_NOW": criticalReadyNow,
  "HR.TAL.CRITICAL_NO_SUCCESSOR": criticalNoSuccessor,
  "HR.TAL.COVERAGE_CALC_AGE": coverageCalcAge,
  "HR.TAL.FLIGHT_RISK_HIGH": flightRiskHigh,
  "HR.TAL.EXIT_RATE_12M": exitRate12m,
  "HR.TAL.NINEBOX_TOP": nineBox(3, 3),
  "HR.TAL.NINEBOX_BOTTOM": nineBox(1, 1),
  "HR.COM.CRITICAL_GAP_POSITIONS": criticalGapPositions,
  "HR.COM.POSITIONS_WITHOUT_REQUIREMENTS": positionsWithoutRequirements,
  "HR.COM.MANDATORY_OVERDUE": mandatoryOverdue,
  "HR.COM.CERT_EXPIRING_90D": certExpiring90d,
  "HR.COM.TRAINING_COMPLETION": trainingCompletion,
  "HR.OBV.REVIEW_CYCLE_COMPLETION": reviewCycleCompletion,
  "HR.OBV.GOALS_OVERDUE": goalsOverdue,
  "HR.OBV.CALIBRATIONS_PAST_DATE": calibrationsPastDate,
  "HR.OBV.KPI_MEASURED": kpiMeasured,
  "HR.OBV.OKR_CURRENT": okrCurrent,
  "HR.SEL.OPEN_REQUISITIONS_AGE": openRequisitionsAge,
  "HR.SEL.VACANT_OVER_90D": vacantOver90d,
  "HR.SEL.TIME_TO_FILL": timeToFill,
  "HR.SEL.OFFER_ACCEPTANCE": offerAcceptance,
  "HR.SEL.APPLICATIONS_IN_PROGRESS": applicationsInProgress,
  "HR.ORG.POSITIONS_FILLED": positionsFilled,
  "HR.ORG.SPAN_OF_CONTROL": spanOfControl,
  "HR.ORG.AGENT_SIGNALS_HIGH": agentSignalsHigh,
  "HR.ORG.AGENT_PROPOSALS_EXPIRED": agentProposalsExpired,
  "HR.ORG.OPEN_SCENARIOS": openScenarios,
  "HR.ORG.CLIMATE_SCORE": climateScore,
  "HR.ORG.CLIMATE_RESPONSE_RATE": climateResponseRate,
  "HR.PRO.PROCESSES_WITHOUT_OWNER": processesWithoutOwner,
  "HR.PRO.PROCESSES_WITHOUT_KPI": processesWithoutKpi,
  "HR.PRO.PROJECTS_PLANNED": projectsPlanned,
  "HR.AMM.LEAVE_PENDING_STARTED": leavePendingStarted,
  "HR.AMM.APPROVED_NOT_APPLIED": approvedNotApplied,
  "HR.AMM.PAY_BELOW_BAND": payBelowBand,
  "HR.AMM.GENDER_PAY_GAP": genderPayGap,
  "HR.AMM.MANDATES_TO_RECONFIRM": mandatesToReconfirm,
  "HR.AMM.COMPLIANCE_EXCEPTIONS": complianceExceptions,
  "HR.AMM.ABSENCE_RATE_30D": absenceRate30d,
  "UNIT.PRO.PROCESSES_OWNED": processesOwned,
  "UNIT.AMM.OVERTIME_90D_PER_HEAD": overtime90dPerHead,
};

/**
 * Gli strumenti che sanno restringersi al perimetro di un'unità: quelli delle persone e delle
 * posizioni. Gli altri (scenari, mandati, catalogo dei processi, selezione, retribuzioni) parlano
 * del tenant e restano del solo cockpit HR; in un cockpit di unità dicono PERIMETRO_NON_SUPPORTATO.
 */
export const SCOPED: ReadonlySet<string> = new Set([
  "HR.TAL.CRITICAL_READY_NOW", "HR.TAL.CRITICAL_NO_SUCCESSOR", "HR.TAL.FLIGHT_RISK_HIGH", "HR.TAL.EXIT_RATE_12M",
  "HR.COM.CRITICAL_GAP_POSITIONS", "HR.COM.POSITIONS_WITHOUT_REQUIREMENTS", "HR.COM.MANDATORY_OVERDUE",
  "HR.COM.CERT_EXPIRING_90D", "HR.COM.TRAINING_COMPLETION", "HR.OBV.GOALS_OVERDUE", "HR.OBV.KPI_MEASURED",
  "HR.SEL.VACANT_OVER_90D", "HR.ORG.POSITIONS_FILLED", "HR.AMM.ABSENCE_RATE_30D", "HR.PRO.PROJECTS_PLANNED",
  "UNIT.PRO.PROCESSES_OWNED", "UNIT.AMM.OVERTIME_90D_PER_HEAD",
]);

/**
 * Gli strumenti che misurano valutazioni e obiettivi delle persone (classe EVALUATION) e il
 * numero di persone sotto il quale, in un cockpit di unità, la loro quota diventa quasi
 * individuale per chi le vede mascherate (revisione di #785, nota N8).
 */
export const VALUTAZIONI: ReadonlySet<string> = new Set([
  "HR.OBV.GOALS_OVERDUE", "HR.OBV.KPI_MEASURED",
  // la prontezza dei successori è una valutazione (classe EVALUATION): ristretta a un'unità di poche
  // persone parla di una sola posizione critica (revisione di #810, R4)
  "HR.TAL.CRITICAL_READY_NOW", "HR.TAL.CRITICAL_NO_SUCCESSOR",
]);
export const GRUPPO_MINIMO = 5;

/**
 * Gli strumenti di un ruolo ghost che non ha ancora un cockpit: quelli che sanno restringersi al
 * perimetro, senza il rischio di uscita (spento per tutti da Enzo l'8/12/2026, come nei modelli
 * delle unità di 000564).
 */
export const PERSONE_SENZA_MODELLO: ReadonlySet<string> = new Set(
  [...SCOPED].filter((c) => c !== "HR.TAL.FLIGHT_RISK_HIGH"),
);

export interface GhostScopeRow {
  ghost_unit_id: string; ghost_code: string; ghost_name: string; ghost_kind: string;
  source_unit_id: string | null; unit_ids: string[];
}

/**
 * Il perimetro di un ruolo ghost aperto del tenant: il sottoalbero attivo della sua unità di origine;
 * per il Capo filiale (che non ha un'unità propria) i sottoalberi delle filiali che serve.
 * `null` se il ruolo non c'è o è chiuso.
 */
export async function loadGhostScope(q: Queryable, t: string, ghostCode: string): Promise<GhostScopeRow | null> {
  const r = await q.query<GhostScopeRow>(
    `WITH RECURSIVE g AS (
       SELECT g.ghost_unit_id, g.ghost_unit_code, g.ghost_unit_name, g.ghost_unit_kind,
              g.ghost_unit_source_unit_id, g.ghost_unit_source_parent_id
         FROM sys.sys_ghost_units g
        WHERE g.ghost_unit_tenant_id = $1 AND g.ghost_unit_code = $2 AND g.ghost_unit_valid_to IS NULL),
     radici AS (
       SELECT g.ghost_unit_source_unit_id AS id FROM g WHERE g.ghost_unit_kind <> 'FILIALE' AND g.ghost_unit_source_unit_id IS NOT NULL
       UNION
       SELECT f.unit_id FROM g JOIN sys.v_ghost_filiali_servite f
           ON g.ghost_unit_kind = 'FILIALE' AND f.tenant_id = $1 AND f.ghost_parent_unit_id = g.ghost_unit_source_parent_id),
     attive AS (
       SELECT o.organization_unit_id AS id, o.organization_unit_parent_id AS sopra
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_is_active
          AND (o.organization_unit_effective_to IS NULL OR o.organization_unit_effective_to >= ${OGGI_A_ROMA_SQL})),
     albero AS (
       SELECT a.id, 0 AS prof FROM attive a JOIN radici r ON r.id = a.id
       UNION
       SELECT a.id, al.prof + 1 FROM attive a JOIN albero al ON a.sopra = al.id WHERE al.prof < 50)
     SELECT g.ghost_unit_id, g.ghost_unit_code AS ghost_code, g.ghost_unit_name AS ghost_name,
            g.ghost_unit_kind AS ghost_kind, g.ghost_unit_source_unit_id AS source_unit_id,
            COALESCE((SELECT array_agg(DISTINCT id) FROM albero), '{}')::text[] AS unit_ids
       FROM g`,
    [t, ghostCode]);
  return r.rows[0] ?? null;
}

export interface HolderRow { user_id: string; name: string; unit_name: string }

/**
 * Chi tiene il ruolo (C5, «come lo vede»): chi dirige un'unità in testa al perimetro, cioè
 * un'unità del perimetro il cui padre ne è fuori. Per una divisione è il suo direttore, per il
 * Capo filiale il responsabile di ogni filiale servita. Solo persone in forza, in ordine di cognome.
 */
export async function loadHolders(q: Queryable, t: string, unitIds: string[]): Promise<HolderRow[]> {
  if (unitIds.length === 0) return [];
  const r = await q.query<HolderRow>(
    `SELECT DISTINCT ON (u.user_last_name, u.user_first_name, u.user_id)
            u.user_id,
            CASE WHEN u.user_last_name IS NOT NULL AND u.user_first_name IS NOT NULL
                   THEN u.user_last_name || ', ' || u.user_first_name
                 ELSE u.user_display_name END AS name,
            o.organization_unit_name AS unit_name
       FROM sys.sys_organization_units o
       JOIN sys.sys_users u ON u.user_id = o.organization_unit_manager_user_id AND u.user_tenant_id = $1
      WHERE o.organization_unit_tenant_id = $1
        AND o.organization_unit_id = ANY($2::uuid[])
        AND (o.organization_unit_parent_id IS NULL OR NOT (o.organization_unit_parent_id = ANY($2::uuid[])))
        AND ${personaInForza("u")}
      ORDER BY u.user_last_name, u.user_first_name, u.user_id, o.organization_unit_name`,
    [t, unitIds]);
  return r.rows;
}

/**
 * Il perimetro del ruolo visto da una persona che lo tiene: le unità del perimetro che dirige e il
 * loro sottoalbero dentro il perimetro (la sua catena, ADR-0036). Vuoto se non ne dirige nessuna.
 */
export function holderScope(rows: { id: string; parent: string | null; manager: string | null }[], userId: string): string[] {
  const figli = new Map<string, string[]>();
  for (const r of rows) if (r.parent) figli.set(r.parent, [...(figli.get(r.parent) ?? []), r.id]);
  const visti = new Set<string>();
  const coda = rows.filter((r) => r.manager === userId).map((r) => r.id);
  while (coda.length > 0) {
    const id = coda.pop()!;
    if (visti.has(id)) continue;
    visti.add(id);
    coda.push(...(figli.get(id) ?? []));
  }
  return [...visti];
}

/** Le unità del perimetro con il padre e chi le dirige: servono a {@link holderScope}. */
export async function loadScopeUnits(q: Queryable, t: string, unitIds: string[]): Promise<{ id: string; parent: string | null; manager: string | null }[]> {
  if (unitIds.length === 0) return [];
  const r = await q.query<{ id: string; parent: string | null; manager: string | null }>(
    `SELECT o.organization_unit_id::text AS id, o.organization_unit_parent_id::text AS parent,
            o.organization_unit_manager_user_id::text AS manager
       FROM sys.sys_organization_units o
      WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_id = ANY($2::uuid[])`,
    [t, unitIds]);
  return r.rows;
}

export interface UnitKpiRow {
  target_id: string; kpi_id: string; kpi_code: string; name: string; name_en: string | null;
  unit: string | null; polarity: string | null; position_code: string; position_title: string;
  unit_name: string | null; target: string; minimum: string | null; stretch: string | null;
  period_start: string; period_end: string; value: string | null; measured_period: string | null;
  recorded_at: Date | null; history: { period: string; value: number }[];
  squad: string; is_primary: boolean; display_order: number;
}

/**
 * Gli obiettivi di business in vigore oggi sulle posizioni attive del perimetro, con l'ultima misura
 * della stessa posizione e le misure degli ultimi 12 mesi. L'unità di misura è quella dell'obiettivo,
 * altrimenti quella dell'indicatore. La squadra e il parametro di volo vengono dall'aggancio nel
 * cockpit del tenant (000564); un obiettivo senza aggancio va negli «Obiettivi dell'unità», oppure
 * resta fuori se il modello mostra solo gli agganciati (vertice, direzione generale).
 */
export async function loadUnitKpis(
  q: Queryable, t: string, s: readonly string[], deploymentId: string | null, soloAgganciati: boolean,
): Promise<UnitKpiRow[]> {
  const r = await q.query<UnitKpiRow>(
    `SELECT k.kpi_target_id AS target_id, d.kpi_definition_id AS kpi_id, d.kpi_definition_code AS kpi_code,
            d.kpi_definition_name AS name, tn.text AS name_en,
            COALESCE(k.kpi_target_unit, d.kpi_definition_unit) AS unit, d.kpi_definition_polarity AS polarity,
            p.position_code, p.position_title, o.organization_unit_name AS unit_name,
            k.kpi_target_target_value::text AS target, k.kpi_target_minimum_value::text AS minimum,
            k.kpi_target_stretch_value::text AS stretch,
            to_char(k.kpi_target_period_start, 'YYYY-MM-DD') AS period_start,
            to_char(k.kpi_target_period_end, 'YYYY-MM-DD') AS period_end,
            ul.value, ul.measured_period, ul.recorded_at,
            COALESCE(st.history, '[]'::json) AS history,
            COALESCE(sq.cockpit_squad_code, 'OBIETTIVI_UNITA') AS squad,
            COALESCE(ag.cockpit_deployment_kpi_is_primary, false) AS is_primary,
            COALESCE(ag.cockpit_deployment_kpi_order, 0) AS display_order
       FROM sys.sys_kpi_targets k
       JOIN sys.sys_kpi_definitions d ON d.kpi_definition_id = k.kpi_target_kpi_id
       JOIN sys.sys_positions p ON p.position_id = k.kpi_target_position_id AND p.position_is_active
       LEFT JOIN sys.sys_organization_units o ON o.organization_unit_id = p.position_organization_unit_id
       LEFT JOIN sys.sys_cockpit_deployment_kpis ag
              ON ag.cockpit_deployment_id = $3::uuid AND ag.cockpit_deployment_kpi_definition_id = d.kpi_definition_id
       LEFT JOIN sys.sys_cockpit_squads sq ON sq.cockpit_squad_id = ag.cockpit_deployment_kpi_squad_id
       LEFT JOIN sys.sys_reference_translations tn
              ON tn.entity_table = 'sys_kpi_definitions' AND tn.entity_id = d.kpi_definition_id
             AND tn.field = 'name' AND tn.locale = 'en'
       LEFT JOIN LATERAL (
         SELECT m.kpi_measurement_value::text AS value, to_char(m.kpi_measurement_period_start, 'YYYY-MM') AS measured_period,
                m.kpi_measurement_recorded_at AS recorded_at
           FROM sys.sys_kpi_measurements m
          WHERE m.kpi_measurement_tenant_id = $1 AND m.kpi_measurement_kpi_id = k.kpi_target_kpi_id
            AND m.kpi_measurement_position_id = k.kpi_target_position_id
            AND m.kpi_measurement_period_start <= ${OGGI_A_ROMA_SQL}
          ORDER BY m.kpi_measurement_period_start DESC LIMIT 1) ul ON true
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object('period', x.periodo, 'value', x.valore) ORDER BY x.periodo) AS history
           FROM (SELECT to_char(m.kpi_measurement_period_start, 'YYYY-MM') AS periodo, m.kpi_measurement_value::float8 AS valore
                   FROM sys.sys_kpi_measurements m
                  WHERE m.kpi_measurement_tenant_id = $1 AND m.kpi_measurement_kpi_id = k.kpi_target_kpi_id
                    AND m.kpi_measurement_position_id = k.kpi_target_position_id
                    AND m.kpi_measurement_period_start <= ${OGGI_A_ROMA_SQL}
                  ORDER BY m.kpi_measurement_period_start DESC LIMIT 12) x) st ON true
      WHERE k.kpi_target_tenant_id = $1 AND k.kpi_target_position_id IS NOT NULL
        AND k.kpi_target_period_start <= ${OGGI_A_ROMA_SQL} AND k.kpi_target_period_end >= ${OGGI_A_ROMA_SQL}
        AND p.position_organization_unit_id = ANY($2::uuid[])
        AND (NOT $4::boolean OR ag.cockpit_deployment_kpi_id IS NOT NULL)
      ORDER BY sq.cockpit_squad_display_order NULLS LAST, ag.cockpit_deployment_kpi_order NULLS LAST,
               o.organization_unit_name NULLS LAST, p.position_code, d.kpi_definition_code`,
    [t, s, deploymentId, soloAgganciati]);
  return r.rows;
}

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
export async function loadHeadcount(q: Queryable, t: string, s: Scope = null): Promise<HeadcountRow> {
  const r = await q.query<HeadcountRow>(
    `WITH RECURSIVE persone AS (
       SELECT u.user_id FROM sys.sys_users u WHERE u.user_tenant_id = $1 AND ${IN_FORZA} AND ${PERSONA_IN("u.user_id")}),
     ex AS (
       SELECT count(*) AS c FROM sys.sys_users u
        WHERE u.user_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE' AND ${ULTIMO_INCARICO_IN("u.user_id")}
          AND (u.user_status = 'DEACTIVATED'
               OR EXISTS (SELECT 1 FROM sys.sys_user_employment ce
                           WHERE ce.user_employment_user_id = u.user_id
                             AND ce.user_employment_termination_date <= ${OGGI_A_ROMA_SQL}))),
     pos AS (
       SELECT p.position_id, p.position_reports_to_position_id AS sopra,
              COALESCE(p.position_effective_from, (p.created_at AT TIME ZONE 'Europe/Rome')::date) AS dal
         FROM sys.sys_positions p WHERE p.position_tenant_id = $1 AND p.position_is_active
          AND ${UNITA_IN("p.position_organization_unit_id")}),
     titolari AS (
       SELECT DISTINCT a.user_position_assignment_position_id AS position_id
         FROM sys.sys_user_position_assignments a
         JOIN persone pe ON pe.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_status = 'ACTIVE'
          AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
          AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})),
     vacanti AS (
       SELECT p.position_id,
              COALESCE((SELECT max(a.user_position_assignment_end_date) FROM sys.sys_user_position_assignments a
                         WHERE a.user_position_assignment_position_id = p.position_id
                           AND a.user_position_assignment_end_date < ${OGGI_A_ROMA_SQL}), p.dal) AS vacante_dal
         FROM pos p WHERE NOT EXISTS (SELECT 1 FROM titolari ti WHERE ti.position_id = p.position_id)),
     riporti AS (
       SELECT p.sopra, count(*) AS n FROM pos p
        WHERE p.sopra IS NOT NULL AND EXISTS (SELECT 1 FROM pos s WHERE s.position_id = p.sopra)
        GROUP BY p.sopra),
     unita AS (
       SELECT o.organization_unit_id AS id, o.organization_unit_parent_id AS sopra
         FROM sys.sys_organization_units o
        WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_is_active
          AND (o.organization_unit_effective_to IS NULL OR o.organization_unit_effective_to >= ${OGGI_A_ROMA_SQL})
          AND ${UNITA_IN("o.organization_unit_id")}),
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
            (SELECT count(*) FROM vacanti WHERE vacante_dal <= ${OGGI_A_ROMA_SQL} - 90) AS vacant_over_90,
            (SELECT count(*) FROM unita) AS active_units,
            (SELECT max(livello) FROM albero) AS unit_levels,
            (SELECT count(*) FROM riporti) AS managers,
            (SELECT round(avg(n), 1) FROM riporti) AS reports_avg,
            (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY n) FROM riporti) AS reports_median,
            (SELECT max(n) FROM riporti) AS reports_max,
            (SELECT round(avg(extract(year FROM age(${OGGI_A_ROMA_SQL}, nascita)))::numeric, 1) FROM anagrafica WHERE nascita IS NOT NULL) AS age_avg,
            (SELECT round(avg(extract(epoch FROM age(${OGGI_A_ROMA_SQL}, assunto)) / 31557600.0)::numeric, 1) FROM rapporti WHERE assunto IS NOT NULL) AS tenure_avg,
            (SELECT count(*) FROM anagrafica WHERE genere IN ('MALE', 'M')) AS gender_male,
            (SELECT count(*) FROM anagrafica WHERE genere IN ('FEMALE', 'F')) AS gender_female,
            (SELECT count(*) FROM anagrafica WHERE genere IS NOT NULL AND genere <> '' AND genere NOT IN ('MALE', 'M', 'FEMALE', 'F')) AS gender_other,
            (SELECT count(*) FROM contratti WHERE tipo = 'fixed_term') AS fixed_term,
            (SELECT count(*) FROM contratti) AS employments`,
    [t, s],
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

// ── I cockpit dei ruoli ghost del tenant (mig 000548) ──────────────────────────────────────────

export interface CockpitRoleRow {
  ghost_code: string;
  ghost_name: string;
  ghost_kind: string;
  ghost_level: number;
  ghost_open: boolean;
  deployment_id: string | null;
  model_code: string | null;
  model_name: string | null;
  model_name_en: string | null;
  status: string | null;
  changed_at: Date | null;
  changed_by: string | null;
}

/**
 * Le unità ghost aperte del tenant con il cockpit vivo agganciato (quello non RITIRATO; se c'è
 * solo uno ritirato, si mostra l'ultimo ritirato). Il legame è il codice dell'unità, che resta
 * uguale quando l'unità si chiude e si riapre (000523). Un cockpit vivo il cui codice non ha più
 * un'unità aperta (l'unità è uscita o ha cambiato codice) resta in elenco, con i dati dell'ultima
 * unità di quel codice e ghost_open falso, così si può ritirare.
 */
export async function loadCockpitRoles(q: Queryable, t: string): Promise<CockpitRoleRow[]> {
  const r = await q.query<CockpitRoleRow>(
    `SELECT g.ghost_unit_code AS ghost_code, g.ghost_unit_name AS ghost_name,
            g.ghost_unit_kind AS ghost_kind, g.ghost_unit_level AS ghost_level, g.aperta AS ghost_open,
            d.cockpit_deployment_id AS deployment_id, m.cockpit_model_code AS model_code,
            m.cockpit_model_name AS model_name, tn.text AS model_name_en,
            d.cockpit_deployment_status AS status, d.cockpit_deployment_changed_at AS changed_at,
            CASE WHEN u.user_id IS NULL THEN NULL
                 WHEN u.user_last_name IS NOT NULL AND u.user_first_name IS NOT NULL
                   THEN u.user_last_name || ', ' || u.user_first_name
                 ELSE u.user_display_name END AS changed_by
       FROM (
         SELECT DISTINCT ON (u.ghost_unit_code) u.*, (u.ghost_unit_valid_to IS NULL) AS aperta
           FROM sys.sys_ghost_units u
          WHERE u.ghost_unit_tenant_id = $1
            AND (u.ghost_unit_valid_to IS NULL OR EXISTS (
                 SELECT 1 FROM sys.sys_cockpit_deployments v
                  WHERE v.cockpit_deployment_tenant_id = u.ghost_unit_tenant_id
                    AND v.cockpit_deployment_ghost_code = u.ghost_unit_code
                    AND v.cockpit_deployment_status <> 'RITIRATO'))
          ORDER BY u.ghost_unit_code, (u.ghost_unit_valid_to IS NULL) DESC, u.ghost_unit_valid_from DESC) g
       LEFT JOIN LATERAL (
         SELECT x.* FROM sys.sys_cockpit_deployments x
          WHERE x.cockpit_deployment_tenant_id = g.ghost_unit_tenant_id
            AND x.cockpit_deployment_ghost_code = g.ghost_unit_code
          ORDER BY (x.cockpit_deployment_status <> 'RITIRATO') DESC, x.cockpit_deployment_changed_at DESC
          LIMIT 1) d ON true
       LEFT JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = d.cockpit_deployment_model_id
       LEFT JOIN sys.sys_reference_translations tn
              ON tn.entity_table = 'sys_cockpit_models' AND tn.entity_id = m.cockpit_model_id
             AND tn.field = 'name' AND tn.locale = 'en'
       LEFT JOIN sys.sys_users u ON u.user_id = d.cockpit_deployment_changed_by
      ORDER BY g.aperta DESC, g.ghost_unit_level, g.ghost_unit_kind DESC, g.ghost_unit_code`,
    [t],
  );
  return r.rows;
}

export interface GhostDeploymentRow {
  deployment_id: string; model_code: string; status: string; model_scope: string; kpi_mode: string;
}

/** Il cockpit vivo (non ritirato) di un ruolo ghost del tenant, se c'è. */
export async function findGhostDeployment(q: Queryable, t: string, ghostCode: string): Promise<GhostDeploymentRow | null> {
  const r = await q.query<GhostDeploymentRow>(
    `SELECT d.cockpit_deployment_id AS deployment_id, m.cockpit_model_code AS model_code,
            d.cockpit_deployment_status AS status, m.cockpit_model_scope AS model_scope,
            m.cockpit_model_kpi_mode AS kpi_mode
       FROM sys.sys_cockpit_deployments d
       JOIN sys.sys_cockpit_models m ON m.cockpit_model_id = d.cockpit_deployment_model_id
      WHERE d.cockpit_deployment_tenant_id = $1 AND d.cockpit_deployment_ghost_code = $2
        AND d.cockpit_deployment_status <> 'RITIRATO'`, [t, ghostCode]);
  return r.rows[0] ?? null;
}

export interface DeploymentRow { tenant_id: string; status: string; ghost_open: boolean }

export async function findDeployment(q: Queryable, id: string): Promise<DeploymentRow | null> {
  const r = await q.query<DeploymentRow>(
    `SELECT d.cockpit_deployment_tenant_id AS tenant_id, d.cockpit_deployment_status AS status,
            EXISTS (SELECT 1 FROM sys.sys_ghost_units g
                     WHERE g.ghost_unit_tenant_id = d.cockpit_deployment_tenant_id
                       AND g.ghost_unit_code = d.cockpit_deployment_ghost_code
                       AND g.ghost_unit_valid_to IS NULL) AS ghost_open
       FROM sys.sys_cockpit_deployments d WHERE d.cockpit_deployment_id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}

/**
 * Il passaggio di stato, solo se lo stato è ancora quello che la persona ha visto. Il trigger di
 * 000548 ricontrolla il passaggio e la persona, e scrive la storia. Restituisce false se lo stato
 * era cambiato nel frattempo.
 */
export async function changeDeploymentStatus(
  q: Queryable, id: string, from: string, to: string, by: string, note: string | null,
): Promise<boolean> {
  const r = await q.query(
    `UPDATE sys.sys_cockpit_deployments
        SET cockpit_deployment_status = $3, cockpit_deployment_changed_by = $4,
            cockpit_deployment_changed_at = now(), cockpit_deployment_note = $5, updated_at = now()
      WHERE cockpit_deployment_id = $1 AND cockpit_deployment_status = $2`,
    [id, from, to, by, note],
  );
  return (r.rowCount ?? 0) === 1;
}
