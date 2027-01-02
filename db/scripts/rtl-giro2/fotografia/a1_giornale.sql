with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike '%RTL%')
select j.user_id, j.contratto_livello_prima, j.contratto_salario_prima, coalesce(j.impiego_livello_prima,''), coalesce(j.impiego_salario_prima::text,''),
 c.user_contract_ccnl_level, c.user_contract_gross_annual_salary, coalesce(e.user_employment_pay_scale_level,''), coalesce(e.user_employment_salary::text,''),
 coalesce((select round(s.user_pay_slip_gross_pay*13)::text from sys.sys_user_pay_slips s where s.user_pay_slip_user_id=j.user_id and s.user_pay_slip_period='2026-10'),'')
from staging.rtl_allinea_livelli_undo j
join sys.sys_user_contracts c on c.user_contract_user_id=j.user_id
left join sys.sys_user_employment e on e.user_employment_user_id=j.user_id
order by 1;
