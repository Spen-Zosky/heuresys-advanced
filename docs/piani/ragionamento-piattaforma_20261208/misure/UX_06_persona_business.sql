-- UX-06: il legame fra il dato della persona e quello del business (obiettivi a cascata, indicatori, peso economico)
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
select count(*) obiettivi, count(*) filter (where goal_parent_goal_id is not null) con_obiettivo_padre,
 count(distinct goal_subject_user_id) persone_con_obiettivi,
 count(*) filter (where goal_status not in ('COMPLETED','CANCELLED') and goal_due_date < current_date) scaduti_aperti,
 count(*) filter (where goal_progress_percent is null) senza_avanzamento
from sys.sys_goals where goal_tenant_id=:rtl;
select count(*) evidenze_kpi, count(distinct user_kpi_evidence_user_id) persone, count(distinct user_kpi_evidence_kpi_id) indicatori,
 count(*) filter (where user_kpi_evidence_target_value is null) senza_obiettivo, max(user_kpi_evidence_period_end) ultimo_periodo
from sys.sys_user_kpi_evidence where user_kpi_evidence_tenant_id=:rtl;
-- peso economico delle posizioni: c'è, ma quante pagine lo usano? (qui: quante posizioni lo hanno)
select count(*) posizioni_attive, count(position_economic_weight) con_peso_economico, count(*) filter (where position_criticality is not null) con_criticita from sys.sys_positions where position_tenant_id=:rtl and position_is_active;
-- 9-box di talent review: distribuzione dei punteggi di prestazione e potenziale
select width_bucket(talent_score_performance,0,100,4) fascia_prestazione, count(*), round(min(talent_score_performance),0) min, round(max(talent_score_performance),0) max
from (select distinct on (talent_score_user_id) * from sys.sys_talent_scores where talent_score_tenant_id=:rtl order by talent_score_user_id, talent_score_computed_at desc) x group by 1 order by 1;
-- valutazioni: rating medio per livello contrattuale (nessuna pagina lo confronta)
select coalesce(uc.user_contract_ccnl_level,'?') livello, count(distinct pr.review_subject_user_id) persone, round(avg(pr.review_overall_rating),2) voto_medio
from sys.sys_performance_reviews pr join sys.sys_user_contracts uc on uc.user_contract_user_id=pr.review_subject_user_id and uc.user_contract_status='ACTIVE'
where pr.review_tenant_id=:rtl and pr.review_status='COMPLETED' group by 1 order by 1;
