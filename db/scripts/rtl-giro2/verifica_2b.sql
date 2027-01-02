-- Giro 2, onda 2b: guardie di merito, sola lettura. Ogni riga è «nome|conteggio»; verde quando ogni conteggio è 0.
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
-- Le guardie leggono il giorno del modello (OGGI di genera_2b.py), non quello in cui si lanciano: dopo il 31/12 l'anno del
-- modello resta aperto per l'onda e chiuso per l'orologio (giro 3, G3-6, rilievo 14 della revisione di #820).
\set oggi '2026-12-13'
WITH r AS (SELECT * FROM sys.sys_performance_reviews WHERE review_tenant_id = :'rtl'),
g AS (SELECT * FROM sys.sys_goals WHERE goal_tenant_id = :'rtl')
SELECT 'W1 valutazioni senza ciclo', count(*) FROM r WHERE review_cycle_id IS NULL
UNION ALL
SELECT 'W2 caselle del nine box diverse dalla regola', count(*) FROM r
 WHERE review_performance_box IS DISTINCT FROM CASE WHEN coalesce(review_calibrated_rating, review_overall_rating) IS NULL THEN NULL
                                                    WHEN coalesce(review_calibrated_rating, review_overall_rating) < 2.5 THEN 1
                                                    WHEN coalesce(review_calibrated_rating, review_overall_rating) < 3.75 THEN 2 ELSE 3 END
    OR review_potential_box IS DISTINCT FROM CASE review_potential_rating WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'HIGH' THEN 3 END
UNION ALL
SELECT 'W3 calibrazioni fuori dalla loro sessione (altra persona, altro ciclo o altro giorno)', count(*) FROM sys.sys_calibration_discussions c
  JOIN sys.sys_calibration_sessions s ON s.calibration_session_id = c.calibration_discussion_session_id
  LEFT JOIN r ON r.review_id = c.calibration_discussion_review_id
 WHERE c.calibration_discussion_tenant_id = :'rtl'
   AND (r.review_id IS NULL OR r.review_subject_user_id <> c.calibration_discussion_subject_user_id
        OR r.review_cycle_id IS DISTINCT FROM s.calibration_session_cycle_id
        OR (c.calibration_discussion_discussed_at AT TIME ZONE 'Europe/Rome')::date <> (s.calibration_session_scheduled_at AT TIME ZONE 'Europe/Rome')::date)
UNION ALL
SELECT 'W4 «corretto» che non cambia niente, o cambio senza «corretto»', count(*) FROM sys.sys_calibration_discussions c
 WHERE c.calibration_discussion_tenant_id = :'rtl'
   AND c.calibration_discussion_was_adjusted IS DISTINCT FROM (c.calibration_discussion_calibrated_rating IS DISTINCT FROM c.calibration_discussion_original_rating
                                                              OR c.calibration_discussion_calibrated_potential IS DISTINCT FROM c.calibration_discussion_original_potential)
UNION ALL
SELECT 'W5 valutazioni discusse in calibrazione senza il voto dell''ultima discussione', count(*) FROM (
  SELECT DISTINCT ON (c.calibration_discussion_review_id) c.calibration_discussion_review_id AS review_id, c.calibration_discussion_calibrated_rating AS voto
    FROM sys.sys_calibration_discussions c WHERE c.calibration_discussion_tenant_id = :'rtl' AND c.calibration_discussion_review_id IS NOT NULL
   ORDER BY c.calibration_discussion_review_id, c.calibration_discussion_discussed_at DESC) u
  JOIN r ON r.review_id = u.review_id
 WHERE r.review_calibrated_rating IS DISTINCT FROM u.voto
UNION ALL
SELECT 'W6 talento diverso dall''annuale 2025', count(*) FROM sys.sys_talent_scores s
  JOIN r ON r.review_subject_user_id = s.talent_score_user_id AND r.review_type = 'ANNUAL' AND r.review_period_start = DATE '2025-01-01'
 WHERE s.talent_score_tenant_id = :'rtl'
   AND (s.talent_score_performance <> round(coalesce(r.review_calibrated_rating, r.review_overall_rating) * 20, 2)
        OR s.talent_score_band <> CASE WHEN r.review_performance_box = 3 AND r.review_potential_box = 3 THEN 'STAR'
                                       WHEN 3 IN (r.review_performance_box, r.review_potential_box) THEN 'HIGH_PERFORMER' ELSE 'CORE' END)
UNION ALL
SELECT 'W7 obiettivi scaduti ancora aperti', count(*) FROM g
 WHERE goal_due_date < DATE :'oggi' AND goal_status IN ('NOT_STARTED', 'IN_PROGRESS', 'ON_TRACK', 'AT_RISK', 'BLOCKED')
UNION ALL
SELECT 'W8 persone-anno con pesi che non sommano 1', count(*) FROM (
  SELECT goal_subject_user_id, extract(year FROM goal_due_date) FROM g WHERE goal_status <> 'CANCELLED' AND goal_due_date IS NOT NULL
   GROUP BY 1, 2 HAVING abs(sum(goal_weight) - 1) > 0.005) x
UNION ALL
SELECT 'W9 voto «obiettivi» lontano dal raggiungimento pesato (2023-2025, oltre 0,25)', count(*) FROM r
  JOIN LATERAL (SELECT sum(goal_weight * goal_progress_percent) / nullif(sum(goal_weight), 0) AS p FROM g
                 WHERE g.goal_subject_user_id = r.review_subject_user_id AND g.goal_status <> 'CANCELLED'
                   AND extract(year FROM g.goal_due_date) = extract(year FROM r.review_period_start)) x ON x.p IS NOT NULL
 WHERE r.review_type = 'ANNUAL' AND r.review_period_start < DATE '2026-01-01' AND r.review_goal_achievement_rating IS NOT NULL
   AND abs(r.review_goal_achievement_rating - (1 + 4 * x.p / 100)) > 0.25
UNION ALL
SELECT 'W13 obiettivi chiusi senza data o con l''ultimo check-in diverso dal raggiungimento (custodia C2e)', count(*) FROM g
  LEFT JOIN LATERAL (SELECT c.check_in_new_progress AS np FROM sys.sys_goal_check_ins c WHERE c.check_in_goal_id = g.goal_id
                      ORDER BY c.check_in_date DESC, c.created_at DESC, c.check_in_id DESC LIMIT 1) lc ON true
 WHERE g.goal_status = 'COMPLETED' AND (g.goal_completed_at IS NULL OR (lc.np IS NOT NULL AND lc.np IS DISTINCT FROM g.goal_progress_percent))
UNION ALL
SELECT 'W10 mentoring attivi con la fine passata', count(*) FROM sys.sys_mentorships
 WHERE mentorship_tenant_id = :'rtl' AND mentorship_status = 'ACTIVE' AND mentorship_end_date < DATE :'oggi'
UNION ALL
SELECT 'W11 OKR senza titolare o attivi a periodo chiuso', count(*) FROM sys.sys_okrs k
 WHERE k.okr_tenant_id = :'rtl'
   AND (NOT EXISTS (SELECT 1 FROM sys.sys_users u WHERE u.user_id = k.okr_owner_user_id) OR (k.okr_status = 'ACTIVE' AND k.okr_period_end < DATE :'oggi'))
UNION ALL
SELECT 'W12 sessioni di calibrazione senza ciclo, ancora programmate nel passato o con correzioni che non tornano', count(*) FROM sys.sys_calibration_sessions s
 WHERE s.calibration_session_tenant_id = :'rtl'
   AND (s.calibration_session_cycle_id IS NULL
        OR (s.calibration_session_status = 'SCHEDULED' AND s.calibration_session_scheduled_at < (DATE :'oggi')::timestamptz)
        OR s.calibration_session_adjustments_count <> (SELECT count(*) FROM sys.sys_calibration_discussions d
                                                         WHERE d.calibration_discussion_session_id = s.calibration_session_id AND d.calibration_discussion_was_adjusted));
