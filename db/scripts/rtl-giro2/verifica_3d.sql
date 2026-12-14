-- Giro 3, onda 3d: guardie di merito, sola lettura. Ogni riga è «nome|conteggio»; verde quando ogni conteggio è 0.
-- Prima dell'onda (produzione, 14/12/2026): K1 378, K3 11, K4 108, K5 1, K6 1, K8 248; K2, K7 e K9 a 0 (K9 sale a 1 se si toglie il voto senza la casella).
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
SELECT 'K1 obiettivi chiusi con un check-in dopo la chiusura', count(*) FROM sys.sys_goals g
 WHERE g.goal_tenant_id = :'rtl' AND g.goal_status = 'COMPLETED' AND g.goal_completed_at IS NOT NULL
   AND EXISTS (SELECT 1 FROM sys.sys_goal_check_ins c WHERE c.check_in_goal_id = g.goal_id
                AND c.check_in_date > (g.goal_completed_at AT TIME ZONE 'Europe/Rome')::date)
UNION ALL
SELECT 'K2 obiettivi chiusi con l''ultimo check-in non COMPLETED', count(*) FROM sys.sys_goals g
  JOIN LATERAL (SELECT c.check_in_status_update AS st FROM sys.sys_goal_check_ins c WHERE c.check_in_goal_id = g.goal_id
                 ORDER BY c.check_in_date DESC, c.created_at DESC, c.check_in_id DESC LIMIT 1) lc ON true
 WHERE g.goal_tenant_id = :'rtl' AND g.goal_status = 'COMPLETED' AND lc.st IS DISTINCT FROM 'COMPLETED'
UNION ALL
SELECT 'K3 obiettivi di carriera doppi (persona e posto)', count(*) FROM (
  SELECT 1 FROM sys.sys_user_target_positions t
   WHERE t.user_target_position_tenant_id = :'rtl' AND t.user_target_position_review_status <> 'WITHDRAWN'
   GROUP BY t.user_target_position_user_id, t.user_target_position_position_id HAVING count(*) > 1) x
UNION ALL
SELECT 'K4 contratti in vigore con un titolo diverso dal posto occupato', count(*) FROM sys.sys_user_contracts c
  JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = c.user_contract_user_id
   AND a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_end_date IS NULL
  JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
 WHERE c.user_contract_tenant_id = :'rtl' AND c.user_contract_status = 'ACTIVE' AND c.user_contract_job_title IS DISTINCT FROM p.position_title
UNION ALL
SELECT 'K5 cicli non chiusi con una scadenza già passata o senza data di apertura', count(*) FROM sys.sys_review_cycles y
 WHERE y.review_cycle_tenant_id = :'rtl' AND y.review_cycle_status NOT IN ('FINALIZED', 'SHARED', 'CANCELLED')
   AND (y.review_cycle_self_deadline < DATE '2026-12-14' OR y.review_cycle_manager_deadline < DATE '2026-12-14'
        OR (y.review_cycle_status <> 'DRAFT' AND y.review_cycle_opened_at IS NULL)
        OR (y.review_cycle_status = 'DRAFT' AND y.review_cycle_period_end < DATE '2026-12-14' + 60))
UNION ALL
SELECT 'K6 valutazioni con il voto complessivo in un ciclo non ancora alla calibrazione', count(*) FROM sys.sys_performance_reviews r
  JOIN sys.sys_review_cycles y ON y.review_cycle_id = r.review_cycle_id
 WHERE r.review_tenant_id = :'rtl' AND y.review_cycle_status IN ('DRAFT', 'SELF_ASSESSMENT') AND r.review_overall_rating IS NOT NULL
UNION ALL
SELECT 'K7 persone in organico assunte entro il 1/10 senza la valutazione del ciclo annuale aperto', count(*) FROM sys.sys_users u
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
  JOIN sys.sys_review_cycles y ON y.review_cycle_tenant_id = u.user_tenant_id AND y.review_cycle_type = 'ANNUAL'
   AND y.review_cycle_status NOT IN ('DRAFT', 'FINALIZED', 'SHARED', 'CANCELLED')
 WHERE u.user_tenant_id = :'rtl' AND e.user_employment_hire_date <= make_date(extract(year FROM y.review_cycle_period_start)::int, 10, 1)
   AND (e.user_employment_termination_date IS NULL OR e.user_employment_termination_date > DATE '2026-12-14')
   AND NOT EXISTS (SELECT 1 FROM sys.sys_performance_reviews r WHERE r.review_cycle_id = y.review_cycle_id AND r.review_subject_user_id = u.user_id)
UNION ALL
SELECT 'K8 misure KPI senza unità', count(*) FROM sys.sys_kpi_measurements m
 WHERE m.kpi_measurement_tenant_id = :'rtl' AND m.kpi_measurement_unit IS NULL
UNION ALL
SELECT 'K9 casella del nine box diversa dal voto (regola di W2 dell''onda 2b)', count(*) FROM sys.sys_performance_reviews r
 WHERE r.review_tenant_id = :'rtl'
   AND r.review_performance_box IS DISTINCT FROM CASE WHEN coalesce(r.review_calibrated_rating, r.review_overall_rating) IS NULL THEN NULL
                                                      WHEN coalesce(r.review_calibrated_rating, r.review_overall_rating) < 2.5 THEN 1
                                                      WHEN coalesce(r.review_calibrated_rating, r.review_overall_rating) < 3.75 THEN 2 ELSE 3 END;
