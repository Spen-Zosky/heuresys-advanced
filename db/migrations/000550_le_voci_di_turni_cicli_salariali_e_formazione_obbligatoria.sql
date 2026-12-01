-- ============================================================================
-- 000550 — Le voci di menu di Turni e orari, Cicli di revisione salariale e Formazione obbligatoria.
--
-- Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4 (parte senza tabelle nuove): tre
-- pagine che la barra laterale approvata da Enzo (2026-11-28) nomina e che fino a oggi non esistevano. La
-- misura in sola lettura sulla produzione del 2026-12-01 (file del progetto pagine-mancanti/
-- gruppo4_misura_20261201.out) ha mostrato che i loro dati ci sono già: 130.233 presenze con entrata e
-- uscita, tre cicli di raccomandazioni retributive, 3.061 assegnazioni formative obbligatorie. Le letture
-- (/v1/shifts, /v1/compensation/merit-cycles, /v1/mandatory-training) nascono nella stessa PR.
--
-- I PERMESSI SONO QUELLI CHE LE ROTTE GIÀ ESIGONO (nessuno nuovo, nessuna concessione cambia):
--   · Turni e orari                 /shifts                     → leave:read                       (modules/shifts)
--   · Cicli di revisione salariale  /compensation/merit-cycles  → compensation_intelligence:read   (modules/compensation)
--   · Formazione obbligatoria       /learning/mandatory         → learning:read                    (modules/mandatory-training)
--
-- LE CLASSI DI DATO (cancello di domains-f7.integration.test.ts, RESOURCE_DATA_CLASS): leave → PERSONAL,
-- compensation_intelligence → COMPENSATION, learning → SKILL, come le altre voci delle stesse resource.
--
-- IL CONTEGGIO TOTALE DELLE DICHIARAZIONI si sposta qui da 000545: 55 + 3 = 58. Chi ne aggiunge dopo lo
-- sposta nel proprio file e lascia qui la guardia delle sole righe di questo.
--
-- I GRUPPI E GLI ORDINI stanno dentro gli intervalli dei gruppi della 000484 (people fra 400 e 499, dopo
-- 448; skills fra 600 e 699, dopo 641); i rami e l'ordine nel ramo li decide il frontend
-- (apps/web/src/lib/menu-albero.ts, PERCORSO), con le stesse icone di ICONA_VOCE.
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Rollback: togliere le tre righe per codice (con le loro traduzioni e
-- dichiarazioni) emendando questo file (ADR-0035).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_550 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('shifts', 'compensation-merit-cycles', 'learning-mandatory');

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT v.codice, v.etichetta, v.rotta, v.icona, v.gruppo, 'WORKFORCE',
       v.risorsa, v.azione, false, v.ord, true
  FROM (VALUES
    ('shifts',             'Turni e orari',                '/shifts',                    'CalendarClock', 'people', 'leave',                     'read', 449),
    ('compensation-merit-cycles',       'Cicli di revisione salariale', '/compensation/merit-cycles', 'CalendarSync',  'people', 'compensation_intelligence', 'read', 450),
    ('learning-mandatory', 'Formazione obbligatoria',      '/learning/mandatory',        'BadgeAlert',    'skills', 'learning',                  'read', 642)
  ) AS v(codice, etichetta, rotta, icona, gruppo, risorsa, azione, ord)
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_route = v.rotta AND i.ui_interface_code <> v.codice)
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione.
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', v.en, 'MANUAL'
  FROM (VALUES
    ('shifts',             'Shifts and schedules'),
    ('compensation-merit-cycles',       'Merit cycles'),
    ('learning-mandatory', 'Mandatory training')
  ) AS v(codice, en)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

-- Le classi di dato delle tre voci.
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, v.classe
  FROM (VALUES
    ('shifts',             'PERSONAL'),
    ('compensation-merit-cycles',       'COMPENSATION'),
    ('learning-mandatory', 'SKILL')
  ) AS v(codice, classe)
  JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = v.codice
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; n_totale int;
BEGIN
  -- 1. I permessi dichiarati esistono: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions
   WHERE auth_permission_code IN ('leave:read', 'compensation_intelligence:read', 'learning:read');
  IF n <> 3 THEN
    RAISE EXCEPTION '000550: attesi 3 permessi, trovati %', n;
  END IF;

  -- 2. Le tre voci ci sono, attive, ognuna con la sua rotta: una rotta, una voce.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_route IN ('/shifts', '/compensation/merit-cycles', '/learning/mandatory');
  IF n <> 3 THEN
    RAISE EXCEPTION '000550: attese 3 voci per le tre rotte, trovate %', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('shifts', 'compensation-merit-cycles', 'learning-mandatory')
     AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 3 THEN
    RAISE EXCEPTION '000550: attese 3 voci attive senza requires_admin, trovate %', n;
  END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessuna voce preesistente si è mossa.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_550 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN
    RAISE EXCEPTION '000550: % voci di menu esistenti sono cambiate', v_cambiate;
  END IF;

  -- 4. La traduzione EN di ciascuna.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_code IN ('shifts', 'compensation-merit-cycles', 'learning-mandatory');
  IF n <> 3 THEN
    RAISE EXCEPTION '000550: attese 3 traduzioni EN, trovate %', n;
  END IF;

  -- 5. Le dichiarazioni di classe: le tre di questo file, una per voce, e il totale.
  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code IN ('shifts', 'compensation-merit-cycles', 'learning-mandatory');
  IF n <> 3 THEN
    RAISE EXCEPTION '000550: attese 3 dichiarazioni di classe, trovate %', n;
  END IF;
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale <> 58 THEN
    RAISE EXCEPTION '000550: le dichiarazioni di classe totali sono % invece di 58 — chi ne aggiunge '
                    'sposta questo conteggio nel proprio file', n_totale;
  END IF;

  RAISE NOTICE '000550: 3 voci (turni e orari, cicli di revisione salariale, formazione obbligatoria), 3 dichiarazioni di classe, 0 voci cambiate';
END $$;

COMMIT;
