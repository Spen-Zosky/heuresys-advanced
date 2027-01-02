-- Giro 2, onda 2d: ritorno allo stato di prima di 2d_vigilanza_formazione.sql, dal giornale staging.rtl_giro2_undo (onda '2d').
-- Toglie assegnazioni, completamenti, requisiti formativi, passi e percorsi inseriti; rimette obbligatorie le assegnazioni
-- e i requisiti formativi di prima e gli attributi di vigilanza delle posizioni. Alla fine svuota il giornale dell'onda 2d.
-- Si usa solo con il sì di chi ha chiesto l'onda. Non tocca 2a0, 2a, 2b e 2c.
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
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2d: il giornale ha ancora % righe dell''onda 3d, che si appoggia a questa: prima il ritorno di 3d', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_learning_assignments', 'a', $e$u.onda = '2d' AND u.tabella = 'sys_user_learning_assignments' AND u.campo = 'user_learning_assignment_is_mandatory' AND a.user_learning_assignment_id = u.chiave$e$,
         ARRAY['user_learning_assignment_is_mandatory'],
         ARRAY[$e$(u.dopo #>> '{}')::boolean$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2d, guardia D1: % righe di sys.sys_user_learning_assignments non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_position_learning_requirements', 'r', $e$u.onda = '2d' AND u.tabella = 'sys_position_learning_requirements' AND u.campo = 'is_mandatory' AND r.position_learning_requirement_id = u.chiave$e$,
         ARRAY['is_mandatory'],
         ARRAY[$e$(u.dopo #>> '{}')::boolean$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2d, guardia D2: % righe di sys.sys_position_learning_requirements non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_positions', 'p', $e$u.onda = '2d' AND u.tabella = 'sys_positions' AND u.campo = 'position_metadata.giro2_regolamentare' AND p.position_id = u.chiave$e$,
         ARRAY['position_metadata'],
         ARRAY[$e$CASE WHEN u.dopo IS NULL OR u.dopo = 'null'::jsonb THEN p.position_metadata - 'giro2_regolamentare'
                                ELSE p.position_metadata || jsonb_build_object('giro2_regolamentare', u.dopo) END$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2d, guardia D3: % righe di sys.sys_positions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie

-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_user_learning_assignments', 'user_learning_assignment_id',
           ARRAY(SELECT a.user_learning_assignment_id FROM sys.sys_user_learning_assignments a JOIN staging.rtl_giro2_undo u ON u.onda = '2d' AND u.tabella = 'sys_user_learning_assignments' AND u.campo = 'ins' AND a.user_learning_assignment_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2d, guardia R1: righe di altri riferiscono le righe di sys.sys_user_learning_assignments da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_user_learning_assignments a USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_user_learning_assignments' AND u.campo = 'ins' AND a.user_learning_assignment_id = u.chiave;
UPDATE sys.sys_user_learning_assignments a SET user_learning_assignment_is_mandatory = (u.prima #>> '{}')::boolean
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_user_learning_assignments' AND u.campo = 'user_learning_assignment_is_mandatory'
   AND a.user_learning_assignment_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_user_learning_evidence', 'user_learning_evidence_id',
           ARRAY(SELECT e.user_learning_evidence_id FROM sys.sys_user_learning_evidence e JOIN staging.rtl_giro2_undo u ON u.onda = '2d' AND u.tabella = 'sys_user_learning_evidence' AND u.campo = 'ins' AND e.user_learning_evidence_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2d, guardia R2: righe di altri riferiscono le righe di sys.sys_user_learning_evidence da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_user_learning_evidence e USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_user_learning_evidence' AND u.campo = 'ins' AND e.user_learning_evidence_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_position_learning_requirements', 'position_learning_requirement_id',
           ARRAY(SELECT r.position_learning_requirement_id FROM sys.sys_position_learning_requirements r JOIN staging.rtl_giro2_undo u ON u.onda = '2d' AND u.tabella = 'sys_position_learning_requirements' AND u.campo = 'ins' AND r.position_learning_requirement_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2d, guardia R3: righe di altri riferiscono le righe di sys.sys_position_learning_requirements da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_position_learning_requirements r USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_position_learning_requirements' AND u.campo = 'ins' AND r.position_learning_requirement_id = u.chiave;
UPDATE sys.sys_position_learning_requirements r SET is_mandatory = (u.prima #>> '{}')::boolean
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_position_learning_requirements' AND u.campo = 'is_mandatory' AND r.position_learning_requirement_id = u.chiave;
UPDATE sys.sys_positions p
   SET position_metadata = CASE WHEN u.prima IS NULL OR u.prima = 'null'::jsonb THEN p.position_metadata - 'giro2_regolamentare'
                                ELSE p.position_metadata || jsonb_build_object('giro2_regolamentare', u.prima) END
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_positions' AND u.campo = 'position_metadata.giro2_regolamentare' AND p.position_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_learning_path_steps', 'learning_path_step_id',
           ARRAY(SELECT s.learning_path_step_id FROM sys.sys_learning_path_steps s JOIN staging.rtl_giro2_undo u ON u.onda = '2d' AND u.tabella = 'sys_learning_path_steps' AND u.campo = 'ins' AND s.learning_path_step_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2d, guardia R4: righe di altri riferiscono le righe di sys.sys_learning_path_steps da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_learning_path_steps s USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_learning_path_steps' AND u.campo = 'ins' AND s.learning_path_step_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_learning_paths', 'learning_path_id',
           ARRAY(SELECT p.learning_path_id FROM sys.sys_learning_paths p JOIN staging.rtl_giro2_undo u ON u.onda = '2d' AND u.tabella = 'sys_learning_paths' AND u.campo = 'ins' AND p.learning_path_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2d, guardia R5: righe di altri riferiscono le righe di sys.sys_learning_paths da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_learning_paths p USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_learning_paths' AND u.campo = 'ins' AND p.learning_path_id = u.chiave;

DELETE FROM staging.rtl_giro2_undo WHERE onda = '2d';
SELECT ' ok ritorno 2d' AS esito;
COMMIT;
