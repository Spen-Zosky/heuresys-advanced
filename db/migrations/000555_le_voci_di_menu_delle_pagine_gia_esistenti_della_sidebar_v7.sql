-- ============================================================================
-- 000555 — Le voci di menu di otto pagine che esistono ma il registro non conosceva (sidebar versione 7).
--
-- La barra laterale versione 7, approvata da Enzo il 2026-12-02, nomina otto pagine che hanno già la
-- loro pagina e le loro rotte ma nessuna riga in sys.sys_ui_interfaces: la barra le mostrerebbe solo
-- per la tabella PERCORSO del frontend, e la guardia di pagina non saprebbe chi può aprirle.
-- Questo file le registra, ognuna con il permesso che la sua rotta esige già (nessun permesso nuovo,
-- nessuna concessione cambia):
--   · Privacy                    /admin/gdpr              gdpr:read              (modules/gdpr/routes.ts)
--   · Richieste di assunzione    /recruiting/requisitions requisition:read       (job-requisitions)
--   · Annunci                    /recruiting/postings     requisition:read       (job-postings/routes.ts)
--   · Candidati                  /recruiting/candidates   candidate:read         (candidates)
--   · Grafo delle competenze     /analytics/skills-graph  analytics:view
--   · Dati di riferimento        /admin/dati-di-riferimento reference_sync:read  (reference-sync)
--   · Richieste degli agenti     /admin/agent-requests    agent_request:read:all (000501)
--   · Il mio faldone             /me/faldone              nessuno: come le altre /me/* (000090), la rotta
--                                                          è il punto di controllo e ognuno vede il proprio
--
-- CHI VEDE COSA (misurato in 000418, 000449, 000501; gating voluto, non un difetto): «Richieste degli agenti»
-- la vede solo PLATFORM_ADMIN (agent_request:read:all è un potere della sola piattaforma, regola di 000501);
-- «Dati di riferimento» la vede PLATFORM_ADMIN e DATA_STEWARD (reference_sync:read, 000449), non
-- TENANT_ADMIN né i ruoli HR. Come «Segnalazioni di illeciti» per il suo custode: la voce c'è per chi ha il mandato.
--
-- LE CLASSI DI DATO (cancello di domains-f7.integration.test.ts), decise in apps/api/src/lib/scope/data-classes.ts:
--   · `gdpr` → senza dati di persona: la mappa dei dati e il registro delle richieste (tipo, stato, date,
--     identificativo opaco) non portano contenuto di persona; i dati escono solo dall'esportazione (POST).
--   · `analytics` è multiclasse: il grafo delle competenze dichiara SKILL.
--   · `candidate`, `reference_sync`, `agent_request` → pure senza dati di persona dell'organico, con la ragione
--     scritta nel file di classificazione (candidati esterni come `leads`; tassonomie di riferimento;
--     lavoro e spesa dell'agente, il richiedente è un attore). Non dichiarano classi.
--   · `requisition` era già classificata (senza dati di persona).
--
-- IL CONTEGGIO TOTALE DELLE DICHIARAZIONI si sposta qui da 000554, che lo teneva a 59: 59 + 1 = 60.
-- Il file 000554 è stato emendato per togliere il proprio controllo del totale (ADR-0035: si emenda il file,
-- niente cancellazioni di dati), perché la catena si riapplica a ogni rilascio e un 59 fisso cadrebbe
-- appena questo file aggiunge la sua dichiarazione.
--
-- I GRUPPI DEL REGISTRO sono quelli esistenti; i rami li decide il frontend (menu-albero.ts, PERCORSO).
-- Icone presenti in ICON_MAP del layout; l'ordine qui è quello del gruppo del registro.
--
-- IDEMPOTENTE: INSERT ... WHERE NOT EXISTS ... ON CONFLICT DO NOTHING. NESSUNA CANCELLAZIONE.
-- Rollback: togliere le otto righe per codice (con le traduzioni e le dichiarazioni) emendando questo file.
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_555 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('privacy', 'recruiting-requisitions', 'recruiting-postings',
                                 'recruiting-candidates', 'analytics-skills-graph', 'reference-data',
                                 'agent-requests', 'me-faldone');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, v.prospettiva,
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('privacy',                 'Privacy',                   '/admin/gdpr',               'ShieldCheck',   'compliance',    'GOVERNANCE',   'gdpr',           'read',     850),
    ('recruiting-requisitions', 'Richieste di assunzione',   '/recruiting/requisitions',  'ClipboardList', 'people',        'WORKFORCE',    'requisition',    'read',     443),
    ('recruiting-postings',     'Annunci',                   '/recruiting/postings',      'Megaphone',     'people',        'WORKFORCE',    'requisition',    'read',     444),
    ('recruiting-candidates',   'Candidati',                 '/recruiting/candidates',    'Users',         'people',        'WORKFORCE',    'candidate',      'read',     445),
    ('analytics-skills-graph',  'Grafo delle competenze',    '/analytics/skills-graph',   'Share2',        'analytics',     'INTELLIGENCE', 'analytics',      'view',     706),
    ('reference-data',          'Dati di riferimento',       '/admin/dati-di-riferimento','Database',      'configuration', 'GOVERNANCE',   'reference_sync', 'read',     980),
    ('agent-requests',          'Richieste degli agenti',    '/admin/agent-requests',     'Cpu',           'configuration', 'GOVERNANCE',   'agent_request',  'read:all', 974)
  ) AS v(codice, etichetta, rotta, icona, gruppo, prospettiva, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = v.codice OR i.ui_interface_route = v.rotta)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Il faldone dell'utente: sempre visibile, come le altre /me/* (000090): nessuna coppia di permesso.
INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT 'me-faldone', 'Il mio faldone', '/me/faldone', 'FolderOpen', 'me_profile', 'PERSONAL', NULL, NULL, false, 1115, true
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = 'me-faldone' OR i.ui_interface_route = '/me/faldone')
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione.
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('privacy',                 'Privacy'),
    ('recruiting-requisitions', 'Hiring requests'),
    ('recruiting-postings',     'Job postings'),
    ('recruiting-candidates',   'Candidates'),
    ('analytics-skills-graph',  'Skills graph'),
    ('reference-data',          'Reference data'),
    ('agent-requests',          'Agent requests'),
    ('me-faldone',              'My file')
  ) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- La classe di dato della voce che mostra competenze.
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, v.classe
  FROM (VALUES ('analytics-skills-graph', 'SKILL')) AS v(codice, classe)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; n_totale int;
BEGIN
  -- 1. I permessi dichiarati esistono: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('gdpr:read', 'requisition:read', 'candidate:read', 'analytics:view',
                                  'reference_sync:read', 'agent_request:read:all');
  IF n <> 6 THEN RAISE EXCEPTION '000555: attesi 6 permessi, trovati %', n; END IF;

  -- 2. Le otto rotte hanno ciascuna una voce attiva sola, senza requires_admin.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route IN ('/admin/gdpr', '/recruiting/requisitions', '/recruiting/postings',
                                '/recruiting/candidates', '/analytics/skills-graph',
                                '/admin/dati-di-riferimento', '/admin/agent-requests', '/me/faldone')
     AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 8 THEN RAISE EXCEPTION '000555: attese 8 voci attive per le otto rotte, trovate %', n; END IF;
  SELECT count(*) - count(DISTINCT ui_interface_route) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route IN ('/admin/gdpr', '/recruiting/requisitions', '/recruiting/postings',
                                '/recruiting/candidates', '/analytics/skills-graph',
                                '/admin/dati-di-riferimento', '/admin/agent-requests', '/me/faldone');
  IF n <> 0 THEN RAISE EXCEPTION '000555: una rotta ha più di una voce'; END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessuna voce preesistente si è mossa.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_555 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN RAISE EXCEPTION '000555: % voci di menu esistenti sono cambiate', v_cambiate; END IF;

  -- 4. La traduzione EN di ciascuna delle otto.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_route IN ('/admin/gdpr', '/recruiting/requisitions', '/recruiting/postings',
                                  '/recruiting/candidates', '/analytics/skills-graph',
                                  '/admin/dati-di-riferimento', '/admin/agent-requests', '/me/faldone');
  IF n <> 8 THEN RAISE EXCEPTION '000555: attese 8 traduzioni EN, trovate %', n; END IF;

  -- 5. Le dichiarazioni di classe: quella di questo file, e il totale (spostato qui da 000554: 59 + 1 = 60).
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code = 'analytics-skills-graph' AND dc.data_class = 'SKILL';
  IF n <> 1 THEN RAISE EXCEPTION '000555: attesa 1 dichiarazione di classe, trovate %', n; END IF;
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale <> 60 THEN
    RAISE EXCEPTION '000555: le dichiarazioni di classe totali sono % invece di 60 — chi ne aggiunge '
                    'sposta questo conteggio nel proprio file', n_totale;
  END IF;

  RAISE NOTICE '000555: 8 voci di menu (7 con permesso, il faldone sempre visibile), 1 dichiarazione di classe, 0 voci cambiate';
END $$;

COMMIT;
