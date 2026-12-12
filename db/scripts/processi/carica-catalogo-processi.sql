-- ============================================================================
-- Carica su RTL Bank i 21 processi del catalogo del datastore, con i sottoprocessi, le attivita',
-- la partecipazione delle unita' e l'inglese (piano 125 del datastore, voce V10; scelte confermate da
-- Enzo l'8/12/2026 alle 03:31 UTC: «processi: confermo le cinque scelte, procedi ... via al rilascio»).
-- FUORI CATENA: non e' una migrazione e non gira al deploy. Si lancia a mano dalla radice del repo:
--
--   psql -v ON_ERROR_STOP=1 -f db/scripts/processi/carica-catalogo-processi.sql
--
-- I dati vengono da catalogo/dati-catalogo-processi.sql, generato da catalogo/genera_dati.py dal
-- catalogo del datastore (src/carico/catalogo_processi: processi/NN.json, en/NN.json).
--
-- COSA SCRIVE (solo tenant RTL_BANK):
--   1. I 21 processi di primo livello (stesso codice, stesso id): nome, descrizione (= finalita'),
--      responsabile (il posto della scheda, se l'unita' lo ha), metadati: la scheda intera in
--      metadata.scheda e la provenienza in metadata.catalogo. Le chiavi di metadati che c'erano restano.
--   2. I 136 sottoprocessi: i 26 che RTL ha gia' (P.., ORG..) si aggiornano tenendo l'id; i 110 nuovi si
--      inseriscono (origine IMPORT). Un sottoprocesso con un responsabile «Filiali» non ha un posto unico:
--      il responsabile resta vuoto e la scheda lo dice.
--   3. Le 698 attivita': ogni attivita' del catalogo e' una riga del suo sottoprocesso. Le 131 attivita'
--      APQC di oggi si riusano dove il codice APQC coincide o sta sullo stesso ramo (stesso id, quindi le
--      fasi dei progetti che le citano restano collegate); quelle che non trovano posto si cancellano,
--      salvo se citate da regole, richieste, deleghe o fasi di progetto: allora restano come sono.
--      Esecutore: il posto con quel titolo nell'unita' (POSIZIONE); per le Filiali il ruolo (RUOLO) e
--      nessuna unita'; se il posto manca, nessun esecutore e metadata.esecutore_mancante.
--   4. La partecipazione delle unita' ai 21 processi (sys_organization_unit_processes) come la scheda:
--      il responsabile OWNER, le altre CONTRIBUTOR, CONSULTED o INFORMED; «Filiali» = le dieci filiali.
--      Le righe di unita' fuori dalla scheda si cancellano con le loro partecipazioni di persona
--      (cascata); una riga doppia della stessa unita' passa prima i suoi partecipanti alla riga tenuta. Le partecipazioni di persona OWNER seguono il ruolo della riga; una riga che diventa
--      OWNER riceve il posto responsabile come partecipante OWNER, se non ne ha uno attivo.
--   5. L'inglese (sys_reference_translations, source LLM) di nome e descrizione dei processi e del nome
--      delle attivita' scritte qui: la traduzione segue il testo (il glossario dell'API cerca per testo).
--
-- GUARDIA (stessa transazione, tabelle bloccate): il tenant c'e'; i 21 codici di primo livello ci sono e
-- sono attivi; ogni sottoprocesso attivo di RTL e' nel catalogo; ogni unita' citata esiste ed e' attiva;
-- ogni sottoprocesso esistente ha nel catalogo lo stesso genitore. Altrimenti si ferma senza scrivere.
-- GIORNALE: staging.catalogo_processi_undo (riga di prima per ogni riga toccata, per corsa).
-- DUBBI: staging.catalogo_processi_dubbi (posti mancanti, righe di unita' non scrivibili).
-- INVERSA: carica-catalogo-processi-inversa.sql (rimette l'ultima corsa).
-- POST-CONDIZIONI (RAISE se false): il catalogo c'e' tutto e una volta sola; richieste, regole, progetti,
-- fasi e gli altri tenant identici a prima; le cinque sentinelle di 000462 a zero; inglese presente.
-- IDEMPOTENTE: la seconda passata non trova niente da cambiare e non scrive nel giornale.
-- ============================================================================
\set ON_ERROR_STOP on
BEGIN;

LOCK TABLE sys.sys_tenant_processes, sys.sys_tenant_process_steps, sys.sys_organization_unit_processes,
           sys.sys_process_participants, sys.sys_reference_translations IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE sys.sys_tenant_process_activity_rules, sys.sys_approval_requests, sys.sys_user_delegations,
           sys.sys_project_phases, sys.sys_projects IN SHARE MODE;

CREATE TABLE IF NOT EXISTS staging.catalogo_processi_undo (
  undo_id      bigserial PRIMARY KEY,
  run_id       uuid        NOT NULL,
  tabella      varchar(64) NOT NULL,
  riga_id      uuid        NOT NULL,
  azione       varchar(16) NOT NULL CHECK (azione IN ('CREA', 'MODIFICA', 'CANCELLA')),
  prima        jsonb,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);
CREATE INDEX IF NOT EXISTS catalogo_processi_undo_run_idx ON staging.catalogo_processi_undo (run_id);
CREATE TABLE IF NOT EXISTS staging.catalogo_processi_dubbi (
  run_id        uuid        NOT NULL,
  oggetto       varchar(128) NOT NULL,
  motivo        text        NOT NULL,
  registrato_il timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (run_id, oggetto)
);

\ir catalogo/dati-catalogo-processi.sql

CREATE TEMP TABLE corsa ON COMMIT DROP AS
SELECT gen_random_uuid() AS run_id,
       (SELECT tenant_id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK') AS tenant_id;

-- ---------------------------------------------------------------------------
-- Impronte di cio' che NON deve cambiare.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS
SELECT 'richieste' AS cosa, count(*) n, coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.approval_request_id)), '') h
  FROM sys.sys_approval_requests t
UNION ALL SELECT 'regole', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_activity_rule_id)), '')
  FROM sys.sys_tenant_process_activity_rules t
UNION ALL SELECT 'deleghe', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_delegation_id)), '')
  FROM sys.sys_user_delegations t
UNION ALL SELECT 'progetti', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.project_id)), '')
  FROM sys.sys_projects t
