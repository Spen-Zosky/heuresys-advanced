-- ============================================================================
-- 000556 — Le pagine «Ispeziona» di Processi e di Progetti hanno una voce di menu.
--          (Enzo, 2026-12-02: una casella sceglie il processo o il progetto e apre le quattro viste:
--           blocchi, grafo a nodi, corsie per unità, tempi)
--
-- DUE VOCI, nel gruppo funzionale `processes` (il gruppo «Workflow» della barra), accanto alle voci che
-- ispezionano: `/tenant-processes/ispeziona` subito dopo «Processi» (ordine 296) e `/projects/ispeziona`
-- subito dopo «Progetti» (ordine 321). Gli stessi permessi delle pagine madri: i processi
-- `organization_unit_processes:read` (come 000502), i progetti `project:list` (come 000385); `requires_admin`
-- falso. Icona `Workflow`, già nella mappa di `apps/web/src/app/(authenticated)/layout.tsx`.
--
-- NUMERO. 000555 è della struttura della barra (ramo sidebar): questo file prende il successivo libero.
--   Se la barra v7 sposta le voci in un sotto-gruppo, la sua migrazione governa gruppo e ordine di queste due
--   righe (come la 000484 per le voci di prima): qui il gruppo e l'ordine valgono solo per chi nasce ora.
--
-- CLASSE. La voce dei progetti dichiara ACTIVITY (la resource `project` è a livello di persona). Il totale delle
--   dichiarazioni (60 in 000555) passa qui a 61.
-- GUARDIA / POST-CONDIZIONE / ROLLBACK
--   Guardia: i due permessi esistono. Post-condizione: due voci attive e nessuna voce preesistente cambia
--   gruppo, ordine o stato. Rollback: emendare questo file (ADR-0035) e togliere le due righe e le traduzioni.
-- IDEMPOTENTE. Nessuna operazione distruttiva. Il runner avvolge il file in una transazione.
-- ============================================================================

DROP TABLE IF EXISTS pg_temp._menu_prima_556;
CREATE TEMP TABLE _menu_prima_556 AS
SELECT ui_interface_code AS codice, ui_interface_sidebar_group AS gruppo,
       ui_interface_order AS ord, ui_interface_is_active AS attiva
  FROM sys.sys_ui_interfaces
 WHERE ui_interface_code NOT IN ('tenant-processes-ispeziona', 'projects-ispeziona');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_auth_permissions WHERE auth_permission_code IN ('organization_unit_processes:read', 'project:list');
  IF n <> 2 THEN RAISE EXCEPTION '000556: attesi i permessi organization_unit_processes:read e project:list, trovati %', n; END IF;
END $$;

INSERT INTO sys.sys_ui_interfaces
  (ui_interface_code, ui_interface_label, ui_interface_route, ui_interface_icon,
   ui_interface_sidebar_group, ui_interface_perspective,
   ui_interface_required_resource, ui_interface_required_action,
   ui_interface_requires_admin, ui_interface_order, ui_interface_is_active)
VALUES
  ('tenant-processes-ispeziona', 'Ispeziona processo', '/tenant-processes/ispeziona', 'Workflow',
   'processes', 'GOVERNANCE', 'organization_unit_processes', 'read', false, 296, true),
  ('projects-ispeziona', 'Ispeziona progetto', '/projects/ispeziona', 'Workflow',
   'processes', 'GOVERNANCE', 'project', 'list', false, 321, true)
ON CONFLICT (ui_interface_code) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_ui_interfaces', i.ui_interface_id, 'ui_interface_label', 'en', x.testo, 'MANUAL'
  FROM sys.sys_ui_interfaces i
  JOIN (VALUES ('tenant-processes-ispeziona', 'Inspect process'), ('projects-ispeziona', 'Inspect project')) AS x(codice, testo)
    ON x.codice = i.ui_interface_code
ON CONFLICT (entity_table, entity_id, field, locale)
  DO UPDATE SET text = EXCLUDED.text, source = 'MANUAL', updated_at = now();

-- La classe di dato della voce dei progetti: la resource `project` è a livello di persona (classe ACTIVITY in
-- apps/api/src/lib/scope/data-classes.ts: chi lavora a quale progetto). La voce dei processi non ne dichiara
-- (come 000502: la scheda mostra delle persone solo il nome).
INSERT INTO sys.sys_ui_interface_data_classes (ui_interface_id, data_class)
SELECT i.ui_interface_id, 'ACTIVITY'
  FROM sys.sys_ui_interfaces i
 WHERE i.ui_interface_code = 'projects-ispeziona'
ON CONFLICT ON CONSTRAINT sys_ui_interface_data_classes_uq DO NOTHING;

DO $$
DECLARE n int; v_cambiate int; n_totale int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_ui_interfaces
   WHERE ui_interface_code IN ('tenant-processes-ispeziona', 'projects-ispeziona') AND ui_interface_is_active AND NOT ui_interface_requires_admin;
  IF n <> 2 THEN RAISE EXCEPTION '000556: attese 2 voci attive, trovate %', n; END IF;
  SELECT count(*) INTO v_cambiate
    FROM _menu_prima_556 p
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_code = p.codice
   WHERE i.ui_interface_sidebar_group IS DISTINCT FROM p.gruppo OR i.ui_interface_order <> p.ord OR i.ui_interface_is_active <> p.attiva;
  IF v_cambiate <> 0 THEN RAISE EXCEPTION '000556: % voci di menu esistenti sono cambiate', v_cambiate; END IF;

  SELECT count(*) INTO n
    FROM sys.sys_ui_interface_data_classes dc
    JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code = 'projects-ispeziona' AND dc.data_class = 'ACTIVITY';
  IF n <> 1 THEN RAISE EXCEPTION '000556: attesa 1 dichiarazione di classe ACTIVITY, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_ui_interface_data_classes dc JOIN sys.sys_ui_interfaces i ON i.ui_interface_id = dc.ui_interface_id
   WHERE i.ui_interface_code = 'tenant-processes-ispeziona';
  IF n <> 0 THEN RAISE EXCEPTION '000556: la voce dei processi non deve dichiarare classi, trovate %', n; END IF;
  -- Qui solo la soglia minima (61): il totale esatto lo verifica l'ultima migrazione che ne aggiunge,
  -- oggi la 000558. Emendato il 2026-12-06 come prescrive il protocollo (ADR-0035, la catena si
  -- riapplica a ogni rilascio).
  SELECT count(*) INTO n_totale FROM sys.sys_ui_interface_data_classes;
  IF n_totale < 61 THEN
    RAISE EXCEPTION '000556: le dichiarazioni di classe totali sono % — meno delle 61 di questo file', n_totale;
  END IF;
END $$;

DROP TABLE IF EXISTS pg_temp._menu_prima_556;
