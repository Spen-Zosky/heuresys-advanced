/**
 * apps/api/src/modules/contesti/repository.ts — le letture della sezione «Risorse Umane» dei contesti.
 *
 * Cinque letture del tenant, tutte in sola lettura, poi il service le raccoglie per perimetro: le unità
 * dell'albero, una riga per persona in forza con le sue misure, le certificazioni critiche, le posizioni
 * (vacanti, critiche, riporti), le uscite dell'anno con l'ultima unità. Leggere una volta il tenant e
 * contare in memoria permette di dare con gli stessi numeri il contesto, l'azienda accanto e il
 * confronto fra le unità, senza dieci giri di query per ogni pagina.
 *
 * «Persona in forza» è la stessa regola del cockpit (`personaInForza`): non di servizio, non disattivata,
 * senza una cessazione già avvenuta. Le misure retributive e le valutazioni si leggono SOLO se chi guarda
 * le vede: altrimenti la colonna esce nulla e il database non le tocca (ADR-0032, come i cruscotti).
 */
import type { Pool, PoolClient } from "pg";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

type Queryable = Pool | PoolClient;

const IN_FORZA = `u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
  AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ce
                   WHERE ce.user_employment_user_id = u.user_id
                     AND ce.user_employment_termination_date <= ${OGGI_A_ROMA_SQL})`;

const ETICHETTA = `COALESCE(NULLIF(concat_ws(', ', NULLIF(trim(u.user_last_name), ''), NULLIF(trim(u.user_first_name), '')), ''), u.user_display_name)`;

export interface UnitaRow { id: string; padre: string | null; codice: string | null; nome: string; tipo: string | null; relazione: string | null }

export async function caricaUnita(q: Queryable, t: string): Promise<UnitaRow[]> {
  const r = await q.query<UnitaRow>(
    `SELECT o.organization_unit_id AS id, o.organization_unit_parent_id AS padre, o.organization_unit_code AS codice,
            o.organization_unit_name AS nome, o.organization_unit_type AS tipo, o.organization_unit_relation AS relazione
       FROM sys.sys_organization_units o
      WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_is_active`, [t]);
  return r.rows;
}

export interface PersonaRow {
  id: string; etichetta: string; unita: string | null; genere: string | null;
  eta: string | null; anzianita: string | null; assunto_12m: boolean;
  ore_str_90: string; ore_str_prec_90: string; ore_str_365: string; malattia_365: string; giorni_365: string;
  malattia_prec_365: string; giorni_prec_365: string; remoto_90: string; giorni_90: string; ferie_365: string;
  rischio: string | null; rischio_il: string | null; talento: string | null;
  obblig_scaduti: string; lacuna_rilevante: boolean;
  umore: string | null; carico: string | null; clima_risposte: string;
  voto: string | null; lordo: string | null; livello: string | null;
}

/**
 * Una riga per persona in forza. `$2` = vede le retribuzioni, `$3` = vede le valutazioni: a false
 * la sottoquery non gira (CASE valuta solo il ramo scelto, e il parametro è costante nella query).
 * Il clima è la media delle rilevazioni brevi dei 90 giorni che finiscono all'ultima rilevazione del
 * tenant: un dato vecchio si mostra con la sua data, non sparisce.
 */
