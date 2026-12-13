-- Giro 2, onda 2a: ritorno allo stato di prima di 2a0_nessuno_scende.sql e 2a_carriera_fasce.sql, dal giornale staging.rtl_giro2_undo.
-- Toglie solo le righe che l'onda ha inserito (profili di fascia, eventi di carriera) e rimette i valori di prima dove li ha cambiati.
-- Alla fine svuota il giornale delle onde 2a e 2a0, così una nuova corsa riparte pulita. Si usa solo con il sì di chi ha chiesto l'onda.
\set ON_ERROR_STOP on
BEGIN;
-- 2a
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
