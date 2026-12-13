-- Giro 2, onda 2e: ritorno allo stato di prima di 2e_voce_successione_uscite.sql, dal giornale staging.rtl_giro2_undo (onda '2e').
-- Rimette i testi delle valutazioni, il perché dei compensi, la revisione degli obiettivi di carriera e la prontezza dei candidati;
-- toglie le valutazioni di prontezza e i giudizi sulle uscite inseriti (un giudizio già confermato da una persona non si toglie:
-- lo script si ferma). Alla fine svuota il giornale dell'onda 2e. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca 2a0-2d.
\set ON_ERROR_STOP on
BEGIN;

DO $g$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM sys.sys_employment_exit_assessments e JOIN staging.rtl_giro2_undo u
      ON u.onda = '2e' AND u.tabella = 'sys_employment_exit_assessments' AND u.campo = 'ins' AND u.chiave = e.exit_assessment_id
   WHERE e.exit_assessment_status = 'CONFERMATA';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2e: % giudizi sulle uscite sono già stati confermati da una persona: non si tolgono', n; END IF;
END $g$;
DELETE FROM sys.sys_employment_exit_assessments e USING staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_employment_exit_assessments' AND u.campo = 'ins' AND e.exit_assessment_id = u.chiave;
DELETE FROM sys.sys_successor_readiness r USING staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_successor_readiness' AND u.campo = 'ins' AND r.successor_readiness_id = u.chiave;
UPDATE sys.sys_successor_candidates c SET successor_candidate_readiness_level = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_successor_candidates' AND u.campo = 'successor_candidate_readiness_level' AND c.successor_candidate_id = u.chiave;
UPDATE sys.sys_user_target_positions t
   SET user_target_position_review_status = u.prima ->> 'stato', user_target_position_review_notes = u.prima ->> 'nota'
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_user_target_positions' AND u.campo = 'revisione' AND t.user_target_position_id = u.chiave;
UPDATE sys.sys_compensation_recommendations c SET compensation_recommendation_narrative = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_compensation_recommendations' AND u.campo = 'narrative' AND c.compensation_recommendation_id = u.chiave;
UPDATE sys.sys_performance_reviews r
   SET review_strengths = u.prima ->> 'forza', review_areas_for_improvement = u.prima ->> 'migliorare', review_manager_comments = u.prima ->> 'commento',
       review_development_plan = u.prima ->> 'piano', review_career_aspirations = u.prima ->> 'aspirazioni'
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'testi' AND r.review_id = u.chiave;

DELETE FROM staging.rtl_giro2_undo WHERE onda = '2e';
SELECT ' ok ritorno 2e' AS esito;
COMMIT;
