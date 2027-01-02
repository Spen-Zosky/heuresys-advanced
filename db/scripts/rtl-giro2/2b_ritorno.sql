-- Giro 2, onda 2b: ritorno allo stato di prima di 2b_valutazioni_obiettivi.sql, dal giornale staging.rtl_giro2_undo (onda '2b').
-- Rimette i valori di prima dove l'onda li ha cambiati e toglie le righe che ha inserito (cicli, punteggi di talento).
-- Alla fine svuota il giornale dell'onda 2b. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca le onde 2a e 2a0.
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
  SELECT count(*) INTO n FROM staging.rtl_giro2_undo WHERE onda = '2e';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b: il giornale ha ancora % righe dell''onda 2e, che si appoggia a questa: prima il ritorno di 2e', n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_giro2_undo WHERE onda = '3d';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b: il giornale ha ancora % righe dell''onda 3d, che si appoggia a questa: prima il ritorno di 3d', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_goals', 'o', $e$u.onda = '2b' AND u.tabella = 'sys_goals' AND o.goal_id = u.chiave$e$,
         ARRAY['goal_status', 'goal_progress_percent', 'goal_weight', 'goal_completed_at', 'goal_parent_goal_id'],
         ARRAY[$e$u.dopo ->> 'stato'$e$, $e$(u.dopo ->> 'avanzamento')::int$e$, $e$(u.dopo ->> 'peso')::numeric$e$, $e$(u.dopo ->> 'completato')::timestamptz$e$, $e$(u.dopo ->> 'genitore')::uuid$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D1: % righe di sys.sys_goals non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_goal_check_ins', 'c', $e$u.onda = '2b' AND u.tabella = 'sys_goal_check_ins' AND c.check_in_id = u.chiave$e$,
         ARRAY['check_in_new_progress', 'check_in_status_update'],
         ARRAY[$e$(u.dopo ->> 'nuovo')::int$e$, $e$u.dopo ->> 'stato'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D2: % righe di sys.sys_goal_check_ins non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_okrs', 'k', $e$u.onda = '2b' AND u.tabella = 'sys_okrs' AND k.okr_id = u.chiave$e$,
         ARRAY['okr_owner_user_id', 'okr_status'],
         ARRAY[$e$(u.dopo ->> 'titolare')::uuid$e$, $e$u.dopo ->> 'stato'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D3: % righe di sys.sys_okrs non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_mentorships', 'm', $e$u.onda = '2b' AND u.tabella = 'sys_mentorships' AND m.mentorship_id = u.chiave$e$,
         ARRAY['mentorship_status'],
         ARRAY[$e$u.dopo #>> '{}'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D4: % righe di sys.sys_mentorships non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_talent_scores', 's', $e$u.onda = '2b' AND u.tabella = 'sys_talent_scores' AND u.campo <> 'ins' AND s.talent_score_id = u.chiave$e$,
         ARRAY['talent_score_performance', 'talent_score_potential', 'talent_score_band', 'talent_score_computed_at', 'talent_score_payload'],
         ARRAY[$e$(u.dopo ->> 'prestazione')::numeric$e$, $e$(u.dopo ->> 'potenziale')::numeric$e$, $e$u.dopo ->> 'fascia'$e$, $e$(u.dopo ->> 'calcolato_il')::timestamptz$e$, $e$CASE WHEN u.dopo -> 'giro2' IS NULL OR jsonb_typeof(u.dopo -> 'giro2') = 'null'
                                   THEN s.talent_score_payload - 'giro2'
                                   ELSE s.talent_score_payload || jsonb_build_object('giro2', u.dopo -> 'giro2') END$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D5: % righe di sys.sys_talent_scores non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_calibration_discussions', 'c', $e$u.onda = '2b' AND u.tabella = 'sys_calibration_discussions' AND c.calibration_discussion_id = u.chiave$e$,
         ARRAY['calibration_discussion_review_id', 'calibration_discussion_original_rating', 'calibration_discussion_calibrated_rating', 'calibration_discussion_original_potential', 'calibration_discussion_calibrated_potential', 'calibration_discussion_was_adjusted', 'calibration_discussion_discussed_at'],
         ARRAY[$e$(u.dopo ->> 'review')::uuid$e$, $e$(u.dopo ->> 'orig')::numeric$e$, $e$(u.dopo ->> 'cal')::numeric$e$, $e$u.dopo ->> 'pot_o'$e$, $e$u.dopo ->> 'pot_c'$e$, $e$(u.dopo ->> 'adj')::boolean$e$, $e$(u.dopo ->> 'quando')::timestamptz$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D6: % righe di sys.sys_calibration_discussions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_calibration_sessions', 's', $e$u.onda = '2b' AND u.tabella = 'sys_calibration_sessions' AND s.calibration_session_id = u.chiave$e$,
         ARRAY['calibration_session_cycle_id', 'calibration_session_status', 'calibration_session_adjustments_count'],
         ARRAY[$e$(u.dopo ->> 'ciclo')::uuid$e$, $e$u.dopo ->> 'stato'$e$, $e$(u.dopo ->> 'correzioni')::int$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D7: % righe di sys.sys_calibration_sessions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_performance_reviews', 'r', $e$u.onda = '2b' AND u.tabella = 'sys_performance_reviews' AND r.review_id = u.chiave$e$,
         ARRAY['review_cycle_id', 'review_status', 'review_performance_box', 'review_potential_box', 'review_calibrated_rating', 'review_pre_calibration_rating', 'review_potential_rating', 'review_calibrated_at'],
         ARRAY[$e$(u.dopo ->> 'ciclo')::uuid$e$, $e$u.dopo ->> 'stato'$e$, $e$(u.dopo ->> 'box_p')::int$e$, $e$(u.dopo ->> 'box_q')::int$e$, $e$(u.dopo ->> 'calibrato')::numeric$e$, $e$(u.dopo ->> 'pre')::numeric$e$, $e$u.dopo ->> 'potenziale'$e$, $e$(u.dopo ->> 'calibrato_il')::timestamptz$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2b, guardia D8: % righe di sys.sys_performance_reviews non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie

UPDATE sys.sys_goals o
   SET goal_status = u.prima ->> 'stato', goal_progress_percent = (u.prima ->> 'avanzamento')::int, goal_weight = (u.prima ->> 'peso')::numeric,
       goal_completed_at = (u.prima ->> 'completato')::timestamptz, goal_parent_goal_id = (u.prima ->> 'genitore')::uuid
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_goals' AND o.goal_id = u.chiave;

UPDATE sys.sys_goal_check_ins c SET check_in_new_progress = (u.prima ->> 'nuovo')::int, check_in_status_update = u.prima ->> 'stato'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_goal_check_ins' AND c.check_in_id = u.chiave;

UPDATE sys.sys_okrs k SET okr_owner_user_id = (u.prima ->> 'titolare')::uuid, okr_status = u.prima ->> 'stato'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_okrs' AND k.okr_id = u.chiave;

UPDATE sys.sys_mentorships m SET mentorship_status = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_mentorships' AND m.mentorship_id = u.chiave;

-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_talent_scores', 'talent_score_id',
           ARRAY(SELECT s.talent_score_id FROM sys.sys_talent_scores s JOIN staging.rtl_giro2_undo u ON u.onda = '2b' AND u.tabella = 'sys_talent_scores' AND u.campo = 'ins' AND s.talent_score_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2b, guardia R1: righe di altri riferiscono le righe di sys.sys_talent_scores da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_talent_scores s USING staging.rtl_giro2_undo u
 WHERE u.onda = '2b' AND u.tabella = 'sys_talent_scores' AND u.campo = 'ins' AND s.talent_score_id = u.chiave;
UPDATE sys.sys_talent_scores s
   SET talent_score_performance = (u.prima ->> 'prestazione')::numeric, talent_score_potential = (u.prima ->> 'potenziale')::numeric,
       talent_score_band = u.prima ->> 'fascia', talent_score_computed_at = (u.prima ->> 'calcolato_il')::timestamptz,
       talent_score_payload = CASE WHEN u.prima -> 'giro2' IS NULL OR jsonb_typeof(u.prima -> 'giro2') = 'null'
                                   THEN s.talent_score_payload - 'giro2'
                                   ELSE s.talent_score_payload || jsonb_build_object('giro2', u.prima -> 'giro2') END
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_talent_scores' AND u.campo <> 'ins' AND s.talent_score_id = u.chiave;

UPDATE sys.sys_calibration_discussions c
   SET calibration_discussion_review_id = (u.prima ->> 'review')::uuid, calibration_discussion_original_rating = (u.prima ->> 'orig')::numeric,
       calibration_discussion_calibrated_rating = (u.prima ->> 'cal')::numeric, calibration_discussion_original_potential = u.prima ->> 'pot_o',
       calibration_discussion_calibrated_potential = u.prima ->> 'pot_c', calibration_discussion_was_adjusted = (u.prima ->> 'adj')::boolean,
       calibration_discussion_discussed_at = (u.prima ->> 'quando')::timestamptz
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_calibration_discussions' AND c.calibration_discussion_id = u.chiave;

UPDATE sys.sys_calibration_sessions s
   SET calibration_session_cycle_id = (u.prima ->> 'ciclo')::uuid, calibration_session_status = u.prima ->> 'stato',
       calibration_session_adjustments_count = (u.prima ->> 'correzioni')::int
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_calibration_sessions' AND s.calibration_session_id = u.chiave;

UPDATE sys.sys_performance_reviews r
   SET review_cycle_id = (u.prima ->> 'ciclo')::uuid, review_status = u.prima ->> 'stato',
       review_performance_box = (u.prima ->> 'box_p')::int, review_potential_box = (u.prima ->> 'box_q')::int,
       review_calibrated_rating = (u.prima ->> 'calibrato')::numeric, review_pre_calibration_rating = (u.prima ->> 'pre')::numeric,
       review_potential_rating = u.prima ->> 'potenziale', review_calibrated_at = (u.prima ->> 'calibrato_il')::timestamptz
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2b' AND u.tabella = 'sys_performance_reviews' AND r.review_id = u.chiave;

-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_review_cycles', 'review_cycle_id',
           ARRAY(SELECT y.review_cycle_id FROM sys.sys_review_cycles y JOIN staging.rtl_giro2_undo u ON u.onda = '2b' AND u.tabella = 'sys_review_cycles' AND u.campo = 'ins' AND y.review_cycle_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2b, guardia R2: righe di altri riferiscono le righe di sys.sys_review_cycles da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_review_cycles y USING staging.rtl_giro2_undo u
 WHERE u.onda = '2b' AND u.tabella = 'sys_review_cycles' AND u.campo = 'ins' AND y.review_cycle_id = u.chiave;

DELETE FROM staging.rtl_giro2_undo WHERE onda = '2b';
SELECT ' ok ritorno 2b' AS esito;
COMMIT;
