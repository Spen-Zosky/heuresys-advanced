select count(*) campi, sum(base_rows) base, sum(missing) mancanti, string_agg(entity_table||'.'||field||':'||missing||'/'||base_rows, ', ') filter (where missing>0) dove from sys.v_reference_translation_coverage;
-- testi in inglese nei campi mostrati alla persona (RTL)
select 'review commenti EN' k, count(*) from sys.sys_performance_reviews where review_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and review_manager_comments ~* '\m(the|and|with|needs|strong|good|excellent)\M'
union all select 'feedback continuo EN', count(*) from sys.sys_continuous_feedback where feedback_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and feedback_message ~* '\m(the|and|with|great|good|work)\M'
union all select 'obiettivi titolo EN', count(*) from sys.sys_goals where goal_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and goal_title ~* '\m(the|and|improve|increase|complete|reduce)\M'
union all select 'milestone EN', count(*) from sys.sys_goal_milestones where milestone_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and milestone_description ~* '\m(the|and|complete|phase|review)\M'
union all select 'check-in note EN', count(*) from sys.sys_goal_check_ins where check_in_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and check_in_notes ~* '\m(the|and|progress|on track|working)\M'
union all select 'goal comments EN', count(*) from sys.sys_goal_comments where comment_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and comment_content ~* '\m(the|and|great|good|progress)\M'
union all select 'engagement feedback EN', count(*) from sys.sys_engagement_feedback where feedback_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and feedback_message ~* '\m(the|and|would|more|team)\M'
union all select 'time off reason EN', count(*) from sys.sys_time_off_requests where request_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and request_reason ~* '\m(flu|vacation|family|personal)\M'
union all select 'pulse comment EN', count(*) from sys.sys_pulse_checks where pulse_check_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and pulse_check_comment ~* '\m(the|and|work|team|good)\M'
union all select 'mentorship notes EN', count(*) from sys.sys_mentorship_sessions where session_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and session_notes ~* '\m(the|and|discussed|goals)\M';
