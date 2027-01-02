\pset footer off
SELECT t.tenant_code, g.ghost_unit_level lv, g.ghost_unit_kind kind, g.ghost_unit_code code, g.ghost_unit_name nome, g.ghost_unit_source_type tipo,
 (SELECT count(*) FROM sys.sys_cockpit_deployments d WHERE d.cockpit_deployment_ghost_code = g.ghost_unit_code AND d.cockpit_deployment_tenant_id=g.ghost_unit_tenant_id) cockpits
FROM sys.sys_ghost_units g JOIN sys.sys_tenancies t ON t.tenant_id=g.ghost_unit_tenant_id
WHERE g.ghost_unit_valid_to IS NULL ORDER BY 1,2,4;
SELECT cockpit_model_code, (SELECT count(*) FROM sys.sys_cockpit_indicators i WHERE i.cockpit_indicator_model_id=m.cockpit_model_id) n FROM sys.sys_cockpit_models m;
SELECT cockpit_deployment_ghost_code, cockpit_deployment_status, cockpit_deployment_changed_at FROM sys.sys_cockpit_deployments;
