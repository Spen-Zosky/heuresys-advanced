-- ============================================================================================
-- 000541 — La struttura della barra laterale si salva nel database (passo 1 del pennino «Modifica»).
--
-- LA REGOLA (Enzo, 2026-11-29 e 2026-11-30). La struttura della barra (gruppi, rami, voci, ordine,
-- nomi italiano/inglese, icone) la gestisce SOLO il ruolo PLATFORM_ADMIN, vale per tutti i ruoli e
-- per tutti i tenant, niente salvataggio per persona. Le modifiche nascono in una BOZZA visibile solo
-- a chi gestisce; «Pubblica» le rende valide per tutti. «Elimina» nasconde dalla barra e non cancella
-- niente (la pagina resta raggiungibile e riappare con «Ripristina»).
--
-- COSA FA.
--   · due tabelle: le versioni (una BOZZA al più, una PUBBLICATA al più, le altre archiviate o
--     scartate: la storia si conserva) e i nodi di ogni versione (gruppo, ramo, voce);
--   · il permesso `ui_structure:manage`, SOLO a PLATFORM_ADMIN, e le sue traduzioni EN (ADR-0029);
--   · NESSUNA struttura iniziale: senza una versione pubblicata la barra è quella del codice
--     (`apps/web/src/lib/menu-albero.ts`), che resta la struttura standard e il ritorno di
--     «Ripristina struttura standard».
-- Chi vede una voce lo decidono sempre i permessi del ruolo (`GET /v1/me/interfaces`): la struttura
-- non dà e non toglie l'accesso a nessuna pagina.
-- Solo-plenipotenziario PER DECISIONE: dichiarato in 000418, file di numero minore (ADR-0035).
--
-- IDEMPOTENTE. NESSUNA CANCELLAZIONE.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE TABLE IF NOT EXISTS sys.sys_ui_structure_versions (
  ui_structure_version_id     uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  ui_structure_version_status varchar(12)  NOT NULL,
  ui_structure_version_note   varchar(500),
  created_by                  uuid,
  published_by                uuid,
  published_at                timestamptz,
  created_at                  timestamptz  NOT NULL DEFAULT now(),
  updated_at                  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT sys_ui_structure_versions_status_check
    CHECK (ui_structure_version_status IN ('DRAFT','PUBLISHED','ARCHIVED','DISCARDED')),
  CONSTRAINT sys_ui_structure_versions_published_check
    CHECK (ui_structure_version_status NOT IN ('PUBLISHED','ARCHIVED') OR published_at IS NOT NULL)
);

-- Una sola bozza e una sola struttura pubblicata alla volta.
CREATE UNIQUE INDEX IF NOT EXISTS sys_ui_structure_versions_one_draft_uq
  ON sys.sys_ui_structure_versions ((true)) WHERE ui_structure_version_status = 'DRAFT';
CREATE UNIQUE INDEX IF NOT EXISTS sys_ui_structure_versions_one_published_uq
  ON sys.sys_ui_structure_versions ((true)) WHERE ui_structure_version_status = 'PUBLISHED';

CREATE OR REPLACE TRIGGER sys_ui_structure_versions_set_updated_at
  BEFORE UPDATE ON sys.sys_ui_structure_versions
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

CREATE TABLE IF NOT EXISTS sys.sys_ui_structure_nodes (
  ui_structure_node_id        uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  ui_structure_version_id     uuid         NOT NULL REFERENCES sys.sys_ui_structure_versions(ui_structure_version_id),
  ui_structure_node_key       varchar(80)  NOT NULL,
  ui_structure_node_kind      varchar(8)   NOT NULL,
  ui_structure_node_parent    varchar(80),
  ui_structure_node_position  integer      NOT NULL DEFAULT 0,
  ui_structure_node_label_it  varchar(128) NOT NULL,
  ui_structure_node_label_en  varchar(128) NOT NULL,
  ui_structure_node_icon      varchar(64),
  ui_structure_node_hidden    boolean      NOT NULL DEFAULT false,
  ui_structure_node_interface varchar(64),
  created_at                  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT sys_ui_structure_nodes_key_uq UNIQUE (ui_structure_version_id, ui_structure_node_key),
  CONSTRAINT sys_ui_structure_nodes_kind_check
    CHECK (ui_structure_node_kind IN ('GROUP','BRANCH','ITEM')),
  -- un gruppo è alla radice; una voce porta la pagina che mostra, gruppi e rami no
  CONSTRAINT sys_ui_structure_nodes_shape_check
    CHECK ((ui_structure_node_kind = 'GROUP')  = (ui_structure_node_parent IS NULL)
       AND (ui_structure_node_kind = 'ITEM')   = (ui_structure_node_interface IS NOT NULL)),
  CONSTRAINT sys_ui_structure_nodes_position_check
    CHECK (ui_structure_node_position BETWEEN 0 AND 9999)
);

