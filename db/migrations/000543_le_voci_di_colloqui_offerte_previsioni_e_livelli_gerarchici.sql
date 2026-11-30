-- ============================================================================
-- 000543 — Le voci di menu di Colloqui, Offerte, Previsioni e Livelli gerarchici.
--
-- Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1: le quattro pagine che la
-- barra laterale approvata da Enzo (2026-11-28) nomina e che fino a oggi non esistevano. Le pagine
-- nascono nella stessa PR; senza una voce nel registro la guardia di pagina non saprebbe chi può
-- aprirle (un indirizzo che il registro non conosce resta aperto a tutti, e le sue letture
-- finirebbero in 403) e la barra non le mostrerebbe.
--
-- I PERMESSI SONO QUELLI CHE LE ROTTE GIÀ ESIGONO (nessuno nuovo, nessuna concessione cambia):
--   · Colloqui  /recruiting/interviews  → interview:feedback (modules/interviews/routes.ts)
--   · Offerte   /recruiting/offers      → offer:manage       (modules/job-offers/routes.ts)
--   · Previsioni /analytics/predictions → predictions:read   (modules/predictions/routes.ts)
--   · Livelli gerarchici /organization/hierarchy-levels → organization_unit:UPDATE. La rotta
--     `/v1/hierarchy-levels/check` chiede `organization_unit:read`, ma la pagina mette accanto ai
--     nomi i livelli contrattuali di ciascuno: la voce la vede chi cambia la struttura (i ruoli
--     con `organization_unit:update`), non chiunque legga l'organigramma.
--
-- LE CLASSI DI DATO (cancello di domains-f7.integration.test.ts):
--   · `predictions` è EVALUATION (apps/api/src/lib/scope/data-classes.ts): la voce la dichiara.
--   · `organization_unit` è PERSONAL di livello rubrica aziendale (#193): la voce la dichiara aperta,
--     come le due voci dell'organigramma, perché mostra nomi e collocazione; il filtro in più è il
--     permesso della voce, non M1.
--   · `interview` e `offer` riguardano candidati esterni, non la forza lavoro del tenant: stanno in
--     RESOURCE_SENZA_DATI_DI_PERSONA con la ragione scritta (come `leads`), e non dichiarano classi.
--
-- IL CONTEGGIO TOTALE DELLE DICHIARAZIONI si sposta qui da 000394 (la regola che quel file lascia
-- scritta): 43 + 2 = 45. 000394 tiene la sola guardia della propria riga. Allo stesso modo si
-- sposta qui da 000317 il totale delle esenzioni (classi aperte al tenant): 2 + 1 = 3.
--
-- PERCHÉ L'ESENZIONE DI hierarchy-levels NON È UNA DECISIONE NUOVA: la decisione #193 di Enzo
-- (2026-08-16) riguarda la materia `organization_unit` (nomi e collocazione nelle unità), e
-- domains-f7.integration.test.ts la applica a OGNI voce attiva con quella resource: esige che
-- dichiari PERSONAL aperta con la ragione #193, e che le esenzioni stiano solo su quella resource.
-- Una voce su `organization_unit` senza esenzione farebbe rosso quel test.
--
-- I GRUPPI DEL REGISTRO sono quelli esistenti (people, analytics, organization); i rami li decide
-- il frontend (apps/web/src/lib/menu-albero.ts, RAMO_DI). Icone uguali a ICONA_VOCE di menu-albero.ts e presenti in ICON_MAP del layout; l'ordine
-- qui è quello del gruppo del registro, l'ordine nel ramo lo decide PERCORSO del frontend.
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Rollback: togliere le quattro righe per codice (con le loro
-- traduzioni e dichiarazioni) emendando questo file (ADR-0035).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_543 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('recruiting-interviews', 'recruiting-offers', 'predictions', 'hierarchy-levels');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, v.prospettiva,
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('recruiting-interviews', 'Colloqui',           '/recruiting/interviews',         'MessagesSquare', 'people',       'WORKFORCE',    'interview',         'feedback', 441),
    ('recruiting-offers',     'Offerte',            '/recruiting/offers',             'FileSignature', 'people',       'WORKFORCE',    'offer',             'manage',   442),
    ('predictions',           'Previsioni',         '/analytics/predictions',         'TrendingUpDown', 'analytics',    'INTELLIGENCE', 'predictions',       'read',     705),
    ('hierarchy-levels',      'Livelli gerarchici', '/organization/hierarchy-levels', 'ChartGantt',    'organization', 'GOVERNANCE',   'organization_unit', 'update',   205)
  ) AS v(codice, etichetta, rotta, icona, gruppo, prospettiva, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_route = v.rotta AND i.ui_interface_code <> v.codice)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione.
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('recruiting-interviews', 'Interviews'),
    ('recruiting-offers',     'Offers'),
    ('predictions',           'Forecasts'),
    ('hierarchy-levels',      'Hierarchy levels')
  ) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- Le classi di dato delle due voci che mostrano persone dell'organico.
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, 'EVALUATION'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_code = 'predictions'
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