UNION ALL SELECT 'fasi', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.project_phase_id)), '')
  FROM sys.sys_project_phases t
UNION ALL SELECT 'processi altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_id)), '')
  FROM sys.sys_tenant_processes t WHERE t.tenant_process_tenant_id <> (SELECT tenant_id FROM corsa)
UNION ALL SELECT 'attivita altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_step_id)), '')
  FROM sys.sys_tenant_process_steps t WHERE t.tenant_process_step_tenant_id <> (SELECT tenant_id FROM corsa)
UNION ALL SELECT 'unita di processo altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_process_id)), '')
  FROM sys.sys_organization_unit_processes t WHERE t.org_unit_process_tenant_id <> (SELECT tenant_id FROM corsa)
UNION ALL SELECT 'partecipanti altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.process_participant_id)), '')
  FROM sys.sys_process_participants t WHERE t.process_participant_tenant_id <> (SELECT tenant_id FROM corsa);

-- ---------------------------------------------------------------------------
-- Risoluzione: unita', posti, ruoli delle filiali, processi esistenti.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE unita ON COMMIT DROP AS
SELECT u.organization_unit_code AS codice, u.organization_unit_id AS id
  FROM sys.sys_organization_units u
 WHERE u.organization_unit_tenant_id = (SELECT tenant_id FROM corsa) AND u.organization_unit_is_active;

CREATE TEMP TABLE filiali ON COMMIT DROP AS
SELECT codice, id FROM unita WHERE codice LIKE 'FIL-%';

-- Un posto per (unita', titolo): il primo per codice fra quelli attivi.
CREATE TEMP TABLE posto ON COMMIT DROP AS
SELECT DISTINCT ON (u.codice, p.position_title) u.codice AS unita, p.position_title AS titolo, p.position_id AS id
  FROM sys.sys_positions p JOIN unita u ON u.id = p.position_organization_unit_id
 WHERE p.position_tenant_id = (SELECT tenant_id FROM corsa) AND p.position_is_active
 ORDER BY u.codice, p.position_title, p.position_code, p.position_id;

-- Per le filiali, il ruolo piu' frequente fra i posti con quel titolo.
CREATE TEMP TABLE ruolo_filiale ON COMMIT DROP AS
SELECT DISTINCT ON (titolo) titolo, job_role_id
  FROM (SELECT p.position_title AS titolo, p.position_job_role_id AS job_role_id, count(*) AS n
          FROM sys.sys_positions p JOIN filiali f ON f.id = p.position_organization_unit_id
         WHERE p.position_is_active AND p.position_job_role_id IS NOT NULL
         GROUP BY 1, 2) x
 ORDER BY titolo, n DESC, job_role_id;

CREATE TEMP TABLE esistenti ON COMMIT DROP AS
SELECT tp.tenant_process_code AS codice, tp.tenant_process_id AS id, tp.tenant_process_level AS livello,
       par.tenant_process_code AS padre, tp.tenant_process_is_active AS attivo
  FROM sys.sys_tenant_processes tp
  LEFT JOIN sys.sys_tenant_processes par ON par.tenant_process_id = tp.tenant_process_parent_id
 WHERE tp.tenant_process_tenant_id = (SELECT tenant_id FROM corsa);

-- ---------------------------------------------------------------------------
-- GUARDIA
-- ---------------------------------------------------------------------------
DO $$
DECLARE n int; elenco text;
BEGIN
  IF (SELECT tenant_id FROM corsa) IS NULL THEN RAISE EXCEPTION 'guardia: il tenant RTL_BANK non esiste'; END IF;
  SELECT count(*) INTO n FROM cat_proc WHERE livello = 1;
  IF n <> 21 THEN RAISE EXCEPTION 'guardia: il catalogo ha % processi di primo livello, attesi 21', n; END IF;
  SELECT string_agg(c.codice, ', ') INTO elenco FROM cat_proc c
    LEFT JOIN esistenti e ON e.codice = c.codice AND e.livello = 1 AND e.attivo
   WHERE c.livello = 1 AND e.id IS NULL;
  IF elenco IS NOT NULL THEN RAISE EXCEPTION 'guardia: processi del catalogo che RTL non ha attivi al primo livello: %', elenco; END IF;
  SELECT string_agg(e.codice, ', ') INTO elenco FROM esistenti e
    LEFT JOIN cat_proc c ON c.codice = e.codice AND c.livello = 2
   WHERE e.livello = 2 AND e.attivo AND c.codice IS NULL;
  IF elenco IS NOT NULL THEN RAISE EXCEPTION 'guardia: sottoprocessi di RTL che il catalogo non conosce: %', elenco; END IF;
  SELECT string_agg(e.codice || ' (' || coalesce(e.padre, '-') || ' -> ' || c.padre || ')', ', ') INTO elenco
    FROM esistenti e JOIN cat_proc c ON c.codice = e.codice
   WHERE c.livello = 2 AND (e.livello <> 2 OR e.padre IS DISTINCT FROM c.padre);
  IF elenco IS NOT NULL THEN RAISE EXCEPTION 'guardia: sottoprocessi con un genitore diverso dal catalogo: %', elenco; END IF;
  SELECT string_agg(DISTINCT x.u, ', ') INTO elenco FROM (
      SELECT resp_unita u FROM cat_proc UNION SELECT unita FROM cat_att UNION SELECT unita FROM cat_part) x
    LEFT JOIN unita un ON un.codice = x.u
   WHERE x.u <> 'FILIALI' AND un.id IS NULL;
  IF elenco IS NOT NULL THEN RAISE EXCEPTION 'guardia: unita'' del catalogo che RTL non ha attive: %', elenco; END IF;
  SELECT count(*) INTO n FROM filiali;
  IF n = 0 THEN RAISE EXCEPTION 'guardia: RTL non ha filiali attive (FIL-*)'; END IF;
  RAISE NOTICE 'guardia superata: 21 processi, % sottoprocessi nel catalogo (% gia'' in RTL), % attivita'', % filiali',
    (SELECT count(*) FROM cat_proc WHERE livello = 2),
    (SELECT count(*) FROM cat_proc c JOIN esistenti e ON e.codice = c.codice WHERE c.livello = 2),
    (SELECT count(*) FROM cat_att), n;
END $$;

-- ---------------------------------------------------------------------------
-- 1-2. Processi e sottoprocessi
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE voluto_proc ON COMMIT DROP AS
SELECT c.codice, c.livello, c.padre, c.nome, c.descrizione, c.nome_en, c.descrizione_en,
       CASE WHEN c.resp_unita = 'FILIALI' THEN NULL ELSE po.id END AS owner_id,
       c.resp_unita, c.resp_posizione,
       c.metadata || jsonb_build_object('catalogo', jsonb_build_object(
         'fonte', 'heuresys-datastore src/carico/catalogo_processi', 'commit', (SELECT commit_datastore FROM cat_info),
         'script', 'db/scripts/processi/carica-catalogo-processi.sql')) AS metadata
  FROM cat_proc c
  LEFT JOIN posto po ON po.unita = c.resp_unita AND po.titolo = c.resp_posizione;

INSERT INTO staging.catalogo_processi_dubbi (run_id, oggetto, motivo)
SELECT (SELECT run_id FROM corsa), 'processo ' || codice,
       'responsabile senza posto in RTL: ' || resp_unita || ' / ' || coalesce(resp_posizione, '-')
  FROM voluto_proc WHERE owner_id IS NULL;

-- Giornale prima della modifica: solo le righe che cambiano davvero.
CREATE TEMP TABLE proc_da_modificare ON COMMIT DROP AS
SELECT tp.tenant_process_id AS id, v.*
  FROM voluto_proc v
  JOIN sys.sys_tenant_processes tp
    ON tp.tenant_process_tenant_id = (SELECT tenant_id FROM corsa) AND tp.tenant_process_code = v.codice
 WHERE tp.tenant_process_name IS DISTINCT FROM v.nome
    OR tp.tenant_process_description IS DISTINCT FROM v.descrizione
    OR (v.owner_id IS NOT NULL AND tp.tenant_process_owner_position_id IS DISTINCT FROM v.owner_id)
    OR (v.owner_id IS NULL AND v.resp_unita = 'FILIALI' AND tp.tenant_process_owner_position_id IS NOT NULL)
    OR NOT (tp.tenant_process_metadata @> (v.metadata - 'catalogo'))
    OR NOT tp.tenant_process_is_active;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_tenant_processes', tp.tenant_process_id, 'MODIFICA', to_jsonb(tp)
  FROM sys.sys_tenant_processes tp JOIN proc_da_modificare d ON d.id = tp.tenant_process_id;

UPDATE sys.sys_tenant_processes tp
   SET tenant_process_name = d.nome,
       tenant_process_description = d.descrizione,
       tenant_process_owner_position_id = CASE WHEN d.owner_id IS NOT NULL THEN d.owner_id
                                               WHEN d.resp_unita = 'FILIALI' THEN NULL
                                               ELSE tp.tenant_process_owner_position_id END,
       tenant_process_metadata = tp.tenant_process_metadata || d.metadata,
       tenant_process_is_active = true
  FROM proc_da_modificare d
 WHERE tp.tenant_process_id = d.id;

CREATE TEMP TABLE proc_creati ON COMMIT DROP AS
WITH nuovi AS (
  INSERT INTO sys.sys_tenant_processes
    (tenant_process_tenant_id, tenant_process_code, tenant_process_name, tenant_process_description,
     tenant_process_owner_position_id, tenant_process_is_active, tenant_process_metadata, origine_dato,
     tenant_process_parent_id, tenant_process_level)
  SELECT (SELECT tenant_id FROM corsa), v.codice, v.nome, v.descrizione, v.owner_id, true, v.metadata, 'IMPORT',
         (SELECT p.tenant_process_id FROM sys.sys_tenant_processes p
           WHERE p.tenant_process_tenant_id = (SELECT tenant_id FROM corsa) AND p.tenant_process_code = v.padre), 2
    FROM voluto_proc v
   WHERE v.livello = 2
     AND NOT EXISTS (SELECT 1 FROM sys.sys_tenant_processes x
                      WHERE x.tenant_process_tenant_id = (SELECT tenant_id FROM corsa) AND x.tenant_process_code = v.codice)
  RETURNING tenant_process_id
) SELECT tenant_process_id AS id FROM nuovi;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione)
SELECT (SELECT run_id FROM corsa), 'sys_tenant_processes', id, 'CREA' FROM proc_creati;

