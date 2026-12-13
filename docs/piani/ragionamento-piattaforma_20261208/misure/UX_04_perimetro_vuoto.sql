-- UX-04: chi apre la Panoramica con livello TEAM ma senza unità dirette (ricade sul ramo «tenant» di getDashboardCounters)
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
select count(distinct t.team_lead_user_id) capi_squadra,
 count(distinct t.team_lead_user_id) filter (where not exists (select 1 from sys.sys_organization_units o where o.organization_unit_manager_user_id=t.team_lead_user_id and o.organization_unit_is_active)) capi_squadra_senza_unita,
 count(distinct t.team_lead_user_id) filter (where not exists (select 1 from sys.sys_organization_units o where o.organization_unit_manager_user_id=t.team_lead_user_id and o.organization_unit_is_active)
   and not exists (select 1 from sys.sys_user_auth_roles x join sys.sys_auth_roles ar on ar.auth_role_id=x.user_auth_role_role_id where x.user_auth_role_user_id=t.team_lead_user_id and x.user_auth_role_revoked_at is null and ar.auth_role_code in ('HRMS_MANAGER','PEOPLE_MANAGER','BLUEPRINT_MANAGER','PROCESS_OWNER'))) senza_unita_ne_mandato
from sys.sys_teams t join sys.sys_users u on u.user_id=t.team_lead_user_id where u.user_tenant_id=:rtl;
-- chi ha il permesso dashboard:view, per ruolo
select ar.auth_role_code, bool_or(p.auth_permission_code='dashboard:view') dashboard_view, bool_or(p.auth_permission_code='insights:view') insights_view, bool_or(p.auth_permission_code='talent:read') talent_read
from sys.sys_auth_roles ar left join sys.sys_auth_role_permissions rp on rp.auth_role_id=ar.auth_role_id and rp.revoked_at is null left join sys.sys_auth_permissions p on p.auth_permission_id=rp.auth_permission_id
where ar.auth_role_code in ('USER','TEAM_LEADER','BRANCH_MANAGER','MANAGER','CEO','HRMS_MANAGER') group by 1 order by 1;
-- uscite reali negli ultimi 12 mesi (persone che non hanno più un'assegnazione attiva) contro rischio «alto» oggi
with r as (select a.user_position_assignment_user_id uid, bool_or(a.user_position_assignment_status='ACTIVE') attivo, max(a.user_position_assignment_end_date) fine
 from sys.sys_user_position_assignments a join sys.sys_users u on u.user_id=a.user_position_assignment_user_id where u.user_tenant_id=:rtl group by 1)
select count(*) filter (where not attivo and fine >= current_date - 365) uscite_12_mesi,
 count(*) filter (where not attivo and fine >= current_date - 1095) uscite_36_mesi,
 (select count(*) from sys.sys_flight_risk_scores f where f.flight_risk_score_tenant_id=:rtl and f.flight_risk_score_band in ('HIGH','CRITICAL')) rischio_alto_oggi,
 (select count(*) from sys.sys_flight_risk_scores f where f.flight_risk_score_tenant_id=:rtl) persone_con_punteggio,
 (select round(max(flight_risk_score_value),1) from sys.sys_flight_risk_scores f where f.flight_risk_score_tenant_id=:rtl) punteggio_massimo
from r;
