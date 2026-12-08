-- Albero delle unità di RTL, confronto fra le 10 filiali, stati di presenze, obiettivi e progetti (sola lettura).
\pset footer off
SELECT o.organization_unit_code, o.organization_unit_name, p.organization_unit_code parent, o.organization_unit_type, o.organization_unit_planned_headcount, o.organization_unit_control_function
  FROM sys.sys_organization_units o LEFT JOIN sys.sys_organization_units p ON p.organization_unit_id=o.organization_unit_parent_id
  JOIN sys.sys_tenancies t ON t.tenant_id=o.organization_unit_tenant_id AND t.tenant_code='RTL_BANK' WHERE o.organization_unit_is_active ORDER BY 3 NULLS FIRST,1;
WITH f AS (SELECT o.organization_unit_id u, o.organization_unit_code c, o.organization_unit_name n FROM sys.sys_organization_units o JOIN sys.sys_tenancies t ON t.tenant_id=o.organization_unit_tenant_id AND t.tenant_code='RTL_BANK' WHERE o.organization_unit_is_active AND o.organization_unit_type='BRANCH'),
pos AS (SELECT f.c, p.position_id FROM f JOIN sys.sys_positions p ON p.position_organization_unit_id=f.u AND p.position_is_active),
ppl AS (SELECT DISTINCT pos.c, a.user_position_assignment_user_id uid, pos.position_id FROM pos JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id=pos.position_id AND a.user_position_assignment_status='ACTIVE' AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date>=current_date)
   JOIN sys.sys_users u ON u.user_id=a.user_position_assignment_user_id WHERE u.user_type IS DISTINCT FROM 'SERVICE' AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ce WHERE ce.user_employment_user_id=u.user_id AND ce.user_employment_termination_date<=current_date))
SELECT f.c, f.n,
 (SELECT count(DISTINCT uid) FROM ppl WHERE ppl.c=f.c) persone,
 (SELECT count(*) FROM pos WHERE pos.c=f.c) posizioni,
 (SELECT round(sum(o.overtime_hours)/NULLIF(count(DISTINCT x.uid),0),1) FROM (SELECT DISTINCT uid FROM ppl WHERE c=f.c) x LEFT JOIN sys.sys_overtime o ON o.overtime_subject_user_id=x.uid AND o.overtime_date>=current_date-90) straord90,
 (SELECT count(*) FROM sys.sys_user_learning_assignments a JOIN (SELECT DISTINCT uid FROM ppl WHERE c=f.c) x ON x.uid=a.user_learning_assignment_user_id WHERE a.user_learning_assignment_is_mandatory AND a.user_learning_assignment_status NOT IN ('COMPLETED','CANCELLED') AND a.user_learning_assignment_deadline<current_date) obblig_scad,
 (SELECT count(*) FROM sys.sys_user_certifications ce JOIN (SELECT DISTINCT uid FROM ppl WHERE c=f.c) x ON x.uid=ce.user_certification_user_id WHERE ce.user_certification_expires_date<current_date) cert_record_scaduti,
 (SELECT count(*) FILTER (WHERE gl.goal_due_date<current_date)||'/'||count(*) FROM sys.sys_goals gl JOIN (SELECT DISTINCT uid FROM ppl WHERE c=f.c) x ON x.uid=gl.goal_subject_user_id WHERE gl.goal_status NOT IN ('COMPLETED','CANCELLED','ACHIEVED','CLOSED')) obiettivi,
 (SELECT count(*) FILTER (WHERE at.attendance_status='SICK')||'/'||count(*) FROM sys.sys_attendance at JOIN (SELECT DISTINCT uid FROM ppl WHERE c=f.c) x ON x.uid=at.attendance_subject_user_id WHERE at.attendance_date>=current_date-30) malattia30,
 (SELECT count(*) FROM sys.sys_kpi_targets k JOIN pos ON pos.position_id=k.kpi_target_position_id WHERE pos.c=f.c) kpi
FROM f ORDER BY 1;
SELECT attendance_status, count(*) FROM sys.sys_attendance WHERE attendance_date>=current_date-30 GROUP BY 1;
SELECT goal_status, count(*) FROM sys.sys_goals GROUP BY 1;
SELECT project_status, count(*), count(project_progress_pct), min(project_ends_on), max(project_ends_on) FROM sys.sys_projects GROUP BY 1;
