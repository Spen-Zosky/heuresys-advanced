-- DB_12: forma dei payload (livello nella timeline, derivazione del rischio di uscita e del talento)
with T as (select '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid t),
ct as (select user_contract_user_id uid, user_contract_ccnl_level lvl from sys.sys_user_contracts where user_contract_status='ACTIVE' and user_contract_tenant_id=(select t from T))
select 'a LEVEL_CHANGE new = livello contratto' k, (e.user_timeline_event_payload->>'new' = ct.lvl)::text||' esempio new='||min(e.user_timeline_event_payload->>'new')||' prev='||min(e.user_timeline_event_payload->>'previous') v, count(*)::text n
  from sys.sys_user_timeline_events e join ct on ct.uid=e.user_timeline_event_user_id where e.user_timeline_event_type='LEVEL_CHANGE' group by (e.user_timeline_event_payload->>'new' = ct.lvl)
union all select 'b LEVEL_CHANGE anno', extract(year from user_timeline_event_occurred_at)::text, count(*)::text from sys.sys_user_timeline_events where user_timeline_event_tenant_id=(select t from T) and user_timeline_event_type='LEVEL_CHANGE' group by 2
union all select 'c flight derivation (campione)', left((select flight_risk_score_payload->>'derivation' from sys.sys_flight_risk_scores where flight_risk_score_tenant_id=(select t from T) limit 1),300), null
union all select 'c2 flight legacy (campione)', left((select (flight_risk_score_payload->'legacy')::text from sys.sys_flight_risk_scores where flight_risk_score_tenant_id=(select t from T) limit 1),300), null
union all select 'd talent legacy (campione)', left((select (talent_score_payload->'legacy')::text from sys.sys_talent_scores where talent_score_tenant_id=(select t from T) limit 1),300), null
union all select 'e succession_readiness payload (campione)', left((select succession_readiness_score_payload::text from sys.sys_succession_readiness_scores where succession_readiness_score_tenant_id=(select t from T) limit 1),300), null
union all select 'f skill_gap payload (campione)', left((select skill_gap_score_payload::text from sys.sys_skill_gap_scores where skill_gap_score_tenant_id=(select t from T) limit 1),300), null;
