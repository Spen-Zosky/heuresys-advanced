-- ============================================================================
-- 000538 — Le voci di menu del Backstage e della configurazione degli agenti.
--
-- La sidebar ad albero approvata da Enzo (2026-11-28) ha un gruppo «Agenti e assistenti» riservato
-- ai ruoli apicali, e raccoglie pagine che esistono già nel frontend ma non hanno una voce nel
-- registro: Backstage (organizzazione ghost), Capacità degli agenti, Riepilogo settimanale degli
-- agenti, Catalogo dei KPI, Tassonomie. Senza voce nessuno le trova.
--
-- LE DUE VOCI DEGLI AGENTI (capacità, riepilogo) si aprono con `agent_capability:activate`, che hanno
-- HRMS_MANAGER e PLATFORM_ADMIN e NON TENANT_ADMIN (decisione di Enzo, 2026-11-29: il responsabile
-- tecnologico della Divisione IT non ha un ruolo sui contenuti): `agent_capability:read`, che il
-- TENANT_ADMIN ha dalla 000481, le renderebbe visibili anche a lui. Le rotte restano com'erano.
--
-- I PERMESSI SONO QUELLI CHE LE ROTTE GIÀ ESIGONO (nessuno nuovo, nessuna concessione cambia):
-- `ghost_unit:read` (000526: PLATFORM_ADMIN e HRMS_MANAGER, per ruolo e mai per persona),
-- `agent_capability:read`, `process_kpi_template:read`, `operating_model:read`.
-- Le quattro resource non portano dati di persona: sono struttura e configurazione (dichiarate in
-- `apps/api/src/lib/scope/data-classes.ts`, RESOURCE_SENZA_DATI_DI_PERSONA).
--
-- IL GRUPPO DEL REGISTRO è uno dei tredici esistenti (`configuration`); il gruppo «Agenti e
-- assistenti» e i rami si decidono nel frontend (`apps/web/src/lib/menu-albero.ts`, PERCORSO).
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Rollback: togliere le cinque righe per codice (e le loro
-- traduzioni) emendando questo file (ADR-0035).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_538 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('ghost-backstage', 'agent-capabilities', 'agent-weekly-summary',
                                 'kpi-catalog', 'tassonomie');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, 'configuration', 'GOVERNANCE',
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('ghost-backstage',      'Backstage',                      '/organization/backstage',     'Clapperboard',    'ghost_unit',            'read', 971),
    ('agent-capabilities',   'Capacità degli agenti',          '/admin/agent-capabilities',   'Cpu',            'agent_capability',      'activate', 972),
    ('agent-weekly-summary', 'Riepilogo settimanale',          '/admin/agent-weekly-summary', 'CalendarRange',  'agent_capability',      'activate', 973),
    ('kpi-catalog',          'Catalogo dei KPI',               '/admin/catalogo-kpi',         'BookMarked',     'process_kpi_template',  'read', 974),
    ('tassonomie',           'Tassonomie',                     '/admin/tassonomie',           'Shapes',         'operating_model',       'read', 975)
  ) AS v(codice, etichetta, rotta, icona, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = v.codice OR i.ui_interface_route = v.rotta)
ON CONFLICT (ui_interface_code) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('ghost-backstage',      'Backstage'),
    ('agent-capabilities',   'Agent capabilities'),
    ('agent-weekly-summary', 'Weekly summary'),
    ('kpi-catalog',          'KPI catalog'),
    ('tassonomie',           'Taxonomies')
  ) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now();

DO $$
DECLARE n int; v_cambiate int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('ghost-backstage', 'agent-capabilities', 'agent-weekly-summary',
                               'kpi-catalog', 'tassonomie')
      OR ui_interface_route IN ('/organization/backstage', '/admin/agent-capabilities',
                                '/admin/agent-weekly-summary', '/admin/catalogo-kpi', '/admin/tassonomie');
  IF n < 5 THEN
    RAISE EXCEPTION '000538: attese almeno 5 voci, trovate %', n;
  END IF;

  SELECT count(*) INTO n FROM sys.sys_ui_interfaces i
   WHERE i.ui_interface_code = 'ghost-backstage' AND i.ui_interface_required_resource = 'ghost_unit'
     AND i.ui_interface_required_action = 'read' AND NOT i.ui_interface_requires_admin;
  IF n > 1 THEN
    RAISE EXCEPTION '000538: voce del Backstage duplicata';
  END IF;

  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_538 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN
    RAISE EXCEPTION '000538: % voci di menu esistenti sono cambiate', v_cambiate;
  END IF;

  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('agent-capabilities', 'agent-weekly-summary')
     AND ui_interface_required_action <> 'activate';
  IF n <> 0 THEN
    RAISE EXCEPTION '000538: % voci degli agenti non richiedono agent_capability:activate', n;
  END IF;

  RAISE NOTICE '000538: voci del Backstage e della configurazione degli agenti presenti, 0 voci cambiate';
END $$;

COMMIT;
