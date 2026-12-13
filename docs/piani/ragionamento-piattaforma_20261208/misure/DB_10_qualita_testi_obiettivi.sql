-- DB_10: qualità dei testi (lingua, ripetizioni), obiettivi (stato vs scadenza e avanzamento), KPI misurati per persona
with T as (select '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid t),
tx(fonte, testo) as (
  select 'review_strengths', review_strengths from sys.sys_performance_reviews where review_tenant_id=(select t from T)
  union all select 'review_manager_comments', review_manager_comments from sys.sys_performance_reviews where review_tenant_id=(select t from T)
  union all select 'review_development_plan', review_development_plan from sys.sys_performance_reviews where review_tenant_id=(select t from T)
  union all select 'review_career_aspirations', review_career_aspirations from sys.sys_performance_reviews where review_tenant_id=(select t from T)
  union all select 'goal_title', goal_title from sys.sys_goals where goal_tenant_id=(select t from T)
  union all select 'goal_description', goal_description from sys.sys_goals where goal_tenant_id=(select t from T)
  union all select 'feedback_message', feedback_message from sys.sys_continuous_feedback where feedback_tenant_id=(select t from T)
  union all select '360_strengths', response_strengths from sys.sys_feedback_360_responses where response_tenant_id=(select t from T)
  union all select 'calib_notes', calibration_discussion_notes from sys.sys_calibration_discussions where calibration_discussion_tenant_id=(select t from T)
  union all select 'timeline_summary', user_timeline_event_summary from sys.sys_user_timeline_events where user_timeline_event_tenant_id=(select t from T)
  union all select 'checkin_notes', check_in_notes from sys.sys_goal_check_ins where check_in_tenant_id=(select t from T)
  union all select 'pulse_comment', pulse_check_comment from sys.sys_pulse_checks where pulse_check_tenant_id=(select t from T)
  union all select 'comp_reco_narrative', compensation_recommendation_narrative from sys.sys_compensation_recommendations where compensation_recommendation_tenant_id=(select t from T)
  union all select 'prof_exp_role_title', user_prof_exp_role_title from sys.sys_user_professional_experiences where user_prof_exp_tenant_id=(select t from T)
  union all select 'certification_name', user_certification_name from sys.sys_user_certifications where user_certification_tenant_id=(select t from T)
)
select 'a testi: totale/vuoti/inglese/distinti' k, fonte v,
  count(*)||' tot, '||count(*) filter (where testo is null or btrim(testo)='')||' vuoti, '||
  count(*) filter (where testo ~* '\m(the|and|with|for|your|team|improve|strong|needs|skills|performance)\M' and testo !~* '\m(il|della|delle|con|per|nel|una|degli|sono|che)\M')||' inglese, '||
  count(distinct testo)||' distinti' n from tx group by fonte
union all select 'b obiettivi: stato x scadenza', goal_status||' / '||case when goal_due_date<current_date then 'scaduto' else 'non scaduto' end, count(*)::text from sys.sys_goals where goal_tenant_id=(select t from T) group by 2
union all select 'b2 obiettivi COMPLETED con progress<100 o senza completed_at', count(*) filter (where goal_progress_percent<100)::text||' progress<100 / '||count(*) filter (where goal_completed_at is null)::text||' senza data', count(*)::text from sys.sys_goals where goal_tenant_id=(select t from T) and goal_status='COMPLETED'
union all select 'b3 obiettivi per anno di scadenza', extract(year from goal_due_date)::text, count(*)::text||' / persone '||count(distinct goal_subject_user_id) from sys.sys_goals where goal_tenant_id=(select t from T) group by 2
union all select 'b4 somma pesi obiettivi per persona-anno', case when s=100 then '100' when s is null then 'pesi NULL' when s<100 then '<100' else '>100' end, count(*)::text from (select goal_subject_user_id, extract(year from goal_due_date), sum(goal_weight) s from sys.sys_goals where goal_tenant_id=(select t from T) group by 1,2) x group by 2
union all select 'b5 obiettivi figli (parent) / allineati', count(*) filter (where goal_parent_goal_id is not null)::text||' con padre', count(*)::text from sys.sys_goals where goal_tenant_id=(select t from T)
union all select 'c KPI misurati per persona: definizioni (prime 12)', x.nome, x.n::text from (select d.kpi_definition_name nome, count(*) n from sys.sys_kpi_measurements m join sys.sys_kpi_definitions d on d.kpi_definition_id=m.kpi_measurement_kpi_id where m.kpi_measurement_tenant_id=(select t from T) group by 1 order by 2 desc limit 12) x
union all select 'c2 KPI distinti misurati', count(distinct kpi_measurement_kpi_id)::text, count(*)::text from sys.sys_kpi_measurements where kpi_measurement_tenant_id=(select t from T)
union all select 'c3 KPI definizioni RTL con parole di business', count(*)::text, string_agg(kpi_definition_name, '; ' order by kpi_definition_name) from (select kpi_definition_name from sys.sys_kpi_definitions where kpi_definition_tenant_id=(select t from T) and kpi_definition_name ~* '(ricav|raccolt|impieg|margine|volum|commission|NPL|credit|clienti|vendit|revenue|deposit|loan)' limit 15) z
union all select 'd previsioni PERFORMANCE: valore', min(prediction_value)||'..'||max(prediction_value)||' conf '||min(prediction_confidence)||'..'||max(prediction_confidence), count(*)::text from sys.sys_model_predictions where prediction_tenant_id=(select t from T) and prediction_type='PERFORMANCE'
union all select 'e segnali agenti: posizioni soggetto attive?', coalesce(x.position_is_active::text,'non posizione'), count(*)::text from sys.sys_agent_signals s left join sys.sys_positions x on x.position_id=s.agent_signal_subject_id where s.agent_signal_tenant_id=(select t from T) group by 2
union all select 'f esperienze professionali: persone attive coperte', count(distinct user_prof_exp_user_id)::text, count(*)::text from sys.sys_user_professional_experiences where user_prof_exp_tenant_id=(select t from T)
union all select 'g formazione: corsi completati senza assegnazione / con', (exists (select 1 from sys.sys_user_learning_assignments a where a.user_learning_assignment_user_id=e.user_learning_evidence_user_id and a.user_learning_assignment_module_id=e.user_learning_evidence_module_id))::text, count(*)::text from sys.sys_user_learning_evidence e where e.user_learning_evidence_tenant_id=(select t from T) group by 2
union all select 'g2 formazione obbligatoria scaduta non completata', count(*)::text, null from sys.sys_user_learning_assignments where user_learning_assignment_tenant_id=(select t from T) and user_learning_assignment_status<>'COMPLETED' and user_learning_assignment_deadline<current_date
union all select 'h assenze per tipo (ultimi 12 mesi)', request_leave_type, count(*)::text||' / gg '||sum(request_days_requested) from sys.sys_time_off_requests where request_tenant_id=(select t from T) and request_start_date>=current_date-365 group by 2
order by 1,2;
