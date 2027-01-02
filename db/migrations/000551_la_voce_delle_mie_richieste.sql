-- ============================================================================
-- 000551 — La voce di menu di Le mie richieste.
--
-- Piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4b: la pagina /me/requests, che la
-- barra laterale approvata da Enzo (2026-11-28) nomina («certificati, note spese, richieste generiche») e che
-- fino a oggi non esisteva. Nessuna tabella nuova: una richiesta della persona è una richiesta di approvazione
-- (sys.sys_approval_requests, 000132) con resource_type EMPLOYEE_REQUEST, scritta dalla rotta nuova
-- POST /v1/me/requests (modules/me-requests); l'elenco è GET /v1/me/requests.
--
-- IL PERMESSO È QUELLO CHE LA ROTTA DI LETTURA GIÀ ESIGE (nessuno nuovo, nessuna concessione cambia):
--   · Le mie richieste  /me/requests  → user_profile:read:self
--
-- NESSUNA CLASSE DI DATO: è area personale (I17), prospettiva PERSONAL, come /me/notifications (000544).
-- Il conteggio totale delle dichiarazioni resta in 000550 (58) e qui non cambia.
--
-- GRUPPO E ORDINE: gruppo me, ordine 1062, subito dopo Notifiche (1061); il ramo lo decide il frontend
-- (apps/web/src/lib/menu-albero.ts, PERCORSO).
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE. Rollback: togliere la riga per codice (con la sua traduzione)
-- emendando questo file (ADR-0035).
-- ============================================================================

BEGIN;

CREATE TEMP TABLE _menu_prima_551 ON COMMIT DROP AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code <> 'me-requests';

CREATE TEMP TABLE _classi_prima_551 ON COMMIT DROP AS
SELECT count(*) AS n FROM sys.sys_ui_interface_data_classes;

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
SELECT 'me-requests', 'Le mie richieste', '/me/requests', 'Ticket', 'me', 'PERSONAL',
       'user_profile', 'read:self', false, 1062, true
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_ui_interfaces i
                    WHERE i.ui_interface_route = '/me/requests' AND i.ui_interface_code <> 'me-requests')
ON CONFLICT (ui_interface_code) DO NOTHING;

-- Canone i18n (ADR-0029): italiano in riga, inglese come sovrapposizione.
INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', 'My requests', 'MANUAL'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_code = 'me-requests'
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now()
  WHERE (sys_reference_translations.text, sys_reference_translations.source)
        IS DISTINCT FROM (EXCLUDED.text, 'MANUAL');

DO $$
DECLARE n int; v_cambiate int;
BEGIN
  -- 1. Il permesso dichiarato esiste: una coppia che non corrisponde a nulla nasconde la voce a tutti.
  SELECT count(*) INTO n FROM sys.sys_auth_permissions WHERE auth_permission_code = 'user_profile:read:self';
  IF n <> 1 THEN
    RAISE EXCEPTION '000551: atteso 1 permesso user_profile:read:self, trovati %', n;
  END IF;

  -- 2. La voce c'è, attiva, senza requires_admin, e la rotta ha una voce sola.
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces WHERE ui_interface_route = '/me/requests';
  IF n <> 1 THEN
    RAISE EXCEPTION '000551: attesa 1 voce per /me/requests, trovate %', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code = 'me-requests' AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 1 THEN
    RAISE EXCEPTION '000551: attesa 1 voce attiva senza requires_admin, trovate %', n;
  END IF;

  -- 3. POST-CONDIZIONE SU CIÒ CHE NON DOVEVA CAMBIARE: nessuna voce preesistente si è mossa, e le
  --    dichiarazioni di classe sono quelle di prima.
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_551 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group <> p.gruppo OR i.ui_interface_order <> p.ord
      OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN
    RAISE EXCEPTION '000551: % voci di menu esistenti sono cambiate', v_cambiate;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes;
  IF n <> (SELECT p.n FROM _classi_prima_551 p) THEN
    RAISE EXCEPTION '000551: le dichiarazioni di classe sono cambiate (% invece di %)', n, (SELECT p.n FROM _classi_prima_551 p);
  END IF;

  -- 4. La traduzione EN.
  SELECT count(*) INTO n
    FROM sys.sys_reference_translations t
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = t.entity_id
   WHERE t.entity_table = 'sys_ui_interfaces' AND t.locale = 'en' AND t.field = 'ui_interface_label'
     AND i.ui_interface_code = 'me-requests';
  IF n <> 1 THEN
    RAISE EXCEPTION '000551: attesa 1 traduzione EN, trovate %', n;
  END IF;

  RAISE NOTICE '000551: 1 voce (le mie richieste), 0 voci cambiate, classi invariate';
END $$;

COMMIT;