export async function caricaPersone(q: Queryable, t: string, retribuzioni: boolean, valutazioni: boolean): Promise<PersonaRow[]> {
  const r = await q.query<PersonaRow>(
    `WITH persone AS (
       SELECT DISTINCT ON (u.user_id) u.user_id, ${ETICHETTA} AS etichetta, pos.position_organization_unit_id AS unita
         FROM sys.sys_users u
         LEFT JOIN sys.sys_user_position_assignments a
                ON a.user_position_assignment_user_id = u.user_id AND a.user_position_assignment_status = 'ACTIVE'
               AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
               AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
         LEFT JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
        WHERE u.user_tenant_id = $1 AND ${IN_FORZA}
        ORDER BY u.user_id, (a.user_position_assignment_kind = 'PRIMARY') DESC NULLS LAST, a.user_position_assignment_start_date),
     presenze AS (
       SELECT x.attendance_subject_user_id AS chi,
              count(*) AS giorni_365,
              count(*) FILTER (WHERE x.attendance_status = 'SICK') AS malattia_365,
              count(*) FILTER (WHERE x.attendance_status = 'VACATION') AS ferie_365,
              count(*) FILTER (WHERE x.attendance_date > ${OGGI_A_ROMA_SQL} - 90) AS giorni_90,
              count(*) FILTER (WHERE x.attendance_date > ${OGGI_A_ROMA_SQL} - 90 AND x.attendance_status = 'REMOTE') AS remoto_90
         FROM sys.sys_attendance x
        WHERE x.attendance_tenant_id = $1 AND x.attendance_date > ${OGGI_A_ROMA_SQL} - 365 AND x.attendance_date <= ${OGGI_A_ROMA_SQL}
        GROUP BY 1),
     presenze_prec AS (
       SELECT x.attendance_subject_user_id AS chi,
              count(*) AS giorni_prec_365,
              count(*) FILTER (WHERE x.attendance_status = 'SICK') AS malattia_prec_365
         FROM sys.sys_attendance x
        WHERE x.attendance_tenant_id = $1 AND x.attendance_date > ${OGGI_A_ROMA_SQL} - 730 AND x.attendance_date <= ${OGGI_A_ROMA_SQL} - 365
        GROUP BY 1),
     straordinari AS (
       SELECT o.overtime_subject_user_id AS chi,
              coalesce(sum(o.overtime_hours), 0) AS ore_365,
              coalesce(sum(o.overtime_hours) FILTER (WHERE o.overtime_date > ${OGGI_A_ROMA_SQL} - 90), 0) AS ore_90,
              coalesce(sum(o.overtime_hours) FILTER (WHERE o.overtime_date > ${OGGI_A_ROMA_SQL} - 180
                                                       AND o.overtime_date <= ${OGGI_A_ROMA_SQL} - 90), 0) AS ore_prec_90
         FROM sys.sys_overtime o
        WHERE o.overtime_tenant_id = $1 AND o.overtime_status IN ('APPROVED', 'PAID')
          AND o.overtime_date > ${OGGI_A_ROMA_SQL} - 365 AND o.overtime_date <= ${OGGI_A_ROMA_SQL}
        GROUP BY 1),
     ultimo_clima AS (
       SELECT max(pulse_check_date) AS il FROM sys.sys_pulse_checks WHERE pulse_check_tenant_id = $1),
     clima AS (
       SELECT p.pulse_check_subject_user_id AS chi, avg(p.pulse_check_mood_score) AS umore,
              avg(p.pulse_check_workload_score) AS carico, count(*) AS risposte
         FROM sys.sys_pulse_checks p, ultimo_clima uc
        WHERE p.pulse_check_tenant_id = $1 AND p.pulse_check_date > uc.il - 90 AND p.pulse_check_date <= uc.il
        GROUP BY 1)
     SELECT pe.user_id AS id, pe.etichetta, pe.unita,
            (SELECT upper(btrim(d.user_demographics_gender)) FROM sys.sys_user_demographics d
              WHERE d.user_demographics_user_id = pe.user_id LIMIT 1) AS genere,
            (SELECT extract(year FROM age(${OGGI_A_ROMA_SQL}, d.user_demographics_birth_date)) FROM sys.sys_user_demographics d
              WHERE d.user_demographics_user_id = pe.user_id AND d.user_demographics_birth_date IS NOT NULL LIMIT 1) AS eta,
            (SELECT extract(epoch FROM age(${OGGI_A_ROMA_SQL}, e.user_employment_hire_date)) / 31557600.0 FROM sys.sys_user_employment e
              WHERE e.user_employment_user_id = pe.user_id AND e.user_employment_hire_date IS NOT NULL
              ORDER BY e.user_employment_hire_date DESC LIMIT 1) AS anzianita,
            EXISTS (SELECT 1 FROM sys.sys_user_employment e WHERE e.user_employment_user_id = pe.user_id
                     AND e.user_employment_hire_date > ${OGGI_A_ROMA_SQL} - 365) AS assunto_12m,
            coalesce(s.ore_90, 0) AS ore_str_90, coalesce(s.ore_prec_90, 0) AS ore_str_prec_90, coalesce(s.ore_365, 0) AS ore_str_365,
            coalesce(pr.malattia_365, 0) AS malattia_365, coalesce(pr.giorni_365, 0) AS giorni_365,
            coalesce(pp.malattia_prec_365, 0) AS malattia_prec_365, coalesce(pp.giorni_prec_365, 0) AS giorni_prec_365,
            coalesce(pr.remoto_90, 0) AS remoto_90, coalesce(pr.giorni_90, 0) AS giorni_90, coalesce(pr.ferie_365, 0) AS ferie_365,
            (SELECT f.flight_risk_score_band FROM sys.sys_flight_risk_scores f WHERE f.flight_risk_score_user_id = pe.user_id
              ORDER BY f.flight_risk_score_computed_at DESC LIMIT 1) AS rischio,
            (SELECT to_char(f.flight_risk_score_computed_at, 'YYYY-MM-DD') FROM sys.sys_flight_risk_scores f
              WHERE f.flight_risk_score_user_id = pe.user_id ORDER BY f.flight_risk_score_computed_at DESC LIMIT 1) AS rischio_il,
            (SELECT ts.talent_score_band FROM sys.sys_talent_scores ts WHERE ts.talent_score_user_id = pe.user_id
              ORDER BY ts.talent_score_computed_at DESC LIMIT 1) AS talento,
            (SELECT count(*) FROM sys.sys_user_learning_assignments l
              WHERE l.user_learning_assignment_user_id = pe.user_id AND l.user_learning_assignment_is_mandatory
                AND l.user_learning_assignment_status NOT IN ('COMPLETED', 'CANCELLED', 'WAIVED')
                AND l.user_learning_assignment_deadline < ${OGGI_A_ROMA_SQL}) AS obblig_scaduti,
            EXISTS (SELECT 1 FROM sys.sys_skill_gap_scores g WHERE g.skill_gap_score_user_id = pe.user_id
                     AND g.skill_gap_score_segment IN ('MODERATE_GAP', 'MAJOR_GAP')) AS lacuna_rilevante,
            cl.umore, cl.carico, coalesce(cl.risposte, 0) AS clima_risposte,
            CASE WHEN $3::boolean THEN
              (SELECT r.review_overall_rating FROM sys.sys_performance_reviews r
                WHERE r.review_subject_user_id = pe.user_id AND r.review_type = 'ANNUAL'
                  AND r.review_status IN ('COMPLETED', 'FINALIZED') AND r.review_overall_rating IS NOT NULL
                ORDER BY r.review_period_end DESC LIMIT 1) END AS voto,
            CASE WHEN $2::boolean THEN
              (SELECT c.user_contract_gross_annual_salary FROM sys.sys_user_contracts c
                WHERE c.user_contract_user_id = pe.user_id AND c.user_contract_status = 'ACTIVE'
                  AND c.user_contract_gross_annual_salary > 0
                ORDER BY c.user_contract_start_date DESC NULLS LAST LIMIT 1) END AS lordo,
            CASE WHEN $2::boolean THEN
              (SELECT c.user_contract_ccnl_level FROM sys.sys_user_contracts c
                WHERE c.user_contract_user_id = pe.user_id AND c.user_contract_status = 'ACTIVE'
                ORDER BY c.user_contract_start_date DESC NULLS LAST LIMIT 1) END AS livello
       FROM persone pe
       LEFT JOIN presenze pr ON pr.chi = pe.user_id
       LEFT JOIN presenze_prec pp ON pp.chi = pe.user_id
       LEFT JOIN straordinari s ON s.chi = pe.user_id
       LEFT JOIN clima cl ON cl.chi = pe.user_id
      ORDER BY pe.etichetta`,
    [t, retribuzioni, valutazioni]);
  return r.rows;
}

