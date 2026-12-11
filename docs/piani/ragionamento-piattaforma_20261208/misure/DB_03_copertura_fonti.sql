-- DB_03: copertura per fonte soggettiva sulle 158 persone attive di RTL
-- colonne: fonte | righe RTL | persone attive coperte | persone con dato negli ultimi 12 mesi | data min | data max
-- (sola lettura: niente tabelle temporanee, solo CTE)
with p as (select u.user_id from sys.sys_users u join sys.sys_user_employment e on e.user_employment_user_id=u.user_id
 where u.user_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and u.user_status='ACTIVE' and u.user_type='STANDARD' and e.user_employment_status='ACTIVE'),
s(fonte,uid,d) as (
select 'upa_assegnazioni', user_position_assignment_user_id, user_position_assignment_start_date from sys.sys_user_position_assignments
union all select 'timeline_eventi', user_timeline_event_user_id, user_timeline_event_occurred_at::date from sys.sys_user_timeline_events
union all select 'contratti', user_contract_user_id, user_contract_start_date from sys.sys_user_contracts
union all select 'cedolini', user_pay_slip_user_id, user_pay_slip_period_start from sys.sys_user_pay_slips
union all select 'raccomandazioni_comp', compensation_recommendation_user_id, compensation_recommendation_period_end from sys.sys_compensation_recommendations
union all select 'variabile_calcoli', variable_pay_calculation_user_id, variable_pay_calculation_period_end from sys.sys_variable_pay_calculations
union all select 'valutazioni_prestazione', review_subject_user_id, review_period_end from sys.sys_performance_reviews
union all select 'calibrazioni_discussioni', calibration_discussion_subject_user_id, calibration_discussion_discussed_at::date from sys.sys_calibration_discussions
union all select 'talent_scores', talent_score_user_id, talent_score_computed_at::date from sys.sys_talent_scores
union all select 'obiettivi_goals', goal_subject_user_id, goal_due_date from sys.sys_goals
union all select 'okr_owner', okr_owner_user_id, okr_period_end from sys.sys_okrs
union all select 'kpi_misure_persona', kpi_measurement_user_id, kpi_measurement_period_end from sys.sys_kpi_measurements
union all select 'kpi_evidenze_persona', user_kpi_evidence_user_id, user_kpi_evidence_period_end from sys.sys_user_kpi_evidence
union all select 'kpi_target_persona', kpi_target_user_id, kpi_target_period_end from sys.sys_kpi_targets
union all select 'competenze_persona', user_skill_user_id, coalesce(user_skill_verified_at::date, user_skill_last_used_on, created_at::date) from sys.sys_user_skills
union all select 'competenze_verificate', user_skill_user_id, user_skill_verified_at::date from sys.sys_user_skills where user_skill_is_verified
union all select 'competenze_evidenze', user_skill_evidence_user_id, user_skill_evidence_assessed_at::date from sys.sys_user_skill_evidence
union all select 'assessment', assessment_subject_user_id, assessment_period_end from sys.sys_assessments
union all select 'assessment_comportamentali', behavioral_assessment_user_id, behavioral_assessment_recorded_at::date from sys.sys_behavioral_assessments
union all select 'feedback_360_ricevuti', response_target_user_id, response_completed_at::date from sys.sys_feedback_360_responses
union all select 'feedback_continuo_ricevuto', feedback_to_user_id, created_at::date from sys.sys_continuous_feedback
union all select 'formazione_assegnata', user_learning_assignment_user_id, user_learning_assignment_deadline from sys.sys_user_learning_assignments
union all select 'formazione_obbligatoria', user_learning_assignment_user_id, user_learning_assignment_deadline from sys.sys_user_learning_assignments where user_learning_assignment_is_mandatory
union all select 'formazione_completata', user_learning_evidence_user_id, user_learning_evidence_completed_at::date from sys.sys_user_learning_evidence
union all select 'certificazioni', user_certification_user_id, user_certification_issued_date from sys.sys_user_certifications
union all select 'piani_carriera', user_career_plan_user_id, created_at::date from sys.sys_user_career_plans
union all select 'posizioni_bersaglio', user_target_position_user_id, created_at::date from sys.sys_user_target_positions
union all select 'successione_candidati', successor_candidate_user_id, created_at::date from sys.sys_successor_candidates
union all select 'prontezza_readiness_scores', readiness_score_user_id, readiness_score_computed_at::date from sys.sys_readiness_scores
union all select 'succession_scores', succession_score_user_id, succession_score_computed_at::date from sys.sys_succession_scores
union all select 'succession_readiness_scores', succession_readiness_score_user_id, succession_readiness_score_computed_at::date from sys.sys_succession_readiness_scores
union all select 'mentorship_mentee', mentorship_mentee_user_id, mentorship_start_date from sys.sys_mentorships
union all select 'mentorship_mentor', mentorship_mentor_user_id, mentorship_start_date from sys.sys_mentorships
union all select 'engagement_risposte', response_subject_user_id, response_completed_at::date from sys.sys_engagement_survey_responses
union all select 'pulse_checks', pulse_check_subject_user_id, pulse_check_date from sys.sys_pulse_checks
union all select 'assenze_richieste', request_subject_user_id, request_start_date from sys.sys_time_off_requests
union all select 'rischio_uscita', flight_risk_score_user_id, flight_risk_score_computed_at::date from sys.sys_flight_risk_scores
union all select 'predizioni_modello', prediction_subject_user_id, prediction_computed_at::date from sys.sys_model_predictions
union all select 'segnali_agenti_soggetto', agent_signal_subject_id, agent_signal_last_seen_at::date from sys.sys_agent_signals
union all select 'segnali_agenti_destinatario', agent_signal_recipient_user_id, agent_signal_last_seen_at::date from sys.sys_agent_signals
union all select 'fit_posizione', employee_position_fit_score_user_id, employee_position_fit_score_computed_at::date from sys.sys_employee_position_fit_scores
union all select 'skill_gap_scores', skill_gap_score_user_id, skill_gap_score_computed_at::date from sys.sys_skill_gap_scores
union all select 'gap_analysis', gap_analysis_result_user_id, gap_analysis_result_computed_at::date from sys.sys_gap_analysis_results
union all select 'evidenze_persona', person_evidence_record_user_id, person_evidence_recorded_at::date from sys.sys_person_evidence_records
)
select s.fonte, count(*) filter (where s.uid in (select user_id from p)) righe_attivi, count(*) righe_tutte,
 count(distinct s.uid) filter (where s.uid in (select user_id from p)) pers_att,
 count(distinct s.uid) filter (where s.uid in (select user_id from p) and s.d >= current_date - 365 and s.d<=current_date+365) pers_12m,
 min(s.d) filter (where s.uid in (select user_id from p)) dmin, max(s.d) filter (where s.uid in (select user_id from p)) dmax
from s group by 1 order by 1;
