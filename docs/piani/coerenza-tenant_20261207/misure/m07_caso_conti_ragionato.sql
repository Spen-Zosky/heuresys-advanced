\set u '$$15c601d0-c78e-4b86-8eb6-5f664c7046d1$$'
\set dg '(select p.position_id from sys.sys_positions p join sys.sys_tenancies t on t.tenant_id=p.position_tenant_id where t.tenant_code=$$RTL_BANK$$ and p.position_title=$$Direttore Generale$$ and p.position_is_active limit 1)'
-- competenze richieste dalla Direzione Generale contro le sue
select 'gap verso DG', s.skill_name, r.required_proficiency, us.user_skill_proficiency, r.criticality from sys.sys_position_skill_requirements r join sys.sys_skills s on s.skill_id=r.skill_id left join sys.sys_user_skills us on us.user_skill_skill_id=r.skill_id and us.user_skill_user_id=:u where r.position_id = :dg order by (coalesce(us.user_skill_proficiency::text,'0')) , r.criticality;
select 'sue competenze', count(*), count(*) filter (where user_skill_is_verified) from sys.sys_user_skills where user_skill_user_id=:u;
select table_name, string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='sys' and table_name in ('sys_nine_box_grid','sys_talent_scores') group by 1;
-- altri candidati alla stessa successione
select 'concorrenti DG', u.user_last_name||', '||u.user_first_name, sc.successor_candidate_readiness_level from sys.sys_successor_candidates sc join sys.sys_succession_pools sp on sp.succession_pool_id=sc.successor_candidate_pool_id join sys.sys_users u on u.user_id=sc.successor_candidate_user_id where sp.succession_pool_position_id = :dg order by 3;
-- chi oggi occupa la DG e da quando (orizzonte della successione)
select 'titolare DG', a.user_position_assignment_start_date from sys.sys_user_position_assignments a where a.user_position_assignment_position_id = :dg and a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE';
