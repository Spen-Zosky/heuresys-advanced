-- UX-02: la stessa domanda («quanto è pronta questa persona per quella posizione?») ha cinque risposte in cinque tabelle, mostrate da pagine diverse
\set t '''86ba7a65-217f-48ba-8ce5-5c09b40a66b0'''
with cand as (
  select sc.successor_candidate_user_id u, sp.succession_pool_position_id p, sc.successor_candidate_readiness_level dichiarata, sc.successor_candidate_id cid
  from sys.sys_successor_candidates sc join sys.sys_succession_pools sp on sp.succession_pool_id=sc.successor_candidate_pool_id
  where sc.successor_candidate_tenant_id=:t),
x as (
 select c.*,
  (select successor_readiness_horizon from sys.sys_successor_readiness r where r.successor_readiness_candidate_id=c.cid order by successor_readiness_assessed_at desc limit 1) h_valutata,
  (select readiness_score_horizon from sys.sys_readiness_scores r where r.readiness_score_user_id=c.u and r.readiness_score_position_id=c.p order by readiness_score_computed_at desc limit 1) h_talent,
  (select succession_score_horizon from sys.sys_succession_scores r where r.succession_score_user_id=c.u and r.succession_score_position_id=c.p order by succession_score_computed_at desc limit 1) h_succ,
  (select succession_readiness_score_horizon from sys.sys_succession_readiness_scores r where r.succession_readiness_score_user_id=c.u and r.succession_readiness_score_position_id=c.p order by succession_readiness_score_computed_at desc limit 1) h_insight
 from cand c)
select count(*) coppie,
 count(h_valutata) con_valutata, count(h_talent) con_talent, count(h_succ) con_succ, count(h_insight) con_insight,
 count(*) filter (where (select count(distinct v) from unnest(array[dichiarata,h_valutata,h_talent,h_succ,h_insight]) v where v is not null)>1) coppie_con_risposte_diverse,
 max((select count(distinct v) from unnest(array[dichiarata,h_valutata,h_talent,h_succ,h_insight]) v where v is not null)) max_risposte_distinte
from x;
-- esempi
with cand as (
  select sc.successor_candidate_user_id u, sp.succession_pool_position_id p, sc.successor_candidate_readiness_level dichiarata, sc.successor_candidate_id cid
  from sys.sys_successor_candidates sc join sys.sys_succession_pools sp on sp.succession_pool_id=sc.successor_candidate_pool_id
  where sc.successor_candidate_tenant_id=:t)
select u.user_last_name||', '||u.user_first_name persona, pos.position_title, c.dichiarata,
  (select successor_readiness_horizon from sys.sys_successor_readiness r where r.successor_readiness_candidate_id=c.cid order by successor_readiness_assessed_at desc limit 1) valutata,
  (select readiness_score_horizon from sys.sys_readiness_scores r where r.readiness_score_user_id=c.u and r.readiness_score_position_id=c.p limit 1) talent_review,
  (select succession_readiness_score_horizon||' '||succession_readiness_score_value from sys.sys_succession_readiness_scores r where r.succession_readiness_score_user_id=c.u and r.succession_readiness_score_position_id=c.p limit 1) insight
from cand c join sys.sys_users u on u.user_id=c.u join sys.sys_positions pos on pos.position_id=c.p order by 2 limit 12;
-- totali per tabella (RTL)
select 'readiness_scores' t, count(*), count(distinct readiness_score_user_id) from sys.sys_readiness_scores where readiness_score_tenant_id=:t
union all select 'succession_scores', count(*), count(distinct succession_score_user_id) from sys.sys_succession_scores where succession_score_tenant_id=:t
union all select 'succession_readiness_scores(insight)', count(*), count(distinct succession_readiness_score_user_id) from sys.sys_succession_readiness_scores where succession_readiness_score_tenant_id=:t
union all select 'successor_readiness', count(*), null from sys.sys_successor_readiness where successor_readiness_tenant_id=:t
union all select 'talent_scores', count(*), count(distinct talent_score_user_id) from sys.sys_talent_scores where talent_score_tenant_id=:t
union all select 'nine_box_view', count(*), count(distinct user_id) from sys.sys_nine_box_grid where tenant_id=:t
union all select 'fit_scores', count(*), count(distinct employee_position_fit_score_user_id) from sys.sys_employee_position_fit_scores where employee_position_fit_score_tenant_id=:t
union all select 'flight_risk', count(*), count(distinct flight_risk_score_user_id) from sys.sys_flight_risk_scores where flight_risk_score_tenant_id=:t;
-- 9-box: talent_scores (talent review) contro la vista sulle valutazioni: stessa persona, quadrante diverso?
with ts as (select distinct on (talent_score_user_id) talent_score_user_id u, talent_score_band b, talent_score_performance pf, talent_score_potential pt from sys.sys_talent_scores where talent_score_tenant_id=:t order by talent_score_user_id, talent_score_computed_at desc),
nb as (select user_id u, count(*) righe, count(distinct nine_box_category) categorie from sys.sys_nine_box_grid where tenant_id=:t group by 1)
select (select count(*) from ts) persone_talent, (select count(*) from nb) persone_9box_vista, (select count(*) from nb where righe>1) persone_con_piu_righe_9box, (select count(*) from nb where categorie>1) persone_in_piu_quadranti,
 (select string_agg(b||':'||c, ', ') from (select b, count(*) c from ts group by 1) z) bande_talent;
-- flight risk: su quanti fattori poggia il punteggio, per fascia
select flight_risk_score_band banda, count(*) persone,
  round(avg(jsonb_array_length(coalesce(flight_risk_score_payload->'derivation'->'features','[]'::jsonb)))::numeric,1) fattori_medi,
  count(*) filter (where (select count(*) from jsonb_array_elements(coalesce(flight_risk_score_payload->'derivation'->'features','[]'::jsonb)) f where f->>'normalized' is null or f->>'dropped'='true')>=3) con_3plus_fattori_mancanti,
  min(flight_risk_score_computed_at)::date calcolato_dal, max(flight_risk_score_computed_at)::date calcolato_al
from sys.sys_flight_risk_scores where flight_risk_score_tenant_id=:t group by 1 order by 1;
select jsonb_pretty(flight_risk_score_payload->'derivation'->'features'->0) from sys.sys_flight_risk_scores where flight_risk_score_tenant_id=:t limit 1;
