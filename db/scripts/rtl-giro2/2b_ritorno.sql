-- Giro 2, onda 2b: ritorno allo stato di prima di 2b_valutazioni_obiettivi.sql, dal giornale staging.rtl_giro2_undo (onda '2b').
-- Rimette i valori di prima dove l'onda li ha cambiati e toglie le righe che ha inserito (cicli, punteggi di talento).
-- Alla fine svuota il giornale dell'onda 2b. Si usa solo con il sì di chi ha chiesto l'onda. Non tocca le onde 2a e 2a0.
\set ON_ERROR_STOP on
BEGIN;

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

DELETE FROM sys.sys_review_cycles y USING staging.rtl_giro2_undo u
 WHERE u.onda = '2b' AND u.tabella = 'sys_review_cycles' AND u.campo = 'ins' AND y.review_cycle_id = u.chiave;

DELETE FROM staging.rtl_giro2_undo WHERE onda = '2b';
SELECT ' ok ritorno 2b' AS esito;
COMMIT;
