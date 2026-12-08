\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
-- livello di una posizione: fascia (mid EUR) e anzianità del ruolo (ENTRY=1 .. EXECUTIVE=5)
-- 1. passi dei percorsi di carriera di RTL
with liv as (select p.position_id, p.position_tenant_id, b.compensation_band_code banda, b.compensation_band_mid_eur mid,
       case jr.job_role_seniority_level when 'ENTRY' then 1 when 'MID' then 2 when 'SENIOR' then 3 when 'LEAD' then 4 when 'EXECUTIVE' then 5 end sen
from sys.sys_positions p
left join sys.sys_position_compensation_profiles pc on pc.position_id = p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id = pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id = p.position_job_role_id), cur as (select a.user_position_assignment_user_id u, a.user_position_assignment_position_id pos from sys.sys_user_position_assignments a
where a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id = :rtl)
select 'passi percorsi', case when o.mid is null or t.mid is null then 'senza fascia' when t.mid > o.mid then 'su' when t.mid = o.mid then 'pari' else 'giu' end, count(*)
from sys.sys_career_path_steps s join sys.sys_career_paths cp on cp.career_path_id = s.career_path_step_path_id
left join liv o on o.position_id = s.career_path_step_origin_position_id left join liv t on t.position_id = s.career_path_step_target_position_id
where cp.career_path_tenant_id = :rtl group by 2 order by 2;
-- 2. piani di carriera delle persone (bersaglio contro posizione attuale)
with liv as (select p.position_id, p.position_tenant_id, b.compensation_band_code banda, b.compensation_band_mid_eur mid,
       case jr.job_role_seniority_level when 'ENTRY' then 1 when 'MID' then 2 when 'SENIOR' then 3 when 'LEAD' then 4 when 'EXECUTIVE' then 5 end sen
from sys.sys_positions p
left join sys.sys_position_compensation_profiles pc on pc.position_id = p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id = pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id = p.position_job_role_id), cur as (select a.user_position_assignment_user_id u, a.user_position_assignment_position_id pos from sys.sys_user_position_assignments a
where a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id = :rtl)
select 'piani persone', case when o.mid is null or t.mid is null then 'senza fascia' when t.mid > o.mid then 'su' when t.mid = o.mid then 'pari' else 'giu' end, count(*)
from sys.sys_user_career_plans pl left join cur c on c.u = pl.user_career_plan_user_id left join liv o on o.position_id = c.pos left join liv t on t.position_id = pl.user_career_plan_target_position_id
where pl.user_career_plan_tenant_id = :rtl group by 2 order by 2;
-- 3. candidati alla successione (posizione del pool contro posizione attuale)
with liv as (select p.position_id, p.position_tenant_id, b.compensation_band_code banda, b.compensation_band_mid_eur mid,
       case jr.job_role_seniority_level when 'ENTRY' then 1 when 'MID' then 2 when 'SENIOR' then 3 when 'LEAD' then 4 when 'EXECUTIVE' then 5 end sen
from sys.sys_positions p
left join sys.sys_position_compensation_profiles pc on pc.position_id = p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id = pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id = p.position_job_role_id), cur as (select a.user_position_assignment_user_id u, a.user_position_assignment_position_id pos from sys.sys_user_position_assignments a
where a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id = :rtl)
select 'successione', case when o.mid is null or t.mid is null then 'senza fascia' when t.mid > o.mid then 'su' when t.mid = o.mid then 'pari' else 'giu' end, count(*)
from sys.sys_successor_candidates sc join sys.sys_succession_pools sp on sp.succession_pool_id = sc.successor_candidate_pool_id
left join cur c on c.u = sc.successor_candidate_user_id left join liv o on o.position_id = c.pos left join liv t on t.position_id = sp.succession_pool_position_id
where sc.successor_candidate_tenant_id = :rtl group by 2 order by 2;
-- 4. «posizioni compatibili» (stesso algoritmo di /v1/matching/me/positions, primi 10) per ogni persona con profilo
with liv as (select p.position_id, p.position_tenant_id, b.compensation_band_code banda, b.compensation_band_mid_eur mid,
       case jr.job_role_seniority_level when 'ENTRY' then 1 when 'MID' then 2 when 'SENIOR' then 3 when 'LEAD' then 4 when 'EXECUTIVE' then 5 end sen
from sys.sys_positions p
left join sys.sys_position_compensation_profiles pc on pc.position_id = p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id = pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id = p.position_job_role_id), cur as (select a.user_position_assignment_user_id u, a.user_position_assignment_position_id pos from sys.sys_user_position_assignments a
where a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id = :rtl)
select 'posizioni compatibili top10', case when o.mid is null or m.mid is null then 'senza fascia' when m.mid > o.mid then 'su' when m.mid = o.mid then 'pari' else 'giu' end, count(*), count(distinct x.u)
from (select c.u, c.pos, k.position_id from cur c join sys.sys_user_profile_embeddings pe on pe.user_id = c.u
      cross join lateral (select p.position_id from sys.sys_positions p join sys.sys_job_role_embeddings jre on jre.job_role_id = p.position_job_role_id
        where p.position_is_active and p.position_tenant_id = :rtl and p.position_id <> c.pos order by jre.embedding <=> pe.embedding, p.position_code limit 10) k) x
left join liv o on o.position_id = x.pos left join liv m on m.position_id = x.position_id group by 2 order by 2;
-- 5. stessa misura per anzianità del ruolo
with liv as (select p.position_id, p.position_tenant_id, b.compensation_band_code banda, b.compensation_band_mid_eur mid,
       case jr.job_role_seniority_level when 'ENTRY' then 1 when 'MID' then 2 when 'SENIOR' then 3 when 'LEAD' then 4 when 'EXECUTIVE' then 5 end sen
from sys.sys_positions p
left join sys.sys_position_compensation_profiles pc on pc.position_id = p.position_id
left join sys.sys_compensation_bands b on b.compensation_band_id = pc.compensation_band_id
left join sys.sys_job_roles jr on jr.job_role_id = p.position_job_role_id), cur as (select a.user_position_assignment_user_id u, a.user_position_assignment_position_id pos from sys.sys_user_position_assignments a
where a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id = :rtl)
select 'posizioni compatibili top10 per anzianita', case when o.sen is null or m.sen is null then 'senza' when m.sen > o.sen then 'su' when m.sen = o.sen then 'pari' else 'giu' end, count(*)
from (select c.u, c.pos, k.position_id from cur c join sys.sys_user_profile_embeddings pe on pe.user_id = c.u
      cross join lateral (select p.position_id from sys.sys_positions p join sys.sys_job_role_embeddings jre on jre.job_role_id = p.position_job_role_id
        where p.position_is_active and p.position_tenant_id = :rtl and p.position_id <> c.pos order by jre.embedding <=> pe.embedding, p.position_code limit 10) k) x
left join liv o on o.position_id = x.pos left join liv m on m.position_id = x.position_id group by 2 order by 2;
with cur as (select a.user_position_assignment_user_id u, a.user_position_assignment_position_id pos from sys.sys_user_position_assignments a
where a.user_position_assignment_kind='PRIMARY' and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_tenant_id = :rtl)
select 'persone RTL con posizione primaria', count(*), count(*) filter (where u in (select user_id from sys.sys_user_profile_embeddings)) from cur;
