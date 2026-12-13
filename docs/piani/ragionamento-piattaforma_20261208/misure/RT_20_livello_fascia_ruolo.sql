-- RT_20: livello CCNL della persona contro fascia della posizione e anzianità del ruolo (RTL)
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
with cur as (select a.user_position_assignment_user_id u, p.* from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id where a.user_position_assignment_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE' and a.user_position_assignment_kind='PRIMARY')
select 'livello x fascia', e.user_employment_pay_scale_level lvl, coalesce(b.compensation_band_code,'-') banda, jr.job_role_seniority_level sen, count(*), round(avg(e.user_employment_salary)) sal_medio, min(b.compensation_band_min_eur) bmin, max(b.compensation_band_max_eur) bmax,
 count(*) filter (where e.user_employment_salary < b.compensation_band_min_eur) sotto_min, count(*) filter (where e.user_employment_salary > b.compensation_band_max_eur) sopra_max
from cur join sys.sys_user_employment e on e.user_employment_user_id=cur.u left join sys.sys_position_compensation_profiles pc on pc.position_id=cur.position_id left join sys.sys_compensation_bands b on b.compensation_band_id=pc.compensation_band_id left join sys.sys_job_roles jr on jr.job_role_id=cur.position_job_role_id
group by 2,3,4 order by 2,3,4;
-- fasce e ordine dei mid
select 'fasce', compensation_band_code, compensation_band_kind, compensation_band_min_eur, compensation_band_mid_eur, compensation_band_max_eur, compensation_band_tenant_id is null globale from sys.sys_compensation_bands where compensation_band_tenant_id=:rtl or compensation_band_tenant_id is null or compensation_band_is_global order by compensation_band_mid_eur;
