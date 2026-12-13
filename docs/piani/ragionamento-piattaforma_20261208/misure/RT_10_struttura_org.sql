-- RT_10: catena organizzativa di RTL (sola lettura, tutto il tenant)
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
select 'tenant', tenant_id, tenant_name from sys.sys_tenancies;
select 'utenti per stato/tipo', user_status, user_type, count(*) from sys.sys_users where user_tenant_id=:rtl group by 2,3 order by 2,3;
select 'impiego per stato', user_employment_status, count(*), count(*) filter (where user_employment_termination_date is not null) term from sys.sys_user_employment where user_employment_tenant_id=:rtl group by 2;
select 'unita', organization_unit_type, organization_unit_is_active, count(*), count(*) filter (where organization_unit_manager_user_id is null) senza_capo from sys.sys_organization_units where organization_unit_tenant_id=:rtl group by 2,3 order by 2,3;
-- cicli nella gerarchia delle unità
with recursive w(id, cur, depth, path, cyc) as (
 select organization_unit_id, organization_unit_parent_id, 1, array[organization_unit_id], false from sys.sys_organization_units where organization_unit_tenant_id=:rtl
 union all select w.id, u.organization_unit_parent_id, depth+1, path||u.organization_unit_id, u.organization_unit_id = any(path)
 from w join sys.sys_organization_units u on u.organization_unit_id=w.cur where not cyc and depth<40)
select 'unita in ciclo', count(distinct id) filter (where cyc), max(depth) from w;
-- radici (unità senza padre)
select 'radici', count(*), string_agg(organization_unit_name, '; ') from sys.sys_organization_units where organization_unit_tenant_id=:rtl and organization_unit_parent_id is null;
-- padre inattivo di unità attiva
select 'unita attiva con padre inattivo', count(*), string_agg(c.organization_unit_name||' <- '||p.organization_unit_name, '; ') from sys.sys_organization_units c join sys.sys_organization_units p on p.organization_unit_id=c.organization_unit_parent_id where c.organization_unit_tenant_id=:rtl and c.organization_unit_is_active and not p.organization_unit_is_active;
-- capo dell'unità: stato utente, titolarità di una posizione nella sua unità
with pa as (select a.user_position_assignment_user_id u, p.position_organization_unit_id unit, p.position_id, p.position_reports_to_position_id rt
  from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
  where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY')
select 'capi', count(*) tot,
 count(*) filter (where us.user_status<>'ACTIVE') capo_non_attivo,
 count(*) filter (where not exists (select 1 from pa where pa.u=o.organization_unit_manager_user_id)) capo_senza_posizione,
 count(*) filter (where not exists (select 1 from pa where pa.u=o.organization_unit_manager_user_id and pa.unit=o.organization_unit_id)) capo_con_posizione_fuori_unita,
 count(*) filter (where not exists (select 1 from pa where pa.unit=o.organization_unit_id)) unita_senza_persone
from sys.sys_organization_units o join sys.sys_users us on us.user_id=o.organization_unit_manager_user_id where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active;
with pa as (select a.user_position_assignment_user_id u, p.position_organization_unit_id unit
  from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
  where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY')
select 'capo fuori unita', o.organization_unit_name, us.user_last_name||' '||us.user_first_name, (select string_agg(o2.organization_unit_name, ',') from pa join sys.sys_organization_units o2 on o2.organization_unit_id=pa.unit where pa.u=o.organization_unit_manager_user_id) dove
from sys.sys_organization_units o join sys.sys_users us on us.user_id=o.organization_unit_manager_user_id where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active
 and not exists (select 1 from pa where pa.u=o.organization_unit_manager_user_id and pa.unit=o.organization_unit_id) limit 15;
-- persone che sono capo di più unità
select 'capo di piu unita', us.user_last_name||' '||us.user_first_name, count(*), string_agg(o.organization_unit_name, '; ') from sys.sys_organization_units o join sys.sys_users us on us.user_id=o.organization_unit_manager_user_id where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active group by 2 having count(*)>1;
-- filiali (sys_branches) e la loro rete
select 'filiali', count(*), count(*) filter (where o.organization_unit_id is null) senza_unita, count(*) filter (where not o.organization_unit_is_active) unita_inattiva, string_agg(distinct coalesce(par.organization_unit_type,'-')||':'||coalesce(par.organization_unit_name,'-'), '; ') padri
from sys.sys_branches b left join sys.sys_organization_units o on o.organization_unit_id=b.branch_organization_unit_id left join sys.sys_organization_units par on par.organization_unit_id=o.organization_unit_parent_id where b.branch_tenant_id=:rtl;
select 'unita tipo filiale senza riga branches', count(*) from sys.sys_organization_units o where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active and (o.organization_unit_type ilike '%BRANCH%' or o.organization_unit_name ilike 'filiale%') and not exists (select 1 from sys.sys_branches b where b.branch_organization_unit_id=o.organization_unit_id);
-- organico pianificato contro reale
with pa as (select p.position_organization_unit_id unit, count(*) n from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY' group by 1)
select 'organico pianificato vs reale', count(*) filter (where o.organization_unit_planned_headcount is not null) con_piano, count(*) filter (where o.organization_unit_planned_headcount <> coalesce(pa.n,0)) diverso, sum(o.organization_unit_planned_headcount) pian, sum(pa.n) reale from sys.sys_organization_units o left join pa on pa.unit=o.organization_unit_id where o.organization_unit_tenant_id=:rtl and o.organization_unit_is_active;
