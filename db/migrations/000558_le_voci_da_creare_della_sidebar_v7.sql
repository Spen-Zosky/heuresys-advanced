-- ============================================================================
-- 000558 — Le nove voci «da creare» della sidebar versione 7, ora costruite.
--
-- La v7 (approvata da Enzo il 2026-12-02) elencava voci senza pagina: il ramo Progetti clonato
-- da Processi (Organizzazione › Workflows › Progetti) e cinque voci fuori barra. Il 2026-12-06 le
-- pagine esistono, tutte su API già presenti, quindi entrano nel registro delle interfacce:
--
--   /tenant-projects               Progetti del tenant          project:list               ACTIVITY
--   /dashboard/projects            Andamento dei progetti       project:list               ACTIVITY
--   /project-catalog               Catalogo dei progetti        project:list               ACTIVITY
--   /project-approvals             Approvazioni dei progetti    approval:read              ACTIVITY
--   /organization/operating-models Modelli operativi            operating_model:read       (nessuna: catalogo)
--   /performance/cycles            Cicli di valutazione         performance-review:read    EVALUATION
--   /performance/calibration       Calibrazione                 performance-review:read    EVALUATION
--   /career-paths                  Percorsi di carriera         career_succession:read     EVALUATION
--   /succession/pools              Tavole di rimpiazzo          career_succession:read     EVALUATION
--
-- Stesse risorse delle pagine madri (/projects, /approvals, /performance, /career-succession), quindi
-- la stessa platea: nessun permesso nuovo, nessuna concessione. Le classi seguono data-classes.ts.
-- IDEMPOTENTE: INSERT ... WHERE NOT EXISTS / ON CONFLICT. NESSUNA CANCELLAZIONE.
-- Rollback: emendare questo file togliendo le nove righe per codice, con traduzioni e classi.
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_558 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_route NOT IN ('/tenant-projects', '/dashboard/projects', '/project-catalog', '/project-approvals',
                                  '/organization/operating-models', '/performance/cycles', '/performance/calibration',
                                  '/career-paths', '/succession/pools');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, v.prospettiva,
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('tenant-projects',          'Progetti del tenant',       '/tenant-projects',               'FolderOpenDot',     'processes',    'GOVERNANCE', 'project',            'list', 322),
    ('dashboard-projects',       'Andamento dei progetti',    '/dashboard/projects',            'ChartGantt',        'processes',    'GOVERNANCE', 'project',            'list', 323),
    ('project-catalog',          'Catalogo dei progetti',     '/project-catalog',               'LibraryBig',        'processes',    'GOVERNANCE', 'project',            'list', 324),
    ('project-approvals',        'Approvazioni dei progetti', '/project-approvals',             'BadgeCheck',        'processes',    'GOVERNANCE', 'approval',           'read', 325),
    ('operating-models',         'Modelli operativi',         '/organization/operating-models', 'Cog',               'organization', 'GOVERNANCE', 'operating_model',    'read', 275),
    ('performance-cycles',       'Cicli di valutazione',      '/performance/cycles',            'RefreshCcwDot',     'talent',       'WORKFORCE',  'performance-review', 'read', 505),
    ('performance-calibration',  'Calibrazione',              '/performance/calibration',       'SlidersHorizontal', 'talent',       'WORKFORCE',  'performance-review', 'read', 506),
    ('career-paths',             'Percorsi di carriera',      '/career-paths',                  'Footprints',        'talent',       'WORKFORCE',  'career_succession',  'read', 552),
    ('succession-pools',         'Tavole di rimpiazzo',       '/succession/pools',              'Armchair',          'talent',       'WORKFORCE',  'career_succession',  'read', 553)
  ) AS v(codice, etichetta, rotta, icona, gruppo, prospettiva, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = v.codice OR i.ui_interface_route = v.rotta)
