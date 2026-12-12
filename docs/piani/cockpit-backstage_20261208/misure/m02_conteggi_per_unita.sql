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
pos AS (SELECT s.code, p.position_id FROM sub s JOIN sys.sys_positions p ON p.position_organization_unit_id=s.u AND p.position_is_active)
SELECT s.code,
  count(DISTINCT s.u) unita,
  (SELECT count(*) FROM pos WHERE pos.code=s.code) posizioni,
  (SELECT count(DISTINCT a.user_position_assignment_user_id) FROM pos JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id=pos.position_id AND a.user_position_assignment_status='ACTIVE' AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date>=current_date) WHERE pos.code=s.code) persone,
  (SELECT count(*) FROM sys.sys_organization_unit_kpi_templates k JOIN sub x ON x.u=k.organization_unit_kpi_template_unit_id WHERE x.code=s.code) kpi_unita,
  (SELECT count(*) FROM sys.sys_kpi_targets k JOIN pos ON pos.position_id=k.kpi_target_position_id WHERE pos.code=s.code) kpi_target,
  (SELECT count(*) FROM sys.sys_kpi_measurements k JOIN pos ON pos.position_id=k.kpi_measurement_position_id WHERE pos.code=s.code) kpi_misure,
  (SELECT count(*) FROM sys.sys_tenant_processes tp JOIN pos ON pos.position_id=tp.tenant_process_owner_position_id WHERE pos.code=s.code AND tp.tenant_process_is_active) processi,
  (SELECT count(*) FROM sys.sys_projects pj JOIN sub x ON x.u=pj.project_organization_unit_id WHERE x.code=s.code) progetti,
  (SELECT count(*) FROM sys.sys_critical_positions cp JOIN pos ON pos.position_id=cp.critical_position_position_id WHERE pos.code=s.code) critiche
FROM sub s GROUP BY s.code ORDER BY 1;
