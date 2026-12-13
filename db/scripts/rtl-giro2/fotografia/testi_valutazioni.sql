select r.review_id, r.review_subject_user_id, r.review_type, r.review_period_end,
 coalesce(regexp_replace(replace(r.review_strengths,'|','/'),'\s*\n\s*',' / ','g'),''),
 coalesce(regexp_replace(replace(r.review_areas_for_improvement,'|','/'),'\s*\n\s*',' / ','g'),''),
 coalesce(regexp_replace(replace(r.review_manager_comments,'|','/'),'\s*\n\s*',' / ','g'),''),
 coalesce(regexp_replace(replace(r.review_development_plan,'|','/'),'\s*\n\s*',' / ','g'),''),
 coalesce(regexp_replace(replace(r.review_career_aspirations,'|','/'),'\s*\n\s*',' / ','g'),''),
 coalesce(regexp_replace(replace(r.review_employee_comments,'|','/'),'\s*\n\s*',' / ','g'),''),
 coalesce(regexp_replace(replace(r.review_recommended_actions::text,'|','/'),'\s*\n\s*',' ','g'),'')
from sys.sys_performance_reviews r where r.review_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 2,4;
