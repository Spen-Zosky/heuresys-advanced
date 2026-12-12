-- ============================================================================
-- Inversa di direzione-risorse-umane.sql.
--
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/direzione-risorse-umane-inversa.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK).
-- Riporta l'organigramma allo stato di prima della corsa, riga per riga dal giornale:
--   · unità: codice, padre, responsabile e metadata di DIV-HR, UFF-ORG e UFF-PERS tornano com'erano;
--   · posizioni: i due riporti tornano com'erano;
--   · assegnazioni: le due righe nate dalla corsa si tolgono (le ha create la corsa) e le due chiuse si
--     riaprono come erano;
--   · ruoli: i ruoli di comando concessi dalla corsa si revocano (la concessione resta nella storia), il
--     TEAM_LEADER revocato dalla corsa a Colombo torna attivo;
--   · la storia, i percorsi di carriera, i nodi e gli archi del grafo e l'inglese creati dalla corsa si tolgono; l'unità DIR-HR e i
--     tre posti nuovi si SPENGONO (restano, con i rimandi che la catena vi aggancia dopo un rilascio: requisiti di competenza), e
--     l'apply li riaccende se la corsa si ripete;
--   · l'organizzazione ghost si riforma (la sua storia conserva entrambi i passaggi: è la sua natura).
-- La riga aggiunta a staging.rtl_allinea_org_undo resta: descrive il riporto di prima ed è vera anche dopo.
-- GUARDIE: le righe create dalla corsa sono ancora come le ha lasciate (nessun'altra riga le usa: le chiavi
-- esterne fermano la cancellazione), il codice DIV-HRO c'è ancora, nessuna posizione nuova ha un titolare
-- diverso da quello della corsa.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?run_id}
\else
  \echo 'manca -v run_id=<uuid>'
  SELECT 1/0 AS manca_la_variabile;
  \quit
\endif
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;
SELECT set_config('rtl.run_id', :'run_id', true);

LOCK TABLE sys.sys_organization_units, sys.sys_positions, sys.sys_user_position_assignments,
           sys.sys_user_auth_roles, sys.sys_visualization_nodes, sys.sys_visualization_edges IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE v_run uuid := current_setting('rtl.run_id')::uuid; n int; r record; v_tot int;
