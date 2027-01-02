-- Giro 3, onda 3d: ritorno allo stato di prima di 3d_dati_giro3.sql, dal giornale staging.rtl_giro2_undo (onda '3d').
-- Rimette i valori di prima dove l'onda li ha cambiati e toglie le valutazioni 2026 che ha inserito.
-- Alla fine svuota il giornale dell'onda 3d. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca le onde del giro 2.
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
  n := pg_temp.rtl_giro2_diversi('sys.sys_goal_check_ins', 'c', $e$u.onda = '3d' AND u.tabella = 'sys_goal_check_ins' AND c.check_in_id = u.chiave$e$,
         ARRAY['check_in_date'],
         ARRAY[$e$(u.dopo #>> '{}')::date$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D1: % righe di sys.sys_goal_check_ins non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_target_positions', 't', $e$u.onda = '3d' AND u.tabella = 'sys_user_target_positions' AND t.user_target_position_id = u.chiave$e$,
         ARRAY['user_target_position_review_status'],
         ARRAY[$e$u.dopo #>> '{}'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D2: % righe di sys.sys_user_target_positions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_contracts', 'c', $e$u.onda = '3d' AND u.tabella = 'sys_user_contracts' AND c.user_contract_id = u.chiave$e$,
         ARRAY['user_contract_job_title'],
         ARRAY[$e$u.dopo #>> '{}'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D3: % righe di sys.sys_user_contracts non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_review_cycles', 'y', $e$u.onda = '3d' AND u.tabella = 'sys_review_cycles' AND y.review_cycle_id = u.chiave$e$,
         ARRAY['review_cycle_status', 'review_cycle_opened_at', 'review_cycle_self_deadline', 'review_cycle_manager_deadline'],
         ARRAY[$e$u.dopo ->> 'stato'$e$, $e$(u.dopo ->> 'aperto')::timestamptz$e$, $e$(u.dopo ->> 'auto')::date$e$, $e$(u.dopo ->> 'capo')::date$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D4: % righe di sys.sys_review_cycles non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_performance_reviews', 'r', $e$u.onda = '3d' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'voto' AND r.review_id = u.chiave$e$,
         ARRAY['review_overall_rating'],
         ARRAY[$e$(u.dopo #>> '{}')::numeric$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D5: % righe di sys.sys_performance_reviews non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_performance_reviews', 'r', $e$u.onda = '3d' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'casella' AND r.review_id = u.chiave$e$,
         ARRAY['review_performance_box'],
         ARRAY[$e$(u.dopo #>> '{}')::integer$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D6: % righe di sys.sys_performance_reviews non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_kpi_measurements', 'm', $e$u.onda = '3d' AND u.tabella = 'sys_kpi_measurements' AND m.kpi_measurement_id = u.chiave$e$,
         ARRAY['kpi_measurement_unit'],
         ARRAY[$e$u.dopo #>> '{}'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D7: % righe di sys.sys_kpi_measurements non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_kpi_definitions', 'd', $e$u.onda = '3d' AND u.tabella = 'sys_kpi_definitions' AND d.kpi_definition_id = u.chiave$e$,
         ARRAY['kpi_definition_unit'],
         ARRAY[$e$u.dopo #>> '{}'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 3d, guardia D8: % righe di sys.sys_kpi_definitions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie
SET LOCAL TimeZone = 'Europe/Rome';

UPDATE sys.sys_goal_check_ins c
   SET check_in_date = (u.prima #>> '{}')::date
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_goal_check_ins' AND c.check_in_id = u.chiave;

UPDATE sys.sys_user_target_positions t
   SET user_target_position_review_status = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_user_target_positions' AND t.user_target_position_id = u.chiave;

UPDATE sys.sys_user_contracts c
   SET user_contract_job_title = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_user_contracts' AND c.user_contract_id = u.chiave;

UPDATE sys.sys_review_cycles y
   SET review_cycle_status = u.prima ->> 'stato', review_cycle_opened_at = (u.prima ->> 'aperto')::timestamptz,
       review_cycle_self_deadline = (u.prima ->> 'auto')::date, review_cycle_manager_deadline = (u.prima ->> 'capo')::date
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_review_cycles' AND y.review_cycle_id = u.chiave;

UPDATE sys.sys_performance_reviews r
   SET review_overall_rating = (u.prima #>> '{}')::numeric
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'voto' AND r.review_id = u.chiave;

UPDATE sys.sys_performance_reviews r
   SET review_performance_box = (u.prima #>> '{}')::integer
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'casella' AND r.review_id = u.chiave;

-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_performance_reviews', 'review_id',
           ARRAY(SELECT r.review_id FROM sys.sys_performance_reviews r JOIN staging.rtl_giro2_undo u ON u.onda = '3d' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'ins' AND r.review_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 3d, guardia R1: righe di altri riferiscono le righe di sys.sys_performance_reviews da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_performance_reviews r
 USING staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_performance_reviews' AND u.campo = 'ins' AND r.review_id = u.chiave;

UPDATE sys.sys_kpi_measurements m
   SET kpi_measurement_unit = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_kpi_measurements' AND m.kpi_measurement_id = u.chiave;

UPDATE sys.sys_kpi_definitions d
   SET kpi_definition_unit = u.prima #>> '{}'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '3d' AND u.tabella = 'sys_kpi_definitions' AND d.kpi_definition_id = u.chiave;

DELETE FROM staging.rtl_giro2_undo WHERE onda = '3d';
\echo ok ritorno 3d
COMMIT;
