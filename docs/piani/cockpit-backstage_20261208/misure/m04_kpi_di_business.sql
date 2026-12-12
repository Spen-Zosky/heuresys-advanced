-- Gli obiettivi KPI di business di RTL per unità e lo stato delle misure (sola lettura).
\pset footer off
SELECT ou.organization_unit_code, d.kpi_definition_code, d.kpi_definition_name, t.kpi_target_target_value, d.kpi_definition_unit, t.kpi_target_period_start, t.kpi_target_period_end
  FROM sys.sys_kpi_targets t JOIN sys.sys_kpi_definitions d ON d.kpi_definition_id=t.kpi_target_kpi_id
  JOIN sys.sys_positions p ON p.position_id=t.kpi_target_position_id JOIN sys.sys_organization_units ou ON ou.organization_unit_id=p.position_organization_unit_id
  JOIN sys.sys_tenancies tt ON tt.tenant_id=t.kpi_target_tenant_id WHERE tt.tenant_code='RTL_BANK' ORDER BY 1,2;
-- le misure esistenti: per persona, non per posizione, 2024-2025, nove codici generici
SELECT tt.tenant_code, count(*), count(m.kpi_measurement_position_id) con_pos, count(m.kpi_measurement_user_id) con_user, min(kpi_measurement_period_start), max(kpi_measurement_period_end), string_agg(DISTINCT d.kpi_definition_code, ',')
  FROM sys.sys_kpi_measurements m JOIN sys.sys_tenancies tt ON tt.tenant_id=m.kpi_measurement_tenant_id JOIN sys.sys_kpi_definitions d ON d.kpi_definition_id=m.kpi_measurement_kpi_id GROUP BY 1;
-- il catalogo dei KPI del modello di banca (blueprint): unità del modello, nome, unità di misura
SELECT coalesce(bu.blueprint_content_unit_name,'(senza unità)') unita, k.blueprint_content_kpi_name kpi, k.blueprint_content_kpi_unit u
  FROM sys.sys_blueprint_content_kpis k
  LEFT JOIN sys.sys_blueprint_content_positions bp ON bp.blueprint_content_position_code=k.blueprint_content_kpi_owner_position_code AND bp.blueprint_content_position_version_id=k.blueprint_content_kpi_version_id
  LEFT JOIN sys.sys_blueprint_content_units bu ON bu.blueprint_content_unit_code=bp.blueprint_content_position_unit_code AND bu.blueprint_content_unit_version_id=k.blueprint_content_kpi_version_id
 ORDER BY 1,2;
