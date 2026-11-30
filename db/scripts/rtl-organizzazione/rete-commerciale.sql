-- ============================================================================
-- RTL, la rete commerciale: le 10 filiali passano sotto la Direzione Rete Commerciale.
-- Decisione di Enzo del 2026-11-29 (thread «Riordinare la rete commerciale di RTL»): una filiale non sta
-- subito sotto una divisione, sta sotto una direzione; la Direzione Coordinamento Commerciale diventa
-- «Direzione Rete Commerciale» e ospita le filiali; Governo e Supporto Rete resta una direzione di servizio;
-- le due Aree restano spente e le loro ex responsabili diventano coordinatrici territoriali di staff.
-- FUORI CATENA: si lancia a mano, una volta, DOPO il deploy della 000274 emendata (BRANCH ammesso sotto DEPARTMENT).
--
--   psql -v ON_ERROR_STOP=1 [-v applica=1] -f db/scripts/rtl-organizzazione/rete-commerciale.sql
--
-- Senza -v applica=1 è una PROVA A SECCO: fa tutto, stampa le misure e chiude con ROLLBACK.
--
-- COSA FA (nessuna persona perde o cambia assegnazione: nessuna assegnazione si chiude o si apre)
--   1. DIR-COORD «Direzione Coordinamento Commerciale» diventa «Direzione Rete Commerciale»; il titolo del suo
--      responsabile prende la forma canonica (sys.fn_titolo_responsabile); il codice resta (identificatore stabile).
--   2. Le 10 filiali attive (BRANCH) sotto DIV-RETAIL passano sotto DIR-COORD; i 10 direttori di filiale riportano
--      al responsabile della Direzione Rete Commerciale invece che al responsabile della Divisione.
--   3. Le posizioni delle due ex responsabili d'area (POS-CMD-AREA-MI, POS-CMD-AREA-BSBG) passano nella
--      Direzione Rete Commerciale come «Coordinatore territoriale», riportano al responsabile della direzione,
--      senza unità sotto. Le due Aree restano spente (già chiuse l'11 novembre): non si toccano.
--   3bis. I due posti che le coordinatrici occupavano prima (responsabile consulenza di Milano Centro, responsabile
--      gestione cassa e pagamenti in Governo e Supporto Rete) restano nell'organigramma come posizioni VACANTI,
--      con lo stesso titolo, la stessa unità e lo stesso riporto: nessuno ci viene spostato (decisione del coordinatore).
--   4. Il responsabile della direzione ha ora unità attive sotto di sé: il ruolo di comando atteso passa da
--      TEAM_LEADER a MANAGER (sys.v_ruoli_di_comando_attesi): si concede MANAGER e si revoca TEAM_LEADER.
--   5. La storia dell'organigramma racconta la rinomina e i 10 spostamenti (regola C6c); l'inglese dei testi cambiati
--      (sys_reference_translations, come la 000517); i bacini di successione che portavano il titolo derivato.
--   5bis. Gli obiettivi di carriera che il riordino rende «non una crescita» (C5c(iv), al più 3) si ri-derivano con la
--      regola del seed (passo 3bis nel corpo), nel giornale.
--   6. Il grafo dell'organigramma attivo (sys_visualization_*) riflette etichette e riporti delle posizioni toccate.
--   Non tocca: persone, assegnazioni, utenze, mansioni (job role), contratti, centri di costo (non esistono per
--   unità), KPI, processi, progetti e squadre (si agganciano all'unità per id, che non cambia), il modello
--   adottato (blueprint, catalogo), gli scenari salvati (fotografie di prima), le Aree spente, la
--   Direzione Governo e Supporto Rete. Il Capo filiale ghost non cambia: serve le filiali sotto la Divisione
--   Retail a qualunque profondità (v_ghost_filiali_servite); si controlla l'impronta della derivazione.
--
-- GUARDIE (si ferma senza scrivere): la vista di annidamento ammette BRANCH sotto DEPARTMENT; DIR-COORD è attiva,
--   col nome atteso, sotto DIV-RETAIL, guidata dal titolare di POS-CMD-DIR-COORD; esattamente 10 filiali attive
--   sotto DIV-RETAIL, con i direttori che riportano al responsabile della divisione; i titolari delle due
--   posizioni d'area sono ACTIVE e le due Aree sono spente; il responsabile della direzione ha TEAM_LEADER attivo.
-- GIORNALE: staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga prima).
--   Per la storia «alla data» di storia36 (staging.storia36_riporto_at) il riporto di prima delle posizioni
--   cambiate va anche in staging.rtl_allinea_org_undo, solo se lì non c'è già.
-- INVERSA: db/scripts/rtl-organizzazione/rete-commerciale-inversa.sql -v run_id=<uuid>.
-- POST-CONDIZIONI: nessuna regola dell'organigramma peggiora; nessuna sentinella cresce; le regole della storia che
--   passavano passano ancora; assegnazioni, persone, ogni altra unità e posizione, ogni altro ruolo identici a prima
--   (impronta); conteggi di unità, posizioni, assegnazioni, persone uguali; la derivazione ghost è identica.
-- IDEMPOTENTE: una seconda corsa dice «GIÀ APPLICATO» ed esce. NIENTE CANCELLAZIONI.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif

SELECT EXISTS (SELECT 1 FROM sys.sys_organization_units
                WHERE organization_unit_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
                  AND organization_unit_code = 'DIR-COORD'
                  AND organization_unit_name = 'Direzione Rete Commerciale') AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: DIR-COORD si chiama già «Direzione Rete Commerciale». Niente da fare.'
  \quit
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.rtl_rete_commerciale_undo (
  undo_id      bigserial   PRIMARY KEY,
  run_id       uuid        NOT NULL,
  azione       varchar(8)  NOT NULL CHECK (azione IN ('INSERT', 'UPDATE')),
  tabella      text        NOT NULL,
  chiave       uuid        NOT NULL,
  riga_prima   jsonb,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);

LOCK TABLE sys.sys_organization_units, sys.sys_positions, sys.sys_user_auth_roles, sys.sys_succession_pools,
           sys.sys_visualization_nodes, sys.sys_visualization_edges IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id,
       (TIMESTAMP '2026-11-29 00:00' AT TIME ZONE 'Europe/Rome') AS dal;

CREATE TEMP TABLE un ON COMMIT DROP AS
SELECT organization_unit_code AS c, organization_unit_id AS id, organization_unit_name AS nome, organization_unit_type AS tipo,
       organization_unit_parent_id AS padre, organization_unit_manager_user_id AS capo, organization_unit_is_active AS att
  FROM sys.sys_organization_units WHERE organization_unit_tenant_id = (SELECT tenant FROM ctx);
CREATE TEMP TABLE po ON COMMIT DROP AS
SELECT position_code AS c, position_id AS id, position_title AS titolo, position_reports_to_position_id AS riporta,
       position_organization_unit_id AS unita
  FROM sys.sys_positions WHERE position_tenant_id = (SELECT tenant FROM ctx);
CREATE TEMP TABLE tit ON COMMIT DROP AS
SELECT p.c AS posto, a.user_position_assignment_user_id AS persona, u.user_last_name || ', ' || u.user_first_name AS nome, u.user_status AS stato
  FROM po p
  JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id = p.id
   AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
  JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id;

-- Le 10 filiali attive sotto la divisione e i loro direttori (posizione POS-CMD-<codice unità>).
CREATE TEMP TABLE fil ON COMMIT DROP AS
SELECT u.c AS unita, u.id AS unita_id, p.c AS posto, p.id AS posto_id
  FROM un u JOIN po p ON p.c = 'POS-CMD-' || u.c
 WHERE u.att AND u.tipo = 'BRANCH' AND u.padre = (SELECT id FROM un WHERE c = 'DIV-RETAIL');

CREATE TEMP TABLE coord(posto text, nuovo_it text, nuovo_en text) ON COMMIT DROP;
INSERT INTO coord VALUES
  ('POS-CMD-AREA-MI',   'Coordinatore territoriale Milano e Provincia', 'Territorial Coordinator, Milan and Province'),
  ('POS-CMD-AREA-BSBG', 'Coordinatore territoriale Brescia-Bergamo',    'Territorial Coordinator, Brescia-Bergamo');

DO $$
DECLARE n int;
BEGIN
  IF pg_get_viewdef('sys.v_organization_unit_integrity'::regclass) !~ '''BRANCH''::text,\s*''DEPARTMENT''::text' THEN
    RAISE EXCEPTION 'guardia: la vista di annidamento non ammette ancora BRANCH sotto DEPARTMENT (manca la 000274 emendata); niente scritto';
  END IF;
  IF to_regprocedure('sys.fn_titolo_responsabile(uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'guardia: manca la migrazione 000532';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM un d JOIN un p ON p.id = d.padre AND p.c = 'DIV-RETAIL'
                  WHERE d.c = 'DIR-COORD' AND d.att AND d.tipo = 'DEPARTMENT' AND d.nome = 'Direzione Coordinamento Commerciale') THEN
    RAISE EXCEPTION 'guardia: DIR-COORD non è attiva, col nome atteso, sotto DIV-RETAIL; niente scritto';
  END IF;
  IF (SELECT count(*) FROM fil) <> 10 THEN
    RAISE EXCEPTION 'guardia: attese 10 filiali attive sotto DIV-RETAIL con il loro direttore, trovate %; niente scritto', (SELECT count(*) FROM fil);
  END IF;
  SELECT count(*) INTO n FROM fil f JOIN po p ON p.id = f.posto_id
   WHERE p.riporta IS DISTINCT FROM (SELECT id FROM po WHERE c = 'POS-00000436') OR p.unita IS DISTINCT FROM f.unita_id;
  IF n > 0 THEN RAISE EXCEPTION 'guardia: % direttori di filiale non riportano al responsabile della divisione o non stanno nella loro filiale; niente scritto', n; END IF;
  IF NOT EXISTS (SELECT 1 FROM tit WHERE posto = 'POS-00000436' AND stato = 'ACTIVE')
     OR NOT EXISTS (SELECT 1 FROM un WHERE c = 'DIV-RETAIL' AND capo = (SELECT persona FROM tit WHERE posto = 'POS-00000436')) THEN
    RAISE EXCEPTION 'guardia: il responsabile della divisione non è il titolare attivo di POS-00000436; niente scritto';
  END IF;
  IF (SELECT count(*) FROM tit WHERE posto = 'POS-CMD-DIR-COORD' AND stato = 'ACTIVE') <> 1
     OR (SELECT capo FROM un WHERE c = 'DIR-COORD') IS DISTINCT FROM (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD') THEN
    RAISE EXCEPTION 'guardia: DIR-COORD non è guidata dal titolare attivo di POS-CMD-DIR-COORD; niente scritto';
  END IF;
  IF (SELECT count(*) FROM tit WHERE posto IN ('POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG') AND stato = 'ACTIVE') <> 2
     OR EXISTS (SELECT 1 FROM un WHERE c IN ('AREA-MI', 'AREA-BSBG') AND att) THEN
    RAISE EXCEPTION 'guardia: le due posizioni d''area non hanno ciascuna un titolare attivo, oppure un''Area è riaccesa; niente scritto';
  END IF;
  -- un codice già presente ma spento (l'inversa non cancella) si riaccende al passo 2bis; uno attivo ferma lo script
  IF EXISTS (SELECT 1 FROM sys.sys_positions x WHERE x.position_code IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1')
                AND x.position_tenant_id = (SELECT tenant FROM ctx) AND x.position_is_active) THEN
    RAISE EXCEPTION 'guardia: i codici delle due posizioni vacanti esistono già e sono attivi; niente scritto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM po WHERE c = 'POS-FIL-MI-CEN-CASS-2') OR NOT EXISTS (SELECT 1 FROM po WHERE c = 'POS-FIL-MI-SEM-CONS-1')
     OR NOT EXISTS (SELECT 1 FROM un WHERE c = 'DIR-RETE' AND att) THEN
    RAISE EXCEPTION 'guardia: mancano le posizioni da cui si ricavano i due posti vacanti; niente scritto';
  END IF;
  IF EXISTS (SELECT 1 FROM un WHERE att AND padre IN (SELECT id FROM un WHERE c IN ('AREA-MI', 'AREA-BSBG'))) THEN
    RAISE EXCEPTION 'guardia: un''Area spenta ha unità attive sotto di sé; niente scritto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles g JOIN sys.sys_auth_roles r ON r.auth_role_id = g.user_auth_role_role_id
                  WHERE g.user_auth_role_user_id = (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD')
                    AND r.auth_role_code = 'TEAM_LEADER' AND g.user_auth_role_revoked_at IS NULL) THEN
    RAISE EXCEPTION 'guardia: il responsabile della direzione non ha TEAM_LEADER attivo; niente scritto';
  END IF;
END $$;

-- Misure prima: le regole dell'organigramma, le regole della storia, le sentinelle, le impronte, i conteggi.
CREATE TEMP TABLE regole_prima ON COMMIT DROP AS SELECT * FROM sys.fn_organization_integrity_violations();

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

CREATE TEMP TABLE unita_toccate ON COMMIT DROP AS
SELECT id FROM un WHERE c = 'DIR-COORD' UNION SELECT unita_id FROM fil;
CREATE TEMP TABLE posizioni_toccate ON COMMIT DROP AS
SELECT id FROM po WHERE c IN ('POS-CMD-DIR-COORD', 'POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG') UNION SELECT posto_id FROM fil
UNION -- chi riportava alle due coordinatrici (passo 2ter): finisce nel giornale ed esce dall'impronta
SELECT p.position_id FROM sys.sys_positions p
 WHERE p.position_reports_to_position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG'));

CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS SELECT
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
    WHERE t.organization_unit_id NOT IN (SELECT id FROM unita_toccate)) AS unita,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
    WHERE t.position_id NOT IN (SELECT id FROM posizioni_toccate)
      AND t.position_code NOT IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1')) AS posizioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_auth_role_id)) FROM sys.sys_user_auth_roles t
    WHERE t.user_auth_role_user_id <> (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD')) AS ruoli_altri,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
    WHERE t.organization_unit_code IN ('AREA-MI', 'AREA-BSBG', 'DIR-RETE')) AS aree_e_servizio,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.ghost_code)) FROM (SELECT ghost_level, ghost_kind, ghost_code, ghost_name, source_type FROM sys.v_ghost_units_derivate) t) AS ghost,
  (SELECT count(*) FROM sys.sys_organization_units) AS n_unita,
  (SELECT count(*) FROM sys.sys_positions WHERE position_code NOT IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1')) AS n_posizioni,
  (SELECT count(*) FROM sys.sys_user_position_assignments) AS n_assegnazioni,
  (SELECT count(*) FROM sys.sys_users) AS n_persone;

-- Giornale, prima di ogni scrittura.
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_organization_units', o.organization_unit_id, to_jsonb(o)
  FROM sys.sys_organization_units o WHERE o.organization_unit_id IN (SELECT id FROM unita_toccate)
UNION ALL
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_positions', p.position_id, to_jsonb(p)
  FROM sys.sys_positions p WHERE p.position_id IN (SELECT id FROM posizioni_toccate);

-- La storia «alla data» di storia36 legge il riporto di prima da qui: si aggiunge solo se manca.
DO $$
BEGIN
  IF to_regclass('staging.rtl_allinea_org_undo') IS NOT NULL THEN
    INSERT INTO staging.rtl_allinea_org_undo (tabella, chiave, riga)
    SELECT 'sys_positions', p.position_id, to_jsonb(p)
      FROM sys.sys_positions p WHERE p.position_id IN (SELECT id FROM posizioni_toccate)
    ON CONFLICT (tabella, chiave) DO NOTHING;
  END IF;
END $$;

-- 1. La direzione prende il nome nuovo; l'inglese prima, perché il titolo inglese del responsabile lo contiene.
UPDATE sys.sys_organization_units
   SET organization_unit_name = 'Direzione Rete Commerciale', updated_at = now()
 WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'DIR-COORD');

CREATE TEMP TABLE en(entity_table text, entity_id uuid, field text, testo text) ON COMMIT DROP;
INSERT INTO en VALUES ('sys_organization_units', (SELECT id FROM un WHERE c = 'DIR-COORD'), 'name', 'Commercial Network Department');

-- 2. Le 10 filiali sotto la direzione; i direttori riportano al suo responsabile.
UPDATE sys.sys_organization_units
   SET organization_unit_parent_id = (SELECT id FROM un WHERE c = 'DIR-COORD'), updated_at = now()
 WHERE organization_unit_id IN (SELECT unita_id FROM fil);
UPDATE sys.sys_positions
   SET position_reports_to_position_id = (SELECT id FROM po WHERE c = 'POS-CMD-DIR-COORD'), updated_at = now()
 WHERE position_id IN (SELECT posto_id FROM fil);

-- 2bis. I due posti lasciati liberi dalle coordinatrici restano come posizioni vacanti (stesso titolo, unità e riporto di prima).
CREATE TEMP TABLE vacanti ON COMMIT DROP AS
SELECT v.nuovo_codice, v.job_da, p.position_title AS titolo, p.position_organization_unit_id AS unita,
       p.position_reports_to_position_id AS riporta, p.position_criticality AS criticita, p.position_effective_from AS dal,
       t.text AS titolo_en
  FROM (VALUES ('POS-FIL-MI-CEN-CONS-9', 'POS-CMD-AREA-MI',   'POS-FIL-MI-SEM-CONS-1'),
               ('POS-DIR-RETE-GCPA-1',  'POS-CMD-AREA-BSBG', 'POS-FIL-MI-CEN-CASS-2')) AS v(nuovo_codice, vecchio, job_da)
  JOIN sys.sys_positions p ON p.position_code = v.vecchio AND p.position_tenant_id = (SELECT tenant FROM ctx)
  LEFT JOIN sys.sys_reference_translations t ON t.entity_table = 'sys_positions' AND t.entity_id = p.position_id
       AND t.field = 'title' AND t.locale = 'en';
-- un posto vacante non ha titolare: nessuna assegnazione si crea
-- le posizioni spente da una corsa inversa precedente si riaccendono (stesso codice), le altre si creano
WITH ria AS (
  UPDATE sys.sys_positions x
     SET position_title = v.titolo, position_organization_unit_id = v.unita, position_reports_to_position_id = v.riporta,
         position_job_role_id = (SELECT position_job_role_id FROM sys.sys_positions WHERE position_code = v.job_da AND position_tenant_id = (SELECT tenant FROM ctx)),
         position_criticality = v.criticita, position_is_active = true, position_effective_from = v.dal, position_effective_to = NULL,
         updated_at = now()
    FROM vacanti v
   WHERE x.position_code = v.nuovo_codice AND x.position_tenant_id = (SELECT tenant FROM ctx) AND NOT x.position_is_active
  RETURNING x.position_id
)
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_positions', position_id FROM ria;
WITH ins AS (
  INSERT INTO sys.sys_positions (position_tenant_id, position_code, position_title, position_organization_unit_id,
                                 position_job_role_id, position_reports_to_position_id, position_criticality,
                                 position_is_active, position_effective_from)
  SELECT (SELECT tenant FROM ctx), v.nuovo_codice, v.titolo, v.unita,
         (SELECT position_job_role_id FROM sys.sys_positions WHERE position_code = v.job_da AND position_tenant_id = (SELECT tenant FROM ctx)),
         v.riporta, v.criticita, true, v.dal
    FROM vacanti v
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_positions e WHERE e.position_code = v.nuovo_codice AND e.position_tenant_id = (SELECT tenant FROM ctx))
  RETURNING position_id
)
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_positions', position_id FROM ins;


-- 2ter. Chi riportava alle due coordinatrici riporta al posto vacante corrispondente (stessa unità di prima, nessun orfano).
UPDATE sys.sys_positions s
   SET position_reports_to_position_id = nv.position_id, updated_at = now()
  FROM (VALUES ('POS-CMD-AREA-MI', 'POS-FIL-MI-CEN-CONS-9'), ('POS-CMD-AREA-BSBG', 'POS-DIR-RETE-GCPA-1')) AS m(vecchio, nuovo)
  JOIN po ON po.c = m.vecchio
  JOIN sys.sys_positions nv ON nv.position_code = m.nuovo AND nv.position_tenant_id = (SELECT tenant FROM ctx)
 WHERE s.position_reports_to_position_id = po.id;

-- 3. Le due coordinatrici territoriali: stessa posizione (il codice è un identificatore stabile), nuova casa e nuovo titolo.
UPDATE sys.sys_positions p
   SET position_organization_unit_id = (SELECT id FROM un WHERE c = 'DIR-COORD'),
       position_title = c.nuovo_it,
       position_reports_to_position_id = (SELECT id FROM po WHERE c = 'POS-CMD-DIR-COORD'),
       updated_at = now()
  FROM coord c WHERE p.position_id = (SELECT id FROM po WHERE po.c = c.posto);

-- Il titolo del responsabile della direzione: forma canonica; il titolo di prima resta in position_title_original.
UPDATE sys.sys_positions
   SET position_title_original = coalesce(position_title_original, position_title),
       position_title = sys.fn_titolo_responsabile((SELECT id FROM un WHERE c = 'DIR-COORD'), 'it'),
       updated_at = now()
 WHERE position_id = (SELECT id FROM po WHERE c = 'POS-CMD-DIR-COORD');

-- 3bis. Gli obiettivi di carriera che il riordino rende «non una crescita» (regola C5c(iv)).
-- Le filiali scendono di un livello sotto la direzione: un obiettivo «vice di filiale -> direttore di filiale» il cui
-- vice non riporta al proprio direttore (caso di ignazio.orlando) non è più un gradino in su. Si ri-derivano con la
-- regola del seed (db/seeds/storia36/05_career.sql, righe 184-211), come fece la 000277 l'8/8: stesso percorso di
-- carriera, il gradino immediatamente superiore, mestiere diverso, qualcuno ci lavora; la chiave contiene il bersaglio
-- e si ricalcola. Il giornale tiene la riga di prima; l'inversa la rimette. Guardia: al più 3 righe, e per ognuna un
-- bersaglio; altrimenti si ferma senza scrivere.
CREATE OR REPLACE FUNCTION pg_temp.h(t text) RETURNS int LANGUAGE sql IMMUTABLE AS
$fn$ SELECT ('x'||substr(md5(t),1,8))::bit(32)::int & 2147483647 $fn$;
CREATE TEMP TABLE prof ON COMMIT DROP AS
WITH RECURSIVE disc AS (
  SELECT p.position_id, 0 AS livello FROM sys.sys_positions p
   WHERE p.position_tenant_id = (SELECT tenant FROM ctx) AND p.position_reports_to_position_id IS NULL
  UNION ALL
  SELECT p.position_id, d.livello + 1 FROM sys.sys_positions p
    JOIN disc d ON d.position_id = p.position_reports_to_position_id
   WHERE p.position_tenant_id = (SELECT tenant FROM ctx)
)
SELECT position_id, min(livello) AS livello FROM disc GROUP BY 1;
CREATE TEMP TABLE rotti ON COMMIT DROP AS
SELECT t.user_target_position_id AS tid, t.user_target_position_user_id AS uid,
       a.user_position_assignment_position_id AS pos
  FROM sys.sys_user_target_positions t
  JOIN sys.sys_user_position_assignments a
    ON a.user_position_assignment_user_id = t.user_target_position_user_id
   AND a.user_position_assignment_kind = 'PRIMARY' AND a.user_position_assignment_status = 'ACTIVE'
  JOIN sys.sys_positions p_ora  ON p_ora.position_id  = a.user_position_assignment_position_id
  JOIN sys.sys_positions p_meta ON p_meta.position_id = t.user_target_position_position_id
  LEFT JOIN prof l_ora  ON l_ora.position_id  = p_ora.position_id
  LEFT JOIN prof l_meta ON l_meta.position_id = p_meta.position_id
 WHERE t.user_target_position_tenant_id = (SELECT tenant FROM ctx)
   AND t.user_target_position_review_status <> 'REJECTED'
   AND (l_meta.livello IS NULL OR l_ora.livello IS NULL OR l_meta.livello >= l_ora.livello
     OR p_meta.position_title = p_ora.position_title
     OR NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a2
                     WHERE a2.user_position_assignment_position_id = p_meta.position_id
                       AND a2.user_position_assignment_status = 'ACTIVE'));
CREATE TEMP TABLE bersaglio ON COMMIT DROP AS
WITH cand AS (
  SELECT r.uid, r.tid, pcp_meta.position_id AS target,
         row_number() OVER (PARTITION BY r.tid ORDER BY lm.livello DESC, pg_temp.h(r.uid::text || pcp_meta.position_id::text)) AS rango
    FROM rotti r
    JOIN prof l_ora ON l_ora.position_id = r.pos
    JOIN sys.sys_position_career_paths pcp_ora ON pcp_ora.position_id = r.pos
     AND pcp_ora.position_career_path_metadata->>'storia36' = 'C5'
    JOIN sys.sys_position_career_paths pcp_meta ON pcp_meta.career_path_id = pcp_ora.career_path_id
     AND pcp_meta.position_id <> r.pos AND pcp_meta.position_career_path_metadata->>'storia36' = 'C5'
    JOIN prof lm ON lm.position_id = pcp_meta.position_id
    JOIN sys.sys_positions p_meta ON p_meta.position_id = pcp_meta.position_id
    JOIN sys.sys_positions p_ora  ON p_ora.position_id  = r.pos
   WHERE lm.livello < l_ora.livello AND p_meta.position_title <> p_ora.position_title
     AND EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                  WHERE a.user_position_assignment_position_id = pcp_meta.position_id
                    AND a.user_position_assignment_status = 'ACTIVE'))
SELECT tid, uid, target,
       uuid_generate_v5('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'STORIA36::C5::TARGET::' || uid || '::' || target) AS id_nuovo
  FROM cand WHERE rango = 1;
DO $$
DECLARE n_r int; n_b int;
BEGIN
  SELECT count(*) INTO n_r FROM rotti;
  SELECT count(*) INTO n_b FROM bersaglio;
  IF n_r > 3 THEN RAISE EXCEPTION 'guardia: % obiettivi di carriera rotti dal riordino (attesi al più 3); niente scritto', n_r; END IF;
  IF n_b <> n_r THEN RAISE EXCEPTION 'guardia: % obiettivi rotti ma % bersagli ri-derivabili; niente scritto', n_r, n_b; END IF;
  IF EXISTS (SELECT 1 FROM bersaglio b JOIN sys.sys_user_target_positions x ON x.user_target_position_id = b.id_nuovo) THEN
    RAISE EXCEPTION 'guardia: la persona ha già una riga con il bersaglio ri-derivato; niente scritto';
  END IF;
END $$;
-- la chiave del giornale è la chiave NUOVA; la riga di prima porta la vecchia
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_user_target_positions', b.id_nuovo, to_jsonb(t)
  FROM sys.sys_user_target_positions t JOIN bersaglio b ON b.tid = t.user_target_position_id;
UPDATE sys.sys_user_target_positions t
   SET user_target_position_position_id = b.target, user_target_position_id = b.id_nuovo
  FROM bersaglio b WHERE t.user_target_position_id = b.tid;

-- 4. L'inglese dei testi cambiati, in due passate: prima il nome inglese della direzione e i titoli delle coordinatrici,
--    poi il titolo inglese del responsabile, che contiene il nome inglese della direzione (sys.fn_titolo_responsabile).
INSERT INTO en SELECT 'sys_positions', (SELECT id FROM po WHERE po.c = c.posto), 'title', c.nuovo_en FROM coord c;
INSERT INTO en SELECT 'sys_positions', n.position_id, 'title', v.titolo_en
  FROM vacanti v JOIN sys.sys_positions n ON n.position_code = v.nuovo_codice AND n.position_tenant_id = (SELECT tenant FROM ctx)
 WHERE v.titolo_en IS NOT NULL;

INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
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

TRUNCATE en;
INSERT INTO en VALUES ('sys_positions', (SELECT id FROM po WHERE c = 'POS-CMD-DIR-COORD'), 'title',
                       sys.fn_titolo_responsabile((SELECT id FROM un WHERE c = 'DIR-COORD'), 'en'));
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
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

-- 5. I bacini di successione che portavano il titolo derivato (regola C5l della storia).
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_succession_pools', sp.succession_pool_id, to_jsonb(sp)
  FROM sys.sys_succession_pools sp JOIN po ON po.id = sp.succession_pool_position_id
 WHERE po.c IN ('POS-CMD-DIR-COORD', 'POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG')
   AND sp.succession_pool_name = 'Successione — ' || po.titolo;
UPDATE sys.sys_succession_pools sp
   SET succession_pool_name = 'Successione — ' || p.position_title, updated_at = now()
  FROM po JOIN sys.sys_positions p ON p.position_id = po.id
 WHERE po.id = sp.succession_pool_position_id AND po.c IN ('POS-CMD-DIR-COORD', 'POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG')
   AND sp.succession_pool_name = 'Successione — ' || po.titolo;

-- 6. La storia dell'organigramma (regola C6c: l'ultimo esito è il nome e il padre di oggi). Righe della corsa.
WITH ins AS (
  INSERT INTO sys.sys_organization_unit_history (
    organization_unit_history_unit_id, organization_unit_history_tenant_id, organization_unit_history_change_type,
    organization_unit_history_old_value, organization_unit_history_new_value, organization_unit_history_effective_at,
    organization_unit_history_notes, organization_unit_history_actor_user_id)
  SELECT (SELECT id FROM un WHERE c = 'DIR-COORD'), x.tenant, 'RENAMED',
         jsonb_build_object('name', 'Direzione Coordinamento Commerciale'),
         jsonb_build_object('name', 'Direzione Rete Commerciale'), x.dal,
         'Guida le filiali: la rete commerciale dipende da una direzione, non direttamente dalla divisione (decisione di Enzo del 2026-11-29).',
         (SELECT capo FROM un WHERE c = 'DIV-RETAIL')
    FROM ctx x
  UNION ALL
  SELECT f.unita_id, x.tenant, 'MOVED',
         jsonb_build_object('parent_name', (SELECT nome FROM un WHERE c = 'DIV-RETAIL')),
         jsonb_build_object('parent_name', 'Direzione Rete Commerciale'), x.dal,
         'La filiale passa sotto la Direzione Rete Commerciale: una filiale sta sotto una direzione, non sotto una divisione.',
         (SELECT capo FROM un WHERE c = 'DIV-RETAIL')
    FROM ctx x CROSS JOIN fil f
  RETURNING organization_unit_history_id
)
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_organization_unit_history', organization_unit_history_id FROM ins;

-- 7. Il ruolo di comando atteso: chi guida una direzione con unità attive sotto è MANAGER, non TEAM_LEADER.
WITH ins AS (
  INSERT INTO sys.sys_user_auth_roles (user_auth_role_user_id, user_auth_role_role_id, user_auth_role_tenant_id,
                                       user_auth_role_granted_by, user_auth_role_reason)
  SELECT t.persona, r.auth_role_id, x.tenant, (SELECT capo FROM un WHERE c = 'DIV-RETAIL'),
         'Responsabile della Direzione Rete Commerciale dal 2026-11-29: ha le filiali sotto di sé, ruolo di comando atteso MANAGER.'
    FROM ctx x JOIN tit t ON t.posto = 'POS-CMD-DIR-COORD'
    JOIN sys.sys_auth_roles r ON r.auth_role_code = 'MANAGER'
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles g
                      WHERE g.user_auth_role_user_id = t.persona AND g.user_auth_role_role_id = r.auth_role_id
                        AND g.user_auth_role_revoked_at IS NULL)
  RETURNING user_auth_role_id
)
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_user_auth_roles', user_auth_role_id FROM ins;

INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_user_auth_roles', g.user_auth_role_id, to_jsonb(g)
  FROM sys.sys_user_auth_roles g JOIN sys.sys_auth_roles r ON r.auth_role_id = g.user_auth_role_role_id
 WHERE g.user_auth_role_user_id = (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD')
   AND r.auth_role_code = 'TEAM_LEADER' AND g.user_auth_role_revoked_at IS NULL;
UPDATE sys.sys_user_auth_roles g SET user_auth_role_revoked_at = clock_timestamp()
  FROM sys.sys_auth_roles r
 WHERE r.auth_role_id = g.user_auth_role_role_id AND r.auth_role_code = 'TEAM_LEADER' AND g.user_auth_role_revoked_at IS NULL
   AND g.user_auth_role_user_id = (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD');

-- 8. Il grafo dell'organigramma attivo: etichette, gruppo e riporti delle posizioni toccate.
CREATE TEMP TABLE grafo ON COMMIT DROP AS
SELECT g.graph_id FROM sys.sys_visualization_graphs g
 WHERE g.graph_tenant_id = (SELECT tenant FROM ctx) AND g.graph_type = 'ORG_CHART' AND g.graph_is_active;
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_visualization_nodes', n.node_id, to_jsonb(n)
  FROM sys.sys_visualization_nodes n
 WHERE n.node_graph_id IN (SELECT graph_id FROM grafo) AND n.node_source_entity_type = 'POSITION'
   AND n.node_source_entity_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-DIR-COORD', 'POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG'))
UNION ALL
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_visualization_edges', e.edge_id, to_jsonb(e)
  FROM sys.sys_visualization_edges e JOIN sys.sys_visualization_nodes s ON s.node_id = e.edge_source_node_id
 WHERE e.edge_graph_id IN (SELECT graph_id FROM grafo) AND e.edge_type = 'REPORTS_TO'
   AND s.node_source_entity_id IN (SELECT id FROM posizioni_toccate);
-- 8a. I due posti vacanti hanno un nodo nel grafo (copia di quello della coordinatrice di prima: tipo, gruppo e metadati)
-- e un arco REPORTS_TO verso il nodo di chi riportava alla coordinatrice; senza nodo gli archi dei loro subordinati
-- resterebbero puntati alla coordinatrice. Il giornale registra le righe nuove; l'inversa le toglie dopo aver rimesso gli archi.
WITH nuovi AS (
  INSERT INTO sys.sys_visualization_nodes (node_graph_id, node_source_entity_type, node_source_entity_id, node_label,
                                           node_type, node_group_key, node_metadata)
  SELECT n.node_graph_id, 'POSITION', nv.position_id, nv.position_title, n.node_type, n.node_group_key, n.node_metadata
    FROM (VALUES ('POS-CMD-AREA-MI', 'POS-FIL-MI-CEN-CONS-9'), ('POS-CMD-AREA-BSBG', 'POS-DIR-RETE-GCPA-1')) AS m(vecchio, nuovo)
    JOIN po ON po.c = m.vecchio
    JOIN sys.sys_positions nv ON nv.position_code = m.nuovo AND nv.position_tenant_id = (SELECT tenant FROM ctx)
    JOIN sys.sys_visualization_nodes n ON n.node_source_entity_type = 'POSITION' AND n.node_source_entity_id = po.id
     AND n.node_graph_id IN (SELECT graph_id FROM grafo)
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_visualization_nodes x
                      WHERE x.node_graph_id = n.node_graph_id AND x.node_source_entity_id = nv.position_id)
  RETURNING node_id
)
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_visualization_nodes', node_id FROM nuovi;
-- la disposizione: il nodo nuovo ha una posizione in ogni disposizione del grafo (regola C11a(ii)), accanto a quella della coordinatrice
INSERT INTO sys.sys_visualization_node_layouts (layout_id, node_id, x, y, z, locked)
SELECT nl.layout_id, nv.node_id, nl.x + 40, nl.y + 40, nl.z, false
  FROM (VALUES ('POS-CMD-AREA-MI', 'POS-FIL-MI-CEN-CONS-9'), ('POS-CMD-AREA-BSBG', 'POS-DIR-RETE-GCPA-1')) AS m(vecchio, nuovo)
  JOIN po ON po.c = m.vecchio
  JOIN sys.sys_positions np ON np.position_code = m.nuovo AND np.position_tenant_id = (SELECT tenant FROM ctx)
  JOIN sys.sys_visualization_nodes old ON old.node_source_entity_type = 'POSITION' AND old.node_source_entity_id = po.id
   AND old.node_graph_id IN (SELECT graph_id FROM grafo)
  JOIN sys.sys_visualization_nodes nv ON nv.node_graph_id = old.node_graph_id AND nv.node_source_entity_id = np.position_id
  JOIN sys.sys_visualization_node_layouts nl ON nl.node_id = old.node_id
ON CONFLICT (layout_id, node_id) DO NOTHING;
-- (l'inversa toglie i nodi nuovi e le loro disposizioni cadono con loro: la chiave esterna è ON DELETE CASCADE)
WITH nuovi AS (
  INSERT INTO sys.sys_visualization_edges (edge_graph_id, edge_source_node_id, edge_target_node_id, edge_type)
  SELECT s.node_graph_id, s.node_id, t.node_id, 'REPORTS_TO'
    FROM sys.sys_positions nv
    JOIN sys.sys_visualization_nodes s ON s.node_source_entity_type = 'POSITION' AND s.node_source_entity_id = nv.position_id
     AND s.node_graph_id IN (SELECT graph_id FROM grafo)
    JOIN sys.sys_visualization_nodes t ON t.node_graph_id = s.node_graph_id AND t.node_source_entity_id = nv.position_reports_to_position_id
   WHERE nv.position_code IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1') AND nv.position_tenant_id = (SELECT tenant FROM ctx)
     AND NOT EXISTS (SELECT 1 FROM sys.sys_visualization_edges e WHERE e.edge_source_node_id = s.node_id AND e.edge_type = 'REPORTS_TO')
  RETURNING edge_id
)
INSERT INTO staging.rtl_rete_commerciale_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_visualization_edges', edge_id FROM nuovi;

UPDATE sys.sys_visualization_nodes n
   SET node_label = p.position_title,
       node_group_key = CASE WHEN po.c IN ('POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG') THEN 'DIR-COORD' ELSE n.node_group_key END
  FROM sys.sys_positions p JOIN po ON po.id = p.position_id
 WHERE n.node_graph_id IN (SELECT graph_id FROM grafo) AND n.node_source_entity_type = 'POSITION'
   AND n.node_source_entity_id = p.position_id AND po.c IN ('POS-CMD-DIR-COORD', 'POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG');
UPDATE sys.sys_visualization_edges e
   SET edge_target_node_id = t.node_id
  FROM sys.sys_visualization_nodes s, sys.sys_positions p, sys.sys_visualization_nodes t
 WHERE e.edge_graph_id IN (SELECT graph_id FROM grafo) AND e.edge_type = 'REPORTS_TO'
   AND s.node_id = e.edge_source_node_id AND p.position_id = s.node_source_entity_id
   AND p.position_id IN (SELECT id FROM posizioni_toccate)
   AND t.node_graph_id = e.edge_graph_id AND t.node_source_entity_id = p.position_reports_to_position_id;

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
DECLARE peggiori int; p record; i record; q record; n int; rotte text;
BEGIN
  SELECT count(*) INTO peggiori FROM sys.fn_organization_integrity_violations() d
    JOIN regole_prima r ON r.regola = d.regola WHERE d.violazioni > r.violazioni;
  IF peggiori > 0 THEN RAISE EXCEPTION 'post-condizione: % regole dell''organigramma peggiorano', peggiori; END IF;

  -- Le regole della storia che passavano passano ancora. C6a(ii) può restare rossa SOLO perché il registro dei
  -- riordini (staging.storia36_riordini, in verify-storia36.sql) conosce il 2026-11-29 dopo il deploy.
  FOR q IN SELECT regola FROM storia_prima WHERE passa LOOP
    BEGIN
      EXECUTE 'SELECT staging.' || q.regola || '()';
    EXCEPTION WHEN OTHERS THEN
      IF q.regola = 'storia36_check_c6a' AND SQLERRM LIKE '%C6a(ii)%'
         AND SQLERRM NOT LIKE '%C6a:%' AND SQLERRM NOT LIKE '%C6a(iii)%' AND SQLERRM NOT LIKE '%C6a(iv)%'
         AND NOT (staging.storia36_riordini() @> ARRAY[DATE '2026-11-29']) THEN
        RAISE NOTICE 'C6a(ii): il registro dei riordini non ha ancora il 2026-11-29 (si registra con verify-storia36.sql del deploy)';
      ELSE
        rotte := coalesce(rotte || ', ', '') || q.regola || ' (' || SQLERRM || ')';
      END IF;
    END;
  END LOOP;
  IF rotte IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: regole della storia rotte: %', rotte; END IF;

  SELECT * INTO p FROM impronta_prima;
  SELECT
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
      WHERE t.organization_unit_id NOT IN (SELECT id FROM unita_toccate)) AS unita,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
      WHERE t.position_id NOT IN (SELECT id FROM posizioni_toccate)
        AND t.position_code NOT IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1')) AS posizioni,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_auth_role_id)) FROM sys.sys_user_auth_roles t
      WHERE t.user_auth_role_user_id <> (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD')) AS ruoli_altri,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
      WHERE t.organization_unit_code IN ('AREA-MI', 'AREA-BSBG', 'DIR-RETE')) AS aree_e_servizio,
    (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.ghost_code)) FROM (SELECT ghost_level, ghost_kind, ghost_code, ghost_name, source_type FROM sys.v_ghost_units_derivate) t) AS ghost,
    (SELECT count(*) FROM sys.sys_organization_units) AS n_unita,
    (SELECT count(*) FROM sys.sys_positions WHERE position_code NOT IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1')) AS n_posizioni,
    (SELECT count(*) FROM sys.sys_user_position_assignments) AS n_assegnazioni,
    (SELECT count(*) FROM sys.sys_users) AS n_persone
  INTO i;
  IF (p.assegnazioni, p.persone, p.unita, p.posizioni, p.ruoli_altri, p.aree_e_servizio, p.ghost, p.n_unita, p.n_posizioni, p.n_assegnazioni, p.n_persone)
     IS DISTINCT FROM
     (i.assegnazioni, i.persone, i.unita, i.posizioni, i.ruoli_altri, i.aree_e_servizio, i.ghost, i.n_unita, i.n_posizioni, i.n_assegnazioni, i.n_persone) THEN
    RAISE EXCEPTION 'post-condizione: è cambiato qualcosa fuori dal perimetro (assegnazioni %, persone %, unità %, posizioni %, ruoli altri %, aree e servizio %, ghost %, conteggi % % % %)',
      p.assegnazioni = i.assegnazioni, p.persone = i.persone, p.unita = i.unita, p.posizioni = i.posizioni, p.ruoli_altri = i.ruoli_altri,
      p.aree_e_servizio = i.aree_e_servizio, p.ghost = i.ghost, p.n_unita = i.n_unita, p.n_posizioni = i.n_posizioni,
      p.n_assegnazioni = i.n_assegnazioni, p.n_persone = i.n_persone;
  END IF;

  -- I due posti vacanti esistono, sono attivi e non hanno titolare.
  SELECT count(*) INTO n FROM sys.sys_positions x
   WHERE x.position_code IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1') AND x.position_is_active
     AND x.position_job_role_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a WHERE a.user_position_assignment_position_id = x.position_id);
  IF n <> 2 THEN RAISE EXCEPTION 'post-condizione: attesi 2 posti vacanti, trovati %', n; END IF;

  SELECT count(*) INTO n FROM sys.sys_positions
   WHERE position_reports_to_position_id IN (SELECT id FROM po WHERE c IN ('POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG'));
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % posizioni riportano ancora a una coordinatrice territoriale', n; END IF;

  -- Il grafo concorda con le posizioni: ogni arco REPORTS_TO di una posizione toccata o vacante punta al nodo del suo riporto di oggi.
  SELECT count(*) INTO n
    FROM sys.sys_visualization_edges e
    JOIN sys.sys_visualization_nodes s ON s.node_id = e.edge_source_node_id
    JOIN sys.sys_visualization_nodes t ON t.node_id = e.edge_target_node_id
    JOIN sys.sys_positions pz ON pz.position_id = s.node_source_entity_id
   WHERE e.edge_graph_id IN (SELECT graph_id FROM grafo) AND e.edge_type = 'REPORTS_TO'
     AND (pz.position_id IN (SELECT position_id FROM sys.sys_positions WHERE position_code IN ('POS-FIL-MI-CEN-CONS-9', 'POS-DIR-RETE-GCPA-1'))
          OR pz.position_id IN (SELECT id FROM posizioni_toccate))
     AND t.node_source_entity_id IS DISTINCT FROM pz.position_reports_to_position_id;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % archi del grafo non concordano con il riporto delle posizioni', n; END IF;

  -- La forma nuova dell'albero.
  SELECT count(*) INTO n FROM sys.sys_organization_units
   WHERE organization_unit_parent_id = (SELECT id FROM un WHERE c = 'DIR-COORD') AND organization_unit_is_active AND organization_unit_type = 'BRANCH';
  IF n <> 10 THEN RAISE EXCEPTION 'post-condizione: sotto la Direzione Rete Commerciale attese 10 filiali, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_units
   WHERE organization_unit_parent_id = (SELECT id FROM un WHERE c = 'DIV-RETAIL') AND organization_unit_is_active;
  IF n <> 2 THEN RAISE EXCEPTION 'post-condizione: sotto la Divisione Retail attese 2 direzioni, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_positions
   WHERE position_reports_to_position_id = (SELECT id FROM po WHERE c = 'POS-CMD-DIR-COORD') AND position_is_active
     AND position_id IN (SELECT posto_id FROM fil UNION SELECT id FROM po WHERE c IN ('POS-CMD-AREA-MI', 'POS-CMD-AREA-BSBG'));
  IF n <> 12 THEN RAISE EXCEPTION 'post-condizione: al responsabile della direzione devono riportare 12 posizioni (10 direttori e 2 coordinatrici), trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.v_ruoli_di_comando_attesi a
    JOIN sys.sys_user_auth_roles g ON g.user_auth_role_user_id = a.user_id AND g.user_auth_role_revoked_at IS NULL
    JOIN sys.sys_auth_roles r ON r.auth_role_id = g.user_auth_role_role_id AND r.auth_role_code = a.ruolo
   WHERE a.user_id = (SELECT persona FROM tit WHERE posto = 'POS-CMD-DIR-COORD') AND a.ruolo = 'MANAGER';
  IF n <> 1 THEN RAISE EXCEPTION 'post-condizione: il responsabile della direzione non ha il ruolo MANAGER atteso'; END IF;
END $$;

SELECT 'run_id' AS voce, run_id::text AS valore FROM ctx
UNION ALL SELECT 'righe nel giornale', count(*)::text FROM staging.rtl_rete_commerciale_undo WHERE run_id = (SELECT run_id FROM ctx);
SELECT d.regola, r.violazioni AS prima, d.violazioni AS dopo
  FROM sys.fn_organization_integrity_violations() d JOIN regole_prima r USING (regola) ORDER BY 1;
SELECT o.organization_unit_code AS unita, o.organization_unit_name AS nome, o.organization_unit_type AS tipo, pa.organization_unit_code AS padre,
       u.user_last_name || ', ' || u.user_first_name AS responsabile
  FROM sys.sys_organization_units o
  JOIN sys.sys_organization_units pa ON pa.organization_unit_id = o.organization_unit_parent_id
  LEFT JOIN sys.sys_users u ON u.user_id = o.organization_unit_manager_user_id
 WHERE pa.organization_unit_code IN ('DIV-RETAIL', 'DIR-COORD') AND o.organization_unit_is_active ORDER BY 4, 1;
SELECT p.position_code, p.position_title, r.position_code AS riporta_a
  FROM sys.sys_positions p LEFT JOIN sys.sys_positions r ON r.position_id = p.position_reports_to_position_id
 WHERE p.position_id IN (SELECT id FROM posizioni_toccate) ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO. Conservare il run_id per l''inversa.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK). Per applicare: -v applica=1'
\endif
