-- ============================================================================
-- 000539 — Il responsabile tecnologico non ha i cataloghi di contenuto: Catalogo dei KPI e
--          editor delle Tassonomie escono dal TENANT_ADMIN e entrano nel menu.
--
-- DECISIONE DI ENZO (2026-11-29): il TENANT_ADMIN è il responsabile della gestione tecnologica
-- (Divisione IT: integrazione, help desk, connettori, estrattori, onboarding tecnologico) e non ha
-- un ruolo sui contenuti. Catalogo dei KPI e Tassonomie sono contenuti.
--
-- CHE COSA CAMBIA
--   - Al TENANT_ADMIN si tolgono `process_kpi_template:{read,update,delete}` (Catalogo dei KPI) e
--     `operating_model:{update,delete}` (editor delle Tassonomie).
--   - `operating_model:read` RESTA: la tipizzazione dell'impresa (`enterprise-typing`) e il
--     fascicolo del tenant (`tenant-blueprints/[id]`) caricano da `/v1/operating-models` l'elenco
--     dei modelli, ed è onboarding tecnologico. Dipendenza verificata nel codice il 2026-11-29.
--   - Il file che crea la concessione (000210, allowlist) è emendato (ADR-0035: la catena si
--     riapplica a ogni deploy): qui la revoca è esplicita e idempotente, a prova di ordine.
--   - Due voci di menu: Catalogo dei KPI (si apre con `process_kpi_template:read`, che il TENANT_ADMIN
--     non ha più) e Tassonomie. Tassonomie si apre con `tenant:create`, la porta del solo
--     PLATFORM_ADMIN (precedente: 000178), perché il servizio accetta le scritture sulle tassonomie
--     soltanto da lui: una voce che porta a comandi che rispondono 403 è un difetto. Così la voce non
--     compare a HRMS_MANAGER né a BLUEPRINT_MANAGER, che hanno `operating_model:update` ma non possono
--     scrivere. I comandi di scrittura della pagina si mostrano solo al PLATFORM_ADMIN (frontend).
--     TENANT_ADMIN conserva `enterprise_typing:*`: serve alla tipizzazione del proprio tenant.
--   Nessun permesso nuovo. Per ruolo, mai per persona.
--
-- ROLLBACK: rimettere le cinque righe nell'allowlist della 000210 e togliere le due voci per codice
-- (e le loro traduzioni).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _grant_altri_539 ON COMMIT DROP AS
SELECT r.auth_role_code AS ruolo, p.auth_permission_code AS permesso
  FROM sys.sys_auth_role_permissions rp
  JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
  JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
 WHERE r.auth_role_code <> 'TENANT_ADMIN';

CREATE TEMP TABLE _menu_prima_539 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('process-kpi-catalog', 'taxonomies');

DELETE FROM sys.sys_auth_role_permissions rp
 USING sys.sys_auth_roles r, sys.sys_auth_permissions p
 WHERE r.auth_role_id = rp.auth_role_id
   AND p.auth_permission_id = rp.auth_permission_id
   AND r.auth_role_code = 'TENANT_ADMIN'
   AND p.auth_permission_code IN ('process_kpi_template:read', 'process_kpi_template:update',
                                  'process_kpi_template:delete', 'operating_model:update',
                                  'operating_model:delete');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, 'configuration', 'GOVERNANCE',
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('process-kpi-catalog', 'Catalogo dei KPI', '/admin/catalogo-kpi', 'ListChecks', 'process_kpi_template', 'read',   974),
    ('taxonomies',          'Tassonomie',       '/admin/tassonomie',   'Tags',       'tenant',               'create', 975)
  ) AS v(codice, etichetta, rotta, icona, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = v.codice OR i.ui_interface_route = v.rotta)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Chi ha già applicato una versione precedente ha la voce `taxonomies` con la coppia vecchia: la si
-- corregge (idempotente, tocca solo la coppia di permesso di questa voce).
UPDATE sys.sys_ui_interfaces
   SET ui_interface_required_resource = 'tenant', ui_interface_required_action = 'create'
 WHERE ui_interface_code = 'taxonomies'
   AND (ui_interface_required_resource, ui_interface_required_action) IS DISTINCT FROM ('tenant', 'create');

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES ('process-kpi-catalog', 'KPI catalog'), ('taxonomies', 'Taxonomies')) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now();

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code = 'TENANT_ADMIN'
     AND p.auth_permission_code IN ('process_kpi_template:read', 'process_kpi_template:update',
                                    'process_kpi_template:delete', 'operating_model:update',
                                    'operating_model:delete');
  IF n <> 0 THEN
    RAISE EXCEPTION '000539: TENANT_ADMIN ha ancora % dei cinque permessi tolti', n;
  END IF;

  SELECT count(*) INTO n
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE r.auth_role_code = 'TENANT_ADMIN' AND p.auth_permission_code = 'operating_model:read'
     AND rp.revoked_at IS NULL;
  IF n <> 1 THEN
    RAISE EXCEPTION '000539: operating_model:read deve restare al TENANT_ADMIN (onboarding), trovato %', n;
  END IF;

  SELECT count(*) INTO n FROM (
    SELECT ruolo, permesso FROM _grant_altri_539
    EXCEPT
    SELECT r.auth_role_code, p.auth_permission_code
      FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
     WHERE r.auth_role_code <> 'TENANT_ADMIN') d;
  IF n <> 0 THEN
    RAISE EXCEPTION '000539: % concessioni di altri ruoli sono sparite', n;
  END IF;

  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE (ui_interface_code IN ('process-kpi-catalog', 'taxonomies')
          OR ui_interface_route IN ('/admin/catalogo-kpi', '/admin/tassonomie'))
     AND ui_interface_is_active;
  IF n < 2 THEN
    RAISE EXCEPTION '000539: attese almeno 2 voci attive, trovate %', n;
  END IF;

  SELECT count(*) INTO n
    FROM _menu_prima_539 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF n <> 0 THEN
    RAISE EXCEPTION '000539: % voci di menu esistenti sono cambiate', n;
  END IF;

  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code = 'taxonomies'
     AND ui_interface_required_resource = 'tenant' AND ui_interface_required_action = 'create';
  IF n <> 1 THEN
    RAISE EXCEPTION '000539: la voce Tassonomie deve aprirsi con tenant:create, trovate % voci corrette', n;
  END IF;

  RAISE NOTICE '000539: TENANT_ADMIN senza cataloghi di contenuto, operating_model:read mantenuto, 2 voci di menu';
END $$;

COMMIT;
