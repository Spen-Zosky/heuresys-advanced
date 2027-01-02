-- Giro 2, onda 2a: ritorno allo stato di prima di 2a0_nessuno_scende.sql e 2a_carriera_fasce.sql, dal giornale staging.rtl_giro2_undo.
-- Toglie solo le righe che l'onda ha inserito (profili di fascia, eventi di carriera) e rimette i valori di prima dove li ha cambiati.
-- Alla fine svuota il giornale delle onde 2a e 2a0, così una nuova corsa riparte pulita. Si usa solo con il sì di chi ha chiesto l'onda.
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
  SELECT count(*) INTO n FROM staging.rtl_giro2_undo WHERE onda = '2f';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a: il giornale ha ancora % righe dell''onda 2f, che si appoggia a questa: prima il ritorno di 2f', n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_giro2_undo WHERE onda = '3d';
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a: il giornale ha ancora % righe dell''onda 3d, che si appoggia a questa: prima il ritorno di 3d', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_timeline_events', 't', $e$u.onda = '2a' AND u.tabella = 'sys_user_timeline_events' AND u.campo = 'user_timeline_event_occurred_at' AND t.user_timeline_event_id = u.chiave$e$,
         ARRAY['user_timeline_event_occurred_at'],
         ARRAY[$e$(u.dopo #>> '{}')::timestamptz$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D1: % righe di sys.sys_user_timeline_events non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_position_assignments', 'a', $e$u.onda = '2a' AND u.tabella = 'sys_user_position_assignments' AND u.campo = 'user_position_assignment_start_date' AND a.user_position_assignment_id = u.chiave$e$,
         ARRAY['user_position_assignment_start_date'],
         ARRAY[$e$(u.dopo #>> '{}')::date$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D2: % righe di sys.sys_user_position_assignments non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_position_assignments', 'a', $e$u.onda = '2a' AND u.tabella = 'sys_user_position_assignments' AND u.campo = 'user_position_assignment_metadata.giro2' AND a.user_position_assignment_id = u.chiave$e$,
         ARRAY['user_position_assignment_metadata'],
         ARRAY[$e$CASE WHEN u.dopo IS NULL THEN a.user_position_assignment_metadata - 'giro2'
                                                ELSE a.user_position_assignment_metadata || jsonb_build_object('giro2', u.dopo) END$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D3: % righe di sys.sys_user_position_assignments non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_contracts', 'c', $e$u.onda = '2a' AND u.tabella = 'sys_user_contracts' AND u.campo = 'user_contract_metadata.giro2' AND c.user_contract_id = u.chiave$e$,
         ARRAY['user_contract_metadata'],
         ARRAY[$e$CASE WHEN u.dopo IS NULL THEN c.user_contract_metadata - 'giro2' ELSE c.user_contract_metadata || jsonb_build_object('giro2', u.dopo) END$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D4: % righe di sys.sys_user_contracts non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_positions', 'p', $e$u.onda = '2a' AND u.tabella = 'sys_positions' AND u.campo = 'position_metadata.giro2' AND p.position_id = u.chiave$e$,
         ARRAY['position_metadata'],
         ARRAY[$e$CASE WHEN u.dopo IS NULL THEN p.position_metadata - 'giro2' ELSE p.position_metadata || jsonb_build_object('giro2', u.dopo) END$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D5: % righe di sys.sys_positions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_position_compensation_profiles', 'pc', $e$u.onda = '2a' AND u.tabella = 'sys_position_compensation_profiles' AND u.campo = 'compensation_band_id' AND pc.position_id = u.chiave$e$,
         ARRAY['compensation_band_id'],
         ARRAY[$e$(u.dopo #>> '{}')::uuid$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D6: % righe di sys.sys_position_compensation_profiles non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_pay_slips', 's', $e$u.onda = '2a0' AND u.tabella = 'sys_user_pay_slips' AND s.user_pay_slip_id = u.chiave$e$,
         ARRAY['user_pay_slip_gross_pay', 'user_pay_slip_net_pay', 'user_pay_slip_deductions'],
         ARRAY[$e$(u.dopo ->> 'lordo')::numeric$e$, $e$(u.dopo ->> 'netto')::numeric$e$, $e$u.dopo -> 'trattenute'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D7: % righe di sys.sys_user_pay_slips non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_employment', 'e', $e$u.onda = '2a0' AND u.tabella = 'sys_user_employment' AND e.user_employment_id = u.chiave$e$,
         ARRAY['user_employment_pay_scale_level', 'user_employment_salary'],
         ARRAY[$e$u.dopo ->> 'livello'$e$, $e$(u.dopo ->> 'ral')::numeric$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D8: % righe di sys.sys_user_employment non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_contracts', 'c', $e$u.onda = '2a0' AND u.tabella = 'sys_user_contracts' AND c.user_contract_id = u.chiave$e$,
         ARRAY['user_contract_ccnl_level', 'user_contract_gross_annual_salary'],
         ARRAY[$e$u.dopo ->> 'livello'$e$, $e$(u.dopo ->> 'ral')::numeric$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2a, guardia D9: % righe di sys.sys_user_contracts non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie
-- 2a
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_user_timeline_events', 'user_timeline_event_id',
           ARRAY(SELECT t.user_timeline_event_id FROM sys.sys_user_timeline_events t JOIN staging.rtl_giro2_undo u ON u.onda = '2a' AND u.tabella = 'sys_user_timeline_events' AND u.campo = 'ins' AND t.user_timeline_event_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2a, guardia R1: righe di altri riferiscono le righe di sys.sys_user_timeline_events da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_user_timeline_events t USING staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_user_timeline_events' AND u.campo = 'ins' AND t.user_timeline_event_id = u.chiave;
UPDATE sys.sys_user_timeline_events t SET user_timeline_event_occurred_at = (u.prima #>> '{}')::timestamptz FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_user_timeline_events' AND u.campo = 'user_timeline_event_occurred_at' AND t.user_timeline_event_id = u.chiave;
UPDATE sys.sys_user_position_assignments a SET user_position_assignment_start_date = (u.prima #>> '{}')::date FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_user_position_assignments' AND u.campo = 'user_position_assignment_start_date' AND a.user_position_assignment_id = u.chiave;
UPDATE sys.sys_user_position_assignments a
   SET user_position_assignment_metadata = CASE WHEN u.prima IS NULL THEN a.user_position_assignment_metadata - 'giro2'
                                                ELSE a.user_position_assignment_metadata || jsonb_build_object('giro2', u.prima) END
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_user_position_assignments' AND u.campo = 'user_position_assignment_metadata.giro2' AND a.user_position_assignment_id = u.chiave;
UPDATE sys.sys_user_contracts c
   SET user_contract_metadata = CASE WHEN u.prima IS NULL THEN c.user_contract_metadata - 'giro2' ELSE c.user_contract_metadata || jsonb_build_object('giro2', u.prima) END
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_user_contracts' AND u.campo = 'user_contract_metadata.giro2' AND c.user_contract_id = u.chiave;
UPDATE sys.sys_positions p
   SET position_metadata = CASE WHEN u.prima IS NULL THEN p.position_metadata - 'giro2' ELSE p.position_metadata || jsonb_build_object('giro2', u.prima) END
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_positions' AND u.campo = 'position_metadata.giro2' AND p.position_id = u.chiave;
UPDATE sys.sys_position_compensation_profiles pc SET compensation_band_id = (u.prima #>> '{}')::uuid FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_position_compensation_profiles' AND u.campo = 'compensation_band_id' AND pc.position_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_position_compensation_profiles', 'position_id',
           ARRAY(SELECT pc.position_id FROM sys.sys_position_compensation_profiles pc JOIN staging.rtl_giro2_undo u ON u.onda = '2a' AND u.tabella = 'sys_position_compensation_profiles' AND u.campo = 'ins' AND pc.position_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2a, guardia R2: righe di altri riferiscono le righe di sys.sys_position_compensation_profiles da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_position_compensation_profiles pc USING staging.rtl_giro2_undo u
 WHERE u.onda = '2a' AND u.tabella = 'sys_position_compensation_profiles' AND u.campo = 'ins' AND pc.position_id = u.chiave;
-- 2a0
UPDATE sys.sys_user_pay_slips s SET user_pay_slip_gross_pay = (u.prima ->> 'lordo')::numeric, user_pay_slip_net_pay = (u.prima ->> 'netto')::numeric,
       user_pay_slip_deductions = u.prima -> 'trattenute'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2a0' AND u.tabella = 'sys_user_pay_slips' AND s.user_pay_slip_id = u.chiave;
UPDATE sys.sys_user_employment e SET user_employment_pay_scale_level = u.prima ->> 'livello', user_employment_salary = (u.prima ->> 'ral')::numeric
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2a0' AND u.tabella = 'sys_user_employment' AND e.user_employment_id = u.chiave;
UPDATE sys.sys_user_contracts c SET user_contract_ccnl_level = u.prima ->> 'livello', user_contract_gross_annual_salary = (u.prima ->> 'ral')::numeric
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2a0' AND u.tabella = 'sys_user_contracts' AND c.user_contract_id = u.chiave;
DELETE FROM staging.rtl_giro2_undo WHERE onda IN ('2a', '2a0');
SELECT ' ok ritorno 2a e 2a0' AS esito;
COMMIT;
