select s.calibration_session_id, coalesce(s.calibration_session_cycle_id::text,''), replace(s.calibration_session_name,'|','/'), (s.calibration_session_scheduled_at at time zone 'Europe/Rome')::date, s.calibration_session_status, s.calibration_session_adjustments_count,
 (select count(*) from sys.sys_calibration_discussions d where d.calibration_discussion_session_id=s.calibration_session_id),
 coalesce(s.calibration_session_department,'')
from sys.sys_calibration_sessions s
where s.calibration_session_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 4, 1;
