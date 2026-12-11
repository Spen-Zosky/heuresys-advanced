-- DB_05: colonne delle tabelle di business, KPI, viste talento
select table_name, string_agg(column_name, ',' order by ordinal_position)
from information_schema.columns where table_schema='sys' and table_name in
('sys_kpi_definitions','sys_kpi_metric_definitions','sys_organization_unit_kpi_templates','sys_bonus_pools','sys_critical_role_coverage_status','sys_nine_box_grid','sys_position_intelligence_profiles_v','sys_job_roles','sys_learning_gaps','sys_capability_scores','sys_kpi_assessment_results','sys_objective_reward_rules','sys_survey_responses','sys_team_members','sys_teams','sys_process_participants','sys_user_professional_experiences','sys_goal_check_ins','sys_reward_gate_results','sys_projects','sys_project_members','sys_branches')
group by 1 order by 1;
