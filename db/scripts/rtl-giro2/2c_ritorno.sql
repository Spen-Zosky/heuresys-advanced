-- Giro 2, onda 2c: ritorno allo stato di prima di 2c_requisiti_competenze.sql, dal giornale staging.rtl_giro2_undo (onda '2c').
-- Rimette mansioni, requisiti (con la loro storia) e competenze di prima, toglie le righe inserite e il segno
-- staging.rtl_giro2_requisiti, così la 000096 torna a derivare i requisiti di RTL al deploy successivo.
-- Alla fine svuota il giornale dell'onda 2c. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca 2a, 2a0 e 2b.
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
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2c: il giornale ha ancora % righe dell''onda 3d, che si appoggia a questa: prima il ritorno di 3d', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_skills', 's', $e$u.onda = '2c' AND u.tabella = 'sys_user_skills' AND u.campo = 'livello_verifica' AND s.user_skill_id = u.chiave$e$,
         ARRAY['user_skill_proficiency', 'user_skill_source', 'user_skill_is_verified', 'user_skill_verified_by_user_id', 'user_skill_verified_at', 'user_skill_years_experience'],
         ARRAY[$e$u.dopo ->> 'livello'$e$, $e$u.dopo ->> 'fonte'$e$, $e$(u.dopo ->> 'verificata')::boolean$e$, $e$(u.dopo ->> 'verificatore')::uuid$e$, $e$(u.dopo ->> 'verificata_il')::timestamptz$e$, $e$(u.dopo ->> 'anni')::numeric$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2c, guardia D1: % righe di sys.sys_user_skills non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_user_skills', 's', $e$u.onda = '2c' AND u.tabella = 'sys_user_skills' AND u.campo = 'verifica' AND s.user_skill_id = u.chiave$e$,
         ARRAY['user_skill_is_verified', 'user_skill_verified_by_user_id', 'user_skill_verified_at'],
         ARRAY[$e$(u.dopo ->> 'verificata')::boolean$e$, $e$(u.dopo ->> 'verificatore')::uuid$e$, $e$(u.dopo ->> 'verificata_il')::timestamptz$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2c, guardia D2: % righe di sys.sys_user_skills non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_position_skill_requirements', 'r', $e$u.onda = '2c' AND u.tabella = 'sys_position_skill_requirements' AND u.campo = 'livello_peso_criticita' AND r.position_skill_requirement_id = u.chiave$e$,
         ARRAY['required_proficiency', 'weight', 'criticality', 'position_skill_requirement_metadata'],
         ARRAY[$e$u.dopo ->> 'livello'$e$, $e$(u.dopo ->> 'peso')::numeric$e$, $e$u.dopo ->> 'criticita'$e$, $e$u.dopo -> 'metadati'$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2c, guardia D3: % righe di sys.sys_position_skill_requirements non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
  n := pg_temp.rtl_giro2_diversi('sys.sys_positions', 'p', $e$u.onda = '2c' AND u.tabella = 'sys_positions' AND u.campo = 'position_job_role_id' AND p.position_id = u.chiave$e$,
         ARRAY['position_job_role_id'],
         ARRAY[$e$(u.dopo #>> '{}')::uuid$e$]);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2c, guardia D4: % righe di sys.sys_positions non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;
END $guardie$;
-- <<< guardie

-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_user_skills', 'user_skill_id',
           ARRAY(SELECT s.user_skill_id FROM sys.sys_user_skills s JOIN staging.rtl_giro2_undo u ON u.onda = '2c' AND u.tabella = 'sys_user_skills' AND u.campo = 'ins' AND s.user_skill_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2c, guardia R1: righe di altri riferiscono le righe di sys.sys_user_skills da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_user_skills s USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_user_skills' AND u.campo = 'ins' AND s.user_skill_id = u.chiave;
UPDATE sys.sys_user_skills s
   SET user_skill_proficiency = u.prima ->> 'livello', user_skill_source = u.prima ->> 'fonte', user_skill_is_verified = (u.prima ->> 'verificata')::boolean,
       user_skill_verified_by_user_id = (u.prima ->> 'verificatore')::uuid, user_skill_verified_at = (u.prima ->> 'verificata_il')::timestamptz,
       user_skill_years_experience = (u.prima ->> 'anni')::numeric
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2c' AND u.tabella = 'sys_user_skills' AND u.campo = 'livello_verifica' AND s.user_skill_id = u.chiave;
UPDATE sys.sys_user_skills s
   SET user_skill_is_verified = (u.prima ->> 'verificata')::boolean, user_skill_verified_by_user_id = (u.prima ->> 'verificatore')::uuid,
       user_skill_verified_at = (u.prima ->> 'verificata_il')::timestamptz
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2c' AND u.tabella = 'sys_user_skills' AND u.campo = 'verifica' AND s.user_skill_id = u.chiave;

-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_position_skill_requirements', 'position_skill_requirement_id',
           ARRAY(SELECT r.position_skill_requirement_id FROM sys.sys_position_skill_requirements r JOIN staging.rtl_giro2_undo u ON u.onda = '2c' AND u.tabella = 'sys_position_skill_requirements' AND u.campo = 'ins' AND r.position_skill_requirement_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2c, guardia R2: righe di altri riferiscono le righe di sys.sys_position_skill_requirements da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_position_skill_requirements r USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_position_skill_requirements' AND u.campo = 'ins' AND r.position_skill_requirement_id = u.chiave;
UPDATE sys.sys_position_skill_requirements r
   SET required_proficiency = u.prima ->> 'livello', weight = (u.prima ->> 'peso')::numeric, criticality = u.prima ->> 'criticita',
       position_skill_requirement_metadata = u.prima -> 'metadati'
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2c' AND u.tabella = 'sys_position_skill_requirements' AND u.campo = 'livello_peso_criticita'
   AND r.position_skill_requirement_id = u.chiave;
INSERT INTO sys.sys_position_skill_requirements
SELECT (jsonb_populate_record(NULL::sys.sys_position_skill_requirements, u.prima -> 'riga')).*
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2c' AND u.tabella = 'sys_position_skill_requirements' AND u.campo = 'del'
ON CONFLICT DO NOTHING;
INSERT INTO sys.sys_position_skill_requirement_history
SELECT (jsonb_populate_record(NULL::sys.sys_position_skill_requirement_history, h)).*
  FROM staging.rtl_giro2_undo u, jsonb_array_elements(u.prima -> 'storia') h
 WHERE u.onda = '2c' AND u.tabella = 'sys_position_skill_requirements' AND u.campo = 'del'
ON CONFLICT DO NOTHING;

UPDATE sys.sys_positions p SET position_job_role_id = (u.prima #>> '{}')::uuid
  FROM staging.rtl_giro2_undo u WHERE u.onda = '2c' AND u.tabella = 'sys_positions' AND u.campo = 'position_job_role_id' AND p.position_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_reference_translations', 'reference_translation_id',
           ARRAY(SELECT t.reference_translation_id FROM sys.sys_reference_translations t JOIN staging.rtl_giro2_undo u ON u.onda = '2c' AND u.tabella = 'sys_reference_translations' AND u.campo = 'ins' AND t.reference_translation_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2c, guardia R3: righe di altri riferiscono le righe di sys.sys_reference_translations da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_reference_translations t USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_reference_translations' AND u.campo = 'ins' AND t.reference_translation_id = u.chiave;
-- Le traduzioni delle mansioni che si tolgono vanno via con loro, anche quelle che non stanno nel giornale:
-- in produzione le 20 traduzioni le ha scritte 2c_traduzioni_en_20261214.sql (14/12/2026), non questa onda.
-- Senza, resterebbero orfane e la 000255 fermerebbe la catena al deploy successivo.
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_reference_translations', 'entity_id',
           ARRAY(SELECT t.entity_id FROM sys.sys_reference_translations t JOIN staging.rtl_giro2_undo u ON u.onda = '2c' AND u.tabella = 'sys_job_roles' AND u.campo = 'ins' AND t.entity_table = 'sys_job_roles' AND t.entity_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2c, guardia R4: righe di altri riferiscono le righe di sys.sys_reference_translations da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_reference_translations t USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_job_roles' AND u.campo = 'ins'
   AND t.entity_table = 'sys_job_roles' AND t.entity_id = u.chiave;
-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)
DO $guardia$ DECLARE r text; BEGIN
  SELECT pg_temp.rtl_giro2_riferimenti('sys.sys_job_roles', 'job_role_id',
           ARRAY(SELECT j.job_role_id FROM sys.sys_job_roles j JOIN staging.rtl_giro2_undo u ON u.onda = '2c' AND u.tabella = 'sys_job_roles' AND u.campo = 'ins' AND j.job_role_id = u.chiave)) INTO r;
  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno 2c, guardia R5: righe di altri riferiscono le righe di sys.sys_job_roles da togliere (%)', r; END IF;
END $guardia$;
-- <<< guardia dei riferimenti
DELETE FROM sys.sys_job_roles j USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_job_roles' AND u.campo = 'ins' AND j.job_role_id = u.chiave;

DO $r$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM sys.sys_reference_translations t
   WHERE t.entity_table = 'sys_job_roles' AND NOT EXISTS (SELECT 1 FROM sys.sys_job_roles j WHERE j.job_role_id = t.entity_id);
  IF n > 0 THEN RAISE EXCEPTION 'ritorno 2c: % traduzioni di mansioni senza la mansione', n; END IF;
END $r$;

DROP TABLE IF EXISTS staging.rtl_giro2_requisiti;
DELETE FROM staging.rtl_giro2_undo WHERE onda = '2c';
SELECT ' ok ritorno 2c' AS esito;
COMMIT;
