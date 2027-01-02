-- RT_12: due alberi della catena (unità vs riporti di posizione): capo diretto e perimetro transitivo
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
with tit as (select a.user_position_assignment_user_id u, p.position_id pid, p.position_reports_to_position_id rt, p.position_organization_unit_id unit
   from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
   where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY'),
-- capo da riporto (come time-off/findDirectManagerUserId e /me)
capo_pos as (select t.u, tr.u boss, tr.unit boss_unit from tit t left join tit tr on tr.pid=t.rt),
-- capo da unità: capo dell'unità; se la persona ne è il capo, il capo della prima unità superiore con capo diverso
capo_unit as (select t.u, case when o.organization_unit_manager_user_id<>t.u then o.organization_unit_manager_user_id
     else (select p2.organization_unit_manager_user_id from sys.sys_organization_units p2 where p2.organization_unit_id=o.organization_unit_parent_id) end boss
   from tit t join sys.sys_organization_units o on o.organization_unit_id=t.unit),
-- unità-sottoalbero dei capi
recursive_dummy as (select 1)
select 'capo diretto: riporto vs unita', count(*) tot, count(*) filter (where cp.boss is not distinct from cu.boss) uguali,
  count(*) filter (where cp.boss is distinct from cu.boss) diversi, count(*) filter (where cp.boss is null) senza_capo_riporto, count(*) filter (where cu.boss is null) senza_capo_unita
from capo_pos cp join capo_unit cu on cu.u=cp.u;
-- perimetro transitivo: coppie (capo, persona) per i due alberi
with recursive tit as (select a.user_position_assignment_user_id u, p.position_id pid, p.position_reports_to_position_id rt, p.position_organization_unit_id unit
   from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
   where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY'),
usub(actor, ou) as (select o.organization_unit_manager_user_id, o.organization_unit_id from sys.sys_organization_units o where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active and o.organization_unit_manager_user_id is not null
   union select s.actor, c.organization_unit_id from usub s join sys.sys_organization_units c on c.organization_unit_parent_id=s.ou and c.organization_unit_is_active),
pairs_u as (select distinct s.actor, t.u target from usub s join tit t on t.unit=s.ou where t.u<>s.actor),
psub(actor, pid) as (select t.u, p.position_id from tit t join sys.sys_positions p on p.position_reports_to_position_id=t.pid and p.position_is_active
   union select s.actor, p.position_id from psub s join sys.sys_positions p on p.position_reports_to_position_id=s.pid and p.position_is_active),
pairs_p as (select distinct s.actor, t.u target from psub s join tit t on t.pid=s.pid where t.u<>s.actor)
select 'perimetro transitivo', (select count(*) from pairs_u) coppie_unita, (select count(*) from pairs_p) coppie_riporti,
 (select count(*) from (select * from pairs_u except select * from pairs_p) z) solo_unita, (select count(*) from (select * from pairs_p except select * from pairs_u) z) solo_riporti,
 (select count(distinct actor) from (select * from pairs_p except select * from pairs_u) z) attori_solo_riporti;
-- approvatore delle ferie (capo da riporto) che NON ha la persona nel suo perimetro dati (albero unità)
with recursive tit as (select a.user_position_assignment_user_id u, p.position_id pid, p.position_reports_to_position_id rt, p.position_organization_unit_id unit
   from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
   where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY'),
usub(actor, ou) as (select o.organization_unit_manager_user_id, o.organization_unit_id from sys.sys_organization_units o where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active and o.organization_unit_manager_user_id is not null
   union select s.actor, c.organization_unit_id from usub s join sys.sys_organization_units c on c.organization_unit_parent_id=s.ou and c.organization_unit_is_active),
pairs_u as (select distinct s.actor, t.u target from usub s join tit t on t.unit=s.ou where t.u<>s.actor),
appr as (select t.u target, tr.u actor, t.unit, tr.unit aunit from tit t join tit tr on tr.pid=t.rt where tr.u<>t.u)
select 'approvatore fuori perimetro dati', count(*) tot, count(*) filter (where not exists (select 1 from pairs_u p where p.actor=appr.actor and p.target=appr.target)) fuori,
 string_agg(case when not exists (select 1 from pairs_u p where p.actor=appr.actor and p.target=appr.target) then ut.user_last_name||' '||ut.user_first_name||' ['||ou.organization_unit_name||'] -> '||ua.user_last_name||' '||ua.user_first_name||' ['||oa.organization_unit_name||']' end, '; ')
from appr join sys.sys_users ut on ut.user_id=appr.target join sys.sys_users ua on ua.user_id=appr.actor join sys.sys_organization_units ou on ou.organization_unit_id=appr.unit join sys.sys_organization_units oa on oa.organization_unit_id=appr.aunit;