-- Gli id dei processi del catalogo, dopo la scrittura.
CREATE TEMP TABLE pid ON COMMIT DROP AS
SELECT tp.tenant_process_code AS codice, tp.tenant_process_id AS id
  FROM sys.sys_tenant_processes tp JOIN cat_proc c ON c.codice = tp.tenant_process_code
 WHERE tp.tenant_process_tenant_id = (SELECT tenant_id FROM corsa);

-- ---------------------------------------------------------------------------
-- 3. Attivita'
-- ---------------------------------------------------------------------------
-- Le attivita' di RTL e i loro legami. «citata_forte»: regole, richieste, deleghe (le sentinelle
-- vogliono attivita' e processo coerenti, quindi non si spostano e non si cambiano).
CREATE TEMP TABLE passi ON COMMIT DROP AS
SELECT st.tenant_process_step_id AS id, st.tenant_process_step_code AS codice,
       tp.tenant_process_code AS processo, coalesce(par.tenant_process_code, tp.tenant_process_code) AS l1,
       st.tenant_process_step_ordinal AS ordinale,
       (EXISTS (SELECT 1 FROM sys.sys_tenant_process_activity_rules r WHERE r.tenant_process_activity_rule_step_id = st.tenant_process_step_id)
        OR EXISTS (SELECT 1 FROM sys.sys_approval_requests a WHERE a.approval_request_tenant_process_step_id = st.tenant_process_step_id)
        OR EXISTS (SELECT 1 FROM sys.sys_user_delegations d WHERE d.user_delegation_tenant_process_step_id = st.tenant_process_step_id)) AS citata_forte,
       EXISTS (SELECT 1 FROM sys.sys_project_phases f WHERE f.project_phase_process_step_id = st.tenant_process_step_id) AS citata_fase,
       NULL::text AS attivita
  FROM sys.sys_tenant_process_steps st
  JOIN sys.sys_tenant_processes tp ON tp.tenant_process_id = st.tenant_process_step_process_id
  LEFT JOIN sys.sys_tenant_processes par ON par.tenant_process_id = tp.tenant_process_parent_id
 WHERE st.tenant_process_step_tenant_id = (SELECT tenant_id FROM corsa);

