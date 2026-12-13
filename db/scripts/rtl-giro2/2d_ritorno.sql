-- Giro 2, onda 2d: ritorno allo stato di prima di 2d_vigilanza_formazione.sql, dal giornale staging.rtl_giro2_undo (onda '2d').
-- Toglie assegnazioni, completamenti, requisiti formativi, passi e percorsi inseriti; rimette obbligatorie le assegnazioni
-- e i requisiti formativi di prima e gli attributi di vigilanza delle posizioni. Alla fine svuota il giornale dell'onda 2d.
-- Si usa solo con il sì di chi ha chiesto l'onda. Non tocca 2a0, 2a, 2b e 2c.
\set ON_ERROR_STOP on
BEGIN;

DELETE FROM sys.sys_user_learning_assignments a USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_user_learning_assignments' AND u.campo = 'ins' AND a.user_learning_assignment_id = u.chiave;
UPDATE sys.sys_user_learning_assignments a SET user_learning_assignment_is_mandatory = (u.prima #>> '{}')::boolean
  FROM staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_user_learning_assignments' AND u.campo = 'user_learning_assignment_is_mandatory'
   AND a.user_learning_assignment_id = u.chiave;
DELETE FROM sys.sys_user_learning_evidence e USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_user_learning_evidence' AND u.campo = 'ins' AND e.user_learning_evidence_id = u.chiave;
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
DELETE FROM sys.sys_learning_path_steps s USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_learning_path_steps' AND u.campo = 'ins' AND s.learning_path_step_id = u.chiave;
DELETE FROM sys.sys_learning_paths p USING staging.rtl_giro2_undo u
 WHERE u.onda = '2d' AND u.tabella = 'sys_learning_paths' AND u.campo = 'ins' AND p.learning_path_id = u.chiave;

DELETE FROM staging.rtl_giro2_undo WHERE onda = '2d';
SELECT ' ok ritorno 2d' AS esito;
COMMIT;
