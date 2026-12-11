\set t '$$86ba7a65-217f-48ba-8ce5-5c09b40a66b0$$'
select user_status, user_type, count(*) from sys.sys_users where user_tenant_id=:t group by 1,2;
select organization_unit_type, count(*) from sys.sys_organization_units where organization_unit_tenant_id=:t and organization_unit_is_active group by 1;
with pa as (select distinct on (a.user_position_assignment_user_id) a.user_position_assignment_user_id uid, a.user_position_assignment_position_id pid, a.user_position_assignment_start_date sd from sys.sys_user_position_assignments a where a.user_position_assignment_tenant_id=:t and a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' order by 1, sd desc),
c as (select distinct on (user_contract_user_id) user_contract_user_id uid, user_contract_ccnl_level lvl, user_contract_start_date cs, user_contract_status st from sys.sys_user_contracts where user_contract_tenant_id=:t order by 1, user_contract_start_date desc),
dr as (select p2.position_reports_to_position_id pid, count(*) n from sys.sys_positions p2 where p2.position_tenant_id=:t and p2.position_is_active group by 1)
select u.user_last_name||' '||left(u.user_first_name,10) nome, left(p.position_title,38) pos, ou.organization_unit_type ut, left(ou.organization_unit_name,25) unit, b.compensation_band_name fascia, c.lvl, r.job_role_seniority_level sen, p.position_criticality crit, pa.sd::date dal, c.cs::date assunto, coalesce(dr.n,0) dirette, ts.talent_score_band tb, fr.flight_risk_score_band fr,
 (select count(*) from sys.sys_successor_candidates sc where sc.successor_candidate_user_id=u.user_id) cand,
 (select count(*) from sys.sys_user_position_assignments x where x.user_position_assignment_user_id=u.user_id) nass
from sys.sys_users u join pa on pa.uid=u.user_id join sys.sys_positions p on p.position_id=pa.pid
left join sys.sys_organization_units ou on ou.organization_unit_id=p.position_organization_unit_id
left join sys.sys_position_compensation_profiles pcp on pcp.position_id=p.position_id left join sys.sys_compensation_bands b on b.compensation_band_id=pcp.compensation_band_id
left join sys.sys_job_roles r on r.job_role_id=p.position_job_role_id left join c on c.uid=u.user_id left join dr on dr.pid=p.position_id
left join lateral (select talent_score_band from sys.sys_talent_scores where talent_score_user_id=u.user_id order by talent_score_computed_at desc limit 1) ts on true
left join lateral (select flight_risk_score_band from sys.sys_flight_risk_scores where flight_risk_score_user_id=u.user_id order by flight_risk_score_computed_at desc limit 1) fr on true
where u.user_tenant_id=:t order by b.compensation_band_mid_eur desc nulls last, dirette desc;