-- Abbinamento attivita' di oggi -> attivita' del catalogo, una a una, nello stesso processo di primo
-- livello. Livelli: 0 stesso codice del catalogo nel suo sottoprocesso (seconda passata); 1 stesso codice
-- APQC; 2 il catalogo e' un ramo sotto; 3 il catalogo e' il ramo sopra; 4 stessi primi tre livelli APQC.
DO $$
DECLARE lv int; s record; a record; ok boolean;
BEGIN
  -- livello 0
  UPDATE passi p SET attivita = c.codice
    FROM cat_att c
   WHERE p.codice = c.codice AND p.processo = c.sotto AND NOT p.citata_forte;
  FOR lv IN 1..4 LOOP
    FOR s IN SELECT * FROM passi WHERE attivita IS NULL AND NOT citata_forte ORDER BY l1, ordinale, codice LOOP
      FOR a IN SELECT c.* FROM cat_att c JOIN cat_proc sp ON sp.codice = c.sotto
                WHERE c.l1 = s.l1 AND NOT EXISTS (SELECT 1 FROM passi q WHERE q.attivita = c.codice)
                ORDER BY sp.ordine, c.ordine LOOP
        SELECT bool_or(CASE lv
                 WHEN 1 THEN x = s.codice
                 WHEN 2 THEN x LIKE s.codice || '.%'
                 WHEN 3 THEN s.codice LIKE x || '.%'
                 ELSE array_length(string_to_array(x, '.'), 1) >= 3 AND array_length(string_to_array(s.codice, '.'), 1) >= 3
                      AND (string_to_array(x, '.'))[1:3] = (string_to_array(s.codice, '.'))[1:3] END)
          INTO ok FROM unnest(a.apqc) x;
        IF ok THEN
          UPDATE passi SET attivita = a.codice WHERE id = s.id;
          EXIT;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;

CREATE TEMP TABLE voluto_att ON COMMIT DROP AS
SELECT c.codice, c.ordine, c.nome, c.nome_en, sp.id AS processo_id,
       CASE WHEN c.unita = 'FILIALI' THEN NULL ELSE u.id END AS unita_id,
       CASE WHEN c.unita = 'FILIALI' AND rf.job_role_id IS NOT NULL THEN 'RUOLO'
            WHEN c.unita <> 'FILIALI' AND po.id IS NOT NULL THEN 'POSIZIONE' END AS tipo_esecutore,
       CASE WHEN c.unita <> 'FILIALI' THEN po.id END AS posto_id,
       CASE WHEN c.unita = 'FILIALI' THEN rf.job_role_id END AS ruolo_id,
       CASE WHEN c.agente THEN 'ASSISTITO_AI' ELSE 'PERSONA' END AS natura,
       c.ore, c.ingressi, c.uscite,
       c.metadata || jsonb_build_object('apqc', coalesce(c.apqc[1], ''), 'sottoprocesso', c.sotto)
         || CASE WHEN (c.unita = 'FILIALI' AND rf.job_role_id IS NULL) OR (c.unita <> 'FILIALI' AND po.id IS NULL)
                 THEN jsonb_build_object('esecutore_mancante', true) ELSE '{}'::jsonb END
         || jsonb_build_object('catalogo', jsonb_build_object('commit', (SELECT commit_datastore FROM cat_info))) AS metadata
  FROM cat_att c
  JOIN pid sp ON sp.codice = c.sotto
  LEFT JOIN unita u ON u.codice = c.unita
  LEFT JOIN posto po ON po.unita = c.unita AND po.titolo = c.posizione
  LEFT JOIN ruolo_filiale rf ON rf.titolo = c.posizione;

INSERT INTO staging.catalogo_processi_dubbi (run_id, oggetto, motivo)
SELECT (SELECT run_id FROM corsa), 'attivita ' || c.codice,
       'esecutore senza posto in RTL: ' || c.unita || ' / ' || coalesce(c.posizione, '-')
  FROM cat_att c JOIN voluto_att v ON v.codice = c.codice WHERE v.tipo_esecutore IS NULL;

-- 3a. Attivita' riusate o gia' scritte: si aggiornano le colonne che differiscono.
CREATE TEMP TABLE att_da_modificare ON COMMIT DROP AS
SELECT p.id, v.*
  FROM passi p JOIN voluto_att v ON v.codice = p.attivita
  JOIN sys.sys_tenant_process_steps st ON st.tenant_process_step_id = p.id
 WHERE st.tenant_process_step_process_id IS DISTINCT FROM v.processo_id
    OR st.tenant_process_step_code IS DISTINCT FROM v.codice
    OR st.tenant_process_step_name IS DISTINCT FROM v.nome
    OR st.tenant_process_step_ordinal IS DISTINCT FROM v.ordine::smallint
    OR st.tenant_process_step_input IS DISTINCT FROM v.ingressi
    OR st.tenant_process_step_output IS DISTINCT FROM v.uscite
    OR st.tenant_process_step_org_unit_id IS DISTINCT FROM v.unita_id
    OR st.tenant_process_step_executor_kind IS DISTINCT FROM v.tipo_esecutore
    OR st.tenant_process_step_executor_position_id IS DISTINCT FROM v.posto_id
    OR st.tenant_process_step_executor_job_role_id IS DISTINCT FROM v.ruolo_id
    OR st.tenant_process_step_executor_text IS NOT NULL
    OR st.tenant_process_step_work_nature IS DISTINCT FROM v.natura
    OR st.tenant_process_step_delivery_model IS DISTINCT FROM 'INTERNO'
    OR st.tenant_process_step_typical_hours_per_cycle IS DISTINCT FROM v.ore
    OR NOT (st.tenant_process_step_metadata @> (v.metadata - 'catalogo'));

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_tenant_process_steps', st.tenant_process_step_id, 'MODIFICA', to_jsonb(st)
  FROM sys.sys_tenant_process_steps st JOIN att_da_modificare d ON d.id = st.tenant_process_step_id;

-- Il codice e' unico per processo: prima si parcheggiano i codici delle righe che cambiano.
UPDATE sys.sys_tenant_process_steps st
   SET tenant_process_step_code = 'tmp-' || st.tenant_process_step_id::text
  FROM att_da_modificare d WHERE st.tenant_process_step_id = d.id;

