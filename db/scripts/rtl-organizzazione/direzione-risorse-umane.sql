-- ============================================================================
-- SCOPO (coerente con le decisioni di Enzo del 2026-11-29): il ruolo HRMS_MANAGER resta al responsabile della Divisione
-- (Conti, Valentina); Colombo, Maria guida la Direzione Risorse Umane con il ruolo MANAGER; Bruno, Marco guida l'Ufficio
-- Amministrazione del Personale; i posti operativi aggiunti restano VACANTI (tre in tutto, ADPE-1 compreso).
-- ORDINE: la corsa va fatta DOPO il rilascio della versione di verify-storia36.sql di questa stessa PR (C2c, preposti, C5c(iv)):
-- con la versione di prima la custodia andrebbe rossa. La corsa verifica che le regole della storia che passavano passino ancora.
-- RTL, la Direzione Risorse Umane nella Divisione Risorse Umane e Organizzazione. Decisione di Enzo del
-- 2026-11-29 (thread «Creare la Direzione Risorse Umane in RTL»: «non vedo DIR-HR, e DIV-HR è fuorviante
-- perché non riporta la responsabilità e il comando su DIR-ORG»), a valle di ADR-0064 R10: la divisione
-- ha sotto di sé due direzioni, Risorse Umane e Organizzazione e Processi. FUORI CATENA: si lancia a mano,
-- una volta.
--
--   psql -v ON_ERROR_STOP=1 -v capo_ufficio_personale='Bruno, Marco' [-v applica=1] \
--        -f db/scripts/rtl-organizzazione/direzione-risorse-umane.sql
--
-- Senza -v applica=1 è una PROVA A SECCO: fa tutto, stampa le misure e chiude con ROLLBACK.
-- La variabile capo_ufficio_personale è OBBLIGATORIA: è la decisione su chi guida l'Ufficio Amministrazione
-- del Personale quando Colombo sale (nessuna persona nuova: non se ne genera una in questo script).
--
-- COSA FA (nessuna anagrafica, nessun contratto, nessuna utenza cambia; solo posizioni e titolarità)
--   1. Il codice DIV-HR diventa DIV-HRO: la divisione è tutta la divisione, non la sola parte HR. Cambia il
--      solo codice: l'id, il nome, il padre, il responsabile e tutto ciò che la riguarda (processi, KPI,
--      progetti, matrici RACI, ghost) restano agganciati all'id e non si accorgono di niente. Il codice di
--      prima resta in organization_unit_metadata->>'codice_precedente'.
--   2. Nasce DIR-HR «Direzione Risorse Umane», DEPARTMENT, LINEA, figlia di DIV-HRO, dal 2026-11-29.
--   3. UFF-ORG (Ufficio Sviluppo e Formazione) e UFF-PERS (Ufficio Amministrazione del Personale) passano
--      sotto DIR-HR (org_level 4, la stessa formula della mig. 000455).
--   4. Il responsabile di DIR-HR è Colombo, Maria (scelta di Enzo del 2026-11-29). Sale dalla posizione di
--      capo dell'Ufficio Amministrazione del Personale a una posizione nuova, POS-CMD-DIR-HR, «Responsabile
--      della Direzione Risorse Umane», che riporta al responsabile della divisione. La posizione ritirata
--      POS-c550cecf (la teneva fino al 2026-08-04) non si riapre: la sua storia resta com'è.
--   5. Responsabile dell'Ufficio Amministrazione del Personale diventa la persona indicata in
--      capo_ufficio_personale (Bruno, Marco): la sua assegnazione passa da POS-UFF-PERS-ADPE-1 a
--      POS-CMD-UFF-PERS. La sua scheda (persona, contratto, presenze, buste paga) non si tocca.
--   6. Due posti nuovi, VACANTI (nessun titolare): un secondo Addetto Amministrazione del Personale
--      (POS-UFF-PERS-ADPE-2) e uno Specialista Formazione e Sviluppo (POS-UFF-ORG-SPFO-2), più il posto di
--      addetto lasciato libero (POS-UFF-PERS-ADPE-1). Le persone, con la loro storia, si aggiungono dopo.
--      La mansione «selezione» non esiste nel catalogo: non si inventa qui.
--   7. I due uffici riportano al nuovo responsabile di direzione; Russo resta capo di UFF-ORG.
--   8. Ruoli di comando (ADR-0057 R2, sys.v_ruoli_di_comando_attesi): Colombo guida ora un'unità con
--      unità sotto e prende MANAGER al posto di TEAM_LEADER; Bruno guida un ufficio e prende TEAM_LEADER.
--      NON si tocca nessun ruolo funzionale. HRMS_MANAGER resta a Conti: oggi dà poteri pieni sul tenant
--      (I22) e finché ADR-0064 non è accettato e il codice non è diviso darlo a Colombo sarebbe darle tutto.
--      HR_ORG_MANAGER e ORG_MANAGER non esistono nel codice e non si inventano.
--   9. Storia dell'organigramma (sys_organization_unit_history, riordino registrato del 2026-11-29):
--      DIR-HR CREATED, UFF-ORG e UFF-PERS MOVED. L'inglese dei testi nuovi in sys_reference_translations.
--  10. L'organizzazione ghost si riforma (sys.sys_ghost_riforma): il codice della divisione cambia.
--
-- GUARDIE (si ferma senza scrivere): DIV-HRO e DIR-HR non esistono; DIV-HR attiva, DIVISION, sotto DG,
--   guidata da Conti; UFF-ORG e UFF-PERS attive, OFFICE, sotto DIV-HR, guidate da Russo e Colombo; i
--   titolari PRIMARY ACTIVE delle posizioni sono quelli attesi; la persona indicata è il titolare di
--   POS-UFF-PERS-ADPE-1; i codici dei posti nuovi liberi; nessuna corsa aperta nel giornale.
-- GIORNALE: staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave, riga prima).
-- INVERSA: db/scripts/rtl-organizzazione/direzione-risorse-umane-inversa.sql -v run_id=<uuid>.
-- POST-CONDIZIONI: nessuna regola di fn_organization_integrity_violations peggiora; nessuna sentinella
--   cresce; persone, contratti, unità e posizioni diverse da quelle toccate, assegnazioni di tutti gli altri,
--   concessioni di ruolo di tutti gli altri, processi: impronta identica a prima.
-- IDEMPOTENTE: una seconda corsa dice «GIÀ APPLICATO» ed esce. NIENTE CANCELLAZIONI.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?capo_ufficio_personale}
\else
  \echo 'manca -v capo_ufficio_personale=''Cognome, Nome'' (la decisione su chi guida l''Ufficio Amministrazione del Personale)'
  SELECT 1/0 AS manca_la_variabile;
  \quit
