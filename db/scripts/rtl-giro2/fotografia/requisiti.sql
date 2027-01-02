select r.position_skill_requirement_id, r.position_id, r.skill_id, r.required_proficiency, r.weight, r.criticality,
 coalesce(r.position_skill_requirement_metadata->>'derived_by', case when r.position_skill_requirement_metadata='{}'::jsonb then 'vuoto' else 'altro' end),
 replace(coalesce(s.skill_name,''),'|','/'), coalesce(s.skill_code,''), coalesce(s.skill_esco_uri,''), coalesce(p.position_job_role_id::text,''), p.position_is_active::text,
 replace(r.position_skill_requirement_metadata::text,'|','/')
from sys.sys_position_skill_requirements r join sys.sys_positions p on p.position_id=r.position_id left join sys.sys_skills s on s.skill_id=r.skill_id
where r.position_skill_requirement_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 2,3;