export interface CertificazioneRow { chi: string; nome: string; scaduta: boolean }

/** Le certificazioni delle persone in forza già scadute o che scadono nei prossimi 90 giorni. */
export async function caricaCertificazioniCritiche(q: Queryable, t: string): Promise<CertificazioneRow[]> {
  const r = await q.query<CertificazioneRow>(
    `SELECT c.user_certification_user_id AS chi, c.user_certification_name AS nome,
            (c.user_certification_expires_date < ${OGGI_A_ROMA_SQL}) AS scaduta
       FROM sys.sys_user_certifications c
       JOIN sys.sys_users u ON u.user_id = c.user_certification_user_id
      WHERE c.user_certification_tenant_id = $1 AND ${IN_FORZA}
        AND c.user_certification_expires_date <= ${OGGI_A_ROMA_SQL} + 90`, [t]);
  return r.rows;
}

export interface PosizioneRow {
  id: string; unita: string | null; vacante: boolean; vacante_dal: string | null; vacante_oltre_90: boolean | null;
  critica: boolean; pronto_ora: boolean; candidati: string; riporti: string; richiesta_aperta: boolean; segnali: string;
}

/** Le posizioni attive: vacanti e da quando, critiche e la loro copertura, riporti diretti, richieste e segnali aperti. */
export async function caricaPosizioni(q: Queryable, t: string): Promise<PosizioneRow[]> {
  const r = await q.query<PosizioneRow>(
    `WITH pos AS (
       SELECT p.position_id, p.position_organization_unit_id AS unita, p.position_reports_to_position_id AS sopra,
              COALESCE(p.position_effective_from, (p.created_at AT TIME ZONE 'Europe/Rome')::date) AS dal
         FROM sys.sys_positions p WHERE p.position_tenant_id = $1 AND p.position_is_active),
     titolari AS (
       SELECT DISTINCT a.user_position_assignment_position_id AS position_id
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_start_date <= ${OGGI_A_ROMA_SQL}
          AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})
          AND ${IN_FORZA}),
     copertura AS (
       SELECT position_id, bool_or(best_readiness = 'READY_NOW') AS pronto_ora, max(candidates) AS candidati
         FROM sys.v_critical_role_coverage_live WHERE tenant_id = $1 GROUP BY position_id)
     SELECT p.position_id AS id, p.unita,
            NOT EXISTS (SELECT 1 FROM titolari ti WHERE ti.position_id = p.position_id) AS vacante,
            to_char(v.dal, 'YYYY-MM-DD') AS vacante_dal,
            (v.dal <= ${OGGI_A_ROMA_SQL} - 90) AS vacante_oltre_90,
            (co.position_id IS NOT NULL) AS critica,
            coalesce(co.pronto_ora, false) AS pronto_ora,
            coalesce(co.candidati, 0) AS candidati,
            (SELECT count(*) FROM pos s WHERE s.sopra = p.position_id) AS riporti,
            EXISTS (SELECT 1 FROM sys.sys_job_requisitions jr WHERE jr.requisition_position_id = p.position_id
                     AND jr.requisition_status = 'OPEN') AS richiesta_aperta,
            (SELECT count(*) FROM sys.sys_agent_signals sg WHERE sg.agent_signal_tenant_id = $1
                AND sg.agent_signal_subject_type = 'POSITION' AND sg.agent_signal_subject_id = p.position_id
                AND sg.agent_signal_status = 'APERTA') AS segnali
       FROM pos p
       CROSS JOIN LATERAL (SELECT COALESCE((SELECT max(a.user_position_assignment_end_date) FROM sys.sys_user_position_assignments a
                       WHERE a.user_position_assignment_position_id = p.position_id
                         AND a.user_position_assignment_end_date < ${OGGI_A_ROMA_SQL}), p.dal) AS dal) v
       LEFT JOIN copertura co ON co.position_id = p.position_id`, [t]);
  return r.rows;
}

