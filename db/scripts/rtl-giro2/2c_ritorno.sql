-- Giro 2, onda 2c: ritorno allo stato di prima di 2c_requisiti_competenze.sql, dal giornale staging.rtl_giro2_undo (onda '2c').
-- Rimette mansioni, requisiti (con la loro storia) e competenze di prima, toglie le righe inserite e il segno
-- staging.rtl_giro2_requisiti, così la 000096 torna a derivare i requisiti di RTL al deploy successivo.
-- Alla fine svuota il giornale dell'onda 2c. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca 2a, 2a0 e 2b.
\set ON_ERROR_STOP on
BEGIN;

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
DELETE FROM sys.sys_reference_translations t USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_reference_translations' AND u.campo = 'ins' AND t.reference_translation_id = u.chiave;
-- Le traduzioni delle mansioni che si tolgono vanno via con loro, anche quelle che non stanno nel giornale:
-- in produzione le 20 traduzioni le ha scritte 2c_traduzioni_en_20261214.sql (14/12/2026), non questa onda.
-- Senza, resterebbero orfane e la 000255 fermerebbe la catena al deploy successivo.
DELETE FROM sys.sys_reference_translations t USING staging.rtl_giro2_undo u
 WHERE u.onda = '2c' AND u.tabella = 'sys_job_roles' AND u.campo = 'ins'
   AND t.entity_table = 'sys_job_roles' AND t.entity_id = u.chiave;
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
