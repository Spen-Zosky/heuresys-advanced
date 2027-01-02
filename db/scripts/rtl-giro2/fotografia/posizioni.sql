with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike '%RTL%')
select p.position_id, p.position_code, p.position_title, p.position_is_active, coalesce(b.compensation_band_code,''), coalesce(jr.job_role_code,''), coalesce(jr.job_role_seniority_level,''),
 coalesce(ou.organization_unit_code,''), coalesce(ou.organization_unit_type,''), coalesce(p.position_criticality,''), coalesce(rp.position_code,''), p.position_effective_from, p.position_effective_to,
 coalesce(p.position_metadata->>'funzione_controllo',''), coalesce(p.position_metadata::text,'')
from sys.sys_positions p
left join sys.sys_position_compensation_profiles pc on pc.position_id=p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id=pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id=p.position_job_role_id
left join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id
left join sys.sys_positions rp on rp.position_id=p.position_reports_to_position_id
where p.position_tenant_id=(select tenant_id from t)
order by 2;
