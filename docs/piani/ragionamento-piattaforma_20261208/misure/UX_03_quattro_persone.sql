-- UX-03: che cosa vede la Panoramica (/v1/dashboard/widgets) per quattro persone RTL di livello diverso
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
with pers as (
 select u.user_id, u.user_last_name||', '||u.user_first_name nome, p.position_title, ou.organization_unit_type tipo_unita,
  (select string_agg(distinct uc.user_contract_ccnl_level, ',') from sys.sys_user_contracts uc where uc.user_contract_user_id=u.user_id and uc.user_contract_status='ACTIVE') ccnl,
  b.compensation_band_code fascia,
  (select string_agg(ar.auth_role_code, ',' order by ar.auth_role_code) from sys.sys_user_auth_roles r join sys.sys_auth_roles ar on ar.auth_role_id=r.user_auth_role_role_id where r.user_auth_role_user_id=u.user_id and r.user_auth_role_revoked_at is null) ruoli,
  (select count(*) from sys.sys_organization_units o where o.organization_unit_manager_user_id=u.user_id and o.organization_unit_is_active) unita_dirette
 from sys.sys_users u
 join sys.sys_user_position_assignments a on a.user_position_assignment_user_id=u.user_id and a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE'
 join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
 left join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id
 left join sys.sys_position_compensation_profiles pc on pc.position_id=p.position_id left join sys.sys_compensation_bands b on b.compensation_band_id=pc.compensation_band_id
 where u.user_tenant_id=:rtl)
select * from pers where position_title ilike 'Direttore Generale%' or nome='Conti, Valentina'
 or user_id = (select user_id from pers where tipo_unita='BRANCH' and unita_dirette>0 order by nome limit 1)
 or user_id = (select user_id from pers where ccnl like '3A1L%' or ccnl like '3A2L%' order by nome limit 1);
-- distribuzione dei ruoli d'accesso fra le persone RTL e quanti cadono in ciascun livello di perimetro della Panoramica
with r as (select u.user_id,
  bool_or(ar.auth_role_code in ('HRMS_MANAGER','PEOPLE_MANAGER','BLUEPRINT_MANAGER','PROCESS_OWNER')) mandato,
  (select count(*) from sys.sys_organization_units o where o.organization_unit_manager_user_id=u.user_id and o.organization_unit_is_active) dirige
 from sys.sys_users u left join sys.sys_user_auth_roles x on x.user_auth_role_user_id=u.user_id and x.user_auth_role_revoked_at is null left join sys.sys_auth_roles ar on ar.auth_role_id=x.user_auth_role_role_id
 where u.user_tenant_id=:rtl and u.user_status='ACTIVE' and u.user_type is distinct from 'SERVICE' group by u.user_id)
select case when mandato then 'TENANT (mandato)' when dirige>0 then 'TEAM con unità' else 'nessuna unità diretta' end livello, count(*) from r group by 1 order by 1;
select ar.auth_role_code, count(*) from sys.sys_user_auth_roles x join sys.sys_auth_roles ar on ar.auth_role_id=x.user_auth_role_role_id join sys.sys_users u on u.user_id=x.user_auth_role_user_id where u.user_tenant_id=:rtl and x.user_auth_role_revoked_at is null group by 1 order by 2 desc;