\endif
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.rtl_direzione_risorse_umane_undo (
  undo_id      bigserial   PRIMARY KEY,
  run_id       uuid        NOT NULL,
  azione       varchar(8)  NOT NULL CHECK (azione IN ('INSERT', 'UPDATE')),
  tabella      text        NOT NULL,
  chiave       uuid        NOT NULL,
  riga_prima   jsonb,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);

SELECT (EXISTS (SELECT 1 FROM sys.sys_organization_units
                 WHERE organization_unit_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
                   AND organization_unit_code IN ('DIR-HR', 'DIV-HRO') AND organization_unit_is_active)
        OR EXISTS (SELECT 1 FROM staging.rtl_direzione_risorse_umane_undo WHERE annullato_il IS NULL)) AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: DIR-HR o DIV-HRO esistono, o il giornale ha una corsa aperta. Niente da fare.'
  ROLLBACK;
  \quit
\endif

LOCK TABLE sys.sys_organization_units, sys.sys_positions, sys.sys_user_position_assignments,
           sys.sys_user_auth_roles, sys.sys_visualization_nodes, sys.sys_visualization_edges IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id,
       DATE '2026-11-29' AS dal, :'capo_ufficio_personale'::text AS capo_uff_pers;

CREATE TEMP TABLE un ON COMMIT DROP AS
SELECT organization_unit_code AS c, organization_unit_id AS id, organization_unit_name AS nome, organization_unit_type AS tipo,
       organization_unit_parent_id AS padre, organization_unit_manager_user_id AS capo, organization_unit_is_active AS att
  FROM sys.sys_organization_units WHERE organization_unit_tenant_id = (SELECT tenant FROM ctx);
CREATE TEMP TABLE po ON COMMIT DROP AS
SELECT position_code AS c, position_id AS id, position_job_role_id AS mansione
  FROM sys.sys_positions WHERE position_tenant_id = (SELECT tenant FROM ctx);
CREATE TEMP TABLE tit ON COMMIT DROP AS
SELECT p.c AS posto, a.user_position_assignment_id AS assegnazione, a.user_position_assignment_user_id AS persona,
       u.user_last_name || ', ' || u.user_first_name AS nome, u.user_status AS stato
  FROM po p
  JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id = p.id
   AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
  JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
 WHERE p.c IN ('POS-00000403', 'POS-CMD-UFF-PERS', 'POS-UFF-PERS-ADPE-1', 'POS-UFF-ORG-SPFO-1');

DO $$
BEGIN
  -- un'unità o un posto SPENTI da una inversa precedente (restano, con i loro rimandi) si riaccendono più sotto: non sono un ostacolo
  IF EXISTS (SELECT 1 FROM un WHERE c IN ('DIV-HRO', 'DIR-HR') AND att)
     OR EXISTS (SELECT 1 FROM sys.sys_positions WHERE position_tenant_id = (SELECT tenant FROM ctx) AND position_is_active
                   AND position_code IN ('POS-CMD-DIR-HR', 'POS-UFF-PERS-ADPE-2', 'POS-UFF-ORG-SPFO-2')) THEN
    RAISE EXCEPTION 'guardia: DIV-HRO, DIR-HR o i codici dei posti nuovi esistono già e sono attivi; niente scritto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM un d JOIN un g ON g.id = d.padre AND g.c = 'DG'
                  WHERE d.c = 'DIV-HR' AND d.att AND d.tipo = 'DIVISION'
                    AND d.nome = 'Divisione Risorse Umane e Organizzazione') THEN
    RAISE EXCEPTION 'guardia: DIV-HR non è la Divisione Risorse Umane e Organizzazione attiva sotto DG; niente scritto';
  END IF;
  IF (SELECT count(*) FROM un o JOIN un d ON d.id = o.padre AND d.c = 'DIV-HR'
       WHERE o.c IN ('UFF-ORG', 'UFF-PERS') AND o.att AND o.tipo = 'OFFICE') <> 2 THEN
    RAISE EXCEPTION 'guardia: UFF-ORG e UFF-PERS non sono due uffici attivi sotto DIV-HR; niente scritto';
  END IF;
  IF (SELECT count(*) FROM tit WHERE stato = 'ACTIVE'
        AND ((posto = 'POS-00000403' AND nome = 'Conti, Valentina')
          OR (posto = 'POS-CMD-UFF-PERS' AND nome = 'Colombo, Maria')
          OR (posto = 'POS-UFF-PERS-ADPE-1' AND nome = (SELECT capo_uff_pers FROM ctx))
          OR (posto = 'POS-UFF-ORG-SPFO-1' AND nome = 'Russo, Beatrice'))) <> 4
     OR (SELECT count(*) FROM tit) <> 4 THEN
    RAISE EXCEPTION 'guardia: i titolari delle quattro posizioni non sono Conti, Colombo, la persona indicata (%) e Russo, unici e ACTIVE; niente scritto',
      (SELECT capo_uff_pers FROM ctx);
  END IF;
  IF (SELECT capo FROM un WHERE c = 'DIV-HR') IS DISTINCT FROM (SELECT persona FROM tit WHERE posto = 'POS-00000403')
     OR (SELECT capo FROM un WHERE c = 'UFF-PERS') IS DISTINCT FROM (SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-PERS')
     OR (SELECT capo FROM un WHERE c = 'UFF-ORG') IS DISTINCT FROM (SELECT persona FROM tit WHERE posto = 'POS-UFF-ORG-SPFO-1') THEN
    RAISE EXCEPTION 'guardia: i responsabili di DIV-HR, UFF-PERS e UFF-ORG non sono Conti, Colombo e Russo; niente scritto';
  END IF;
  IF (SELECT count(*) FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-PERS-ADPE-1', 'POS-UFF-ORG-SPFO-1') AND mansione IS NOT NULL) <> 3
     OR NOT EXISTS (SELECT 1 FROM sys.sys_job_roles WHERE job_role_id = '163a63a0-e29c-4ad5-8b29-183a5817ace0'
                       AND job_role_name = 'Responsabile Risorse Umane') THEN
    RAISE EXCEPTION 'guardia: le mansioni attese non ci sono; niente scritto';
  END IF;
END $$;

-- Misure prima: le regole dell'organigramma e le impronte di ciò che NON deve cambiare.
CREATE TEMP TABLE regole_prima ON COMMIT DROP AS SELECT * FROM sys.fn_organization_integrity_violations();
-- Le regole della storia che passano prima della corsa (con le funzioni di storia36 oggi nel database): dopo devono passare ancora.
-- Questa corsa va fatta DOPO il rilascio della versione di verify-storia36.sql che la accompagna (C2c, preposti, C5c(iv)).
CREATE TEMP TABLE storia_prima(regola text, passa boolean) ON COMMIT DROP;
DO $$
DECLARE f text;
BEGIN
  FOR f IN SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'staging' AND p.proname LIKE 'storia36\_check\_%' AND p.pronargs = 0 ORDER BY 1 LOOP
    BEGIN
      EXECUTE 'SELECT staging.' || f || '()';
      INSERT INTO storia_prima VALUES (f, true);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO storia_prima VALUES (f, false);
    END;
  END LOOP;
END $$;
CREATE TEMP TABLE persone_toccate ON COMMIT DROP AS
SELECT persona FROM tit WHERE posto IN ('POS-CMD-UFF-PERS', 'POS-UFF-PERS-ADPE-1');
CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS
SELECT
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_contract_id)) FROM sys.sys_user_contracts t) AS contratti,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t
    WHERE t.user_position_assignment_user_id NOT IN (SELECT persona FROM persone_toccate)) AS assegnazioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
    WHERE t.organization_unit_id NOT IN (SELECT id FROM un WHERE c IN ('DIV-HR', 'UFF-ORG', 'UFF-PERS'))
      -- la direzione spenta da una inversa precedente esiste già: la corsa la riaccende, non è «fuori perimetro»
      AND NOT (t.organization_unit_tenant_id = (SELECT tenant FROM ctx) AND t.organization_unit_code = 'DIR-HR')) AS unita,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
    WHERE t.position_id NOT IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1'))
      AND NOT (t.position_tenant_id = (SELECT tenant FROM ctx)
               AND t.position_code IN ('POS-CMD-DIR-HR', 'POS-UFF-PERS-ADPE-2', 'POS-UFF-ORG-SPFO-2'))) AS posizioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_auth_role_id)) FROM sys.sys_user_auth_roles t
    WHERE t.user_auth_role_user_id NOT IN (SELECT persona FROM persone_toccate)) AS concessioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_id)) FROM sys.sys_tenant_processes t) AS processi;

