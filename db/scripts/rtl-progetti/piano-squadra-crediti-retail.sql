-- ============================================================================
-- Piano di un progetto di RTL Bank, per le viste a blocchi, a corsie e nel tempo (Enzo, 2026-12-02).
-- FUORI CATENA: non e' una migrazione, non gira al deploy. Si lancia a mano:
--   psql -v ON_ERROR_STOP=1 -f db/scripts/rtl-progetti/piano-squadra-crediti-retail.sql
-- RTL Bank e' un tenant demo con dati generati: il piano e' un esempio di lavoro, non una persona vera.
--
-- COSA SCRIVE. Per il progetto «Squadra Crediti Retail» di RTL_BANK, SE non ha ancora nessuna fase:
--   4 fasi (Analisi, Progettazione, Realizzazione, Avvio), 8 attivita' e 2 tappe, con le date 2027,
--   e 12 dipendenze fine-inizio. Ogni attivita' e' collegata a un'attivita' di processo del tenant,
--   scelta per nome fra quelle che il tenant ha gia' (e' cosi' che la fase ha un'unita': le corsie).
--   Nessun responsabile di fase (nessuna persona inventata).
-- GUARDIA. Il tenant RTL_BANK e il progetto devono esistere ed essere uno solo; ognuna delle 8
--   attivita' di processo deve trovare esattamente un'attivita' attiva; altrimenti si ferma senza
--   scrivere (una sola transazione). Se il progetto ha gia' un piano non fa niente.
-- GIORNALE: staging.rtl_piano_progetti_undo (tabella, chiave). INVERSA: piano-squadra-crediti-retail-inversa.sql.
-- POST-CONDIZIONI (RAISE se false): 14 fasi scritte per il progetto, 12 dipendenze, nessuna fase di altri
--   progetti cambiata (conteggio prima e dopo).
-- IDEMPOTENTE: una seconda passata trova il piano e non scrive.
-- PRIMA DI LANCIARLO IN PRODUZIONE: backup verificato da meno di 24 ore (~/.claude/tools/backup-verificato.sh).
-- DOPO: sys_project_phases e sys_project_dependencies non sono piu' vuote; togliere le due righe da
--   db/scripts/audit-storia36-empty-tables.txt se l'audit semantico lo chiede.
-- ============================================================================
\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE IF NOT EXISTS staging.rtl_piano_progetti_undo (
  salvato_il timestamptz NOT NULL DEFAULT now(), tabella text NOT NULL, chiave uuid NOT NULL, PRIMARY KEY (tabella, chiave));

DO $$
DECLARE
  v_t uuid; v_p uuid; n int; altre_prima int; altre_dopo int; r record;
