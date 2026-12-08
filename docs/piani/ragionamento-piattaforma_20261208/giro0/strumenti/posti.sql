-- Giro 0: posti di RTL (posizioni attive) con titolari attivi. SOLA LETTURA.
select 'posizione','unita','tipo_unita','fascia','titolari','vacante'
union all
select p.position_title, o.organization_unit_name, o.organization_unit_type,
  coalesce((select b.compensation_band_code from sys.sys_position_compensation_profiles pcp join sys.sys_compensation_bands b on b.compensation_band_id=pcp.compensation_band_id where pcp.position_id=p.position_id limit 1),''),
  t.n::text, case when t.n=0 then 'sì' else 'no' end
from sys.sys_positions p join sys.sys_organization_units o on o.organization_unit_id=p.position_organization_unit_id
  cross join lateral (select count(distinct a.user_position_assignment_user_id) n from sys.sys_user_position_assignments a join sys.sys_users u on u.user_id=a.user_position_assignment_user_id
     where a.user_position_assignment_position_id=p.position_id and a.user_position_assignment_status='ACTIVE' and u.user_status='ACTIVE') t
where o.organization_unit_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and coalesce(p.position_is_active, true);
