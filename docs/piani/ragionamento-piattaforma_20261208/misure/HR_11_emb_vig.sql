\set t '$$86ba7a65-217f-48ba-8ce5-5c09b40a66b0$$'
select 'emb_distinti', count(*) profili, count(distinct e.embedding::text) distinti from sys.sys_user_profile_embeddings e join sys.sys_users u on u.user_id=e.user_id where u.user_tenant_id=:t;
select 'vig_col', count(*) from information_schema.columns where table_schema='sys' and (column_name ~* '(mrt|fit_and_proper|fit_proper|rilevante|risk_taker|rotation|rotazione|idoneit|onorabil)');
select 'skill_per_persona', percentile_cont(0.5) within group (order by n) mediana, min(n), max(n), count(*) filter (where n<=5) fino5 from (select u.user_id, count(us.*) n from sys.sys_users u left join sys.sys_user_skills us on us.user_skill_user_id=u.user_id where u.user_tenant_id=:t and u.user_status='ACTIVE' and u.user_type='STANDARD' group by 1) z;