UPDATE sys.sys_tenant_process_steps st
   SET tenant_process_step_process_id = d.processo_id,
       tenant_process_step_code = d.codice,
       tenant_process_step_name = d.nome,
       tenant_process_step_ordinal = d.ordine,
       tenant_process_step_input = d.ingressi,
       tenant_process_step_output = d.uscite,
       tenant_process_step_org_unit_id = d.unita_id,
       tenant_process_step_executor_kind = d.tipo_esecutore,
       tenant_process_step_executor_position_id = d.posto_id,
       tenant_process_step_executor_job_role_id = d.ruolo_id,
       tenant_process_step_executor_text = NULL,
       tenant_process_step_work_nature = d.natura,
       tenant_process_step_delivery_model = 'INTERNO',
       tenant_process_step_typical_hours_per_cycle = d.ore,
       tenant_process_step_metadata = st.tenant_process_step_metadata
         || CASE WHEN st.tenant_process_step_metadata ? 'apqc' AND NOT st.tenant_process_step_metadata ? 'apqc_prima'
                      AND st.tenant_process_step_code LIKE 'tmp-%' AND st.tenant_process_step_metadata->>'apqc' <> (d.metadata->>'apqc')
                 THEN jsonb_build_object('apqc_prima', st.tenant_process_step_metadata->>'apqc') ELSE '{}'::jsonb END
         || d.metadata
  FROM att_da_modificare d WHERE st.tenant_process_step_id = d.id;

-- 3b. Attivita' di oggi senza posto nel catalogo: si cancellano se nessuno le cita.
CREATE TEMP TABLE att_da_cancellare ON COMMIT DROP AS
SELECT id FROM passi WHERE attivita IS NULL AND NOT citata_forte AND NOT citata_fase;

INSERT INTO staging.catalogo_processi_dubbi (run_id, oggetto, motivo)
SELECT (SELECT run_id FROM corsa), 'attivita esistente ' || processo || '/' || codice,
       CASE WHEN citata_forte THEN 'citata da regole, richieste o deleghe: resta com''e'''
            ELSE 'citata da fasi di progetto e senza posto nel catalogo: resta com''e''' END
  FROM passi WHERE attivita IS NULL AND (citata_forte OR citata_fase);

-- Le traduzioni delle righe cancellate le toglie l'innesco: si annotano prima.
INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_reference_translations', t.reference_translation_id, 'CANCELLA', to_jsonb(t)
  FROM sys.sys_reference_translations t JOIN att_da_cancellare d ON d.id = t.entity_id
 WHERE t.entity_table = 'sys_tenant_process_steps';
INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_tenant_process_step_mappings', m.tenant_process_step_mapping_id, 'CANCELLA', to_jsonb(m)
  FROM sys.sys_tenant_process_step_mappings m JOIN att_da_cancellare d ON d.id = m.tenant_process_step_mapping_step_id;
INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_tenant_process_steps', st.tenant_process_step_id, 'CANCELLA', to_jsonb(st)
  FROM sys.sys_tenant_process_steps st JOIN att_da_cancellare d ON d.id = st.tenant_process_step_id;

DELETE FROM sys.sys_tenant_process_steps st USING att_da_cancellare d WHERE st.tenant_process_step_id = d.id;

-- 3c. Attivita' del catalogo che non hanno ancora una riga.
CREATE TEMP TABLE att_create ON COMMIT DROP AS
WITH nuove AS (
  INSERT INTO sys.sys_tenant_process_steps
    (tenant_process_step_tenant_id, tenant_process_step_process_id, tenant_process_step_code, tenant_process_step_name,
     tenant_process_step_ordinal, tenant_process_step_input, tenant_process_step_output, tenant_process_step_org_unit_id,
     tenant_process_step_executor_kind, tenant_process_step_executor_position_id, tenant_process_step_executor_job_role_id,
     tenant_process_step_work_nature, tenant_process_step_delivery_model, tenant_process_step_typical_hours_per_cycle,
     tenant_process_step_metadata, origine_dato)
  SELECT (SELECT tenant_id FROM corsa), v.processo_id, v.codice, v.nome, v.ordine, v.ingressi, v.uscite, v.unita_id,
         v.tipo_esecutore, v.posto_id, v.ruolo_id, v.natura, 'INTERNO', v.ore, v.metadata, 'IMPORT'
    FROM voluto_att v
   WHERE NOT EXISTS (SELECT 1 FROM passi p WHERE p.attivita = v.codice)
     AND NOT EXISTS (SELECT 1 FROM sys.sys_tenant_process_steps x
                      WHERE x.tenant_process_step_process_id = v.processo_id AND x.tenant_process_step_code = v.codice)
  RETURNING tenant_process_step_id
) SELECT tenant_process_step_id AS id FROM nuove;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione)
SELECT (SELECT run_id FROM corsa), 'sys_tenant_process_steps', id, 'CREA' FROM att_create;

-- ---------------------------------------------------------------------------
-- 4. Partecipazione delle unita' ai 21 processi
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE voluto_oup ON COMMIT DROP AS
SELECT p.codice AS processo, pid.id AS processo_id, u.id AS unita_id, u.codice AS unita, cp.ruolo
  FROM cat_part cp JOIN cat_proc p ON p.codice = cp.processo
  JOIN pid ON pid.codice = p.codice
  JOIN LATERAL (SELECT codice, id FROM unita WHERE codice = cp.unita
                UNION ALL SELECT codice, id FROM filiali WHERE cp.unita = 'FILIALI') u ON true;

CREATE TEMP TABLE oup_oggi ON COMMIT DROP AS
SELECT oup.organization_unit_process_id AS id, oup.org_unit_process_tenant_process_id AS processo_id,
       oup.org_unit_process_org_unit_id AS unita_id, oup.org_unit_process_role AS ruolo,
       oup.org_unit_process_blueprint_process_id AS modello_id
  FROM sys.sys_organization_unit_processes oup
 WHERE oup.org_unit_process_tenant_id = (SELECT tenant_id FROM corsa)
   AND oup.org_unit_process_tenant_process_id IN (SELECT processo_id FROM voluto_oup);

