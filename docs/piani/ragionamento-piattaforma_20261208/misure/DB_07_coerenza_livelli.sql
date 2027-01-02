-- DB_07: coerenza livello CCNL, fascia della posizione, anzianità del ruolo, retribuzione, date
with p as (select u.user_id from sys.sys_users u join sys.sys_user_employment e on e.user_employment_user_id=u.user_id
 where u.user_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0' and u.user_status='ACTIVE' and u.user_type='STANDARD' and e.user_employment_status='ACTIVE'),
cur as (select a.user_position_assignment_user_id uid, a.user_position_assignment_position_id pid, a.user_position_assignment_start_date sd from sys.sys_user_position_assignments a where a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0'),
ct as (select user_contract_user_id uid, user_contract_ccnl_level lvl, user_contract_gross_annual_salary sal, user_contract_start_date csd,
  case user_contract_ccnl_level when '3A1L' then 1 when '3A2L' then 2 when '3A3L' then 3 when '3A4L' then 4 when 'QD1' then 5 when 'QD2' then 6 when 'QD3' then 7 when 'QD4' then 8 when 'Dirigente' then 9 end lr
  from sys.sys_user_contracts where user_contract_status='ACTIVE' and user_contract_tenant_id='86ba7a65-217f-48ba-8ce5-5c09b40a66b0'),
pb as (select pcp.position_id pid, b.compensation_band_code bc, b.compensation_band_min_eur bmin, b.compensation_band_mid_eur bmid, b.compensation_band_max_eur bmax
  from sys.sys_position_compensation_profiles pcp join sys.sys_compensation_bands b on b.compensation_band_id=pcp.compensation_band_id),
jr as (select po.position_id pid, j.job_role_seniority_level sen from sys.sys_positions po left join sys.sys_job_roles j on j.job_role_id=po.position_job_role_id),
em as (select user_employment_user_id uid, user_employment_hire_date hd, user_employment_seniority_date sdt from sys.sys_user_employment where user_employment_status='ACTIVE'),
base as (select c.uid, c.pid, c.sd, ct.lvl, ct.lr, ct.sal, ct.csd, pb.bc, pb.bmin, pb.bmid, pb.bmax, jr.sen, em.hd, em.sdt from cur c join p on p.user_id=c.uid
  left join ct on ct.uid=c.uid left join pb on pb.pid=c.pid left join jr on jr.pid=c.pid left join em on em.uid=c.uid)
select 'a fascia x livello CCNL' k, coalesce(bc,'SENZA FASCIA')||' x '||coalesce(lvl,'-') v, count(*)::text n from base group by 2
union all select 'b anzianità ruolo x livello CCNL', coalesce(sen,'-')||' x '||coalesce(lvl,'-'), count(*)::text from base group by 2
union all select 'c RAL vs fascia', case when bc is null then 'senza fascia' when sal<bmin then 'sotto il minimo' when sal>bmax then 'sopra il massimo' else 'dentro' end, count(*)::text from base group by 2
union all select 'c2 RAL range per livello', lvl||' '||min(sal)||'..'||max(sal), count(*)::text from base group by lvl
union all select 'd inversioni: livello piu alto e fascia piu bassa (coppie)', count(*)::text, null from base a join base b on a.lr>b.lr and a.bmid<b.bmid
union all select 'd2 coppie confrontabili', count(*)::text, null from base a join base b on a.lr>b.lr and a.bmid is not null and b.bmid is not null
union all select 'e date: assunzione vs inizio contratto', case when hd=csd then 'uguale' when hd is null or csd is null then 'manca' else 'diverso' end, count(*)::text from base group by 2
union all select 'e2 assegnazione attuale inizia prima dell''assunzione', count(*)::text, null from base where sd<hd
union all select 'e3 data anzianità vs assunzione', case when sdt is null then 'null' when sdt=hd then 'uguale' when sdt<hd then 'prima' else 'dopo' end, count(*)::text from base group by 2
union all select 'f persone con N assegnazioni (storia)', x.n::text||' assegnazioni', count(*)::text from (select a.user_position_assignment_user_id u, count(*) n from sys.sys_user_position_assignments a where a.user_position_assignment_user_id in (select user_id from p) group by 1) x group by x.n
union all select 'g sovrapposizioni fra assegnazioni della stessa persona', count(*)::text, null from sys.sys_user_position_assignments a join sys.sys_user_position_assignments b on a.user_position_assignment_user_id=b.user_position_assignment_user_id and a.user_position_assignment_id<b.user_position_assignment_id
  and daterange(a.user_position_assignment_start_date, coalesce(a.user_position_assignment_end_date,'2999-01-01'))&&daterange(b.user_position_assignment_start_date, coalesce(b.user_position_assignment_end_date,'2999-01-01')) where a.user_position_assignment_user_id in (select user_id from p)
union all select 'h assegnazioni chiuse: posizione precedente attiva?', po.position_is_active::text, count(*)::text from sys.sys_user_position_assignments a join sys.sys_positions po on po.position_id=a.user_position_assignment_position_id where a.user_position_assignment_status='ENDED' and a.user_position_assignment_user_id in (select user_id from p) group by 2
union all select 'i passaggi storici: fascia sale/scende', case when nb.bmid>ob.bmid then 'sale' when nb.bmid<ob.bmid then 'scende' when nb.bmid=ob.bmid then 'pari' else 'senza fascia' end, count(*)::text
  from sys.sys_user_position_assignments o join sys.sys_user_position_assignments n on n.user_position_assignment_user_id=o.user_position_assignment_user_id and n.user_position_assignment_start_date>=o.user_position_assignment_end_date
   and not exists (select 1 from sys.sys_user_position_assignments m where m.user_position_assignment_user_id=o.user_position_assignment_user_id and m.user_position_assignment_start_date>o.user_position_assignment_start_date and m.user_position_assignment_start_date<n.user_position_assignment_start_date)
  left join pb ob on ob.pid=o.user_position_assignment_position_id left join pb nb on nb.pid=n.user_position_assignment_position_id
  where o.user_position_assignment_user_id in (select user_id from p) group by 2
union all select 'j timeline LEVEL_CHANGE per persona attiva', x.n::text, count(*)::text from (select user_timeline_event_user_id u, count(*) n from sys.sys_user_timeline_events where user_timeline_event_type='LEVEL_CHANGE' and user_timeline_event_user_id in (select user_id from p) group by 1) x group by x.n
union all select 'k timeline: cambi di posizione registrati', count(*)::text, null from sys.sys_user_timeline_events where user_timeline_event_type ilike '%POSITION%' or user_timeline_event_type ilike '%TRANSFER%' or user_timeline_event_type ilike '%PROMOT%'
union all select 'l HIRE timeline vs data assunzione', case when t.user_timeline_event_occurred_at::date=e.hd then 'uguale' else 'diverso' end, count(*)::text from sys.sys_user_timeline_events t join em e on e.uid=t.user_timeline_event_user_id where t.user_timeline_event_type='HIRE' group by 2
order by 1,2;
