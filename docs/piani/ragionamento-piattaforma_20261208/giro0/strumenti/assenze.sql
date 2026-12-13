-- Giro 0: richieste di assenza fra il 22/12/2026 e il 6/1/2027 di tutta RTL, e colonne di nascita esistenti nel database. SOLA LETTURA.
select 'persona','unita','dal','al','tipo','stato'
union all
select u.user_last_name||', '||u.user_first_name, o.organization_unit_name, t.request_start_date::text, t.request_end_date::text, t.request_leave_type, t.request_status
from sys.sys_time_off_requests t join sys.sys_users u on u.user_id=t.request_subject_user_id
  left join lateral (select p.position_organization_unit_id ou from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id
     where a.user_position_assignment_user_id=u.user_id and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY' limit 1) x on true
  left join sys.sys_organization_units o on o.organization_unit_id=x.ou
where u.user_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and t.request_start_date<='2027-01-06' and t.request_end_date>='2026-12-22'
union all
select '#nascita: '||table_schema||'.'||table_name||'.'||column_name,'','','','','' from information_schema.columns where column_name ~ 'birth' and table_schema in ('sys');