export interface UscitaRow { chi: string; unita: string | null; motivo: string | null; recente: boolean }

/**
 * I rapporti cessati negli ultimi 24 mesi, con l'unità dell'ultimo incarico della persona: `recente` sono
 * gli ultimi 12 (le uscite dell'anno), gli altri danno la tendenza (l'anno prima).
 */
export async function caricaUscite(q: Queryable, t: string): Promise<UscitaRow[]> {
  const r = await q.query<UscitaRow>(
    `SELECT e.user_employment_user_id AS chi, e.user_employment_termination_reason AS motivo,
            (e.user_employment_termination_date > ${OGGI_A_ROMA_SQL} - 365) AS recente,
            (SELECT pos.position_organization_unit_id FROM sys.sys_user_position_assignments a
               JOIN sys.sys_positions pos ON pos.position_id = a.user_position_assignment_position_id
              WHERE a.user_position_assignment_user_id = e.user_employment_user_id
              ORDER BY a.user_position_assignment_end_date DESC NULLS FIRST, a.user_position_assignment_start_date DESC
              LIMIT 1) AS unita
       FROM sys.sys_user_employment e
       JOIN sys.sys_users u ON u.user_id = e.user_employment_user_id
      WHERE e.user_employment_tenant_id = $1 AND u.user_type IS DISTINCT FROM 'SERVICE'
        AND e.user_employment_termination_date > ${OGGI_A_ROMA_SQL} - 730
        AND e.user_employment_termination_date <= ${OGGI_A_ROMA_SQL}`, [t]);
  return r.rows;
}

export async function nomeCliente(q: Queryable, t: string): Promise<string | null> {
  const r = await q.query<{ nome: string }>(`SELECT tenant_name AS nome FROM sys.sys_tenancies WHERE tenant_id = $1`, [t]);
  return r.rows[0]?.nome ?? null;
}

/** Il tenant di un'unità (la scheda di un'unità non sa di quale cliente è: lo dice l'unità stessa). */
export async function tenantDellUnita(q: Queryable, unitaId: string): Promise<string | null> {
  const r = await q.query<{ t: string }>(
    `SELECT organization_unit_tenant_id AS t FROM sys.sys_organization_units WHERE organization_unit_id = $1`, [unitaId]);
  return r.rows[0]?.t ?? null;
}

/** La data dell'ultima rilevazione breve del clima nel tenant. */
export async function ultimoClima(q: Queryable, t: string): Promise<string | null> {
  const r = await q.query<{ il: string | null }>(
    `SELECT to_char(max(pulse_check_date), 'YYYY-MM-DD') AS il FROM sys.sys_pulse_checks WHERE pulse_check_tenant_id = $1`, [t]);
  return r.rows[0]?.il ?? null;
}
