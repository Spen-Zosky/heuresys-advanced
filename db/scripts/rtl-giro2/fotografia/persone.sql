with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike '%RTL%'),
ul as (select distinct on (user_pay_slip_user_id) user_pay_slip_user_id uid, user_pay_slip_gross_pay g, user_pay_slip_period p
       from sys.sys_user_pay_slips where user_pay_slip_tenant_id=(select tenant_id from t) and to_char(user_pay_slip_period_start,'MM') not in ('06','12')
       order by user_pay_slip_user_id, user_pay_slip_period_start desc)
select u.user_id, u.user_email, u.user_last_name||', '||u.user_first_name, e.user_employment_hire_date, e.user_employment_status,
 c.user_contract_ccnl_level, c.user_contract_gross_annual_salary, round(ul.g*13)::int, ul.p,
 p.position_code, p.position_title, p.position_is_active, b.compensation_band_code, jr.job_role_code, jr.job_role_seniority_level,
 ou.organization_unit_code, ou.organization_unit_type, (ou.organization_unit_manager_user_id=u.user_id), a.user_position_assignment_start_date,
 coalesce(p.position_metadata->>'funzione_controllo','')
from sys.sys_users u
join sys.sys_user_employment e on e.user_employment_user_id=u.user_id
left join sys.sys_user_contracts c on c.user_contract_user_id=u.user_id
left join ul on ul.uid=u.user_id
left join sys.sys_user_position_assignments a on a.user_position_assignment_user_id=u.user_id and a.user_position_assignment_status='ACTIVE'
left join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
left join sys.sys_position_compensation_profiles pc on pc.position_id=p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id=pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id=p.position_job_role_id
left join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id
where u.user_tenant_id=(select tenant_id from t)
order by 3;