INSERT INTO sys.sys_ui_interface_data_classes
  (ui_interface_id, data_class, data_class_open_to_tenant, data_class_open_reason)
SELECT i.ui_interface_id, 'PERSONAL', true,
       'Come l''organigramma (#193, Enzo 2026-08-16): la pagina mostra nomi e collocazione nelle '
       'unità, di livello rubrica aziendale, e M1 non la filtra. Il filtro in più è il permesso '
       'della voce (organization_unit:update): la vede chi cambia la struttura, perché accanto ai '
       'nomi mette i livelli contrattuali.'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_code = 'hierarchy-levels'
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO UPDATE
  SET data_class_open_to_tenant = EXCLUDED.data_class_open_to_tenant,
      data_class_open_reason    = EXCLUDED.data_class_open_reason
  WHERE (sys_ui_interface_data_classes.data_class_open_to_tenant, sys_ui_interface_data_classes.data_class_open_reason)
        IS DISTINCT FROM (EXCLUDED.data_class_open_to_tenant, EXCLUDED.data_class_open_reason);

DO $$
DECLARE n int; v_cambiate int; n_totale int; n_aperte int; n_fuori int;
BEGIN
  -- 1. I permessi dichiarati esistono: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('interview:feedback', 'offer:manage', 'predictions:read', 'organization_unit:update');
  IF n <> 4 THEN
    RAISE EXCEPTION '000543: attesi 4 permessi, trovati %', n;
  END IF;

  -- 2. Le quattro voci ci sono, attive, ognuna con la sua rotta: una rotta, una voce.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route IN ('/recruiting/interviews', '/recruiting/offers',
                                '/analytics/predictions', '/organization/hierarchy-levels');
  IF n <> 4 THEN
    RAISE EXCEPTION '000543: attese 4 voci per le quattro rotte, trovate %', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('recruiting-interviews', 'recruiting-offers', 'predictions', 'hierarchy-levels')
     AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 4 THEN
    RAISE EXCEPTION '000543: attese 4 voci attive senza requires_admin, trovate %', n;
  END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessuna voce preesistente si è mossa.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_543 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN
    RAISE EXCEPTION '000543: % voci di menu esistenti sono cambiate', v_cambiate;
  END IF;

  -- 4. La traduzione EN di ciascuna.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_code IN ('recruiting-interviews', 'recruiting-offers', 'predictions', 'hierarchy-levels');
  IF n <> 4 THEN
    RAISE EXCEPTION '000543: attese 4 traduzioni EN, trovate %', n;
  END IF;

  -- 5. Le dichiarazioni di classe: le due di questo file, e il totale (spostato qui da 000394).
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE (i.ui_interface_code = 'predictions' AND dc.data_class = 'EVALUATION')
      OR (i.ui_interface_code = 'hierarchy-levels' AND dc.data_class = 'PERSONAL' AND dc.data_class_open_to_tenant);
  IF n <> 2 THEN
    RAISE EXCEPTION '000543: attese 2 dichiarazioni di classe, trovate %', n;
  END IF;
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale <> 45 THEN
    RAISE EXCEPTION '000543: le dichiarazioni di classe totali sono % invece di 45 — chi ne aggiunge '
                    'sposta questo conteggio nel proprio file', n_totale;
  END IF;

  -- 6. Le esenzioni (classi aperte al tenant): il totale si sposta qui da 000317, 2 + 1 = 3, e
  --    stanno tutte sulla materia della decisione #193 (`organization_unit`), come esige
  --    domains-f7.integration.test.ts. Chi ne aggiunge un'altra sposta questo conteggio nel
  --    proprio file, con la sua decisione.
  SELECT count(*) INTO n_aperte FROM sys.sys_ui_interface_data_classes WHERE data_class_open_to_tenant;
  IF n_aperte <> 3 THEN
    RAISE EXCEPTION '000543: le classi aperte al tenant sono % invece di 3 (ORG_CHART, org, hierarchy-levels) — '
                    'chi ha aggiunto un''altra esenzione, e con quale decisione?', n_aperte;
  END IF;
  SELECT count(*) INTO n_fuori
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE dc.data_class_open_to_tenant AND i.ui_interface_required_resource <> 'organization_unit';
  IF n_fuori <> 0 THEN
    RAISE EXCEPTION '000543: % esenzioni su una resource diversa da organization_unit', n_fuori;
  END IF;

  RAISE NOTICE '000543: 4 voci (Colloqui, Offerte, Previsioni, Livelli gerarchici), 2 dichiarazioni di classe, 0 voci cambiate';
END $$;

COMMIT;