-- Le sentinelle che riguardano unità, posizioni, ruoli e traduzioni: nessuna deve crescere.
CREATE TEMP TABLE sentinelle_prima(vista text, n bigint) ON COMMIT DROP;
DO $$
DECLARE v text; n bigint;
BEGIN
  FOREACH v IN ARRAY ARRAY['v_ruoli_fuori_modello', 'v_direzione_del_dato_violata', 'v_reference_translation_orphans', 'v_reference_translations_senza_soggetto', 'v_tenant_processes_parent_defects', 'v_orphan_position_assignments', 'v_positions_without_job_role', 'v_tenant_boundary_violations'] LOOP
    IF to_regclass('sys.' || v) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM sys.%I', v) INTO n;
    INSERT INTO sentinelle_prima VALUES (v, n);
  END LOOP;
END $$;

-- Giornale PRIMA di scrivere: le righe che la corsa cambia.
INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_organization_units', o.organization_unit_id, to_jsonb(o)
  FROM sys.sys_organization_units o WHERE o.organization_unit_id IN (SELECT id FROM un WHERE c IN ('DIV-HR', 'UFF-ORG', 'UFF-PERS'))
UNION ALL
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_positions', p.position_id, to_jsonb(p)
  FROM sys.sys_positions p WHERE p.position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1'))
UNION ALL
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_user_position_assignments', a.user_position_assignment_id, to_jsonb(a)
  FROM sys.sys_user_position_assignments a
 WHERE a.user_position_assignment_id IN (SELECT assegnazione FROM tit WHERE posto IN ('POS-CMD-UFF-PERS', 'POS-UFF-PERS-ADPE-1'));

-- La storia «alla data» di storia36 (staging.storia36_riporto_at) legge il riporto di prima da qui: si
-- aggiunge solo se manca (ON CONFLICT DO NOTHING; vale il primo salvato).
DO $$
BEGIN
  IF to_regclass('staging.rtl_allinea_org_undo') IS NOT NULL THEN
    INSERT INTO staging.rtl_allinea_org_undo (tabella, chiave, riga)
    SELECT 'sys_positions', p.position_id, to_jsonb(p)
      FROM sys.sys_positions p WHERE p.position_id IN (SELECT id FROM po WHERE c IN ('POS-UFF-ORG-SPFO-1'))
    ON CONFLICT (tabella, chiave) DO NOTHING;
  END IF;
END $$;

-- 1. Il codice della divisione; e Bruno prende la guida dell'ufficio prima di tutto il resto
--    (un responsabile guida una sola unità: ux_organization_unit_manager_unico).
UPDATE sys.sys_organization_units
   SET organization_unit_code = 'DIV-HRO',
       organization_unit_metadata = organization_unit_metadata || jsonb_build_object('codice_precedente', 'DIV-HR', 'codice_cambiato_il', '2026-11-29')
 WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'DIV-HR');

UPDATE sys.sys_organization_units
   SET organization_unit_manager_user_id = (SELECT persona FROM tit WHERE posto = 'POS-UFF-PERS-ADPE-1')
 WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'UFF-PERS');

