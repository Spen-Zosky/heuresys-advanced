-- ============================================================================
-- 000559 — I Contesti della barra laterale: nasce la Sede Centrale, «Contesto Generale» e niente
-- «Contesto HRMS» (richiesta di Enzo del 2026-12-07).
--
-- Enzo, 7/12/2026: «Nel gruppo Contesti, la voce Contesto organizzativo deve essere rinominata in
-- Contesto Generale, poi prima di CEO staff va creata la voce Sede Centrale e va creata anche la
-- relativa pagina. Il Contesto HRMS deve essere eliminato e il suo contenuto deve entrare in ognuno dei
-- contesti come sezione di sintesi dedicata (Risorse Umane)». Sede Centrale = «tutto tranne le filiali»
-- (scelta di Enzo dello stesso giorno).
--
--   · NUOVA   Sede Centrale       /dashboard/headquarters  dashboard_org:view  pagina nuova sull'organigramma vivo,
--             con la sezione Risorse Umane (GET /v1/contesti/risorse-umane, contesto «sede»). Stesso permesso
--             di Divisioni, Direzioni e Staff del vertice (000557): stessa platea, nessuna concessione.
--   · NOME    /org-director       «Contesto Generale» (EN «General context»): la pagina porta ora la sezione
--             Risorse Umane dell'intero tenant.
--   · SPENTA  /dashboard/hr       esce dalla barra: è il Contesto HRMS, il cui contenuto è ora la sezione
--             Risorse Umane di ogni contesto. La famiglia «hr» del catalogo e la sua pagina restano (si
--             raggiungono digitandone l'indirizzo, come ogni pagina assorbita: S1009), quindi NESSUNA
--             CANCELLAZIONE e nessun permesso tolto.
--
-- L'ordine e il ramo nella barra li fissa il codice (apps/web/src/lib/menu-albero.ts, PERCORSO): la Sede
-- Centrale sta fra il Contesto Generale e lo Staff del vertice. `ui_interface_order` qui la tiene nel
-- gruppo dashboards, accanto alle altre tre pagine per tipo di unità.
--
-- CLASSE DI DATO (cancello domains-f7): dashboard_org PERSONAL, come Divisioni, Direzioni e Staff.
-- IDEMPOTENTE: INSERT ... WHERE NOT EXISTS / ON CONFLICT, UPDATE con IS DISTINCT FROM. NESSUNA CANCELLAZIONE.
-- Rollback: emendare questo file (togliere la voce nuova per codice con traduzione e classe, riportare
-- l'etichetta «Direzione organizzativa» e riaccendere dashboard-hr).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_559 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva, ui_interface_label AS etichetta
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_route NOT IN ('/dashboard/headquarters', '/org-director', '/dashboard/hr');

-- ── 1. La Sede Centrale ──────────────────────────────────────────────────────────
INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT 'dashboard-headquarters', 'Sede Centrale', '/dashboard/headquarters', 'University',
       'dashboards', 'OVERVIEW', 'dashboard_org', 'view', false, 151, true
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_code = 'dashboard-headquarters'
                       OR i.ui_interface_route = '/dashboard/headquarters')
ON CONFLICT (ui_interface_code) DO NOTHING;

-- ── 2. Il Contesto Generale ──────────────────────────────────────────────────────
UPDATE sys.sys_ui_interfaces
   SET ui_interface_label = 'Contesto Generale', updated_at = now()
 WHERE ui_interface_route = '/org-director'
   AND ui_interface_label IS DISTINCT FROM 'Contesto Generale';

-- ── 3. Il Contesto HRMS esce dalla barra ─────────────────────────────────────────
UPDATE sys.sys_ui_interfaces
   SET ui_interface_is_active = false, updated_at = now()
 WHERE ui_interface_route = '/dashboard/hr'
   AND ui_interface_is_active;

-- ── 4. Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione ──────
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('/dashboard/headquarters', 'Head office'),
    ('/org-director',           'General context')
  ) AS v(rotta, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_route = v.rotta
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- ── 5. La classe di dato della voce nuova ────────────────────────────────────────
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, 'PERSONAL'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_route = '/dashboard/headquarters'
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int;
BEGIN
  -- 1. Il permesso dichiarato esiste: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions WHERE auth_permission_code = 'dashboard_org:view';
  IF n <> 1 THEN RAISE EXCEPTION '000559: atteso il permesso dashboard_org:view, trovati %', n; END IF;

  -- 2. La Sede Centrale: una voce sola, attiva, nel gruppo dei cruscotti, con l'icona dichiarata.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route = '/dashboard/headquarters' AND ui_interface_is_active
     AND ui_interface_sidebar_group = 'dashboards' AND ui_interface_icon = 'University'
     AND ui_interface_required_resource = 'dashboard_org' AND ui_interface_required_action = 'view';
  IF n <> 1 THEN RAISE EXCEPTION '000559: attesa 1 voce attiva per la Sede Centrale, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces WHERE ui_interface_route = '/dashboard/headquarters';
  IF n <> 1 THEN RAISE EXCEPTION '000559: la rotta /dashboard/headquarters ha % voci', n; END IF;

  -- 3. Il Contesto Generale si chiama così ed è attivo; il Contesto HRMS è spento ma c'è ancora.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route = '/org-director' AND ui_interface_label = 'Contesto Generale' AND ui_interface_is_active;
  IF n <> 1 THEN RAISE EXCEPTION '000559: atteso 1 Contesto Generale attivo, trovati %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route = '/dashboard/hr' AND NOT ui_interface_is_active;
  IF n <> 1 THEN RAISE EXCEPTION '000559: atteso il Contesto HRMS spento (non cancellato), trovati %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_dashboards WHERE dashboard_code = 'hr';
  IF n <> 1 THEN RAISE EXCEPTION '000559: la famiglia hr del catalogo deve restare, trovate %', n; END IF;

  -- 4. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessun'altra voce si è mossa, accesa, spenta o rinominata.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_559 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group IS DISTINCT FROM p.gruppo OR i.ui_interface_order IS DISTINCT FROM p.ord
      OR i.ui_interface_is_active IS DISTINCT FROM p.attiva OR i.ui_interface_label IS DISTINCT FROM p.etichetta;
  IF v_cambiate <> 0 THEN RAISE EXCEPTION '000559: % voci di menu esistenti sono cambiate', v_cambiate; END IF;

  -- 5. Le traduzioni EN delle due voci.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND (i.ui_interface_route, t.text) IN (('/dashboard/headquarters', 'Head office'), ('/org-director', 'General context'));
  IF n <> 2 THEN RAISE EXCEPTION '000559: attese 2 traduzioni EN, trovate %', n; END IF;

  -- 6. La dichiarazione di classe della voce nuova, e il totale ESATTO: 82 = 81 della 000558 + 1 di qui
  --    (protocollo di 000315/000317/000545/000554/000555: lo verifica l'ultima migrazione che ne aggiunge;
  --    chi ne aggiunge dopo porta qui la soglia minima «< 82» e il controllo esatto nel proprio file).
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_route = '/dashboard/headquarters' AND dc.data_class = 'PERSONAL';
  IF n <> 1 THEN RAISE EXCEPTION '000559: attesa 1 dichiarazione di classe per la Sede Centrale, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes;
  IF n <> 82 THEN RAISE EXCEPTION '000559: le dichiarazioni di classe totali sono % invece di 82', n; END IF;

  RAISE NOTICE '000559: Sede Centrale aggiunta, Contesto Generale rinominato, Contesto HRMS spento, 0 altre voci cambiate';
END $$;

COMMIT;
