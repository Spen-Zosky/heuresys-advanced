-- storia36 C12 — diagnosi in SOLA LETTURA della datazione (8/12/2026).
-- Dice con quale ancora e con quale confine 12_registration_dates.sql riproduce le date che
-- il database ha già. Si può lanciare sulla produzione: apre una transazione READ ONLY e non
-- crea niente (usa la funzione storica staging.storia36_stamp, che esiste già).
--   psql -XA -d <database> -f docs/piani/storia36-c12-idempotenza_20261208/diagnosi.sql
\set ON_ERROR_STOP on
BEGIN READ ONLY;

\echo '== 1. le corse di C12 registrate (executed_at, righe scritte)'
SELECT executed_at, rows_written, twice_run_delta
  FROM staging.storia36_runs WHERE cluster_code = 'C12' ORDER BY executed_at;

\echo '== 2. ancora: per ogni mese candidato, righe che COINCIDONO con la formula (coincidenti/totali)'
WITH m AS (
  SELECT d::date AS mese
    FROM generate_series(date '2026-06-01', date_trunc('month', now())::date, interval '1 month') d)
SELECT m.mese,
  (SELECT count(*) FILTER (WHERE x.assessment_result_recorded_at = staging.storia36_stamp(
            'ASSESS::' || x.assessment_result_assessment_id::text,
            m.mese::timestamptz - interval '24 months', 0, 690)) || '/' || count(*)
     FROM sys.sys_assessment_results x
    WHERE x.assessment_result_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS assessment,
  (SELECT count(*) FILTER (WHERE x.learning_gap_detected_at = staging.storia36_stamp(
            'LGAP::' || x.learning_gap_id::text,
            m.mese::timestamptz - interval '18 months', 0, 520)) || '/' || count(*)
     FROM sys.sys_learning_gaps x
    WHERE x.learning_gap_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS lacune,
  (SELECT count(*) FILTER (WHERE x.person_evidence_recorded_at = staging.storia36_stamp(
            'PEVID::' || x.person_evidence_record_id::text,
            m.mese::timestamptz - interval '12 months', 0, 330)) || '/' || count(*)
     FROM sys.sys_person_evidence_records x
    WHERE x.person_evidence_record_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS autovalutazioni,
  (SELECT count(*) FILTER (WHERE x.user_skill_evidence_assessed_at = staging.storia36_stamp(
            'SKEV::' || x.user_skill_evidence_id::text,
            m.mese::timestamptz - interval '30 months', 0, 860)) || '/' || count(*)
     FROM sys.sys_user_skill_evidence x
    WHERE x.user_skill_evidence_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS competenze
FROM m ORDER BY m.mese;

\echo '== 3. confine: righe di RTL per mese di creazione, tabella per tabella'
SELECT t, date_trunc('month', creata)::date AS mese_di_creazione, count(*) AS righe
FROM (
  SELECT 'kpi_measurements' t, created_at creata FROM sys.sys_kpi_measurements WHERE kpi_measurement_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'overtime', created_at FROM sys.sys_overtime WHERE overtime_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'assessment_results', created_at FROM sys.sys_assessment_results WHERE assessment_result_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'user_assessment_evidence', created_at FROM sys.sys_user_assessment_evidence WHERE user_assessment_evidence_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'person_evidence_records', created_at FROM sys.sys_person_evidence_records WHERE person_evidence_record_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'learning_gaps', created_at FROM sys.sys_learning_gaps WHERE learning_gap_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'user_skill_evidence', created_at FROM sys.sys_user_skill_evidence WHERE user_skill_evidence_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'user_skills', created_at FROM sys.sys_user_skills WHERE user_skill_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'user_education_records', created_at FROM sys.sys_user_education_records WHERE user_education_record_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  UNION ALL SELECT 'gap_closure_actions', created_at FROM sys.sys_gap_closure_actions WHERE gap_closure_action_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
) z GROUP BY 1, 2 ORDER BY 1, 2;

\echo '== 4. straordinari per scrittore (prefisso della chiave naturale) e mese di creazione'
SELECT split_part(coalesce(overtime_natural_key, '(nessuna)'), '::', 1) AS scrittore,
       date_trunc('month', created_at)::date AS creata, count(*)
  FROM sys.sys_overtime WHERE overtime_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
 GROUP BY 1, 2 ORDER BY 2, 1;

ROLLBACK;
