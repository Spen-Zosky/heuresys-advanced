-- Giro 2, onda 2f: ritorno allo stato di prima di 2f_selezione_assunti.sql, dal giornale staging.rtl_giro2_undo (onda '2f').
-- Toglie le righe della selezione che il seed ha scritto durante l'onda, dalle foglie alla requisizione,
-- e rimette consenso, stato e assunto dei candidati che c'erano già
-- (elenco esplicito dal giornale), poi svuota il giornale dell'onda 2f. Resta la riga del registro
-- staging.storia36_runs. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca le altre onde.
\set ON_ERROR_STOP on
BEGIN;
-- >>> guardie (generate da guardie_ritorno.py, non scrivere a mano)
CREATE FUNCTION pg_temp.rtl_giro2_diversi(tab regclass, al text, dove text, colonne text[], espressioni text[]) RETURNS bigint
LANGUAGE plpgsql AS $f$
DECLARE n bigint; sinistra text; destra text;
BEGIN
  SELECT string_agg(format('%I.%I', al, c.col), ', ' ORDER BY c.i),
         string_agg(format('(%s)::%s', espressioni[c.i], format_type(a.atttypid, a.atttypmod)), ', ' ORDER BY c.i)
    INTO sinistra, destra
    FROM unnest(colonne) WITH ORDINALITY AS c(col, i)
    JOIN pg_attribute a ON a.attrelid = tab AND a.attname = c.col AND NOT a.attisdropped;
  IF sinistra IS NULL OR array_length(colonne, 1) <> (SELECT count(*) FROM pg_attribute a WHERE a.attrelid = tab AND a.attname = ANY(colonne) AND NOT a.attisdropped) THEN
    RAISE EXCEPTION 'guardia del ritorno: % non ha tutte le colonne %', tab, colonne;
  END IF;
  EXECUTE format('SELECT count(*) FROM %s %I JOIN staging.rtl_giro2_undo u ON %s WHERE ROW(%s) IS DISTINCT FROM ROW(%s)',
                 tab, al, dove, sinistra, destra) INTO n;
  RETURN n;
END $f$;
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
       AND c.conrelid <> ALL (ARRAY['sys.sys_job_role_embeddings']::regclass[])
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
  SELECT count(*) INTO n FROM staging.rtl_giro2_undo WHERE onda = '3d';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2f: il giornale ha ancora % righe dell''onda 3d, che si appoggia a questa: prima il ritorno di 3d', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_candidates', 'x', $e$u.onda = '2f' AND u.tabella = 'sys_candidates' AND u.campo = 'consenso_stato' AND x.candidate_id = u.chiave$e$,
         ARRAY['candidate_consent_given_on', 'candidate_status', 'candidate_hired_user_id'],
         ARRAY[$e$(u.dopo ->> 'consenso')::date$e$, $e$u.dopo ->> 'stato'$e$, $e$(u.dopo ->> 'assunto')::uuid$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2f, guardia D1: % righe di sys.sys_candidates non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_interview_feedback', 'feedback_id',
           ARRAY(SELECT x.feedback_id FROM sys.sys_interview_feedback x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_interview_feedback' AND x.feedback_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R1: righe di altri riferiscono le righe di sys.sys_interview_feedback da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_interview_feedback x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_interview_feedback' AND x.feedback_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_job_offers', 'offer_id',
           ARRAY(SELECT x.offer_id FROM sys.sys_job_offers x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_job_offers' AND x.offer_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R2: righe di altri riferiscono le righe di sys.sys_job_offers da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_job_offers x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_job_offers' AND x.offer_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_interviews', 'interview_id',
           ARRAY(SELECT x.interview_id FROM sys.sys_interviews x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_interviews' AND x.interview_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R3: righe di altri riferiscono le righe di sys.sys_interviews da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_interviews x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_interviews' AND x.interview_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_candidate_applications', 'application_id',
           ARRAY(SELECT x.application_id FROM sys.sys_candidate_applications x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_candidate_applications' AND x.application_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R4: righe di altri riferiscono le righe di sys.sys_candidate_applications da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_candidate_applications x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_candidate_applications' AND x.application_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_candidates', 'candidate_id',
           ARRAY(SELECT x.candidate_id FROM sys.sys_candidates x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_candidates' AND u.campo = 'ins' AND x.candidate_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R5: righe di altri riferiscono le righe di sys.sys_candidates da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_candidates x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_candidates' AND u.campo = 'ins' AND x.candidate_id = u.chiave;
UPDATE sys.sys_candidates x
   SET candidate_consent_given_on = (u.prima ->> 'consenso')::date, candidate_status = u.prima ->> 'stato',
       candidate_hired_user_id = (u.prima ->> 'assunto')::uuid
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_candidates' AND u.campo = 'consenso_stato' AND x.candidate_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_job_postings', 'posting_id',
           ARRAY(SELECT x.posting_id FROM sys.sys_job_postings x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_job_postings' AND x.posting_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R6: righe di altri riferiscono le righe di sys.sys_job_postings da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_job_postings x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_job_postings' AND x.posting_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_job_requisitions', 'requisition_id',
           ARRAY(SELECT x.requisition_id FROM sys.sys_job_requisitions x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_job_requisitions' AND x.requisition_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R7: righe di altri riferiscono le righe di sys.sys_job_requisitions da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_job_requisitions x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_job_requisitions' AND x.requisition_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_position_skill_requirements', 'position_skill_requirement_id',
           ARRAY(SELECT x.position_skill_requirement_id FROM sys.sys_position_skill_requirements x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_position_skill_requirements' AND x.position_skill_requirement_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R8: righe di altri riferiscono le righe di sys.sys_position_skill_requirements da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_position_skill_requirements x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_position_skill_requirements' AND x.position_skill_requirement_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_position_kpi_requirements', 'position_kpi_requirement_id',
           ARRAY(SELECT x.position_kpi_requirement_id FROM sys.sys_position_kpi_requirements x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_position_kpi_requirements' AND x.position_kpi_requirement_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R9: righe di altri riferiscono le righe di sys.sys_position_kpi_requirements da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_position_kpi_requirements x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_position_kpi_requirements' AND x.position_kpi_requirement_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_position_learning_requirements', 'position_learning_requirement_id',
           ARRAY(SELECT x.position_learning_requirement_id FROM sys.sys_position_learning_requirements x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_position_learning_requirements' AND x.position_learning_requirement_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R10: righe di altri riferiscono le righe di sys.sys_position_learning_requirements da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_position_learning_requirements x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_position_learning_requirements' AND x.position_learning_requirement_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_positions', 'position_id',
           ARRAY(SELECT x.position_id FROM sys.sys_positions x JOIN staging.rtl_giro2_undo u ON u.onda = '2f' AND u.tabella = 'sys_positions' AND x.position_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2f, guardia R11: righe di altri riferiscono le righe di sys.sys_positions da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_positions x USING staging.rtl_giro2_undo u
 WHERE u.onda = '2f' AND u.tabella = 'sys_positions' AND x.position_id = u.chiave;
DELETE FROM staging.rtl_giro2_undo WHERE onda = '2f';
SELECT ' ok ritorno 2f' AS esito;
COMMIT;
