-- UX-01: la «tendenza» della Panoramica usa created_at (data di caricamento) e non le date di business
with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike 'RTL%' limit 1)
select 'tenant' k, (select tenant_id::text from t) v
union all
select 'users_created_at_mesi_distinti', count(distinct date_trunc('month', created_at))::text from sys.sys_users where user_tenant_id=(select tenant_id from t)
union all
select 'users_created_min_max', min(created_at)::date||' .. '||max(created_at)::date from sys.sys_users where user_tenant_id=(select tenant_id from t)
union all
select 'users_creati_ultime_8_sett', count(*)::text from sys.sys_users where user_tenant_id=(select tenant_id from t) and created_at > now()-interval '8 weeks'
union all
select 'assegnazioni_start_min_max', min(user_position_assignment_start_date)||' .. '||max(user_position_assignment_start_date) from sys.sys_user_position_assignments a join sys.sys_users u on u.user_id=a.user_position_assignment_user_id where u.user_tenant_id=(select tenant_id from t)
union all
select 'learning_gaps_tot', count(*)::text from sys.sys_learning_gaps where learning_gap_tenant_id=(select tenant_id from t)
union all
select 'learning_gaps_per_gravita', string_agg(st||':'||c, ', ') from (select learning_gap_severity st, count(*) c from sys.sys_learning_gaps where learning_gap_tenant_id=(select tenant_id from t) group by 1) x
union all
select 'learning_gaps_detected_mesi', count(distinct date_trunc('month', learning_gap_detected_at))::text from sys.sys_learning_gaps where learning_gap_tenant_id=(select tenant_id from t)
union all
select 'learning_paths_tot', count(*)::text from sys.sys_learning_paths where learning_path_tenant_id=(select tenant_id from t);
