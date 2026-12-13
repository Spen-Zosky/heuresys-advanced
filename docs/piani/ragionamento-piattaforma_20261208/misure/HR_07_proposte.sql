\set t '$$86ba7a65-217f-48ba-8ce5-5c09b40a66b0$$'
with v(n) as (values ('Marchetti Federica'),('Conti Valentina'),('Martini Riccardo'),('Esposito Alice'),('Fiore Tommaso'),('Longo Yuri'),('Messina Alberto'),('Cattaneo Davide'),('Giuliani Walter')),
s as (select u.user_id uid, u.user_last_name n from sys.sys_users u join v on v.n=u.user_last_name||' '||u.user_first_name where u.user_tenant_id=:t)
select 'readiness', s.n, string_agg(left(p.position_title,28)||'='||round(x.succession_readiness_score_value)||'/'||x.succession_readiness_score_horizon, '; ') from s join lateral (select distinct on (succession_readiness_score_position_id) * from sys.sys_succession_readiness_scores where succession_readiness_score_user_id=s.uid order by succession_readiness_score_position_id, succession_readiness_score_computed_at desc) x on true join sys.sys_positions p on p.position_id=x.succession_readiness_score_position_id group by 2
union all
select 'pred', s.n, string_agg(prediction_type||'='||coalesce(prediction_label,'')||':'||round(prediction_value,2), '; ') from s join sys.sys_model_predictions pm on pm.prediction_subject_user_id=s.uid group by 2
union all
select 'gap', s.n, string_agg(left(coalesce(p.position_title,'-'),25)||':'||g.learning_gap_severity||':'||left(g.learning_gap_metadata::text,80), ' || ') from s join sys.sys_learning_gaps g on g.learning_gap_user_id=s.uid left join sys.sys_positions p on p.position_id=g.learning_gap_position_id group by 2
union all
select 'corsi', s.n, string_agg(distinct left(m.learning_module_title,40), '; ') from s join sys.sys_user_learning_assignments a on a.user_learning_assignment_user_id=s.uid left join sys.sys_learning_modules m on m.learning_module_id=a.user_learning_assignment_module_id group by 2
union all
select 'obiettivi', s.n, string_agg(distinct coalesce(goal_category,'-')||'/'||left(goal_title,35), '; ') from s join sys.sys_goals g on g.goal_subject_user_id=s.uid group by 2
union all
select 'mentor', s.n, string_agg(coalesce(mm.match_skill_name,'-')||':'||round(mm.match_score,2), '; ') from s join sys.sys_mentor_match_scores mm on mm.match_mentee_user_id=s.uid group by 2
order by 1,2;