-- 2. La direzione nuova, con Colombo alla guida.
CREATE TEMP TABLE nuova ON COMMIT DROP AS
WITH ins AS (
  INSERT INTO sys.sys_organization_units (
    organization_unit_tenant_id, organization_unit_code, organization_unit_name,
    organization_unit_type, organization_unit_type_id, organization_unit_parent_id,
    organization_unit_relation, organization_unit_manager_user_id,
    organization_unit_effective_from, organization_unit_is_active, organization_unit_metadata)
  SELECT x.tenant, 'DIR-HR', 'Direzione Risorse Umane',
         'DEPARTMENT', (SELECT organization_unit_type_id FROM sys.sys_organization_unit_types WHERE organization_unit_type_code = 'DEPARTMENT'),
         (SELECT id FROM un WHERE c = 'DIV-HR'), 'LINEA', (SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-PERS'),
         x.dal, true,
         jsonb_build_object('org_level', '3', 'decisione', '2026-11-29')
    FROM ctx x
  -- se una inversa precedente l'ha spenta, la stessa riga si riaccende (il codice è unico per tenant)
  ON CONFLICT (organization_unit_tenant_id, organization_unit_code) DO UPDATE
    SET organization_unit_name = EXCLUDED.organization_unit_name, organization_unit_type = EXCLUDED.organization_unit_type,
        organization_unit_type_id = EXCLUDED.organization_unit_type_id, organization_unit_parent_id = EXCLUDED.organization_unit_parent_id,
        organization_unit_relation = EXCLUDED.organization_unit_relation, organization_unit_manager_user_id = EXCLUDED.organization_unit_manager_user_id,
        organization_unit_effective_from = EXCLUDED.organization_unit_effective_from, organization_unit_effective_to = NULL,
        organization_unit_is_active = true,
        organization_unit_metadata = EXCLUDED.organization_unit_metadata
  RETURNING organization_unit_id
) SELECT organization_unit_id AS id FROM ins;

INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_organization_units', id FROM nuova;

-- 3. I due uffici passano sotto la direzione (org_level come la 000455: profondità, meno uno nella DG).
UPDATE sys.sys_organization_units
   SET organization_unit_parent_id = (SELECT id FROM nuova),
       organization_unit_metadata = jsonb_set(organization_unit_metadata, '{org_level}', '"4"')
 WHERE organization_unit_id IN (SELECT id FROM un WHERE c IN ('UFF-ORG', 'UFF-PERS'));

-- 4. I posti nuovi: il capo della direzione e i due vacanti.
CREATE TEMP TABLE posti_nuovi ON COMMIT DROP AS
WITH ins AS (
  INSERT INTO sys.sys_positions (
    position_tenant_id, position_code, position_title, position_organization_unit_id, position_job_role_id,
    position_reports_to_position_id, position_criticality, position_is_active, position_effective_from, position_metadata)
  SELECT x.tenant, v.codice, v.titolo, v.unita, v.mansione, v.riporta, v.criticita, true, x.dal,
         jsonb_build_object('decisione', '2026-11-29', 'vacante', v.vacante)
    FROM ctx x CROSS JOIN LATERAL (VALUES
      ('POS-CMD-DIR-HR', 'Responsabile della Direzione Risorse Umane', (SELECT id FROM nuova),
       '163a63a0-e29c-4ad5-8b29-183a5817ace0'::uuid, (SELECT id FROM po WHERE c = 'POS-00000403'), 'MEDIUM', false),
      ('POS-UFF-PERS-ADPE-2', 'Addetto Amministrazione del Personale', (SELECT id FROM un WHERE c = 'UFF-PERS'),
       (SELECT mansione FROM po WHERE c = 'POS-UFF-PERS-ADPE-1'), (SELECT id FROM po WHERE c = 'POS-CMD-UFF-PERS'), 'LOW', true),
      ('POS-UFF-ORG-SPFO-2', 'Specialista Formazione e Sviluppo', (SELECT id FROM un WHERE c = 'UFF-ORG'),
       (SELECT mansione FROM po WHERE c = 'POS-UFF-ORG-SPFO-1'), (SELECT id FROM po WHERE c = 'POS-UFF-ORG-SPFO-1'), 'LOW', true)
    ) AS v(codice, titolo, unita, mansione, riporta, criticita, vacante)
  -- se una inversa precedente li ha spenti, gli stessi posti si riaccendono (il codice è unico per tenant)
  ON CONFLICT (position_tenant_id, position_code) DO UPDATE
    SET position_title = EXCLUDED.position_title, position_organization_unit_id = EXCLUDED.position_organization_unit_id,
        position_job_role_id = EXCLUDED.position_job_role_id, position_reports_to_position_id = EXCLUDED.position_reports_to_position_id,
        position_criticality = EXCLUDED.position_criticality, position_is_active = true,
        position_effective_from = EXCLUDED.position_effective_from, position_effective_to = NULL,
        position_metadata = EXCLUDED.position_metadata
  RETURNING position_id, position_code
) SELECT * FROM ins;

INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_positions', position_id FROM posti_nuovi;

-- 4b. I posti nuovi entrano negli stessi percorsi di carriera dei posti da cui discendono (il capo della direzione
--     in quelli dell'ufficio che Colombo dirigeva; i due vacanti in quelli dei loro gemelli): senza, gli obiettivi
--     di carriera di Colombo non sarebbero più raggiungibili (storia36 C5c).
CREATE TEMP TABLE percorsi_nuovi ON COMMIT DROP AS
WITH ins AS (
  INSERT INTO sys.sys_position_career_paths (position_id, position_career_path_tenant_id, career_path_id, position_career_path_metadata)
  SELECT n.position_id, c.position_career_path_tenant_id, c.career_path_id,
         jsonb_build_object('criterio', 'come il posto da cui discende', 'decisione', '2026-11-29')
    FROM posti_nuovi n
    JOIN (VALUES ('POS-CMD-DIR-HR', 'POS-CMD-UFF-PERS'), ('POS-UFF-PERS-ADPE-2', 'POS-UFF-PERS-ADPE-1'),
                 ('POS-UFF-ORG-SPFO-2', 'POS-UFF-ORG-SPFO-1')) AS m(nuovo, origine) ON m.nuovo = n.position_code
    JOIN sys.sys_positions po_o ON po_o.position_code = m.origine
     AND po_o.position_tenant_id = (SELECT tenant FROM ctx)
    JOIN sys.sys_position_career_paths c ON c.position_id = po_o.position_id
  ON CONFLICT DO NOTHING
  RETURNING position_career_path_id
) SELECT * FROM ins;

INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_position_career_paths', position_career_path_id FROM percorsi_nuovi;

-- 5. I due uffici riportano al nuovo responsabile di direzione.
UPDATE sys.sys_positions
   SET position_reports_to_position_id = (SELECT position_id FROM posti_nuovi WHERE position_code = 'POS-CMD-DIR-HR')
 WHERE position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1'));

-- 6. Le titolarità: finiscono le due assegnazioni che cambiano, ne nascono due. Una sola PRIMARY ACTIVE per persona.
UPDATE sys.sys_user_position_assignments
   SET user_position_assignment_end_date = (SELECT dal - 1 FROM ctx), user_position_assignment_status = 'ENDED',
       user_position_assignment_notes = coalesce(user_position_assignment_notes || ' | ', '') ||
         'chiusa il 2026-11-28: nuova Direzione Risorse Umane, la persona cambia posizione (decisione di Enzo del 2026-11-29)'
 WHERE user_position_assignment_id IN (SELECT assegnazione FROM tit WHERE posto IN ('POS-CMD-UFF-PERS', 'POS-UFF-PERS-ADPE-1'));

CREATE TEMP TABLE assegn_nuove ON COMMIT DROP AS
WITH ins AS (
  INSERT INTO sys.sys_user_position_assignments (
    user_position_assignment_tenant_id, user_position_assignment_user_id, user_position_assignment_position_id,
    user_position_assignment_kind, user_position_assignment_fte, user_position_assignment_start_date,
    user_position_assignment_status, user_position_assignment_notes, user_position_assignment_metadata, origine_dato)
  SELECT x.tenant, v.persona, v.posizione, 'PRIMARY', 1.000, x.dal, 'ACTIVE',
         'Direzione Risorse Umane: ' || v.nota || ' (decisione di Enzo del 2026-11-29)', '{}'::jsonb, 'MATERIALIZZAZIONE'
    FROM ctx x CROSS JOIN LATERAL (VALUES
      ((SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-PERS'),
       (SELECT position_id FROM posti_nuovi WHERE position_code = 'POS-CMD-DIR-HR'),
       'responsabile della direzione'),
      ((SELECT persona FROM tit WHERE posto = 'POS-UFF-PERS-ADPE-1'),
       (SELECT id FROM po WHERE c = 'POS-CMD-UFF-PERS'),
       'responsabile dell''ufficio')
    ) AS v(persona, posizione, nota)
  RETURNING user_position_assignment_id
) SELECT user_position_assignment_id AS id FROM ins;

INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_user_position_assignments', id FROM assegn_nuove;

-- 7. Ruoli di comando (ADR-0057 R2). Si registrano nel giornale prima di scrivere.
CREATE TEMP TABLE ruoli_da_concedere ON COMMIT DROP AS
SELECT t.persona, r.auth_role_id, r.auth_role_code,
       CASE r.auth_role_code WHEN 'MANAGER' THEN 'responsabile della Direzione Risorse Umane (unità con unità sotto)'
                             ELSE 'responsabile dell''Ufficio Amministrazione del Personale' END AS motivo
  FROM (VALUES ('POS-CMD-UFF-PERS', 'MANAGER'), ('POS-UFF-PERS-ADPE-1', 'TEAM_LEADER')) v(posto, ruolo)
  JOIN tit t ON t.posto = v.posto
  JOIN sys.sys_auth_roles r ON r.auth_role_code = v.ruolo
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles g
                    WHERE g.user_auth_role_user_id = t.persona AND g.user_auth_role_role_id = r.auth_role_id
                      AND g.user_auth_role_revoked_at IS NULL);

INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_user_auth_roles', g.user_auth_role_id, to_jsonb(g)
  FROM sys.sys_user_auth_roles g JOIN sys.sys_auth_roles r ON r.auth_role_id = g.user_auth_role_role_id
 WHERE g.user_auth_role_revoked_at IS NULL AND r.auth_role_code = 'TEAM_LEADER'
   AND g.user_auth_role_user_id = (SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-PERS');

WITH ins AS (
  INSERT INTO sys.sys_user_auth_roles (user_auth_role_user_id, user_auth_role_role_id, user_auth_role_tenant_id,
                                       user_auth_role_granted_by, user_auth_role_reason)
  SELECT c.persona, c.auth_role_id, x.tenant, (SELECT capo FROM un WHERE c = 'DIV-HR'),
         'Ruolo di comando atteso dall''organigramma dal 2026-11-29: ' || c.motivo || ' (decisione di Enzo, Direzione Risorse Umane).'
    FROM ctx x CROSS JOIN ruoli_da_concedere c
  RETURNING user_auth_role_id
)
INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_user_auth_roles', user_auth_role_id FROM ins;

-- Colombo non guida più un ufficio: TEAM_LEADER si revoca (non si cancella), MANAGER lo contiene.
UPDATE sys.sys_user_auth_roles g
   SET user_auth_role_revoked_at = clock_timestamp(), user_auth_role_revoked_by = (SELECT capo FROM un WHERE c = 'DIV-HR')
  FROM sys.sys_auth_roles r
 WHERE r.auth_role_id = g.user_auth_role_role_id AND r.auth_role_code = 'TEAM_LEADER'
   AND g.user_auth_role_revoked_at IS NULL
   AND g.user_auth_role_user_id = (SELECT persona FROM tit WHERE posto = 'POS-CMD-UFF-PERS');

-- 8. La storia dell'organigramma (riordino registrato del 2026-11-29: staging.storia36_riordini()).
WITH ins AS (
  INSERT INTO sys.sys_organization_unit_history (
    organization_unit_history_unit_id, organization_unit_history_tenant_id, organization_unit_history_change_type,
    organization_unit_history_old_value, organization_unit_history_new_value, organization_unit_history_effective_at,
    organization_unit_history_notes, organization_unit_history_actor_user_id)
  SELECT (SELECT id FROM nuova), x.tenant, 'CREATED', '{"exists": false}'::jsonb,
         jsonb_build_object('name', 'Direzione Risorse Umane', 'parent_name', 'Divisione Risorse Umane e Organizzazione'),
         (x.dal::timestamp AT TIME ZONE 'Europe/Rome'),
         'Nasce il presidio delle persone della banca: amministrazione del personale, sviluppo e formazione. La divisione ha ora due direzioni, Risorse Umane e Organizzazione e Processi.',
         (SELECT capo FROM un WHERE c = 'DIV-HR')
    FROM ctx x
  UNION ALL
  SELECT u.id, x.tenant, 'MOVED',
         jsonb_build_object('parent_name', 'Divisione Risorse Umane e Organizzazione'),
         jsonb_build_object('parent_name', 'Direzione Risorse Umane'),
         (x.dal::timestamp AT TIME ZONE 'Europe/Rome'),
         'L''ufficio passa sotto la nuova Direzione Risorse Umane.',
         (SELECT capo FROM un WHERE c = 'DIV-HR')
    FROM ctx x JOIN un u ON u.c IN ('UFF-ORG', 'UFF-PERS')
  RETURNING organization_unit_history_id
)
INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_organization_unit_history', organization_unit_history_id FROM ins;

-- 9. L'inglese dei testi nuovi (source LLM, come le altre corse). Le righe scritte qui sono del giornale.
CREATE TEMP TABLE en(entity_table text, entity_id uuid, field text, testo text) ON COMMIT DROP;
INSERT INTO en
SELECT 'sys_organization_units', (SELECT id FROM nuova), 'name', 'Human Resources Department'
UNION ALL SELECT 'sys_positions', position_id, 'title',
       CASE position_code WHEN 'POS-CMD-DIR-HR' THEN 'Head of Human Resources Department'
                          WHEN 'POS-UFF-PERS-ADPE-2' THEN 'Personnel Administration Clerk'
                          ELSE 'Training and Development Specialist' END
  FROM posti_nuovi;

INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), CASE WHEN t.reference_translation_id IS NULL THEN 'INSERT' ELSE 'UPDATE' END,
       'sys_reference_translations', coalesce(t.reference_translation_id, gen_random_uuid()),
       CASE WHEN t.reference_translation_id IS NULL
            THEN jsonb_build_object('entity_table', e.entity_table, 'entity_id', e.entity_id, 'field', e.field, 'locale', 'en')
            ELSE to_jsonb(t) END
  FROM en e LEFT JOIN sys.sys_reference_translations t
    ON t.entity_table = e.entity_table AND t.entity_id = e.entity_id AND t.field = e.field AND t.locale = 'en';

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT entity_table, entity_id, field, 'en', testo, 'LLM' FROM en
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
  SET text = EXCLUDED.text, source = 'LLM', updated_at = now()
  WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- 9b. Il grafo dell'organigramma attivo (sys_visualization_*): i tre posti nuovi hanno un nodo, una disposizione e un
-- arco REPORTS_TO; i riporti cambiati (capo ufficio personale e specialista formazione) puntano al nodo nuovo; il gruppo
-- DIV-HR diventa DIV-HRO. Il giornale registra le righe prima di scriverle; l'inversa le rimette o le toglie.
CREATE TEMP TABLE grafo ON COMMIT DROP AS
SELECT g.graph_id FROM sys.sys_visualization_graphs g
 WHERE g.graph_tenant_id = (SELECT tenant FROM ctx) AND g.graph_type = 'ORG_CHART' AND g.graph_is_active;
INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_visualization_nodes', n.node_id, to_jsonb(n)
  FROM sys.sys_visualization_nodes n
 WHERE n.node_graph_id IN (SELECT graph_id FROM grafo)
   AND (n.node_group_key = 'DIV-HR'
        OR (n.node_source_entity_type = 'POSITION' AND n.node_source_entity_id IN (SELECT id FROM po WHERE c = 'POS-UFF-ORG-SPFO-1')))
UNION ALL
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_visualization_edges', e.edge_id, to_jsonb(e)
  FROM sys.sys_visualization_edges e JOIN sys.sys_visualization_nodes s ON s.node_id = e.edge_source_node_id
 WHERE e.edge_graph_id IN (SELECT graph_id FROM grafo) AND e.edge_type = 'REPORTS_TO'
   AND s.node_source_entity_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1'));
UPDATE sys.sys_visualization_nodes SET node_group_key = 'DIV-HRO'
 WHERE node_graph_id IN (SELECT graph_id FROM grafo) AND node_group_key = 'DIV-HR';
-- lo specialista formazione e sviluppo ora ha un riporto diretto (il posto vacante): il suo nodo è MANAGER, come vuole la
-- regola dei tipi del grafo (ROOT senza capo, MANAGER con riporti, CONTRIBUTOR altrimenti; seeds/storia36/11_platform_config.sql).
UPDATE sys.sys_visualization_nodes SET node_type = 'MANAGER'
 WHERE node_graph_id IN (SELECT graph_id FROM grafo) AND node_source_entity_type = 'POSITION'
   AND node_source_entity_id IN (SELECT id FROM po WHERE c = 'POS-UFF-ORG-SPFO-1');
WITH nuovi AS (
  INSERT INTO sys.sys_visualization_nodes (node_graph_id, node_source_entity_type, node_source_entity_id, node_label,
                                           node_type, node_group_key, node_metadata)
  SELECT n.node_graph_id, 'POSITION', nv.position_id, nv.position_title,
         CASE WHEN EXISTS (SELECT 1 FROM sys.sys_positions f WHERE f.position_reports_to_position_id = nv.position_id)
              THEN 'MANAGER' ELSE 'CONTRIBUTOR' END,
         (SELECT o.organization_unit_code FROM sys.sys_organization_units o WHERE o.organization_unit_id = nv.position_organization_unit_id),
         n.node_metadata
    FROM (VALUES ('POS-CMD-UFF-PERS', 'POS-CMD-DIR-HR'), ('POS-UFF-PERS-ADPE-1', 'POS-UFF-PERS-ADPE-2'),
                 ('POS-UFF-ORG-SPFO-1', 'POS-UFF-ORG-SPFO-2')) AS m(modello, nuovo)
    JOIN po ON po.c = m.modello
    JOIN sys.sys_positions nv ON nv.position_code = m.nuovo AND nv.position_tenant_id = (SELECT tenant FROM ctx)
    JOIN sys.sys_visualization_nodes n ON n.node_source_entity_type = 'POSITION' AND n.node_source_entity_id = po.id
     AND n.node_graph_id IN (SELECT graph_id FROM grafo)
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_visualization_nodes x
                      WHERE x.node_graph_id = n.node_graph_id AND x.node_source_entity_id = nv.position_id)
  RETURNING node_id
)
INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_visualization_nodes', node_id FROM nuovi;
-- la disposizione (regola C11a(ii)): il nodo nuovo ha una posizione in ogni disposizione, accanto a quella del modello.
-- Cadono con il nodo alla sua cancellazione (chiave esterna ON DELETE CASCADE).
INSERT INTO sys.sys_visualization_node_layouts (layout_id, node_id, x, y, z, locked)
SELECT nl.layout_id, nv.node_id, nl.x + 40, nl.y + 40, nl.z, false
  FROM (VALUES ('POS-CMD-UFF-PERS', 'POS-CMD-DIR-HR'), ('POS-UFF-PERS-ADPE-1', 'POS-UFF-PERS-ADPE-2'),
               ('POS-UFF-ORG-SPFO-1', 'POS-UFF-ORG-SPFO-2')) AS m(modello, nuovo)
  JOIN po ON po.c = m.modello
  JOIN sys.sys_positions np ON np.position_code = m.nuovo AND np.position_tenant_id = (SELECT tenant FROM ctx)
  JOIN sys.sys_visualization_nodes old ON old.node_source_entity_type = 'POSITION' AND old.node_source_entity_id = po.id
   AND old.node_graph_id IN (SELECT graph_id FROM grafo)
  JOIN sys.sys_visualization_nodes nv ON nv.node_graph_id = old.node_graph_id AND nv.node_source_entity_id = np.position_id
  JOIN sys.sys_visualization_node_layouts nl ON nl.node_id = old.node_id
ON CONFLICT (layout_id, node_id) DO NOTHING;
-- i riporti cambiati puntano al nodo del loro nuovo capo
UPDATE sys.sys_visualization_edges e
   SET edge_target_node_id = t.node_id
  FROM sys.sys_visualization_nodes s, sys.sys_positions p, sys.sys_visualization_nodes t
 WHERE e.edge_graph_id IN (SELECT graph_id FROM grafo) AND e.edge_type = 'REPORTS_TO'
   AND s.node_id = e.edge_source_node_id AND p.position_id = s.node_source_entity_id
   AND p.position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1'))
   AND t.node_graph_id = e.edge_graph_id AND t.node_source_entity_id = p.position_reports_to_position_id;
WITH nuovi AS (
  INSERT INTO sys.sys_visualization_edges (edge_graph_id, edge_source_node_id, edge_target_node_id, edge_type)
  SELECT s.node_graph_id, s.node_id, t.node_id, 'REPORTS_TO'
    FROM sys.sys_positions nv
    JOIN sys.sys_visualization_nodes s ON s.node_source_entity_type = 'POSITION' AND s.node_source_entity_id = nv.position_id
     AND s.node_graph_id IN (SELECT graph_id FROM grafo)
    JOIN sys.sys_visualization_nodes t ON t.node_graph_id = s.node_graph_id AND t.node_source_entity_id = nv.position_reports_to_position_id
   WHERE nv.position_code IN ('POS-CMD-DIR-HR', 'POS-UFF-PERS-ADPE-2', 'POS-UFF-ORG-SPFO-2')
     AND nv.position_tenant_id = (SELECT tenant FROM ctx)
     AND NOT EXISTS (SELECT 1 FROM sys.sys_visualization_edges e WHERE e.edge_source_node_id = s.node_id AND e.edge_type = 'REPORTS_TO')
  RETURNING edge_id
)
INSERT INTO staging.rtl_direzione_risorse_umane_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_visualization_edges', edge_id FROM nuovi;

-- 10. L'organizzazione ghost si riforma sull'albero nuovo (il codice della divisione è cambiato).
CREATE TEMP TABLE riforma ON COMMIT DROP AS SELECT * FROM sys.sys_ghost_riforma((SELECT tenant FROM ctx));

-- Post-condizioni.
DO $$
DECLARE s record; n bigint; cresciute text;
BEGIN
  FOR s IN SELECT * FROM sentinelle_prima LOOP
    EXECUTE format('SELECT count(*) FROM sys.%I', s.vista) INTO n;
    IF n > s.n THEN cresciute := coalesce(cresciute || ', ', '') || s.vista || ' ' || s.n || '→' || n; END IF;
  END LOOP;
  IF cresciute IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: sentinelle cresciute: %', cresciute; END IF;
END $$;

DO $$
DECLARE peggiori int; difetti int; p record; i record;
BEGIN
  SELECT count(*) INTO peggiori FROM sys.fn_organization_integrity_violations() d
    JOIN regole_prima r ON r.regola = d.regola WHERE d.violazioni > r.violazioni;
  IF peggiori > 0 THEN RAISE EXCEPTION 'post-condizione: % regole dell''organigramma peggiorano', peggiori; END IF;
  SELECT count(*) INTO difetti FROM sys.v_tenant_processes_parent_defects;
  IF difetti > 0 THEN RAISE EXCEPTION 'post-condizione: % difetti fra processi e genitori', difetti; END IF;
  SELECT * INTO p FROM impronta_prima;
  SELECT
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_contract_id)) FROM sys.sys_user_contracts t) AS contratti,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t
      WHERE t.user_position_assignment_user_id NOT IN (SELECT persona FROM persone_toccate)) AS assegnazioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
      WHERE t.organization_unit_id NOT IN (SELECT id FROM un WHERE c IN ('DIV-HR', 'UFF-ORG', 'UFF-PERS'))
        AND t.organization_unit_id <> (SELECT id FROM nuova)) AS unita,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
      WHERE t.position_id NOT IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1'))
        AND t.position_id NOT IN (SELECT position_id FROM posti_nuovi)) AS posizioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_auth_role_id)) FROM sys.sys_user_auth_roles t
      WHERE t.user_auth_role_user_id NOT IN (SELECT persona FROM persone_toccate)) AS concessioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_id)) FROM sys.sys_tenant_processes t) AS processi
  INTO i;
  IF (p.persone, p.contratti, p.assegnazioni, p.unita, p.posizioni, p.concessioni, p.processi)
     IS DISTINCT FROM (i.persone, i.contratti, i.assegnazioni, i.unita, i.posizioni, i.concessioni, i.processi) THEN
    RAISE EXCEPTION 'post-condizione: è cambiato qualcosa fuori dal perimetro (persone %, contratti %, assegnazioni %, unità %, posizioni %, concessioni %, processi %)',
      p.persone = i.persone, p.contratti = i.contratti, p.assegnazioni = i.assegnazioni, p.unita = i.unita,
      p.posizioni = i.posizioni, p.concessioni = i.concessioni, p.processi = i.processi;
  END IF;
