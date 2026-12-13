-- storia36 C12 — corsa a vuoto in SOLA LETTURA di 12_registration_dates.sql (9/12/2026).
-- Conta, sezione per sezione, le righe che il seed del ramo SCRIVEREBBE, senza creare funzioni
-- e senza scrivere: si può lanciare sulla produzione con un ruolo di sola lettura.
-- Equivalenza: il seed usa staging.storia36_stamp_al(…, c_limite); qui si usa la funzione
-- storica staging.storia36_stamp(…) (tetto alla fine del mese corrente) chiusa da least(…, c_limite).
-- Poiché c_limite precede la fine del mese corrente, least(least(x, fine_mese), c_limite) =
-- least(x, c_limite): stesso valore, riga per riga. Atteso: ogni riga a 0.
--   psql -XA -d <database> -f docs/piani/storia36-c12-idempotenza_20261208/corsa-a-vuoto.sql
\set ON_ERROR_STOP on
BEGIN READ ONLY;
WITH k AS (
  SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS rtl,
         date '2026-07-01' AS ancora,
         timestamptz '2026-07-31 00:00:00+02' AS confine,
         (date '2026-07-01')::timestamptz + interval '1 month' - interval '6 hours' AS limite)
SELECT * FROM (
  SELECT '01 misure KPI' AS sezione, count(*) AS righe FROM sys.sys_kpi_measurements m, k
   WHERE m.kpi_measurement_tenant_id = k.rtl AND m.created_at <= k.confine AND m.kpi_measurement_period_end IS NOT NULL
     AND m.kpi_measurement_recorded_at IS DISTINCT FROM least(staging.storia36_stamp('KPIM::' || m.kpi_measurement_id::text, m.kpi_measurement_period_end::timestamptz, 3, 12), k.limite)
  UNION ALL
  SELECT '02 evidenze KPI', count(*) FROM sys.sys_user_kpi_evidence e, k
   WHERE e.user_kpi_evidence_tenant_id = k.rtl AND e.created_at <= k.confine AND e.user_kpi_evidence_period_end IS NOT NULL
     AND e.user_kpi_evidence_recorded_at IS DISTINCT FROM least(staging.storia36_stamp('UKPIE::' || e.user_kpi_evidence_id::text, e.user_kpi_evidence_period_end::timestamptz, 2, 10), k.limite)
  UNION ALL
  SELECT '03 esiti KPI', count(*) FROM sys.sys_kpi_assessment_results r, k
   WHERE r.kpi_assessment_result_tenant_id = k.rtl AND r.created_at <= k.confine AND r.kpi_assessment_result_period_end IS NOT NULL
     AND r.kpi_assessment_result_computed_at IS DISTINCT FROM least(staging.storia36_stamp('KPIAR::' || r.kpi_assessment_result_id::text, r.kpi_assessment_result_period_end::timestamptz, 5, 20), k.limite)
  UNION ALL
  SELECT '04 raccomandazioni retributive', count(*) FROM sys.sys_compensation_recommendations c, k
   WHERE c.compensation_recommendation_tenant_id = k.rtl AND c.created_at <= k.confine AND c.compensation_recommendation_period_end IS NOT NULL
     AND c.compensation_recommendation_computed_at IS DISTINCT FROM least(staging.storia36_stamp('COMPREC::' || c.compensation_recommendation_id::text, c.compensation_recommendation_period_end::timestamptz, 5, 15), k.limite)
  UNION ALL
  SELECT '05 premio variabile', count(*) FROM sys.sys_variable_pay_calculations v, k
   WHERE v.variable_pay_calculation_tenant_id = k.rtl AND v.created_at <= k.confine AND v.variable_pay_calculation_period_end IS NOT NULL
     AND v.variable_pay_calculation_computed_at IS DISTINCT FROM least(staging.storia36_stamp('VPCALC::' || v.variable_pay_calculation_id::text, v.variable_pay_calculation_period_end::timestamptz, 10, 25), k.limite)
  UNION ALL
  SELECT '5b risultati di assessment', count(*) FROM sys.sys_assessment_results ar, k
   WHERE ar.assessment_result_tenant_id = k.rtl AND ar.created_at <= k.confine
     AND ar.assessment_result_recorded_at IS DISTINCT FROM least(staging.storia36_stamp('ASSESS::' || ar.assessment_result_assessment_id::text, k.ancora::timestamptz - interval '24 months', 0, 690), k.limite)
  UNION ALL
  SELECT '5b evidenze di assessment', count(*) FROM sys.sys_user_assessment_evidence ue, k
   WHERE ue.user_assessment_evidence_tenant_id = k.rtl AND ue.created_at <= k.confine
     AND ue.user_assessment_evidence_recorded_at IS DISTINCT FROM least(staging.storia36_stamp('ASSESS::' || ue.user_assessment_evidence_assessment_id::text, k.ancora::timestamptz - interval '24 months', 0, 690), k.limite)
  UNION ALL
  SELECT '06 richieste di straordinario', count(*) FROM sys.sys_overtime o, k
   WHERE o.overtime_tenant_id = k.rtl AND o.created_at <= k.confine AND o.overtime_date IS NOT NULL
     AND o.overtime_requested_at IS DISTINCT FROM least(staging.storia36_stamp('OTREQ::' || o.overtime_id::text, o.overtime_date::timestamptz, -3, -1), k.limite)
  UNION ALL
  SELECT '06 approvazioni di straordinario', count(*) FROM sys.sys_overtime o, k
   WHERE o.overtime_tenant_id = k.rtl AND o.created_at <= k.confine AND o.overtime_date IS NOT NULL AND o.overtime_approved_at IS NOT NULL
     AND o.overtime_approved_at IS DISTINCT FROM least(staging.storia36_stamp('OTAPP::' || o.overtime_id::text, o.overtime_date::timestamptz, 1, 6), k.limite)
  UNION ALL
  SELECT '07 auto-valutazioni', count(*) FROM sys.sys_person_evidence_records p, k
   WHERE p.person_evidence_record_tenant_id = k.rtl AND p.created_at <= k.confine
     AND p.person_evidence_recorded_at IS DISTINCT FROM least(staging.storia36_stamp('PEVID::' || p.person_evidence_record_id::text, k.ancora::timestamptz - interval '12 months', 0, 330), k.limite)
  UNION ALL
  SELECT '08 lacune formative', count(*) FROM sys.sys_learning_gaps g, k
   WHERE g.learning_gap_tenant_id = k.rtl AND g.created_at <= k.confine
     AND g.learning_gap_detected_at IS DISTINCT FROM least(staging.storia36_stamp('LGAP::' || g.learning_gap_id::text, k.ancora::timestamptz - interval '18 months', 0, 520), k.limite)
  UNION ALL
  SELECT '09 cicli di straordinario', count(*) FROM sys.sys_overtime o, k
   WHERE o.overtime_tenant_id = k.rtl AND o.overtime_status = 'PENDING' AND o.created_at <= k.confine
     AND o.overtime_date < (k.confine::date - 60)
  UNION ALL
  SELECT '10 azioni su lacune mature', count(*) FROM sys.sys_gap_closure_actions a
    JOIN sys.sys_learning_gaps g ON g.learning_gap_id = a.gap_closure_action_gap_id, k
   WHERE a.gap_closure_action_tenant_id = k.rtl AND a.gap_closure_action_status = 'PROPOSED'
     AND a.created_at <= k.confine AND g.created_at <= k.confine
     AND g.learning_gap_detected_at::date <= k.confine::date - 90
  UNION ALL
  SELECT '11 valutazioni di competenza', count(*) FROM sys.sys_user_skill_evidence ev, k
   WHERE ev.user_skill_evidence_tenant_id = k.rtl AND ev.created_at <= k.confine
     AND ev.user_skill_evidence_assessed_at IS DISTINCT FROM least(staging.storia36_stamp('SKEV::' || ev.user_skill_evidence_id::text, k.ancora::timestamptz - interval '30 months', 0, 860), k.limite)
  UNION ALL
  SELECT '11 competenze verificate', count(*) FROM sys.sys_user_skills us, k
   WHERE us.user_skill_tenant_id = k.rtl AND us.created_at <= k.confine AND us.user_skill_verified_at IS NOT NULL
     AND us.user_skill_verified_at IS DISTINCT FROM least(staging.storia36_stamp('SKVER::' || us.user_skill_id::text, k.ancora::timestamptz - interval '30 months', 0, 860), k.limite)
  UNION ALL
  SELECT '12 inizi di studio', count(*) FROM sys.sys_user_education_records er, k
   WHERE er.user_education_record_tenant_id = k.rtl AND er.created_at <= k.confine
     AND er.user_education_start_date IS NOT NULL AND extract(month FROM er.user_education_start_date) NOT IN (9, 10)
  UNION ALL
  SELECT '12 conclusioni di studio', count(*) FROM (
    SELECT l.attuale,
           COALESCE(
             (SELECT max(cand.d) FROM (SELECT make_date(l.anno, m, l.giorno) AS d FROM unnest(ARRAY[3, 7, 12]) m) cand
               WHERE cand.d > l.inizio AND (l.tetto IS NULL OR cand.d <= l.tetto)),
             (CASE WHEN l.tetto IS NOT NULL AND (l.tetto - 1) > l.inizio THEN (l.tetto - 1) END)) AS nuova
    FROM (
      SELECT er.user_education_start_date AS inizio,
             (SELECT min(x.user_prof_exp_start_date) FROM sys.sys_user_professional_experiences x
               WHERE x.user_prof_exp_user_id = er.user_education_record_user_id) AS tetto,
             extract(year FROM er.user_education_end_date)::int AS anno,
             er.user_education_end_date AS attuale,
             1 + (('x' || substr(md5('EDUF::' || er.user_education_record_id::text), 1, 8))::bit(32)::bigint & 2147483647)::int % 25 AS giorno
        FROM sys.sys_user_education_records er, k
       WHERE er.user_education_record_tenant_id = k.rtl AND er.created_at <= k.confine
         AND er.user_education_end_date IS NOT NULL) l
  ) s WHERE s.nuova IS NOT NULL AND s.nuova IS DISTINCT FROM s.attuale
) t;
ROLLBACK;