-- Per ogni (processo, unita') si tiene una riga sola: quella col ruolo voluto, poi la OWNER, poi la prima.
CREATE TEMP TABLE oup_tenuta ON COMMIT DROP AS
SELECT DISTINCT ON (o.processo_id, o.unita_id) o.id, o.processo_id, o.unita_id, o.ruolo, v.ruolo AS ruolo_voluto
  FROM oup_oggi o JOIN voluto_oup v ON v.processo_id = o.processo_id AND v.unita_id = o.unita_id
 ORDER BY o.processo_id, o.unita_id, (o.ruolo = v.ruolo) DESC, (o.ruolo = 'OWNER') DESC, o.id;

CREATE TEMP TABLE oup_da_cancellare ON COMMIT DROP AS
SELECT id FROM oup_oggi WHERE id NOT IN (SELECT id FROM oup_tenuta);

-- Una riga doppia (stessa unita' e stesso processo, che resta nella scheda) passa i suoi partecipanti
-- alla riga tenuta, salvo chi c'e' gia' (stesso posto o stessa persona): quelli sono un doppione.
CREATE TEMP TABLE pp_spostati ON COMMIT DROP AS
SELECT pp.process_participant_id AS id, t.id AS verso
  FROM sys.sys_process_participants pp
  JOIN oup_da_cancellare d ON d.id = pp.process_participant_org_unit_process_id
  JOIN oup_oggi o ON o.id = d.id
  JOIN oup_tenuta t ON t.processo_id = o.processo_id AND t.unita_id = o.unita_id
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_process_participants x
                    WHERE x.process_participant_org_unit_process_id = t.id
                      AND (x.process_participant_position_id = pp.process_participant_position_id
                           OR x.process_participant_user_id = pp.process_participant_user_id));
-- fra i doppioni della stessa riga, uno solo per posto e per persona
DELETE FROM pp_spostati s USING sys.sys_process_participants a, sys.sys_process_participants b, pp_spostati s2
 WHERE a.process_participant_id = s.id AND b.process_participant_id = s2.id AND s2.verso = s.verso
   AND s2.id < s.id
   AND (a.process_participant_position_id = b.process_participant_position_id
        OR a.process_participant_user_id = b.process_participant_user_id);

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_process_participants', pp.process_participant_id, 'MODIFICA', to_jsonb(pp)
  FROM sys.sys_process_participants pp JOIN pp_spostati s ON s.id = pp.process_participant_id;
UPDATE sys.sys_process_participants pp SET process_participant_org_unit_process_id = s.verso
  FROM pp_spostati s WHERE pp.process_participant_id = s.id;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_process_participants', pp.process_participant_id, 'CANCELLA', to_jsonb(pp)
  FROM sys.sys_process_participants pp JOIN oup_da_cancellare d ON d.id = pp.process_participant_org_unit_process_id;
INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_organization_unit_processes', o.organization_unit_process_id, 'CANCELLA', to_jsonb(o)
  FROM sys.sys_organization_unit_processes o JOIN oup_da_cancellare d ON d.id = o.organization_unit_process_id;
DELETE FROM sys.sys_organization_unit_processes o USING oup_da_cancellare d WHERE o.organization_unit_process_id = d.id;

-- Ruolo della riga tenuta.
INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_organization_unit_processes', o.organization_unit_process_id, 'MODIFICA', to_jsonb(o)
  FROM sys.sys_organization_unit_processes o JOIN oup_tenuta t ON t.id = o.organization_unit_process_id
 WHERE t.ruolo <> t.ruolo_voluto;
UPDATE sys.sys_organization_unit_processes o SET org_unit_process_role = t.ruolo_voluto
  FROM oup_tenuta t WHERE o.organization_unit_process_id = t.id AND t.ruolo <> t.ruolo_voluto;

-- Righe nuove: il modello del processo che la riga OWNER usa (o il primo), se la coppia
-- (unita', modello) e' libera; altrimenti un dubbio.
CREATE TEMP TABLE modello_del_processo ON COMMIT DROP AS
SELECT DISTINCT ON (processo_id) processo_id, modello_id
  FROM oup_oggi ORDER BY processo_id, (ruolo = 'OWNER') DESC, modello_id;

CREATE TEMP TABLE oup_da_creare ON COMMIT DROP AS
SELECT v.*, m.modello_id
  FROM voluto_oup v LEFT JOIN modello_del_processo m ON m.processo_id = v.processo_id
 WHERE NOT EXISTS (SELECT 1 FROM oup_tenuta t WHERE t.processo_id = v.processo_id AND t.unita_id = v.unita_id);

INSERT INTO staging.catalogo_processi_dubbi (run_id, oggetto, motivo)
SELECT (SELECT run_id FROM corsa), 'partecipazione ' || d.processo || '/' || d.unita,
       CASE WHEN d.modello_id IS NULL THEN 'il processo non ha un processo di modello da citare'
            ELSE 'l''unita'' partecipa gia'' allo stesso processo di modello con un altro processo del tenant' END
  FROM oup_da_creare d
 WHERE d.modello_id IS NULL
    OR EXISTS (SELECT 1 FROM sys.sys_organization_unit_processes x
                WHERE x.org_unit_process_org_unit_id = d.unita_id AND x.org_unit_process_blueprint_process_id = d.modello_id);

CREATE TEMP TABLE oup_create ON COMMIT DROP AS
WITH nuove AS (
  INSERT INTO sys.sys_organization_unit_processes
    (org_unit_process_tenant_id, org_unit_process_org_unit_id, org_unit_process_blueprint_process_id,
     org_unit_process_role, org_unit_process_metadata, org_unit_process_tenant_process_id)
  SELECT (SELECT tenant_id FROM corsa), d.unita_id, d.modello_id, d.ruolo,
         jsonb_build_object('fonte', 'catalogo dei processi del datastore', 'commit', (SELECT commit_datastore FROM cat_info)),
         d.processo_id
    FROM oup_da_creare d
   WHERE d.modello_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM sys.sys_organization_unit_processes x
                      WHERE x.org_unit_process_org_unit_id = d.unita_id AND x.org_unit_process_blueprint_process_id = d.modello_id)
  RETURNING organization_unit_process_id
) SELECT organization_unit_process_id AS id FROM nuove;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione)
SELECT (SELECT run_id FROM corsa), 'sys_organization_unit_processes', id, 'CREA' FROM oup_create;

