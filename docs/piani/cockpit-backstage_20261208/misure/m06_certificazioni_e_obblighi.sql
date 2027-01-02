-- Certificazioni: stato vero (ultima per persona e nome) contro record storici; obblighi del modello; formazione scaduta (sola lettura).
\pset footer off
SELECT c.user_certification_name, count(*) tot_record, count(*) FILTER (WHERE c.user_certification_expires_date<current_date) record_scaduti, count(DISTINCT c.user_certification_user_id) persone
  FROM sys.sys_user_certifications c JOIN sys.sys_tenancies t ON t.tenant_id=c.user_certification_tenant_id AND t.tenant_code='RTL_BANK' GROUP BY 1 ORDER BY 3 DESC;
WITH RECURSIVE g AS (SELECT g.ghost_unit_code code, g.ghost_unit_source_unit_id src, g.ghost_unit_kind k, g.ghost_unit_tenant_id t FROM sys.sys_ghost_units g JOIN sys.sys_tenancies tt ON tt.tenant_id=g.ghost_unit_tenant_id AND tt.tenant_code='RTL_BANK' WHERE g.ghost_unit_valid_to IS NULL),
roots AS (SELECT code, src u FROM g WHERE src IS NOT NULL UNION ALL SELECT g.code, f.organization_unit_id FROM g JOIN sys.sys_organization_units f ON f.organization_unit_tenant_id=g.t AND f.organization_unit_is_active AND f.organization_unit_type='BRANCH' WHERE g.k='FILIALE'),
sub AS (SELECT code, u FROM roots UNION SELECT s.code, c.organization_unit_id FROM sub s JOIN sys.sys_organization_units c ON c.organization_unit_parent_id=s.u AND c.organization_unit_is_active),
ppl AS (SELECT DISTINCT s.code, a.user_position_assignment_user_id uid FROM sub s JOIN sys.sys_positions p ON p.position_organization_unit_id=s.u AND p.position_is_active
   JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id=p.position_id AND a.user_position_assignment_status='ACTIVE' AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date>=current_date)
   JOIN sys.sys_users u ON u.user_id=a.user_position_assignment_user_id WHERE u.user_type IS DISTINCT FROM 'SERVICE' AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ce WHERE ce.user_employment_user_id=u.user_id AND ce.user_employment_termination_date<=current_date)),
ult AS (SELECT DISTINCT ON (c.user_certification_user_id, c.user_certification_name) c.user_certification_user_id uid, c.user_certification_name n, c.user_certification_expires_date e
   FROM sys.sys_user_certifications c ORDER BY c.user_certification_user_id, c.user_certification_name, c.user_certification_expires_date DESC NULLS FIRST)
SELECT ppl.code, ult.n, count(*) titolari, count(*) FILTER (WHERE ult.e<current_date) scaduta, count(*) FILTER (WHERE ult.e BETWEEN current_date AND current_date+90) in90
  FROM ppl JOIN ult ON ult.uid=ppl.uid WHERE ppl.code NOT IN ('RTL','DG') GROUP BY 1,2
 HAVING count(*) FILTER (WHERE ult.e<current_date)>0 OR count(*) FILTER (WHERE ult.e BETWEEN current_date AND current_date+90)>0 ORDER BY 1,4 DESC;
SELECT m.learning_module_title, count(*) FROM sys.sys_user_learning_assignments a JOIN sys.sys_learning_modules m ON m.learning_module_id=a.user_learning_assignment_module_id
 WHERE a.user_learning_assignment_is_mandatory AND a.user_learning_assignment_status NOT IN ('COMPLETED','CANCELLED') AND a.user_learning_assignment_deadline<current_date GROUP BY 1 ORDER BY 2 DESC;
SELECT o.blueprint_content_obligation_code, o.blueprint_content_obligation_norm, o.blueprint_content_obligation_periodicity FROM sys.sys_blueprint_content_obligations o ORDER BY 1;
SELECT gdpr_request_status, count(*) FROM sys.sys_gdpr_requests GROUP BY 1;
