-- Misure per unità ghost di RTL (sola lettura): persone, posizioni, talenti, competenze, obiettivi, carico, progetti.
-- Esecuzione: PGOPTIONS='-c default_transaction_read_only=on' psql -h localhost -d heuresys_advanced -XA -F '|' -f m03_persone_per_unita_ghost.sql
\pset footer off
WITH RECURSIVE g AS (
  SELECT g.ghost_unit_code code, g.ghost_unit_source_unit_id src, g.ghost_unit_tenant_id t, g.ghost_unit_kind k
    FROM sys.sys_ghost_units g JOIN sys.sys_tenancies tt ON tt.tenant_id=g.ghost_unit_tenant_id
   WHERE g.ghost_unit_valid_to IS NULL AND tt.tenant_code='RTL_BANK'),
roots AS (
  SELECT code, src AS u FROM g WHERE src IS NOT NULL
  UNION ALL
  SELECT g.code, f.organization_unit_id FROM g JOIN sys.sys_organization_units f
    ON f.organization_unit_tenant_id=g.t AND f.organization_unit_is_active AND f.organization_unit_type='BRANCH' WHERE g.k='FILIALE'),
sub AS (
  SELECT code, u FROM roots
  UNION
  SELECT s.code, c.organization_unit_id FROM sub s JOIN sys.sys_organization_units c ON c.organization_unit_parent_id=s.u AND c.organization_unit_is_active),
pos AS (SELECT DISTINCT s.code, p.position_id FROM sub s JOIN sys.sys_positions p ON p.position_organization_unit_id=s.u AND p.position_is_active),
ppl AS (SELECT DISTINCT pos.code, a.user_position_assignment_user_id uid, pos.position_id
          FROM pos JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id=pos.position_id
           AND a.user_position_assignment_status='ACTIVE' AND a.user_position_assignment_start_date<=current_date
           AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date>=current_date)
          JOIN sys.sys_users u ON u.user_id=a.user_position_assignment_user_id
         WHERE u.user_type IS DISTINCT FROM 'SERVICE' AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
           AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ce WHERE ce.user_employment_user_id=u.user_id AND ce.user_employment_termination_date<=current_date)),
codes AS (SELECT DISTINCT code FROM g)
SELECT c.code,
 (SELECT count(DISTINCT uid) FROM ppl WHERE ppl.code=c.code) persone,
 (SELECT count(*) FROM pos WHERE pos.code=c.code) posizioni,
 (SELECT count(*) FROM pos WHERE pos.code=c.code AND NOT EXISTS (SELECT 1 FROM ppl WHERE ppl.position_id=pos.position_id)) vacanti,
 (SELECT count(DISTINCT a.user_position_assignment_user_id) FROM pos JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id=pos.position_id
    JOIN sys.sys_user_employment e ON e.user_employment_user_id=a.user_position_assignment_user_id
   WHERE pos.code=c.code AND e.user_employment_termination_date BETWEEN current_date-365 AND current_date) uscite12,
 (SELECT count(*) FILTER (WHERE fascia='HIGH')||'/'||count(*) FILTER (WHERE fascia='MEDIUM') FROM (SELECT DISTINCT ON (f.flight_risk_score_user_id) f.flight_risk_score_band fascia FROM sys.sys_flight_risk_scores f JOIN ppl ON ppl.uid=f.flight_risk_score_user_id AND ppl.code=c.code ORDER BY f.flight_risk_score_user_id, f.flight_risk_score_computed_at DESC) z) rischio_alto_medio,
 (SELECT count(*)||'/'||count(*) FILTER (WHERE v.best_readiness='READY_NOW')||'/'||count(*) FILTER (WHERE v.candidates=0) FROM sys.v_critical_role_coverage_live v JOIN pos ON pos.position_id=v.position_id AND pos.code=c.code) critiche_pronte_senza,
 (SELECT count(*) FILTER (WHERE NOT v.cieca AND v.requisiti_critici_mancanti>0)||'/'||count(*) FILTER (WHERE NOT v.cieca)||'/'||count(*) FILTER (WHERE v.cieca) FROM sys.v_positions_with_critical_skill_gap v JOIN pos ON pos.position_id=v.position_id AND pos.code=c.code) lacuna_su_misurabili_cieche,
 (SELECT count(*) FROM sys.sys_user_learning_assignments a JOIN (SELECT DISTINCT uid FROM ppl WHERE code=c.code) p ON p.uid=a.user_learning_assignment_user_id WHERE a.user_learning_assignment_is_mandatory AND a.user_learning_assignment_status NOT IN ('COMPLETED','CANCELLED') AND a.user_learning_assignment_deadline<current_date) obblig_scaduta,
 (SELECT count(*) FILTER (WHERE ce.user_certification_expires_date<current_date)||'/'||count(*) FILTER (WHERE ce.user_certification_expires_date BETWEEN current_date AND current_date+90) FROM sys.sys_user_certifications ce JOIN (SELECT DISTINCT uid FROM ppl WHERE code=c.code) p ON p.uid=ce.user_certification_user_id) cert_record_scaduti_in90,
 (SELECT count(*) FILTER (WHERE gl.goal_due_date<current_date)||'/'||count(*) FROM sys.sys_goals gl JOIN (SELECT DISTINCT uid FROM ppl WHERE code=c.code) p ON p.uid=gl.goal_subject_user_id WHERE gl.goal_status NOT IN ('COMPLETED','CANCELLED','ACHIEVED','CLOSED')) obiettivi_ritardo_aperti,
 (SELECT round(sum(o.overtime_hours)/NULLIF(count(DISTINCT p.uid),0),1) FROM (SELECT DISTINCT uid FROM ppl WHERE code=c.code) p LEFT JOIN sys.sys_overtime o ON o.overtime_subject_user_id=p.uid AND o.overtime_date>=current_date-90) straord_90g_pro_capite,
 (SELECT count(*)||'/'||count(*) FILTER (WHERE pj.project_ends_on<current_date AND pj.project_status NOT IN ('COMPLETED','CLOSED','CANCELLED'))||'/'||coalesce(round(avg(pj.project_progress_pct)),0)||' '||coalesce(string_agg(DISTINCT pj.project_status,','),'') FROM sys.sys_projects pj JOIN sub x ON x.u=pj.project_organization_unit_id AND x.code=c.code) progetti_tot_ritardo_avanz,
 (SELECT count(*) FROM sys.sys_tenant_processes tp JOIN pos ON pos.position_id=tp.tenant_process_owner_position_id AND pos.code=c.code WHERE tp.tenant_process_is_active) processi
FROM codes c ORDER BY 1;