-- Partecipazioni di persona: una OWNER su una riga che non e' piu' OWNER prende il ruolo della riga.
INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_process_participants', pp.process_participant_id, 'MODIFICA', to_jsonb(pp)
  FROM sys.sys_process_participants pp
  JOIN sys.sys_organization_unit_processes o ON o.organization_unit_process_id = pp.process_participant_org_unit_process_id
 WHERE o.org_unit_process_tenant_process_id IN (SELECT processo_id FROM voluto_oup)
   AND pp.process_participant_role = 'OWNER' AND o.org_unit_process_role <> 'OWNER';
UPDATE sys.sys_process_participants pp SET process_participant_role = o.org_unit_process_role
  FROM sys.sys_organization_unit_processes o
 WHERE o.organization_unit_process_id = pp.process_participant_org_unit_process_id
   AND o.org_unit_process_tenant_process_id IN (SELECT processo_id FROM voluto_oup)
   AND pp.process_participant_role = 'OWNER' AND o.org_unit_process_role <> 'OWNER';

-- Una riga OWNER senza partecipante OWNER attivo riceve il posto responsabile del processo.
CREATE TEMP TABLE pp_creati ON COMMIT DROP AS
WITH nuove AS (
  INSERT INTO sys.sys_process_participants
    (process_participant_tenant_id, process_participant_org_unit_process_id, process_participant_user_id,
     process_participant_role, process_participant_is_active, process_participant_metadata, process_participant_position_id)
  SELECT (SELECT tenant_id FROM corsa), o.organization_unit_process_id,
         (SELECT a.user_position_assignment_user_id FROM sys.sys_user_position_assignments a
           WHERE a.user_position_assignment_position_id = vp.owner_id AND a.user_position_assignment_status = 'ACTIVE'
           ORDER BY (a.user_position_assignment_kind = 'PRIMARY') DESC, a.user_position_assignment_start_date DESC NULLS LAST,
                    a.user_position_assignment_user_id LIMIT 1),
         'OWNER', true,
         jsonb_build_object('fonte', 'catalogo dei processi del datastore', 'motivo', 'responsabile del processo'),
         vp.owner_id
    FROM sys.sys_organization_unit_processes o
    JOIN pid ON pid.id = o.org_unit_process_tenant_process_id
    JOIN voluto_proc vp ON vp.codice = pid.codice AND vp.livello = 1
    JOIN posto po ON po.id = vp.owner_id
    JOIN unita u ON u.id = o.org_unit_process_org_unit_id AND u.codice = po.unita
   WHERE o.org_unit_process_role = 'OWNER' AND vp.owner_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM sys.sys_process_participants x
                      WHERE x.process_participant_org_unit_process_id = o.organization_unit_process_id
                        AND x.process_participant_is_active AND x.process_participant_role = 'OWNER')
     AND NOT EXISTS (SELECT 1 FROM sys.sys_process_participants x
                      WHERE x.process_participant_org_unit_process_id = o.organization_unit_process_id
                        AND x.process_participant_position_id = vp.owner_id)
  RETURNING process_participant_id
) SELECT process_participant_id AS id FROM nuove;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione)
SELECT (SELECT run_id FROM corsa), 'sys_process_participants', id, 'CREA' FROM pp_creati;

-- ---------------------------------------------------------------------------
-- 5. Inglese
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE voluto_tr ON COMMIT DROP AS
SELECT 'sys_tenant_processes'::varchar AS tab, pid.id, 'name'::varchar AS campo, v.nome_en AS testo
  FROM voluto_proc v JOIN pid ON pid.codice = v.codice
UNION ALL
SELECT 'sys_tenant_processes', pid.id, 'description', v.descrizione_en
  FROM voluto_proc v JOIN pid ON pid.codice = v.codice
UNION ALL
SELECT 'sys_tenant_process_steps', st.tenant_process_step_id, 'name', v.nome_en
  FROM voluto_att v JOIN sys.sys_tenant_process_steps st
    ON st.tenant_process_step_process_id = v.processo_id AND st.tenant_process_step_code = v.codice;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione, prima)
SELECT (SELECT run_id FROM corsa), 'sys_reference_translations', t.reference_translation_id, 'MODIFICA', to_jsonb(t)
  FROM sys.sys_reference_translations t
  JOIN voluto_tr v ON v.tab = t.entity_table AND v.id = t.entity_id AND v.campo = t.field AND t.locale = 'en'
 WHERE t.text IS DISTINCT FROM v.testo OR t.source <> 'LLM';

CREATE TEMP TABLE tr_scritte ON COMMIT DROP AS
WITH s AS (
  INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
  SELECT v.tab, v.id, v.campo, 'en', v.testo, 'LLM' FROM voluto_tr v
  ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
     SET text = EXCLUDED.text, source = EXCLUDED.source, updated_at = now()
   WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text
      OR sys_reference_translations.source IS DISTINCT FROM EXCLUDED.source
  RETURNING reference_translation_id, (xmax = 0) AS nuova
) SELECT * FROM s;

INSERT INTO staging.catalogo_processi_undo (run_id, tabella, riga_id, azione)
SELECT (SELECT run_id FROM corsa), 'sys_reference_translations', reference_translation_id, 'CREA'
  FROM tr_scritte WHERE nuova;

