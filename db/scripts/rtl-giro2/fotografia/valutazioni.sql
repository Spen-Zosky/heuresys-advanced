select review_id, review_subject_user_id, coalesce(review_reviewer_user_id::text,''), review_type, review_period_start, review_period_end, review_status,
 coalesce(review_overall_rating::text,''), coalesce(review_goal_achievement_rating::text,''), coalesce(review_competency_rating::text,''),
 coalesce(review_calibrated_rating::text,''), coalesce(review_pre_calibration_rating::text,''), coalesce(review_potential_rating,''),
 coalesce(review_performance_box::text,''), coalesce(review_potential_box::text,''), coalesce(review_cycle_id::text,'')
from sys.sys_performance_reviews where review_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 2,5;
