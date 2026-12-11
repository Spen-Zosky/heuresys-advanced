-- RT_30: quante persone «vede» ciascuna fonte (RTL): attivi, cessati, di servizio, mancanti fra i 158 attivi
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
with att as (select u.user_id from sys.sys_users u join sys.sys_user_employment e on e.user_employment_user_id=u.user_id where u.user_tenant_id=:rtl and u.user_status='ACTIVE' and e.user_employment_status='ACTIVE'),
src(fonte, uid) as (
 select 'talent_scores', talent_score_user_id from sys.sys_talent_scores where talent_score_tenant_id=:rtl
 union all select 'flight_risk_scores', flight_risk_score_user_id from sys.sys_flight_risk_scores where flight_risk_score_tenant_id=:rtl
 union all select 'model_predictions', prediction_subject_user_id from sys.sys_model_predictions where prediction_tenant_id=:rtl
 union all select 'user_profiles', (to_jsonb(x)->>'user_profile_user_id')::uuid from sys.sys_user_profiles x
 union all select 'profile_embeddings', user_id from sys.sys_user_profile_embeddings
 union all select 'gap_analysis', gap_analysis_result_user_id from sys.sys_gap_analysis_results where gap_analysis_result_tenant_id=:rtl
 union all select 'skill_gap_scores', skill_gap_score_user_id from sys.sys_skill_gap_scores where skill_gap_score_tenant_id=:rtl
 union all select 'readiness_scores', readiness_score_user_id from sys.sys_readiness_scores where readiness_score_tenant_id=:rtl
 union all select 'succession_readiness', succession_readiness_score_user_id from sys.sys_succession_readiness_scores where succession_readiness_score_tenant_id=:rtl
 union all select 'fit_scores', employee_position_fit_score_user_id from sys.sys_employee_position_fit_scores where employee_position_fit_score_tenant_id=:rtl
 union all select 'user_skills', user_skill_user_id from sys.sys_user_skills where user_skill_tenant_id=:rtl
 union all select 'perf_reviews', review_subject_user_id from sys.sys_performance_reviews where review_tenant_id=:rtl
 union all select 'goals', goal_subject_user_id from sys.sys_goals where goal_tenant_id=:rtl
 union all select 'career_plans', user_career_plan_user_id from sys.sys_user_career_plans where user_career_plan_tenant_id=:rtl
 union all select 'target_positions', user_target_position_user_id from sys.sys_user_target_positions where user_target_position_tenant_id=:rtl
 union all select 'comp_recommendations', compensation_recommendation_user_id from sys.sys_compensation_recommendations where compensation_recommendation_tenant_id=:rtl
 union all select 'team_members', team_member_user_id from sys.sys_team_members tm join sys.sys_teams t on t.team_id=tm.team_member_team_id where t.team_tenant_id=:rtl and tm.team_member_is_active
 union all select 'demographics', (to_jsonb(x)->>'user_demographic_user_id')::uuid from sys.sys_user_demographics x
 union all select 'learning_assign', user_learning_assignment_user_id from sys.sys_user_learning_assignments where user_learning_assignment_tenant_id=:rtl
 union all select 'engagement_resp', (to_jsonb(x)->>'engagement_survey_response_user_id')::uuid from sys.sys_engagement_survey_responses x
 union all select 'assistant_chunks_persona', null::uuid where false)
select 'censimento', fonte, count(distinct uid) persone, count(distinct uid) filter (where uid in (select user_id from att)) attivi, count(distinct uid) filter (where uid not in (select user_id from att)) non_attivi, 158 - count(distinct uid) filter (where uid in (select user_id from att)) attivi_mancanti, count(*) righe
from src where uid is not null group by fonte order by fonte;
-- unità: elenco con persone per unità (organico) e team: i team coincidono con le unità?
select 'team vs unita', count(*) team_attivi, count(*) filter (where t.team_lead_user_id is distinct from o.organization_unit_manager_user_id) lead_diverso_capo_unita, count(*) filter (where o.organization_unit_id is null or not o.organization_unit_is_active) team_su_unita_inattiva_o_nulla
 from sys.sys_teams t left join sys.sys_organization_units o on o.organization_unit_id=t.team_organization_unit_id where t.team_tenant_id=:rtl and t.team_is_active;
with tit as (select a.user_position_assignment_user_id u, p.position_organization_unit_id unit from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY')
select 'membri team fuori unita del team', count(*), count(*) filter (where tit.unit is distinct from t.team_organization_unit_id) fuori from sys.sys_team_members tm join sys.sys_teams t on t.team_id=tm.team_member_team_id left join tit on tit.u=tm.team_member_user_id where t.team_tenant_id=:rtl and tm.team_member_is_active and t.team_is_active;
-- posizioni "critiche": tre definizioni
select 'critiche: tre fonti', (select count(*) from sys.sys_positions where position_tenant_id=:rtl and position_is_active and position_criticality in ('HIGH','CRITICAL')) criticality_col, (select string_agg(distinct position_criticality, ',') from sys.sys_positions where position_tenant_id=:rtl) valori,
 (select count(*) from sys.sys_critical_positions where critical_position_tenant_id=:rtl) tabella_critiche, (select count(*) from sys.sys_position_succession_relevance x where (to_jsonb(x)->>'position_succession_relevance_tenant_id')::uuid=:rtl) succession_relevance, (select count(*) from sys.sys_succession_pools where succession_pool_tenant_id=:rtl) pool,
 (select count(*) from sys.sys_critical_positions cp join sys.sys_positions p on p.position_id=cp.critical_position_position_id where cp.critical_position_tenant_id=:rtl and coalesce(p.position_criticality,'') not in ('HIGH','CRITICAL')) tabella_ma_colonna_bassa;
