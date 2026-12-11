-- UX-05: la «copertura delle competenze» conta chi HA una competenza, non chi ne ha BISOGNO; e due definizioni di «lacuna»
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
with att as (select distinct a.user_position_assignment_user_id u, a.user_position_assignment_position_id p from sys.sys_user_position_assignments a join sys.sys_users x on x.user_id=a.user_position_assignment_user_id where x.user_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE'),
offerta as (select us.user_skill_skill_id s, count(distinct us.user_skill_user_id) chi_ha from sys.sys_user_skills us join att on att.u=us.user_skill_user_id group by 1),
domanda as (select r.skill_id s, count(distinct r.position_id) posizioni, count(distinct att.u) titolari from sys.sys_position_skill_requirements r join att on att.p=r.position_id group by 1),
top_off as (select s from offerta order by chi_ha desc limit 15)
select (select count(*) from top_off) top15_mostrate,
 (select count(*) from top_off where s in (select s from domanda)) di_cui_richieste_da_posizioni,
 (select count(*) from domanda) competenze_richieste,
 (select count(*) from domanda d where coalesce((select chi_ha from offerta o where o.s=d.s),0) < d.titolari*0.5) richieste_coperte_meno_della_meta;
-- le 8 competenze più richieste con la loro copertura (la domanda che la pagina non fa)
with att as (select distinct a.user_position_assignment_user_id u, a.user_position_assignment_position_id p from sys.sys_user_position_assignments a join sys.sys_users x on x.user_id=a.user_position_assignment_user_id where x.user_tenant_id=:rtl and a.user_position_assignment_status='ACTIVE')
select sk.skill_name, count(distinct att.u) titolari_che_la_richiedono,
 count(distinct att.u) filter (where exists (select 1 from sys.sys_user_skills us where us.user_skill_user_id=att.u and us.user_skill_skill_id=r.skill_id)) di_cui_la_hanno
from sys.sys_position_skill_requirements r join att on att.p=r.position_id join sys.sys_skills sk on sk.skill_id=r.skill_id group by 1 order by 2 desc limit 8;
-- due definizioni di «lacuna»: learning_gaps (Panoramica, /gaps, /me/gaps) e skill_gap_scores (/insights/skill-gap)
select (select count(*) from sys.sys_learning_gaps where learning_gap_tenant_id=:rtl) learning_gaps,
 (select count(distinct learning_gap_user_id) from sys.sys_learning_gaps where learning_gap_tenant_id=:rtl) persone_con_learning_gap,
 (select count(*) from sys.sys_skill_gap_scores where skill_gap_score_tenant_id=:rtl) skill_gap_scores,
 (select string_agg(skill_gap_score_segment||':'||c, ', ') from (select skill_gap_score_segment, count(*) c from sys.sys_skill_gap_scores where skill_gap_score_tenant_id=:rtl group by 1) z) segmenti,
 (select count(*) from (select distinct on (s.skill_gap_score_user_id) s.skill_gap_score_user_id u, s.skill_gap_score_segment g from sys.sys_skill_gap_scores s where s.skill_gap_score_tenant_id=:rtl order by s.skill_gap_score_user_id, s.skill_gap_score_value desc) k
    where k.g='ALIGNED' and exists (select 1 from sys.sys_learning_gaps lg where lg.learning_gap_user_id=k.u and lg.learning_gap_severity in ('HIGH','CRITICAL'))) allineati_ma_con_lacuna_grave;
-- formazione: catalogo contro uso
select (select count(*) from sys.sys_learning_modules m where m.learning_module_tenant_id=:rtl or m.learning_module_tenant_id is null) moduli_visibili,
 (select count(distinct la.user_learning_assignment_module_id) from sys.sys_user_learning_assignments la join sys.sys_users u on u.user_id=la.user_learning_assignment_user_id where u.user_tenant_id=:rtl) moduli_usati,
 (select count(*) from sys.sys_learning_paths where learning_path_tenant_id=:rtl) percorsi,
 (select count(distinct la.user_learning_assignment_path_id) from sys.sys_user_learning_assignments la join sys.sys_users u on u.user_id=la.user_learning_assignment_user_id where u.user_tenant_id=:rtl) percorsi_usati,
 (select count(*) from sys.sys_learning_gaps lg where lg.learning_gap_tenant_id=:rtl and exists (select 1 from sys.sys_user_learning_assignments la join sys.sys_learning_modules m on m.learning_module_id=la.user_learning_assignment_module_id where la.user_learning_assignment_user_id=lg.learning_gap_user_id and la.created_at>=lg.learning_gap_detected_at)) lacune_seguite_da_una_formazione;
-- le unità della Direttrice Generale
select o.organization_unit_name, o.organization_unit_type, o.organization_unit_parent_id is null radice from sys.sys_organization_units o join sys.sys_users u on u.user_id=o.organization_unit_manager_user_id where u.user_last_name='Marchetti' and u.user_first_name='Federica' and u.user_tenant_id=:rtl;
