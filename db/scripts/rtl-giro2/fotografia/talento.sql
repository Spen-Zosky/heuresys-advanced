select 'cal', calibration_discussion_id::text, coalesce(calibration_discussion_review_id::text,''), calibration_discussion_subject_user_id::text, coalesce(calibration_discussion_original_rating::text,''),
 coalesce(calibration_discussion_calibrated_rating::text,''), coalesce(calibration_discussion_original_potential,''), coalesce(calibration_discussion_calibrated_potential,''),
 coalesce(calibration_discussion_was_adjusted::text,''), calibration_discussion_discussed_at::date::text, coalesce(calibration_discussion_session_id::text,''), ''
from sys.sys_calibration_discussions where calibration_discussion_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
union all
select 'tal', talent_score_id::text, '', talent_score_user_id::text, coalesce(talent_score_performance::text,''), coalesce(talent_score_potential::text,''), coalesce(talent_score_band,''), '', '', talent_score_computed_at::date::text, '', replace(left(talent_score_payload::text,300),'|','/')
from sys.sys_talent_scores where talent_score_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
union all
select 'okr', okr_id::text, coalesce(okr_parent_okr_id::text,''), coalesce(okr_owner_user_id::text,''), okr_okr_type, coalesce(okr_department,''), okr_status, okr_fiscal_year::text, coalesce(okr_period_start::text,''), coalesce(okr_period_end::text,''), '', replace(left(okr_objective,80),'|','/')
from sys.sys_okrs where okr_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
union all
select 'cyc_status', pg_get_constraintdef(oid), '', '', '', '', '', '', '', '', '', '' from pg_constraint where conrelid='sys.sys_review_cycles'::regclass and contype='c'
union all
select 'capo', u.user_id::text, coalesce(ou.organization_unit_manager_user_id::text,''), coalesce(pu.organization_unit_manager_user_id::text,''), ou.organization_unit_code, ou.organization_unit_type, '', '', '', '', '', ''
from sys.sys_users u join sys.sys_user_position_assignments a on a.user_position_assignment_user_id=u.user_id and a.user_position_assignment_status='ACTIVE'
join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id
left join sys.sys_organization_units pu on pu.organization_unit_id=ou.organization_unit_parent_id
where u.user_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
