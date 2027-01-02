select goal_id, goal_subject_user_id, coalesce(goal_owner_user_id::text,''), coalesce(goal_start_date::text,''), coalesce(goal_due_date::text,''), goal_status,
 coalesce(goal_progress_percent::text,''), coalesce(goal_weight::text,''), coalesce(goal_type,''), coalesce(goal_parent_goal_id::text,''), coalesce(goal_completed_at::date::text,''),
 replace(left(goal_title,60),'|','/')
from sys.sys_goals where goal_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 2,5,1;