ON CONFLICT (ui_interface_code) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('/tenant-projects',               'Tenant projects'),
    ('/dashboard/projects',            'Project progress'),
    ('/project-catalog',               'Project catalog'),
    ('/project-approvals',             'Project approvals'),
    ('/organization/operating-models', 'Operating models'),
    ('/performance/cycles',            'Review cycles'),
    ('/performance/calibration',       'Calibration'),
    ('/career-paths',                  'Career paths'),
    ('/succession/pools',              'Succession pools')
  ) AS v(rotta, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_route = v.rotta
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, v.classe
  FROM (VALUES
    ('/tenant-projects',         'ACTIVITY'),
    ('/dashboard/projects',      'ACTIVITY'),
    ('/project-catalog',         'ACTIVITY'),
    ('/project-approvals',       'ACTIVITY'),
    ('/performance/cycles',      'EVALUATION'),
    ('/performance/calibration', 'EVALUATION'),
    ('/career-paths',            'EVALUATION'),
    ('/succession/pools',        'EVALUATION')
  ) AS v(rotta, classe)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_route = v.rotta
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; v_dettaglio text;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('project:list', 'approval:read', 'operating_model:read',
                                  'performance-review:read', 'career_succession:read');
  IF n <> 5 THEN RAISE EXCEPTION '000558: attesi 5 permessi, trovati %', n; END IF;

  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_is_active AND ui_interface_route IN (
     '/tenant-projects', '/dashboard/projects', '/project-catalog', '/project-approvals',
     '/organization/operating-models', '/performance/cycles', '/performance/calibration',
     '/career-paths', '/succession/pools');
  IF n <> 9 THEN RAISE EXCEPTION '000558: attese 9 voci attive, trovate %', n; END IF;
  SELECT string_agg(ui_interface_route, ', ') INTO v_dettaglio FROM (
    SELECT ui_interface_route FROM sys.sys_ui_interfaces
     WHERE ui_interface_route IN (
       '/tenant-projects', '/dashboard/projects', '/project-catalog', '/project-approvals',
       '/organization/operating-models', '/performance/cycles', '/performance/calibration',
       '/career-paths', '/succession/pools')
     GROUP BY 1 HAVING count(*) > 1) d;
  IF v_dettaglio IS NOT NULL THEN RAISE EXCEPTION '000558: rotte con più di una voce: %', v_dettaglio; END IF;

  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_558 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group IS DISTINCT FROM p.gruppo OR i.ui_interface_order IS DISTINCT FROM p.ord
      OR i.ui_interface_is_active IS DISTINCT FROM p.attiva;
  IF v_cambiate <> 0 THEN RAISE EXCEPTION '000558: % voci di menu esistenti sono cambiate', v_cambiate; END IF;

  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_route IN (
       '/tenant-projects', '/dashboard/projects', '/project-catalog', '/project-approvals',
       '/organization/operating-models', '/performance/cycles', '/performance/calibration',
       '/career-paths', '/succession/pools');
  IF n <> 9 THEN RAISE EXCEPTION '000558: attese 9 traduzioni EN, trovate %', n; END IF;

  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE (i.ui_interface_route, dc.data_class) IN (
     ('/tenant-projects', 'ACTIVITY'), ('/dashboard/projects', 'ACTIVITY'), ('/project-catalog', 'ACTIVITY'),
     ('/project-approvals', 'ACTIVITY'), ('/performance/cycles', 'EVALUATION'),
     ('/performance/calibration', 'EVALUATION'), ('/career-paths', 'EVALUATION'), ('/succession/pools', 'EVALUATION'));
  IF n <> 8 THEN RAISE EXCEPTION '000558: attese 8 dichiarazioni di classe, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_route = '/organization/operating-models';
  IF n <> 0 THEN RAISE EXCEPTION '000558: i modelli operativi non devono dichiarare classi di persona, trovate %', n; END IF;

  -- Il totale ESATTO delle dichiarazioni di classe (protocollo di 000315/000317/000545/000554/000555: lo
  -- verifica l'ultima migrazione che ne aggiunge). 82 = 61 della 000556 (che la produzione verifica esatto a
  -- ogni rilascio fino a questa PR) + 13 della 000557 + 8 di qui. Chi ne aggiunge dopo sposta qui una soglia
  -- minima («< 82») e porta il controllo esatto nel proprio file.
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes;
  IF n <> 82 THEN RAISE EXCEPTION '000558: le dichiarazioni di classe totali sono % invece di 82', n; END IF;

  RAISE NOTICE '000558: 9 voci nuove, 8 dichiarazioni di classe, 0 altre voci cambiate';
END $$;

COMMIT;
