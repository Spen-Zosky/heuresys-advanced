-- RT_23: testi ripetuti (generazione automatica), etichette in inglese o numerate, segnali morti (RTL)
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
select 'testi review', f, count(*) tot, count(distinct v) distinti, max(n) max_ripetizioni from (
  select 'strengths' f, review_strengths v, count(*) over (partition by review_strengths) n from sys.sys_performance_reviews where review_tenant_id=:rtl and review_strengths is not null
  union all select 'improve', review_areas_for_improvement, count(*) over (partition by review_areas_for_improvement) from sys.sys_performance_reviews where review_tenant_id=:rtl and review_areas_for_improvement is not null
  union all select 'manager_comments', review_manager_comments, count(*) over (partition by review_manager_comments) from sys.sys_performance_reviews where review_tenant_id=:rtl and review_manager_comments is not null
  union all select 'dev_plan', review_development_plan, count(*) over (partition by review_development_plan) from sys.sys_performance_reviews where review_tenant_id=:rtl and review_development_plan is not null
  union all select 'career_asp', review_career_aspirations, count(*) over (partition by review_career_aspirations) from sys.sys_performance_reviews where review_tenant_id=:rtl and review_career_aspirations is not null
  union all select 'goal_title', goal_title, count(*) over (partition by goal_title) from sys.sys_goals where goal_tenant_id=:rtl
  union all select 'goal_desc', goal_description, count(*) over (partition by goal_description) from sys.sys_goals where goal_tenant_id=:rtl and goal_description is not null
  union all select 'comp_narrative', compensation_recommendation_narrative, count(*) over (partition by compensation_recommendation_narrative) from sys.sys_compensation_recommendations where compensation_recommendation_tenant_id=:rtl
) z group by f order by f;
select 'testo piu ripetuto', f, n, left(v,110) from (select 'strengths' f, review_strengths v, count(*) n from sys.sys_performance_reviews where review_tenant_id=:rtl group by 2 union all select 'dev_plan', review_development_plan, count(*) from sys.sys_performance_reviews where review_tenant_id=:rtl group by 2 union all select 'career_asp', review_career_aspirations, count(*) from sys.sys_performance_reviews where review_tenant_id=:rtl group by 2 union all select 'goal', goal_title, count(*) from sys.sys_goals where goal_tenant_id=:rtl group by 2) z where v is not null order by n desc limit 6;
-- aspirazioni di carriera dichiarate contro piano di carriera registrato
select 'aspirazione vs piano', count(distinct r.review_subject_user_id) con_aspirazione, count(distinct r.review_subject_user_id) filter (where not exists (select 1 from sys.sys_user_career_plans pl where pl.user_career_plan_user_id=r.review_subject_user_id)) senza_piano from sys.sys_performance_reviews r where r.review_tenant_id=:rtl and coalesce(r.review_career_aspirations,'')<>'';
-- etichette numerate o in inglese nei cataloghi propri del tenant
select 'etichette numerate', t, count(*) filter (where v ~ '\s\d+$') numerate, count(*) tot, string_agg(v, '; ') filter (where v ~ '\s\d+$' and rn<=4) es from (
 select 'kpi' t, kpi_definition_name v, row_number() over (partition by (kpi_definition_name ~ '\s\d+$') order by kpi_definition_name) rn from sys.sys_kpi_definitions where kpi_definition_tenant_id=:rtl or kpi_definition_is_global
 union all select 'goal', goal_title, row_number() over (partition by (goal_title ~ '\s\d+$') order by goal_title) from sys.sys_goals where goal_tenant_id=:rtl
 union all select 'posizione', position_title, row_number() over (partition by (position_title ~ '\s\d+$') order by position_title) from sys.sys_positions where position_tenant_id=:rtl and position_is_active
 union all select 'modulo', learning_module_title, row_number() over (partition by (learning_module_title ~ '\s\d+$') order by learning_module_title) from sys.sys_learning_modules where learning_module_tenant_id=:rtl or learning_module_is_global
) z group by t;
select 'etichette inglesi', t, count(*) tot, count(*) filter (where v ~* '\m(the|and|of|management|manager|rate|customer|sales|training|review|growth|development|retention|score|team|performance)\M' and v !~* '\m(della|delle|dei|di|del|e)\M') inglese, string_agg(v, '; ') filter (where rn<=5 and v ~* '\m(the|and|of|management|manager|rate|customer|sales|training|review|growth|development|retention|score|team|performance)\M' and v !~* '\m(della|delle|dei|di|del|e)\M') es from (
 select 'kpi' t, kpi_definition_name v, row_number() over (order by random()) rn from sys.sys_kpi_definitions where kpi_definition_tenant_id=:rtl or kpi_definition_is_global
 union all select 'goal', goal_title, row_number() over (order by random()) from sys.sys_goals where goal_tenant_id=:rtl
 union all select 'job_role', job_role_name, row_number() over (order by random()) from sys.sys_job_roles where job_role_tenant_id=:rtl or job_role_tenant_id is null
 union all select 'modulo', learning_module_title, row_number() over (order by random()) from sys.sys_learning_modules where learning_module_tenant_id=:rtl or learning_module_is_global
 union all select 'certificazione', user_certification_name, row_number() over (order by random()) from sys.sys_user_certifications where user_certification_tenant_id=:rtl
) z group by t;
-- segnali morti nel modello di rischio di uscita: feature costanti
select 'feature rischio', f->>'feature', count(distinct f->>'raw') raw_distinti, count(distinct f->>'normalized') norm_distinti, min((f->>'raw')::numeric), max((f->>'raw')::numeric) from sys.sys_flight_risk_scores, jsonb_array_elements(flight_risk_score_payload::jsonb->'derivation'->'features') f where flight_risk_score_tenant_id=:rtl group by 2;
-- certificazioni: scadute per nome
select 'cert per nome', user_certification_name, count(*), count(*) filter (where user_certification_expires_date < current_date) scadute, count(*) filter (where user_certification_expires_date is null) senza_scadenza from sys.sys_user_certifications where user_certification_tenant_id=:rtl group by 2 order by 4 desc;
-- persone attive con certificazione regolamentare (IVASS/MiFID/OAM/AML) solo scaduta
select 'persone con sola cert regolamentare scaduta', count(*) from (select user_certification_user_id from sys.sys_user_certifications c join sys.sys_users u on u.user_id=c.user_certification_user_id and u.user_status='ACTIVE' where user_certification_tenant_id=:rtl and user_certification_name ~* '(ivass|mifid|esma|oam|antiriciclaggio|aml|isvap|efpa|consulen)' group by 1, user_certification_name having max(user_certification_expires_date) < current_date) z;
