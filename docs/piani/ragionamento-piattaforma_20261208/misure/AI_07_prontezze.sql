\set t '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
select 'U readiness_scores' m, readiness_score_horizon, count(*), count(distinct readiness_score_user_id), max(readiness_score_computed_at)::date from sys.sys_readiness_scores where readiness_score_tenant_id=:'t' group by 2 order by 2;
select 'V succession_scores' m, succession_score_horizon, count(*), count(distinct succession_score_user_id), max(succession_score_computed_at)::date from sys.sys_succession_scores where succession_score_tenant_id=:'t' group by 2 order by 2;
select 'W pred promozione' m, prediction_type, prediction_label, count(*) from sys.sys_model_predictions where prediction_tenant_id=:'t' and prediction_type<>'TURNOVER' group by 2,3 order by 2,3;
