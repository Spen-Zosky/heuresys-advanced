-- Giro 0: sorteggio deterministico (GIRO0.md). Sola lettura.
\set t '$$86ba7a65-217f-48ba-8ce5-5c09b40a66b0$$'
\set seme '$$giro0-ragionamento-20261208-rtl-7f3a$$'
with pa as (select distinct on (a.user_position_assignment_user_id) a.user_position_assignment_user_id uid, a.user_position_assignment_position_id pid
  from sys.sys_user_position_assignments a where a.user_position_assignment_tenant_id=:t and a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE'
  order by 1, a.user_position_assignment_start_date desc),
c as (select distinct on (user_contract_user_id) user_contract_user_id uid, user_contract_ccnl_level lvl from sys.sys_user_contracts where user_contract_tenant_id=:t order by 1, user_contract_start_date desc),
pop as (
 select u.user_id, u.user_last_name||', '||u.user_first_name nome, p.position_title pos, ou.organization_unit_name un,
  case when c.lvl='Dirigente' then 'DIR' when c.lvl like 'QD%' then 'QD' else 'AP' end
  ||'-'||case when exists(with recursive up as (select ou.organization_unit_id id, ou.organization_unit_parent_id par, ou.organization_unit_type ty union select o.organization_unit_id,o.organization_unit_parent_id,o.organization_unit_type from sys.sys_organization_units o join up on o.organization_unit_id=up.par) select 1 from up where ty='BRANCH') then 'RETE' else 'SEDE' end
  ||'-'||case when exists(select 1 from sys.sys_organization_units o where o.organization_unit_manager_user_id=u.user_id and o.organization_unit_is_active) then 'CAPO' else 'NO' end strato
 from sys.sys_users u join pa on pa.uid=u.user_id join sys.sys_positions p on p.position_id=pa.pid
 left join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id left join c on c.uid=u.user_id
 where u.user_tenant_id=:t and u.user_status='ACTIVE'
  and (u.user_last_name||', '||u.user_first_name) not in ('Marchetti, Federica','Conti, Valentina','Bianchi, Luca','Martini, Riccardo','Colombo, Maria','Esposito, Alice','Gallo, Sara','Fiore, Tommaso','Giuliani, Walter','Longo, Yuri','Messina, Alberto','Cattaneo, Davide','Sala, Martina')),
st as (select strato, count(*) n, 10.0*count(*)/sum(count(*)) over () q, md5(:seme||strato) h from pop group by strato),
al as (select strato, n, floor(q)::int f, q-floor(q) r, h from st),
al2 as (select strato, n, f + case when row_number() over (order by r desc, h) <= 10-(select sum(f) from al) then 1 else 0 end k from al),
rk as (select pop.*, row_number() over (partition by strato order by md5(:seme||user_id::text)) i from pop)
select 'STRATO' tipo, strato, n::text, k::text, '' from al2
union all
select 'ESTRATTA', rk.strato, rk.nome, rk.pos, rk.un from rk join al2 using (strato) where rk.i <= al2.k
order by 1 desc, 2, 3;
