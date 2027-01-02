select j.job_role_id, j.job_role_code, replace(j.job_role_name,'|','/'), coalesce(j.job_role_seniority_level,''), coalesce(f.job_family_code,''), replace(coalesce(f.job_family_name,''),'|','/'), coalesce(j.job_role_tenant_id::text,''),
 (select count(*) from sys.sys_positions p where p.position_job_role_id=j.job_role_id and p.position_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and p.position_is_active),
 (select count(*) from sys.sys_positions p where p.position_job_role_id=j.job_role_id and p.position_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0')
from sys.sys_job_roles j left join sys.sys_job_families f on f.job_family_id=j.job_role_family_id
where j.job_role_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' or j.job_role_code like 'RTL-%'
   or exists (select 1 from sys.sys_positions p where p.position_job_role_id=j.job_role_id and p.position_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0')
order by 2;