CREATE INDEX IF NOT EXISTS sys_ui_structure_nodes_version_idx
  ON sys.sys_ui_structure_nodes (ui_structure_version_id, ui_structure_node_parent, ui_structure_node_position);

COMMENT ON TABLE sys.sys_ui_structure_versions IS
  '000541 — versioni della struttura della barra laterale (BOZZA, PUBBLICATA, ARCHIVIATA, SCARTATA). Una sola bozza e una sola pubblicata. Senza pubblicata vale la struttura del codice.';
COMMENT ON TABLE sys.sys_ui_structure_nodes IS
  '000541 — nodi di una versione: GROUP (radice), BRANCH, ITEM (una pagina di sys_ui_interfaces, anche in due punti: la copia di un ramo). Nascondere non cancella.';

INSERT INTO sys.sys_auth_permissions
  (auth_permission_code, auth_permission_name, auth_permission_resource, auth_permission_action)
SELECT 'ui_structure:manage', 'Gestire la struttura della barra laterale per tutti i ruoli (bozza, pubblicazione, ripristino)', 'ui_structure', 'manage'
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_auth_permissions p WHERE p.auth_permission_code = 'ui_structure:manage');

INSERT INTO sys.sys_auth_role_permissions (auth_role_id, auth_permission_id)
SELECT r.auth_role_id, p.auth_permission_id
  FROM sys.sys_auth_roles r
  JOIN sys.sys_auth_permissions p ON p.auth_permission_code = 'ui_structure:manage'
 WHERE r.auth_role_code = 'PLATFORM_ADMIN'
ON CONFLICT (auth_role_id, auth_permission_id) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_auth_permissions', p.auth_permission_id, 'name', 'en',
       'Manage the sidebar structure for every role (draft, publish, restore)', 'MANUAL'
  FROM sys.sys_auth_permissions p
 WHERE p.auth_permission_code = 'ui_structure:manage'
ON CONFLICT DO NOTHING;

COMMIT;

-- ============================================================================================
-- POST-CONDIZIONI
-- ============================================================================================
DO $$
DECLARE n_grant int; n_trad int;
BEGIN
  IF to_regclass('sys.sys_ui_structure_versions') IS NULL OR to_regclass('sys.sys_ui_structure_nodes') IS NULL THEN
    RAISE EXCEPTION '000541: le tabelle della struttura non ci sono';
  END IF;

  -- il permesso ce l'ha PLATFORM_ADMIN e nessun altro ruolo
  SELECT count(*) INTO n_grant
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
   WHERE p.auth_permission_code = 'ui_structure:manage' AND r.auth_role_code = 'PLATFORM_ADMIN';
  IF n_grant <> 1 THEN RAISE EXCEPTION '000541: PLATFORM_ADMIN ha % concessioni di ui_structure:manage invece di 1', n_grant; END IF;

  IF EXISTS (
    SELECT 1 FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
     WHERE p.auth_permission_code = 'ui_structure:manage' AND r.auth_role_code <> 'PLATFORM_ADMIN') THEN
    RAISE EXCEPTION '000541: un ruolo diverso da PLATFORM_ADMIN ha ui_structure:manage';
  END IF;

  SELECT count(*) INTO n_trad FROM sys.sys_reference_translations t
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = t.entity_id
   WHERE t.entity_table = 'sys_auth_permissions' AND t.locale = 'en' AND t.field = 'name'
     AND p.auth_permission_code = 'ui_structure:manage';
  IF n_trad <> 1 THEN RAISE EXCEPTION '000541: la traduzione EN è % invece di 1', n_trad; END IF;

  -- questa migrazione non crea nessuna struttura: la barra resta quella del codice finché non si pubblica
  RAISE NOTICE '000541 ok: 2 tabelle, 1 permesso, 1 concessione, 1 traduzione';
END $$;
