-- Piano degli accessi del giro 0: per ogni persona del campione email, ruoli attivi, unità della posizione primaria, capo (chi guida l'unità; se la guida la persona, il primo responsabile risalendo). Sola lettura.
with recursive c(uid) as (values
 ('046685d4-c58d-4a22-a03b-eb5e74d6f9c3'::uuid),('b4499c61-10d5-4a91-b81f-cc4205376d2e'),('69a302ac-46fb-4428-8b1f-b94e80a5e048'),('ccaf1a08-0766-4735-80fe-9d46b050cd36'),('ee67d9da-ef77-4405-918e-5ba3bc0864c6'),('d9afa171-4c89-4c73-9f37-24acd5a7d828'),('6dfdd588-013c-488f-822b-31ade7a0b8b7'),('6b331339-93df-440d-aaf8-9e63ae211a64'),('b0f41f94-5b8f-4105-bb00-c73e2072a4bc'),('3d8156ce-c028-4412-b342-5b1dc9e63d29'),('9f018d3b-438c-490f-85d3-dfb0723b6426'),('15c601d0-c78e-4b86-8eb6-5f664c7046d1'),('4713beaf-b74d-46d7-8b79-13805cb43f3e'),('9b1e08c1-225a-4d4a-945e-90568c15b753'),('f2ef1443-7752-4a99-949a-d13e31785cf1'),('a5e1d8ab-192a-414d-9294-ccb69aeca7d3'),('4f22996f-7a39-4a08-88d3-dc4cd5645f35'),('ff58929e-7740-4529-b82d-8f3a36ad95cb'),('20b9f687-8b9a-41b9-a677-ec6d55fe2de2'),('e3db4cba-44f8-4d55-b61b-467246573190')),
pa as (select distinct on (a.user_position_assignment_user_id) a.user_position_assignment_user_id uid, p.position_organization_unit_id ou
  from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
  join c on c.uid=a.user_position_assignment_user_id
  where a.user_position_assignment_status='ACTIVE' and (a.user_position_assignment_end_date is null or a.user_position_assignment_end_date>=current_date)
  order by a.user_position_assignment_user_id, (a.user_position_assignment_kind='PRIMARY') desc, a.user_position_assignment_start_date desc),
risali as (
  select pa.uid, pa.ou, 0 d from pa
  union all
  select r.uid, o.organization_unit_parent_id, r.d+1 from risali r join sys.sys_organization_units o on o.organization_unit_id=r.ou
  where o.organization_unit_parent_id is not null and r.d<12),
capo as (select distinct on (r.uid) r.uid, o.organization_unit_manager_user_id cuid, o.organization_unit_name cun
  from risali r join sys.sys_organization_units o on o.organization_unit_id=r.ou
  where o.organization_unit_manager_user_id is not null and o.organization_unit_manager_user_id<>r.uid order by r.uid, r.d),
ruoli as (select ur.user_auth_role_user_id uid, string_agg(ar.auth_role_code, ',' order by ar.auth_role_code) rr
  from sys.sys_user_auth_roles ur join sys.sys_auth_roles ar on ar.auth_role_id=ur.user_auth_role_role_id
  where ur.user_auth_role_revoked_at is null group by 1)
select json_agg(json_build_object(
  'uid', u.user_id, 'nome', u.user_last_name||', '||u.user_first_name, 'email', u.user_email, 'ruoli', rp.rr,
  'unita', (select organization_unit_name from sys.sys_organization_units where organization_unit_id=pa.ou),
  'guida_unita', exists(select 1 from sys.sys_organization_units o where o.organization_unit_manager_user_id=u.user_id and o.organization_unit_is_active),
  'capo_uid', k.cuid, 'capo_nome', ku.user_last_name||', '||ku.user_first_name, 'capo_email', ku.user_email, 'capo_unita', k.cun, 'capo_ruoli', rk.rr) order by u.user_last_name)
from c join sys.sys_users u on u.user_id=c.uid left join pa on pa.uid=c.uid left join capo k on k.uid=c.uid
left join sys.sys_users ku on ku.user_id=k.cuid left join ruoli rp on rp.uid=c.uid left join ruoli rk on rk.uid=k.cuid;
