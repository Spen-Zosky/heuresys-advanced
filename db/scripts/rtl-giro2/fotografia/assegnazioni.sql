with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike '%RTL%')
select a.user_position_assignment_id, a.user_position_assignment_user_id, p.position_code, p.position_title, p.position_is_active, b.compensation_band_code,
 a.user_position_assignment_start_date, a.user_position_assignment_end_date, a.user_position_assignment_status,
 coalesce(a.user_position_assignment_metadata->>'source',''), coalesce(jr.job_role_seniority_level,''), coalesce(ou.organization_unit_code,''), coalesce(ou.organization_unit_type,''),
 coalesce(p.position_metadata->>'funzione_controllo','')
from sys.sys_user_position_assignments a
join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
left join sys.sys_position_compensation_profiles pc on pc.position_id=p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id=pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id=p.position_job_role_id
left join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id
where a.user_position_assignment_tenant_id=(select tenant_id from t)
order by 2,7;
