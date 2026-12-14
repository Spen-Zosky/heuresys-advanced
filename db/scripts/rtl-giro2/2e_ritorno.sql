-- Giro 2, onda 2e: ritorno allo stato di prima di 2e_voce_successione_uscite.sql, dal giornale staging.rtl_giro2_undo (onda '2e').
-- Rimette i testi delle valutazioni, il perché dei compensi, la revisione degli obiettivi di carriera e la prontezza dei candidati;
-- toglie le valutazioni di prontezza e i giudizi sulle uscite inseriti (un giudizio già confermato da una persona non si toglie:
-- lo script si ferma). Alla fine svuota il giornale dell'onda 2e. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca 2a0-2d.
\set ON_ERROR_STOP on
BEGIN;
-- >>> guardie (generate da guardie_ritorno.py, non scrivere a mano)
CREATE FUNCTION pg_temp.rtl_giro2_riferimenti(tab regclass, col text, chiavi uuid[]) RETURNS text
LANGUAGE plpgsql AS $f$
DECLARE k record; n bigint; esito text;
BEGIN
  IF coalesce(cardinality(chiavi), 0) = 0 THEN RETURN NULL; END IF;
  FOR k IN
    SELECT c.conrelid::regclass AS figlia, a.attname AS fk, c.confdeltype AS azione
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      JOIN pg_attribute b ON b.attrelid = c.confrelid AND b.attnum = c.confkey[1]
     WHERE c.contype = 'f' AND c.confrelid = tab AND cardinality(c.conkey) = 1 AND b.attname = col
       AND c.confdeltype IN ('c', 'n', 'd')
  LOOP
    IF k.figlia = tab THEN
      EXECUTE format('SELECT count(*) FROM %s x WHERE x.%I = ANY($1) AND NOT (x.%I = ANY($1))', k.figlia, k.fk, col) INTO n USING chiavi;
    ELSE
      EXECUTE format('SELECT count(*) FROM %s x WHERE x.%I = ANY($1)', k.figlia, k.fk) INTO n USING chiavi;
    END IF;
    IF n > 0 THEN esito := concat_ws(', ', esito, format('%s righe di %s.%s, azione %s', n, k.figlia, k.fk, k.azione)); END IF;
  END LOOP;
  RETURN esito;
END $f$;
DO $guardie$ DECLARE n bigint; r text; BEGIN
  SELECT count(*) INTO n FROM sys.sys_successor_candidates c JOIN staging.rtl_giro2_undo u ON u.onda = '2e' AND u.tabella = 'sys_successor_candidates' AND u.campo = 'successor_candidate_readiness_level' AND c.successor_candidate_id = u.chiave
   WHERE ROW(successor_candidate_readiness_level) IS DISTINCT FROM ROW(u.dopo #>> '{}');
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2e, guardia D1: % righe di sys.sys_successor_candidates non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_user_target_positions t JOIN staging.rtl_giro2_undo u ON u.onda = '2e' AND u.tabella = 'sys_user_target_positions' AND u.campo = 'revisione' AND t.user_target_position_id = u.chiave
   WHERE ROW(user_target_position_review_status, user_target_position_review_notes) IS DISTINCT FROM ROW(u.dopo ->> 'stato', u.dopo ->> 'nota');
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2e, guardia D2: % righe di sys.sys_user_target_positions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_compensation_recommendations c JOIN staging.rtl_giro2_undo u ON u.onda = '2e' AND u.tabella = 'sys_compensation_recommendations' AND u.campo = 'narrative' AND c.compensation_recommendation_id = u.chiave
   WHERE ROW(compensation_recommendation_narrative) IS DISTINCT FROM ROW(u.dopo #>> '{}');
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2e, guardia D3: % righe di sys.sys_compensation_recommendations non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_performance_reviews r JOIN staging.rtl_giro2_undo u ON u.onda = '2e' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'testi' AND r.review_id = u.chiave
   WHERE ROW(review_strengths, review_areas_for_improvement, review_manager_comments, review_development_plan, review_career_aspirations) IS DISTINCT FROM ROW(u.dopo ->> 'forza', u.dopo ->> 'migliorare', u.dopo ->> 'commento', u.dopo ->> 'piano', u.dopo ->> 'aspirazioni');
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2e, guardia D4: % righe di sys.sys_performance_reviews non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie

DO $g$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM sys.sys_employment_exit_assessments e JOIN staging.rtl_giro2_undo u
      ON u.onda = '2e' AND u.tabella = 'sys_employment_exit_assessments' AND u.campo = 'ins' AND u.chiave = e.exit_assessment_id
   WHERE e.exit_assessment_status = 'CONFERMATA';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2e: % giudizi sulle uscite sono già stati confermati da una persona: non si tolgono', n; END IF;
END $g$;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_employment_exit_assessments', 'exit_assessment_id',
           ARRAY(SELECT e.exit_assessment_id FROM sys.sys_employment_exit_assessments e JOIN staging.rtl_giro2_undo u ON u.onda = '2e' AND u.tabella = 'sys_employment_exit_assessments' AND u.campo = 'ins' AND e.exit_assessment_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2e, guardia R1: righe di altri riferiscono le righe di sys.sys_employment_exit_assessments da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_employment_exit_assessments e USING staging.rtl_giro2_undo u
 WHERE u.onda = '2e' AND u.tabella = 'sys_employment_exit_assessments' AND u.campo = 'ins' AND e.exit_assessment_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_successor_readiness', 'successor_readiness_id',
           ARRAY(SELECT r.successor_readiness_id FROM sys.sys_successor_readiness r JOIN staging.rtl_giro2_undo u ON u.onda = '2e' AND u.tabella = 'sys_successor_readiness' AND u.campo = 'ins' AND r.successor_readiness_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2e, guardia R2: righe di altri riferiscono le righe di sys.sys_successor_readiness da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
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
