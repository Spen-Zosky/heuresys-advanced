-- DQ_26: profondità storica per concetto (tenant RTL, persone attive)
with lista(dom, t) as (values
 ('CARRIERA','sys_user_position_assignments'),('CONTRATTO','sys_user_contracts'),('RETRIBUZIONE','sys_user_pay_slips'),('RETRIBUZIONE','sys_variable_pay_calculations'),('RETRIBUZIONE','sys_compensation_recommendations'),
 ('VALUTAZIONI','sys_performance_reviews'),('VALUTAZIONI','sys_feedback_360_responses'),('VALUTAZIONI','sys_continuous_feedback'),('VALUTAZIONI','sys_talent_scores'),('VALUTAZIONI','sys_calibration_discussions'),
 ('OBIETTIVI','sys_goals'),('OBIETTIVI','sys_goal_check_ins'),('KPI','sys_user_kpi_evidence'),('KPI','sys_kpi_targets'),
 ('COMPETENZE','sys_user_skill_evidence'),('COMPETENZE','sys_user_skills'),('COMPETENZE','sys_assessments'),('FORMAZIONE','sys_user_learning_evidence'),('FORMAZIONE','sys_user_learning_assignments'),('FORMAZIONE','sys_user_certifications'),
 ('ASSENZE','sys_time_off_requests'),('PRESENZE','sys_attendance'),('PRESENZE','sys_overtime'),('CLIMA','sys_pulse_checks'),('CLIMA','sys_engagement_survey_responses'),('CLIMA','sys_survey_responses'),
 ('SUCCESSIONE','sys_successor_candidates'),('CARRIERA','sys_user_target_positions'),('CARRIERA','sys_user_career_plans'),('MENTORING','sys_mentorships'),('PROGETTI','sys_project_members'),('PROCESSI','sys_process_participants'),
 ('WELFARE','sys_user_benefit_enrollments'),('RISCHIO','sys_flight_risk_scores'),('ESPERIENZE','sys_user_professional_experiences'),('TIMELINE','sys_user_timeline_events'),('APPROVAZIONI','sys_approval_requests')
), cols as (
  select l.dom, l.t, a.attname col, ty.typname, a.attnum from lista l join pg_class c on c.relname=l.t join pg_namespace n on n.oid=c.relnamespace and n.nspname='sys'
  join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped join pg_type ty on ty.oid=a.atttypid
), subj as (
  select distinct on (t) t, col from cols where col ~ '_user_id$' and col !~ '(created|updated|approv|reviewer|assessor|author|manager|facilitator|mentor_|requested|performed|assigned|decided|owner|calibrat|finaliz|acting|delegat|evaluator|interview|reporter|actor|approver|verified|by_)' order by t, (col ~ '(subject|mentee|employee)') desc, length(col)
), dcol as (
  select distinct on (t) t, col from cols where typname in ('date','timestamptz','timestamp') and col !~ '(updated|deleted|expire|due|deadline|_end|valid_to|until|probation|birth)'
  order by t, case when col ~ '(period_start|start_date|occurred_at|completed_at|assessed_at|issued_date|attendance_date|work_date|_date$)' then 0 when col ~ '(computed_at|submitted_at|started_at)' then 1 when col='created_at' then 3 else 2 end, attnum
), act as (select u.user_id from sys.sys_users u join sys.sys_user_employment e on e.user_employment_user_id=u.user_id
  where u.user_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and u.user_status='ACTIVE' and u.user_type='STANDARD' and e.user_employment_status='ACTIVE'),
q as (
 select l.dom, l.t, s.col sc, d.col dc, format($f$select min(x.%2$I)::date mn, max(x.%2$I)::date mx, count(distinct date_trunc('month', x.%2$I)) mesi, count(distinct x.%1$I) pers,
   (select count(*) from (select x2.%1$I from sys.%3$I x2 where x2.%1$I in (select user_id from act) group by 1 having count(distinct date_trunc('month', x2.%2$I))>=24) z) p24,
   round((select avg(m) from (select count(distinct date_trunc('month', x3.%2$I)) m from sys.%3$I x3 where x3.%1$I in (select user_id from act) group by x3.%1$I) w),1) mpp,
   count(*) n from sys.%3$I x where x.%1$I in (select user_id from act)$f$, s.col, d.col, l.t) sql
 from lista l join subj s on s.t=l.t join dcol d on d.t=l.t
)
select dom, t, sc, dc, (xpath('/row/mn/text()',x))[1]::text mn, (xpath('/row/mx/text()',x))[1]::text mx, (xpath('/row/mesi/text()',x))[1]::text mesi,
 (xpath('/row/pers/text()',x))[1]::text pers, (xpath('/row/p24/text()',x))[1]::text p24, (xpath('/row/mpp/text()',x))[1]::text mpp, (xpath('/row/n/text()',x))[1]::text n
from (select dom,t,sc,dc, query_to_xml(replace(sql, '(select user_id from act)', '(select u.user_id from sys.sys_users u join sys.sys_user_employment e on e.user_employment_user_id=u.user_id where u.user_tenant_id=''86ba7a65-217f-48ba-8ce5-5c09b40a66b0'' and u.user_status=''ACTIVE'' and u.user_type=''STANDARD'' and e.user_employment_status=''ACTIVE'')'), false, true, '') x from q) z
order by dom, t;