-- ---------------------------------------------------------------------------
-- POST-CONDIZIONI
-- ---------------------------------------------------------------------------
DO $$
DECLARE r record; n int; m int; elenco text; tid uuid := (SELECT tenant_id FROM corsa);
BEGIN
  FOR r IN
    SELECT i.cosa, i.n, i.h, x.n AS n2, x.h AS h2 FROM impronta_prima i JOIN (
      SELECT 'richieste' AS cosa, count(*) n, coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.approval_request_id)), '') h
        FROM sys.sys_approval_requests t
      UNION ALL SELECT 'regole', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_activity_rule_id)), '')
        FROM sys.sys_tenant_process_activity_rules t
      UNION ALL SELECT 'deleghe', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_delegation_id)), '')
        FROM sys.sys_user_delegations t
      UNION ALL SELECT 'progetti', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.project_id)), '')
        FROM sys.sys_projects t
      UNION ALL SELECT 'fasi', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.project_phase_id)), '')
        FROM sys.sys_project_phases t
      UNION ALL SELECT 'processi altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_id)), '')
        FROM sys.sys_tenant_processes t WHERE t.tenant_process_tenant_id <> (SELECT tenant_id FROM corsa)
      UNION ALL SELECT 'attivita altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.tenant_process_step_id)), '')
        FROM sys.sys_tenant_process_steps t WHERE t.tenant_process_step_tenant_id <> (SELECT tenant_id FROM corsa)
      UNION ALL SELECT 'unita di processo altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_process_id)), '')
        FROM sys.sys_organization_unit_processes t WHERE t.org_unit_process_tenant_id <> (SELECT tenant_id FROM corsa)
      UNION ALL SELECT 'partecipanti altri tenant', count(*), coalesce(md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.process_participant_id)), '')
        FROM sys.sys_process_participants t WHERE t.process_participant_tenant_id <> (SELECT tenant_id FROM corsa)
    ) x ON x.cosa = i.cosa
  LOOP
    IF r.n <> r.n2 OR r.h <> r.h2 THEN
      RAISE EXCEPTION 'post-condizione: % cambiati (% -> % righe)', r.cosa, r.n, r.n2;
    END IF;
  END LOOP;

  SELECT count(*) INTO n FROM (
    SELECT riga FROM sys.v_tenant_processes_cross_tenant
    UNION ALL SELECT riga FROM sys.v_tenant_process_steps_cross_tenant
    UNION ALL SELECT riga FROM sys.v_tenant_process_activity_rules_cross_tenant
    UNION ALL SELECT riga FROM sys.v_approval_requests_process_cross_tenant
    UNION ALL SELECT riga FROM sys.v_projects_process_cross_tenant) x;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % difetti nelle sentinelle di 000462', n; END IF;

  -- Ogni sottoprocesso del catalogo c'e', attivo, al livello 2, sotto il suo genitore.
  SELECT string_agg(c.codice, ', ') INTO elenco FROM cat_proc c
    LEFT JOIN sys.sys_tenant_processes tp ON tp.tenant_process_tenant_id = tid AND tp.tenant_process_code = c.codice
    LEFT JOIN sys.sys_tenant_processes par ON par.tenant_process_id = tp.tenant_process_parent_id
   WHERE tp.tenant_process_id IS NULL OR NOT tp.tenant_process_is_active OR tp.tenant_process_level <> c.livello
      OR par.tenant_process_code IS DISTINCT FROM c.padre OR tp.tenant_process_name <> c.nome;
  IF elenco IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: processi non come il catalogo: %', elenco; END IF;

  -- Ogni attivita' del catalogo c'e' una volta sola, nel suo sottoprocesso, col suo nome.
  SELECT count(*) INTO n FROM cat_att c
    JOIN pid ON pid.codice = c.sotto
    JOIN sys.sys_tenant_process_steps st ON st.tenant_process_step_process_id = pid.id AND st.tenant_process_step_code = c.codice
   WHERE st.tenant_process_step_name = c.nome;
  SELECT count(*) INTO m FROM cat_att;
  IF n <> m THEN RAISE EXCEPTION 'post-condizione: % attivita'' del catalogo al loro posto su %', n, m; END IF;

  -- Fuori dal catalogo restano solo le attivita' citate.
  SELECT string_agg(tp.tenant_process_code || '/' || st.tenant_process_step_code, ', ') INTO elenco
    FROM sys.sys_tenant_process_steps st
    JOIN sys.sys_tenant_processes tp ON tp.tenant_process_id = st.tenant_process_step_process_id
   WHERE st.tenant_process_step_tenant_id = tid
     AND NOT EXISTS (SELECT 1 FROM cat_att c WHERE c.codice = st.tenant_process_step_code AND c.sotto = tp.tenant_process_code)
     AND NOT EXISTS (SELECT 1 FROM passi p WHERE p.id = st.tenant_process_step_id AND (p.citata_forte OR p.citata_fase));
  IF elenco IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: attivita'' fuori catalogo e non citate: %', elenco; END IF;

  -- Partecipazione: ogni coppia voluta c'e' col suo ruolo, salvo i dubbi; nessuna riga in piu'.
  SELECT count(*) INTO n FROM voluto_oup v
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_organization_unit_processes o
                      WHERE o.org_unit_process_tenant_process_id = v.processo_id AND o.org_unit_process_org_unit_id = v.unita_id
                        AND o.org_unit_process_role = v.ruolo)
     AND NOT EXISTS (SELECT 1 FROM staging.catalogo_processi_dubbi d
                      WHERE d.run_id = (SELECT run_id FROM corsa) AND d.oggetto = 'partecipazione ' || v.processo || '/' || v.unita);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % partecipazioni di unita'' mancanti', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_unit_processes o
   WHERE o.org_unit_process_tenant_process_id IN (SELECT processo_id FROM voluto_oup)
     AND NOT EXISTS (SELECT 1 FROM voluto_oup v WHERE v.processo_id = o.org_unit_process_tenant_process_id
                       AND v.unita_id = o.org_unit_process_org_unit_id AND v.ruolo = o.org_unit_process_role);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % partecipazioni di unita'' fuori dalla scheda', n; END IF;

  -- Inglese per ogni nome scritto.
  SELECT count(*) INTO n FROM voluto_tr v
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_reference_translations x WHERE x.entity_table = v.tab AND x.entity_id = v.id
                       AND x.field = v.campo AND x.locale = 'en' AND x.text = v.testo);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % traduzioni mancanti', n; END IF;

  RAISE NOTICE 'fatto (corsa %): processi modificati %, sottoprocessi creati %, attivita'' riusate o aggiornate %, create %, cancellate %; unita'' di processo create %, cancellate %; partecipanti OWNER creati %; traduzioni scritte %; dubbi %',
    (SELECT run_id FROM corsa),
    (SELECT count(*) FROM proc_da_modificare), (SELECT count(*) FROM proc_creati),
    (SELECT count(*) FROM att_da_modificare), (SELECT count(*) FROM att_create), (SELECT count(*) FROM att_da_cancellare),
    (SELECT count(*) FROM oup_create), (SELECT count(*) FROM oup_da_cancellare), (SELECT count(*) FROM pp_creati),
    (SELECT count(*) FROM tr_scritte),
    (SELECT count(*) FROM staging.catalogo_processi_dubbi WHERE run_id = (SELECT run_id FROM corsa));
END $$;

SELECT oggetto, motivo FROM staging.catalogo_processi_dubbi WHERE run_id = (SELECT run_id FROM corsa) ORDER BY oggetto;

COMMIT;