BEGIN
  SELECT tenant_id INTO v_t FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK';
  IF v_t IS NULL THEN RAISE EXCEPTION 'tenant RTL_BANK non trovato'; END IF;
  SELECT count(*) INTO n FROM sys.sys_projects WHERE project_tenant_id = v_t AND project_name = 'Squadra Crediti Retail';
  IF n <> 1 THEN RAISE EXCEPTION 'progetto «Squadra Crediti Retail»: attesi 1, trovati %', n; END IF;
  SELECT project_id INTO v_p FROM sys.sys_projects WHERE project_tenant_id = v_t AND project_name = 'Squadra Crediti Retail';
  IF EXISTS (SELECT 1 FROM sys.sys_project_phases WHERE project_phase_project_id = v_p) THEN
    RAISE NOTICE 'il progetto ha gia'' un piano: niente da fare'; RETURN; END IF;
  SELECT count(*) INTO altre_prima FROM sys.sys_project_phases WHERE project_phase_project_id <> v_p;

  CREATE TEMP TABLE def (cod text, padre text, tipo text, ord int, nome text, ini date, fin date, passo text, id uuid DEFAULT gen_random_uuid()) ON COMMIT DROP;
  INSERT INTO def (cod, padre, tipo, ord, nome, ini, fin, passo) VALUES
   ('F1', NULL, 'PHASE', 1, 'Analisi',        '2027-01-11', '2027-02-05', NULL),
   ('F2', NULL, 'PHASE', 2, 'Progettazione',  '2027-01-25', '2027-03-05', NULL),
   ('F3', NULL, 'PHASE', 3, 'Realizzazione',  '2027-03-08', '2027-04-30', NULL),
   ('F4', NULL, 'PHASE', 4, 'Avvio',          '2027-04-19', '2027-04-30', NULL),
   ('a1', 'F1', 'ACTIVITY', 1, 'Analizzare l''apertura del rapporto com''è oggi',    '2027-01-11', '2027-01-22', 'Applicare la politica di identificazione del cliente'),
   ('a2', 'F1', 'ACTIVITY', 2, 'Rivedere i criteri di merito creditizio',            '2027-01-25', '2027-02-05', 'Analizzare il merito creditizio del cliente'),
   ('a3', 'F2', 'ACTIVITY', 1, 'Definire i controlli antiriciclaggio',               '2027-01-25', '2027-02-12', 'Applicare la politica antiriciclaggio'),
   ('a4', 'F2', 'ACTIVITY', 2, 'Disegnare il flusso digitale di apertura',           '2027-02-15', '2027-03-05', 'Individuare i sistemi a supporto della conformità'),
   ('m1', 'F2', 'MILESTONE', 3, 'Progetto approvato',                                '2027-03-05', '2027-03-05', NULL),
   ('a5', 'F3', 'ACTIVITY', 1, 'Sviluppare e configurare il flusso',                 '2027-03-08', '2027-04-16', 'Definire le strategie di mitigazione dei rischi IT'),
   ('a6', 'F3', 'ACTIVITY', 2, 'Formare gli operatori di filiale',                   '2027-04-19', '2027-04-30', 'Sviluppare e formare i dipendenti'),
   ('a7', 'F4', 'ACTIVITY', 1, 'Collaudare il flusso con le filiali',                '2027-04-19', '2027-04-30', 'Configurare e attivare il rapporto'),
   ('a8', 'F4', 'ACTIVITY', 2, 'Collaudare il calcolo del merito creditizio',        '2027-04-19', '2027-04-30', 'Valutare garanzie e collaterali'),
   ('m2', 'F4', 'MILESTONE', 3, 'Avvio in produzione',                               '2027-04-30', '2027-04-30', NULL);

  -- ogni attivita' di processo citata deve esistere una volta sola, attiva, nel tenant
  FOR r IN SELECT DISTINCT passo FROM def WHERE passo IS NOT NULL LOOP
    SELECT count(*) INTO n FROM sys.sys_tenant_process_steps s
      JOIN sys.sys_tenant_processes tp ON tp.tenant_process_id = s.tenant_process_step_process_id AND tp.tenant_process_is_active
     WHERE s.tenant_process_step_tenant_id = v_t AND s.tenant_process_step_name = r.passo;
    IF n <> 1 THEN RAISE EXCEPTION 'attivita'' di processo «%»: attese 1, trovate %', r.passo, n; END IF;
  END LOOP;

  INSERT INTO sys.sys_project_phases (project_phase_id, project_phase_project_id, project_phase_tenant_id, project_phase_parent_id,
         project_phase_kind, project_phase_ordinal, project_phase_name, project_phase_planned_start, project_phase_planned_end,
         project_phase_status, project_phase_process_step_id)
  SELECT d.id, v_p, v_t, pa.id, d.tipo, d.ord, d.nome, d.ini, d.fin, 'PLANNED',
         (SELECT s.tenant_process_step_id FROM sys.sys_tenant_process_steps s WHERE s.tenant_process_step_tenant_id = v_t AND s.tenant_process_step_name = d.passo)
    FROM def d LEFT JOIN def pa ON pa.cod = d.padre;
  INSERT INTO staging.rtl_piano_progetti_undo (tabella, chiave) SELECT 'sys_project_phases', id FROM def;

  CREATE TEMP TABLE dip (a text, b text, id uuid DEFAULT gen_random_uuid()) ON COMMIT DROP;
  INSERT INTO dip (a, b) VALUES ('a1','a2'),('a1','a3'),('a2','a4'),('a3','a4'),('a4','m1'),('m1','a5'),('a5','a6'),('a5','a7'),('a5','a8'),('a6','m2'),('a7','m2'),('a8','m2');
  INSERT INTO sys.sys_project_dependencies (project_dependency_id, project_dependency_project_id, project_dependency_tenant_id,
         project_dependency_predecessor_id, project_dependency_successor_id, project_dependency_kind, project_dependency_lag_days)
  SELECT x.id, v_p, v_t, pa.id, pb.id, 'FS', 0 FROM dip x JOIN def pa ON pa.cod = x.a JOIN def pb ON pb.cod = x.b;
  INSERT INTO staging.rtl_piano_progetti_undo (tabella, chiave) SELECT 'sys_project_dependencies', id FROM dip;

  SELECT count(*) INTO n FROM sys.sys_project_phases WHERE project_phase_project_id = v_p;
  IF n <> 14 THEN RAISE EXCEPTION 'post-condizione: attese 14 fasi, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_project_dependencies WHERE project_dependency_project_id = v_p;
  IF n <> 12 THEN RAISE EXCEPTION 'post-condizione: attese 12 dipendenze, trovate %', n; END IF;
  SELECT count(*) INTO altre_dopo FROM sys.sys_project_phases WHERE project_phase_project_id <> v_p;
  IF altre_dopo <> altre_prima THEN RAISE EXCEPTION 'post-condizione: le fasi degli altri progetti sono cambiate (% -> %)', altre_prima, altre_dopo; END IF;
  RAISE NOTICE 'piano scritto: 14 fasi, 12 dipendenze';
END $$;
COMMIT;