END $$;

-- Post-condizioni sulla forma: grafo, vacanze, albero, regole della storia.
DO $$
DECLARE n int; q record; rotte text;
BEGIN
  -- Il grafo: deve esserci, e i tre posti nuovi hanno un nodo in ogni grafo attivo (se il nodo modello manca la corsa si ferma,
  -- non lascia archi vecchi).
  SELECT count(*) INTO n FROM grafo;
  IF n = 0 THEN RAISE EXCEPTION 'post-condizione: nessun grafo ORG_CHART attivo per il tenant'; END IF;
  SELECT count(*) INTO n FROM grafo g CROSS JOIN posti_nuovi pn
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_visualization_nodes x
                      WHERE x.node_graph_id = g.graph_id AND x.node_source_entity_type = 'POSITION' AND x.node_source_entity_id = pn.position_id);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % posti nuovi senza nodo nel grafo (nodo modello mancante?)', n; END IF;
  -- ogni arco REPORTS_TO dei posti nuovi o toccati punta al nodo del riporto di oggi, e ogni posto nuovo ne ha uno
  SELECT count(*) INTO n
    FROM sys.sys_visualization_edges e
    JOIN sys.sys_visualization_nodes s ON s.node_id = e.edge_source_node_id
    JOIN sys.sys_visualization_nodes t ON t.node_id = e.edge_target_node_id
    JOIN sys.sys_positions pz ON pz.position_id = s.node_source_entity_id
   WHERE e.edge_graph_id IN (SELECT graph_id FROM grafo) AND e.edge_type = 'REPORTS_TO'
     AND (pz.position_id IN (SELECT position_id FROM posti_nuovi)
          OR pz.position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-UFF-PERS', 'POS-UFF-ORG-SPFO-1')))
     AND t.node_source_entity_id IS DISTINCT FROM pz.position_reports_to_position_id;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % archi del grafo non concordano con il riporto delle posizioni', n; END IF;
  SELECT count(*) INTO n FROM grafo g CROSS JOIN posti_nuovi pn
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_visualization_edges e JOIN sys.sys_visualization_nodes s ON s.node_id = e.edge_source_node_id
                      WHERE e.edge_graph_id = g.graph_id AND e.edge_type = 'REPORTS_TO' AND s.node_source_entity_id = pn.position_id);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % posti nuovi senza arco REPORTS_TO nel grafo', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_visualization_nodes x JOIN posti_nuovi pn ON pn.position_id = x.node_source_entity_id
    JOIN sys.sys_positions pz ON pz.position_id = pn.position_id
   WHERE x.node_graph_id IN (SELECT graph_id FROM grafo)
     AND x.node_group_key IS DISTINCT FROM (SELECT o.organization_unit_code FROM sys.sys_organization_units o WHERE o.organization_unit_id = pz.position_organization_unit_id);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % nodi nuovi nel gruppo sbagliato', n; END IF;

  -- I due posti vacanti esistono, sono attivi e non hanno titolare.
  SELECT count(*) INTO n FROM sys.sys_positions x
   WHERE x.position_code IN ('POS-UFF-PERS-ADPE-2', 'POS-UFF-ORG-SPFO-2') AND x.position_is_active AND x.position_job_role_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a WHERE a.user_position_assignment_position_id = x.position_id);
  IF n <> 2 THEN RAISE EXCEPTION 'post-condizione: attesi 2 posti vacanti, trovati %', n; END IF;

  -- La forma dell'albero.
  SELECT count(*) INTO n FROM sys.sys_organization_units
   WHERE organization_unit_parent_id = (SELECT id FROM un WHERE c = 'DIV-HR') AND organization_unit_is_active
     AND organization_unit_code IN ('DIR-HR', 'DIR-ORG');
  IF n <> 2 THEN RAISE EXCEPTION 'post-condizione: sotto la divisione attese DIR-HR e DIR-ORG, trovate % delle due', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_units
   WHERE organization_unit_parent_id = (SELECT id FROM nuova) AND organization_unit_is_active AND organization_unit_code IN ('UFF-ORG', 'UFF-PERS');
  IF n <> 2 THEN RAISE EXCEPTION 'post-condizione: sotto DIR-HR attesi UFF-ORG e UFF-PERS, trovati % dei due', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_positions
   WHERE position_reports_to_position_id = (SELECT position_id FROM posti_nuovi WHERE position_code = 'POS-CMD-DIR-HR') AND position_is_active;
  IF n <> 2 THEN RAISE EXCEPTION 'post-condizione: al responsabile della direzione devono riportare 2 posizioni, trovate %', n; END IF;

  -- Le regole della storia che passavano passano ancora.
  FOR q IN SELECT regola FROM storia_prima WHERE passa LOOP
    BEGIN
      EXECUTE 'SELECT staging.' || q.regola || '()';
    EXCEPTION WHEN OTHERS THEN
      rotte := coalesce(rotte || ', ', '') || q.regola || ' (' || SQLERRM || ')';
    END;
  END LOOP;
  IF rotte IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: regole della storia rotte: %', rotte; END IF;