BEGIN
  SELECT count(*) INTO n FROM staging.rtl_direzione_risorse_umane_undo WHERE run_id = v_run AND annullato_il IS NULL;
  IF n = 0 THEN RAISE EXCEPTION 'guardia: nessuna riga aperta nel giornale per il run_id %', v_run; END IF;
  v_tot := n;

  IF NOT EXISTS (SELECT 1 FROM sys.sys_organization_units o JOIN staging.rtl_direzione_risorse_umane_undo g
                   ON g.tabella = 'sys_organization_units' AND g.chiave = o.organization_unit_id AND g.run_id = v_run
                  WHERE o.organization_unit_code = 'DIV-HRO') THEN
    RAISE EXCEPTION 'guardia: il codice DIV-HRO non c''è più sull''unità toccata dalla corsa; niente scritto';
  END IF;

  -- (nessuna guardia sulle cascate: i posti e l'unità della corsa non si cancellano più, si spengono; i rimandi che la catena vi
  -- aggancia dopo un rilascio, come i requisiti di competenza, restano al loro posto)

  -- guardia: nessun titolare attivo sui posti vacanti (o su un posto nuovo) che non sia una titolarità creata dalla corsa
  SELECT count(*) INTO n FROM sys.sys_user_position_assignments x
   WHERE x.user_position_assignment_position_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                                     WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions')
     AND x.user_position_assignment_status = 'ACTIVE'
     AND x.user_position_assignment_id NOT IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                                WHERE run_id = v_run AND azione = 'INSERT' AND tabella = 'sys_user_position_assignments');
  IF n > 0 THEN RAISE EXCEPTION 'guardia: % titolarità attive sui posti nuovi non sono della corsa (un posto vacante ha ora un titolare); niente scritto', n; END IF;

  -- guardia: riaprire una titolarità non deve creare due titolari attivi sullo stesso posto
  IF EXISTS (SELECT 1 FROM staging.rtl_direzione_risorse_umane_undo j
               JOIN sys.sys_user_position_assignments o ON o.user_position_assignment_id = j.chiave
               JOIN sys.sys_user_position_assignments x ON x.user_position_assignment_position_id = o.user_position_assignment_position_id
                AND x.user_position_assignment_kind = 'PRIMARY' AND x.user_position_assignment_status = 'ACTIVE'
                AND x.user_position_assignment_user_id <> o.user_position_assignment_user_id
                AND x.user_position_assignment_id NOT IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                                           WHERE run_id = v_run AND azione = 'INSERT'
                                                             AND tabella = 'sys_user_position_assignments')
              WHERE j.run_id = v_run AND j.annullato_il IS NULL AND j.azione = 'UPDATE'
                AND j.tabella = 'sys_user_position_assignments') THEN
    RAISE EXCEPTION 'guardia: un posto da riaprire ha ora un altro titolare attivo; niente scritto';
  END IF;

  -- 1. i ruoli: i concessi dalla corsa si revocano, il revocato torna
  UPDATE sys.sys_user_auth_roles SET user_auth_role_revoked_at = clock_timestamp()
   WHERE user_auth_role_revoked_at IS NULL
     AND user_auth_role_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_user_auth_roles');
  UPDATE sys.sys_user_auth_roles g SET user_auth_role_revoked_at = NULL, user_auth_role_revoked_by = NULL
   WHERE g.user_auth_role_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                  WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_user_auth_roles')
     AND g.user_auth_role_revoked_at IS NOT NULL;

  -- 2. le assegnazioni: quelle della corsa si tolgono, poi le chiuse si riaprono (una sola PRIMARY ACTIVE per persona)
  DELETE FROM sys.sys_user_position_assignments
   WHERE user_position_assignment_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                          WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                            AND tabella = 'sys_user_position_assignments');
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_user_position_assignments' LOOP
    UPDATE sys.sys_user_position_assignments
       SET user_position_assignment_end_date = (r.riga_prima->>'user_position_assignment_end_date')::date,
           user_position_assignment_status = r.riga_prima->>'user_position_assignment_status',
           user_position_assignment_notes = r.riga_prima->>'user_position_assignment_notes'
     WHERE user_position_assignment_id = r.chiave;
  END LOOP;

  -- 2b. il grafo dell'organigramma: gli archi e i gruppi tornano com'erano, gli archi e i nodi nuovi si tolgono
  -- (le disposizioni dei nodi nuovi cadono con loro: chiave esterna ON DELETE CASCADE)
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_visualization_edges' LOOP
    UPDATE sys.sys_visualization_edges SET edge_target_node_id = (r.riga_prima->>'edge_target_node_id')::uuid
     WHERE edge_id = r.chiave;
  END LOOP;
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_visualization_nodes' LOOP
    UPDATE sys.sys_visualization_nodes SET node_group_key = r.riga_prima->>'node_group_key', node_type = r.riga_prima->>'node_type'
     WHERE node_id = r.chiave;
  END LOOP;
  DELETE FROM sys.sys_visualization_edges
   WHERE edge_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                      WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_visualization_edges');
  DELETE FROM sys.sys_visualization_nodes
   WHERE node_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                      WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_visualization_nodes');

  -- 3. le posizioni: i riporti tornano; i posti nuovi si tolgono
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_positions' LOOP
    UPDATE sys.sys_positions
       SET position_reports_to_position_id = (r.riga_prima->>'position_reports_to_position_id')::uuid
     WHERE position_id = r.chiave;
  END LOOP;
  DELETE FROM sys.sys_position_career_paths
   WHERE position_career_path_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                          WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                            AND tabella = 'sys_position_career_paths');
  -- i posti nuovi si SPENGONO, non si cancellano: dopo un rilascio la catena (000096) vi aggancia i requisiti di competenza, e la
  -- cancellazione li porterebbe via a cascata. L'apply li riaccende se la corsa si ripete (stesso codice, unico per tenant).
  UPDATE sys.sys_positions SET position_is_active = false, position_effective_to = current_date
   WHERE position_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                          WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions');

  -- 4. la storia della corsa (prima delle unità: la riga di storia punta all'unità)
  DELETE FROM sys.sys_organization_unit_history
   WHERE organization_unit_history_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                           WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                             AND tabella = 'sys_organization_unit_history');

  -- 5. le unità: i due uffici tornano sotto la divisione, DIR-HR si toglie, poi i responsabili e il codice tornano
  --    (un responsabile guida una sola unità: la direzione sparisce prima che Colombo torni a guidare l'ufficio)
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_organization_units' LOOP
    UPDATE sys.sys_organization_units
       SET organization_unit_parent_id = (r.riga_prima->>'organization_unit_parent_id')::uuid,
           organization_unit_metadata = (r.riga_prima->'organization_unit_metadata')
     WHERE organization_unit_id = r.chiave;
  END LOOP;
  -- la direzione si SPEGNE, non si cancella (i posti spenti vi puntano, e dopo un rilascio la catena può averle agganciato altro)
  UPDATE sys.sys_organization_units SET organization_unit_is_active = false, organization_unit_manager_user_id = NULL,
         organization_unit_effective_to = current_date
   WHERE organization_unit_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                   WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_organization_units');
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_organization_units' LOOP
    UPDATE sys.sys_organization_units
       SET organization_unit_code = r.riga_prima->>'organization_unit_code',
           organization_unit_manager_user_id = (r.riga_prima->>'organization_unit_manager_user_id')::uuid
     WHERE organization_unit_id = r.chiave;
  END LOOP;

  -- 6. traduzioni: quelle sovrascritte tornano; quelle nuove di entità tolte se ne sono già andate col trigger
  FOR r IN SELECT azione, riga_prima FROM staging.rtl_direzione_risorse_umane_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND tabella = 'sys_reference_translations' LOOP
    IF r.azione = 'UPDATE' THEN
      UPDATE sys.sys_reference_translations SET text = r.riga_prima->>'text', source = r.riga_prima->>'source', updated_at = now()
       WHERE reference_translation_id = (r.riga_prima->>'reference_translation_id')::uuid;
    ELSE
      DELETE FROM sys.sys_reference_translations
       WHERE entity_table = r.riga_prima->>'entity_table' AND entity_id = (r.riga_prima->>'entity_id')::uuid
         AND field = r.riga_prima->>'field' AND locale = 'en';
    END IF;
  END LOOP;

  PERFORM sys.sys_ghost_riforma('86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid);

  -- post-condizioni: ciò che la corsa ha creato è spento (conteggio esatto), ciò che ha cambiato è com'era (riga per riga)
  SELECT count(*) INTO n FROM staging.rtl_direzione_risorse_umane_undo j
   WHERE j.run_id = v_run AND j.annullato_il IS NULL AND j.azione = 'INSERT' AND j.tabella = 'sys_positions';
  IF n <> 3 THEN RAISE EXCEPTION 'post-condizione: attesi 3 posti creati dalla corsa nel giornale, trovati %', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_positions
   WHERE position_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                          WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions')
     AND position_is_active;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % posti della corsa ancora attivi', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_units
   WHERE organization_unit_id IN (SELECT chiave FROM staging.rtl_direzione_risorse_umane_undo
                                   WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_organization_units')
     AND organization_unit_is_active;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: l''unità della corsa è ancora attiva'; END IF;
  SELECT count(*) INTO n FROM staging.rtl_direzione_risorse_umane_undo j
    JOIN sys.sys_organization_units o ON o.organization_unit_id = j.chiave
   WHERE j.run_id = v_run AND j.annullato_il IS NULL AND j.azione = 'UPDATE' AND j.tabella = 'sys_organization_units'
     AND (o.organization_unit_code IS DISTINCT FROM j.riga_prima->>'organization_unit_code'
          OR o.organization_unit_parent_id IS DISTINCT FROM (j.riga_prima->>'organization_unit_parent_id')::uuid
          OR o.organization_unit_manager_user_id IS DISTINCT FROM (j.riga_prima->>'organization_unit_manager_user_id')::uuid);
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % unità non tornate com''erano', n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_direzione_risorse_umane_undo j
    JOIN sys.sys_positions p ON p.position_id = j.chiave
   WHERE j.run_id = v_run AND j.annullato_il IS NULL AND j.azione = 'UPDATE' AND j.tabella = 'sys_positions'
     AND p.position_reports_to_position_id IS DISTINCT FROM (j.riga_prima->>'position_reports_to_position_id')::uuid;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % posizioni con il riporto non tornato', n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_direzione_risorse_umane_undo j
    JOIN sys.sys_visualization_edges e ON e.edge_id = j.chiave
   WHERE j.run_id = v_run AND j.annullato_il IS NULL AND j.azione = 'UPDATE' AND j.tabella = 'sys_visualization_edges'
     AND e.edge_target_node_id IS DISTINCT FROM (j.riga_prima->>'edge_target_node_id')::uuid;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % archi del grafo non tornati', n; END IF;

  UPDATE staging.rtl_direzione_risorse_umane_undo SET annullato_il = clock_timestamp()
   WHERE run_id = v_run AND annullato_il IS NULL;
  RAISE NOTICE 'inversa: % righe del giornale annullate', v_tot;
END $$;

SELECT d.regola, d.violazioni FROM sys.fn_organization_integrity_violations() d ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'INVERSA APPLICATA.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO dell''inversa: niente scritto (ROLLBACK).'
\endif
