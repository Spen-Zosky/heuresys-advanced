\set t '$$86ba7a65-217f-48ba-8ce5-5c09b40a66b0$$'
with v(n) as (values ('Marchetti Federica'),('Conti Valentina'),('Bianchi Luca'),('Martini Riccardo'),('Colombo Maria'),('Esposito Alice'),('Fiore Tommaso'),('Fontana Dario'),('Longo Yuri'),('Giuliani Walter'),('Cattaneo Davide'),('Messina Alberto'),('Gallo Pietro'),('Sala Martina'),('Bruno Ilaria'),('Baldini Marina')),
s as (select u.user_id uid, u.user_last_name||' '||u.user_first_name n from sys.sys_users u join v on v.n=u.user_last_name||' '||u.user_first_name where u.user_tenant_id=:t)
select s.n,
(select string_agg(to_char(r.review_period_end,'YY')||':'||coalesce(r.review_overall_rating::text,'-')||'/'||coalesce(r.review_potential_rating::text,'-')||'/'||coalesce(r.review_performance_box::text,'')||coalesce(r.review_potential_box::text,''),' ' order by r.review_period_end) from sys.sys_performance_reviews r where r.review_subject_user_id=s.uid) rev,
(select talent_score_performance||'/'||talent_score_potential||' '||talent_score_band from sys.sys_talent_scores where talent_score_user_id=s.uid order by talent_score_computed_at desc limit 1) ts,
(select flight_risk_score_value||' '||flight_risk_score_band from sys.sys_flight_risk_scores where flight_risk_score_user_id=s.uid order by flight_risk_score_computed_at desc limit 1) fr,
(select count(*)||'/'||count(*) filter (where goal_status='COMPLETED')||'/'||coalesce(round(avg(goal_progress_percent)),0) from sys.sys_goals where goal_subject_user_id=s.uid) goals,
(select count(*) from sys.sys_okrs where okr_owner_user_id=s.uid) okr,
(select count(*)||'/'||count(*) filter (where user_skill_is_verified) from sys.sys_user_skills where user_skill_user_id=s.uid) sk,
(select count(*) from sys.sys_user_skill_evidence e where e.user_skill_evidence_user_id=s.uid) skev,
(select count(*)||'/'||count(*) filter (where user_certification_expires_date<current_date) from sys.sys_user_certifications where user_certification_user_id=s.uid) cert,
(select count(*)||'/'||count(*) filter (where user_learning_assignment_is_mandatory)||'/'||count(*) filter (where user_learning_assignment_status='COMPLETED')||'/'||count(*) filter (where user_learning_assignment_deadline<current_date and user_learning_assignment_status<>'COMPLETED') from sys.sys_user_learning_assignments where user_learning_assignment_user_id=s.uid) learn,
(select count(*) from sys.sys_learning_gaps where learning_gap_user_id=s.uid) gaps,
(select string_agg(left(p.position_title,25)||':'||sc.successor_candidate_readiness_level,';') from sys.sys_successor_candidates sc join sys.sys_succession_pools sp on sp.succession_pool_id=sc.successor_candidate_pool_id join sys.sys_positions p on p.position_id=sp.succession_pool_position_id where sc.successor_candidate_user_id=s.uid) cand_per,
(select count(*) from sys.sys_user_target_positions where user_target_position_user_id=s.uid) tgt,
(select count(*) from sys.sys_user_career_plans where user_career_plan_user_id=s.uid) plans,
(select count(*) from sys.sys_feedback_360_responses f where f.response_target_user_id=s.uid) f360,
(select count(*) from sys.sys_model_predictions where prediction_subject_user_id=s.uid) pred,
(select count(*) from sys.sys_user_timeline_events where user_timeline_event_user_id=s.uid) tl,
(select count(*) from sys.sys_compensation_recommendations cr where cr.compensation_recommendation_user_id=s.uid) comprec
from s order by 1;
