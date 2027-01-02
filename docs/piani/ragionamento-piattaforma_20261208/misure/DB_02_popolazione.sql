-- DB_02: popolazione RTL: stati, tipi, assegnazioni, contratti, impiego
with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike '%RTL%')
select 'tenant', (select tenant_id::text||' '||tenant_name from sys.sys_tenancies where tenant_id=(select tenant_id from t)), null
union all select 'user_status/type', user_status||'/'||coalesce(user_type,'-'), count(*)::text from sys.sys_users where user_tenant_id=(select tenant_id from t) group by 2
union all select 'upa kind/status', coalesce(user_position_assignment_kind,'-')||'/'||coalesce(user_position_assignment_status,'-')||' end='||(user_position_assignment_end_date is null)::text, count(*)::text from sys.sys_user_position_assignments where user_position_assignment_tenant_id=(select tenant_id from t) group by 2
union all select 'contract status/type', coalesce(user_contract_status,'-')||'/'||coalesce(user_contract_type,'-'), count(*)::text from sys.sys_user_contracts where user_contract_tenant_id=(select tenant_id from t) group by 2
union all select 'employment status', coalesce(user_employment_status,'-'), count(*)::text from sys.sys_user_employment where user_employment_tenant_id=(select tenant_id from t) group by 2
union all select 'positions active', position_is_active::text||' owner='||(position_owner_user_id is not null)::text, count(*)::text from sys.sys_positions where position_tenant_id=(select tenant_id from t) group by 2
union all select 'units', organization_unit_type||' active='||organization_unit_is_active::text, count(*)::text from sys.sys_organization_units where organization_unit_tenant_id=(select tenant_id from t) group by 2
order by 1,2;
