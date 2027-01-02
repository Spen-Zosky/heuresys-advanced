select c.compensation_recommendation_id, c.compensation_recommendation_user_id, coalesce(c.compensation_recommendation_position_id::text,''), c.compensation_recommendation_period_start, c.compensation_recommendation_period_end,
 c.compensation_recommendation_signal, coalesce(c.compensation_recommendation_amount_eur::text,''), coalesce(regexp_replace(replace(c.compensation_recommendation_narrative,'|','/'),'\s*\n\s*',' / ','g'),''),
 replace(left(c.compensation_recommendation_payload::text,400),'|','/'), (c.compensation_recommendation_computed_at at time zone 'Europe/Rome')::date
from sys.sys_compensation_recommendations c where c.compensation_recommendation_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' order by 2,4;
