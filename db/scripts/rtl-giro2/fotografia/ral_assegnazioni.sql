with t as (select tenant_id from sys.sys_tenancies where tenant_name ilike '%RTL%')
select a.user_position_assignment_id,
 (select round(s.user_pay_slip_gross_pay*13)::int from sys.sys_user_pay_slips s
   where s.user_pay_slip_user_id=a.user_position_assignment_user_id and to_char(s.user_pay_slip_period_start,'MM') not in ('06','12')
     and s.user_pay_slip_period_start < coalesce(a.user_position_assignment_end_date, date '2100-01-01')
   order by s.user_pay_slip_period_start desc limit 1),
 (select min(s.user_pay_slip_period_start) from sys.sys_user_pay_slips s where s.user_pay_slip_user_id=a.user_position_assignment_user_id)
from sys.sys_user_position_assignments a
where a.user_position_assignment_tenant_id=(select tenant_id from t)
order by 1;
