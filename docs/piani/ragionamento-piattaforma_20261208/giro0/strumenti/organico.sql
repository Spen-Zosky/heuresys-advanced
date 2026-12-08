-- Giro 0: organico di RTL (persone attive con incarico primario attivo), per le domande di sistema del consulente cieco. SOLA LETTURA.
with pa as (select distinct on (a.user_position_assignment_user_id) a.user_position_assignment_user_id uid, a.user_position_assignment_position_id pid, a.user_position_assignment_start_date dal
  from sys.sys_user_position_assignments a join sys.sys_users u on u.user_id=a.user_position_assignment_user_id
  where u.user_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and u.user_status='ACTIVE' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY'
    and (a.user_position_assignment_end_date is null or a.user_position_assignment_end_date>=current_date)
  order by a.user_position_assignment_user_id, a.user_position_assignment_start_date desc),
div as (select o.organization_unit_id ou, (with recursive up(id, par, typ, nm, d) as (select o.organization_unit_id, o.organization_unit_parent_id, o.organization_unit_type, o.organization_unit_name, 0
    union all select x.organization_unit_id, x.organization_unit_parent_id, x.organization_unit_type, x.organization_unit_name, up.d+1 from up join sys.sys_organization_units x on x.organization_unit_id=up.par where up.d<12)
    select nm from up where typ in ('DIVISION','GENERAL_MANAGEMENT') order by d limit 1) divisione
  from sys.sys_organization_units o where o.organization_unit_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0')
select 'persona','anno_nascita','assunzione','livello','posizione','in_posizione_dal','unita','tipo_unita','unita_madre','divisione','funzione_controllo','guida_unita','ultima_valutazione','voto','potenziale','fascia','ral'
union all
select u.user_last_name||', '||u.user_first_name, (select extract(year from dm.user_demographics_birth_date)::int::text from sys.sys_user_demographics dm where dm.user_demographics_user_id=u.user_id limit 1), e.user_employment_hire_date::text, k.user_contract_ccnl_level, p.position_title, pa.dal::text, o.organization_unit_name, o.organization_unit_type,
  po.organization_unit_name, dv.divisione, coalesce(o.organization_unit_control_function::text,''),
  coalesce((select string_agg(g.organization_unit_name, '; ') from sys.sys_organization_units g where g.organization_unit_manager_user_id=u.user_id and g.organization_unit_is_active),''),
  r.review_period_end::text, r.review_overall_rating::text, r.review_potential_rating,
  (select b.compensation_band_code from sys.sys_position_compensation_profiles pcp join sys.sys_compensation_bands b on b.compensation_band_id=pcp.compensation_band_id where pcp.position_id=p.position_id limit 1),
  k.user_contract_gross_annual_salary::text
from pa join sys.sys_users u on u.user_id=pa.uid join sys.sys_positions p on p.position_id=pa.pid
  left join sys.sys_organization_units o on o.organization_unit_id=p.position_organization_unit_id
  left join sys.sys_organization_units po on po.organization_unit_id=o.organization_unit_parent_id
  left join div dv on dv.ou=o.organization_unit_id
  left join lateral (select * from sys.sys_user_employment e where e.user_employment_user_id=u.user_id order by e.updated_at desc limit 1) e on true
  left join lateral (select * from sys.sys_user_contracts k where k.user_contract_user_id=u.user_id order by k.user_contract_start_date desc limit 1) k on true
  left join lateral (select * from sys.sys_performance_reviews r where r.review_subject_user_id=u.user_id and r.review_status='COMPLETED' order by r.review_period_end desc limit 1) r on true;
