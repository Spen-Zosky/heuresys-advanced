-- Giro 2, onda 2f: ritorno allo stato di prima di 2f_selezione_assunti.sql, dal giornale staging.rtl_giro2_undo (onda '2f').
-- Toglie le righe della selezione che il seed ha scritto durante l'onda, dalle foglie alla requisizione,
-- e rimette consenso, stato e assunto dei candidati che c'erano già
-- (elenco esplicito dal giornale), poi svuota il giornale dell'onda 2f. Resta la riga del registro
-- staging.storia36_runs. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca le altre onde.
\set ON_ERROR_STOP on
BEGIN;
DELETE FROM sys.sys_interview_feedback x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_interview_feedback' AND x.feedback_id = u.chiave;
DELETE FROM sys.sys_job_offers x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_job_offers' AND x.offer_id = u.chiave;
DELETE FROM sys.sys_interviews x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_interviews' AND x.interview_id = u.chiave;
DELETE FROM sys.sys_candidate_applications x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_candidate_applications' AND x.application_id = u.chiave;
DELETE FROM sys.sys_candidates x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_candidates' AND u.campo = 'ins' AND x.candidate_id = u.chiave;
UPDATE sys.sys_candidates x
   SET candidate_consent_given_on = (u.prima ->> 'consenso')::date, candidate_status = u.prima ->> 'stato',
       candidate_hired_user_id = (u.prima ->> 'assunto')::uuid
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_candidates' AND u.campo = 'consenso_stato' AND x.candidate_id = u.chiave;
DELETE FROM sys.sys_job_postings x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_job_postings' AND x.posting_id = u.chiave;
DELETE FROM sys.sys_job_requisitions x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_job_requisitions' AND x.requisition_id = u.chiave;
DELETE FROM sys.sys_position_skill_requirements x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_position_skill_requirements' AND x.position_skill_requirement_id = u.chiave;
DELETE FROM sys.sys_position_kpi_requirements x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_position_kpi_requirements' AND x.position_kpi_requirement_id = u.chiave;
DELETE FROM sys.sys_position_learning_requirements x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_position_learning_requirements' AND x.position_learning_requirement_id = u.chiave;
DELETE FROM sys.sys_positions x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_positions' AND x.position_id = u.chiave;
DELETE FROM staging.rtl_giro2_undo WHERE onda = '2f';
SELECT ' ok ritorno 2f' AS esito;
COMMIT;