END $$;

SELECT 'run_id' AS voce, run_id::text AS valore FROM ctx
UNION ALL SELECT 'righe nel giornale', count(*)::text FROM staging.rtl_direzione_risorse_umane_undo WHERE run_id = (SELECT run_id FROM ctx)
UNION ALL SELECT 'ghost aperte / chiuse', (SELECT aperte || ' / ' || chiuse FROM riforma);
SELECT d.regola, r.violazioni AS prima, d.violazioni AS dopo
  FROM sys.fn_organization_integrity_violations() d JOIN regole_prima r USING (regola) ORDER BY 1;
SELECT o.organization_unit_code AS unita, o.organization_unit_name AS nome, o.organization_unit_type AS tipo, pa.organization_unit_code AS padre,
       u.user_last_name || ', ' || u.user_first_name AS responsabile
  FROM sys.sys_organization_units o
  LEFT JOIN sys.sys_organization_units pa ON pa.organization_unit_id = o.organization_unit_parent_id
  LEFT JOIN sys.sys_users u ON u.user_id = o.organization_unit_manager_user_id
 WHERE o.organization_unit_code IN ('DIV-HRO', 'DIR-HR', 'DIR-ORG', 'UFF-ORG', 'UFF-PERS') AND o.organization_unit_is_active ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO. Conservare il run_id per l''inversa.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK). Per applicare: -v applica=1'
\endif
