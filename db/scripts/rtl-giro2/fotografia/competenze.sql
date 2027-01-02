select s.user_skill_id, s.user_skill_user_id, s.user_skill_skill_id, s.user_skill_proficiency, coalesce(s.user_skill_years_experience::text,''), s.user_skill_is_primary::text, s.user_skill_is_verified::text,
 coalesce(s.user_skill_verified_by_user_id::text,''), coalesce((s.user_skill_verified_at at time zone 'Europe/Rome')::date::text,''), s.user_skill_source, coalesce(s.user_skill_confidence::text,''), coalesce(s.user_skill_last_used_on::text,''),
 replace(coalesce(k.skill_name,''),'|','/'), coalesce(s.user_skill_external_code,''), (s.created_at at time zone 'Europe/Rome')::date::text
from sys.sys_user_skills s left join sys.sys_skills k on k.skill_id=s.user_skill_skill_id
where s.user_skill_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 2,3;
