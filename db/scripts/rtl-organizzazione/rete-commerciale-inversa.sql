-- ============================================================================
-- Inversa di rete-commerciale.sql.
--
--   psql -v ON_ERROR_STOP=1 -v run_id=<uuid> [-v applica=1] -f db/scripts/rtl-organizzazione/rete-commerciale-inversa.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK).
-- Rimette dal giornale unità (nome, padre), posizioni (titolo, unità, riporto), nodi e archi del grafo
-- dell'organigramma e bacini di successione; riattiva il ruolo TEAM_LEADER e revoca il MANAGER concesso dalla
-- corsa; rimette chiave e bersaglio degli obiettivi di carriera ri-derivati; toglie la storia scritta dalla corsa; rimette le traduzioni inglesi sovrascritte e toglie quelle nuove.
-- La riga aggiunta a staging.rtl_allinea_org_undo (se c'era da aggiungerla) resta: descrive il riporto di prima.
-- GRAFO: i nodi e gli archi dei due posti vacanti creati dalla corsa si tolgono; gli archi di prima tornano.
-- IMPRONTE: dopo l'inversa le righe tornano identiche salvo updated_at (i trigger di sys_positions e sys_user_target_positions lo
-- riscrivono a ogni UPDATE: si escluda dal confronto) e salvo: le due posizioni vacanti restano
-- spente con il loro codice insieme ai requisiti di competenza che la derivazione 000096 ha loro dato (dato derivato dalla
-- catena, che a ogni deploy lo ricalcola: non si cancella dall'inversa), e in sys_user_auth_roles resta la riga MANAGER della corsa, revocata (storia dei ruoli).
-- GUARDIA: i campi scritti dalla corsa hanno ancora il valore scritto (nessuno ha toccato le righe dopo).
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

DO $$
DECLARE v_run uuid := current_setting('rtl.run_id')::uuid; n int; nn int; r record;
BEGIN
  SELECT count(*) INTO n FROM staging.rtl_rete_commerciale_undo WHERE run_id = v_run AND annullato_il IS NULL;
  IF n = 0 THEN RAISE EXCEPTION 'guardia: nessuna riga aperta nel giornale per il run_id %', v_run; END IF;

  -- guardia: l'unità porta ancora il nome scritto dalla corsa e le filiali stanno ancora sotto di lei
  IF NOT EXISTS (SELECT 1 FROM sys.sys_organization_units u JOIN staging.rtl_rete_commerciale_undo g
                   ON g.tabella = 'sys_organization_units' AND g.chiave = u.organization_unit_id AND g.run_id = v_run AND g.annullato_il IS NULL
                  WHERE u.organization_unit_name = 'Direzione Rete Commerciale') THEN
    RAISE EXCEPTION 'guardia: la direzione non si chiama più «Direzione Rete Commerciale»; niente scritto';
  END IF;

  -- guardia: nessun titolare attivo sui posti vacanti creati dalla corsa; se qualcuno ci è stato assegnato nel frattempo
  -- l'inversa non li spegne (spegnerebbe il posto di una persona)
  SELECT count(*) INTO n FROM sys.sys_user_position_assignments a
   WHERE a.user_position_assignment_status = 'ACTIVE'
     AND a.user_position_assignment_position_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                                                     WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions');
  IF n <> 0 THEN RAISE EXCEPTION 'guardia: % assegnazioni attive sui posti vacanti della corsa; niente scritto', n; END IF;
  -- guardia: il giornale ha le righe attese (2 posti vacanti)
  SELECT count(*) INTO n FROM staging.rtl_rete_commerciale_undo
   WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions';
  IF n <> 2 THEN RAISE EXCEPTION 'guardia: attesi 2 posti vacanti nel giornale, trovati %; niente scritto', n; END IF;
  SELECT count(*) INTO n FROM staging.rtl_rete_commerciale_undo WHERE run_id = v_run AND annullato_il IS NULL;

  -- unità: nome e padre di prima (le filiali tornano sotto la divisione prima di ogni altra cosa)
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_organization_units' LOOP
    UPDATE sys.sys_organization_units
       SET organization_unit_name = r.riga_prima->>'organization_unit_name',
           organization_unit_parent_id = (r.riga_prima->>'organization_unit_parent_id')::uuid,
           updated_at = (r.riga_prima->>'updated_at')::timestamptz
     WHERE organization_unit_id = r.chiave;
  END LOOP;

  -- posizioni: titolo, unità, riporto e titolo originale di prima
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_positions' LOOP
    UPDATE sys.sys_positions
       SET position_title = r.riga_prima->>'position_title',
           position_title_original = r.riga_prima->>'position_title_original',
           position_organization_unit_id = (r.riga_prima->>'position_organization_unit_id')::uuid,
           position_reports_to_position_id = (r.riga_prima->>'position_reports_to_position_id')::uuid,
           updated_at = (r.riga_prima->>'updated_at')::timestamptz
     WHERE position_id = r.chiave;
  END LOOP;

  -- obiettivi di carriera ri-derivati (3bis): chiave e bersaglio di prima tornano; la chiave del giornale è quella nuova
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_user_target_positions' LOOP
    UPDATE sys.sys_user_target_positions
       SET user_target_position_id = (r.riga_prima->>'user_target_position_id')::uuid,
           user_target_position_position_id = (r.riga_prima->>'user_target_position_position_id')::uuid
     WHERE user_target_position_id = r.chiave;
  END LOOP;

  -- le posizioni vacanti create dalla corsa si spengono (non si cancellano: il codice resta occupato)
  UPDATE sys.sys_positions SET position_is_active = false, position_effective_to = CURRENT_DATE, updated_at = now()
   WHERE position_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                          WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions');

  -- bacini di successione
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_succession_pools' LOOP
    UPDATE sys.sys_succession_pools SET succession_pool_name = r.riga_prima->>'succession_pool_name', updated_at = (r.riga_prima->>'updated_at')::timestamptz
     WHERE succession_pool_id = r.chiave;
  END LOOP;

  -- grafo: nodi (etichetta, gruppo) e archi (destinazione) di prima
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_visualization_nodes' LOOP
    UPDATE sys.sys_visualization_nodes SET node_label = r.riga_prima->>'node_label', node_group_key = r.riga_prima->>'node_group_key'
     WHERE node_id = r.chiave;
  END LOOP;
  FOR r IN SELECT chiave, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_visualization_edges' LOOP
    UPDATE sys.sys_visualization_edges SET edge_target_node_id = (r.riga_prima->>'edge_target_node_id')::uuid
     WHERE edge_id = r.chiave;
  END LOOP;

  -- archi e nodi creati dalla corsa per i posti vacanti (dopo aver rimesso gli archi di prima)
  DELETE FROM sys.sys_visualization_edges
   WHERE edge_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                      WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_visualization_edges');
  DELETE FROM sys.sys_visualization_nodes
   WHERE node_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                      WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_visualization_nodes');

  -- ruoli: il MANAGER concesso dalla corsa si revoca; il TEAM_LEADER revocato dalla corsa torna attivo
  UPDATE sys.sys_user_auth_roles SET user_auth_role_revoked_at = clock_timestamp()
   WHERE user_auth_role_revoked_at IS NULL
     AND user_auth_role_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                                WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_user_auth_roles');
  FOR r IN SELECT chiave FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'UPDATE' AND tabella = 'sys_user_auth_roles' LOOP
    UPDATE sys.sys_user_auth_roles SET user_auth_role_revoked_at = NULL, user_auth_role_revoked_by = NULL
     WHERE user_auth_role_id = r.chiave;
  END LOOP;

  -- la storia scritta dalla corsa si toglie (l'ha creata la corsa, e dopo l'inversa non è più vera)
  DELETE FROM sys.sys_organization_unit_history
   WHERE organization_unit_history_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                                           WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT'
                                             AND tabella = 'sys_organization_unit_history');

  -- traduzioni: quelle sovrascritte tornano, quelle nuove della corsa si tolgono
  FOR r IN SELECT azione, riga_prima FROM staging.rtl_rete_commerciale_undo
            WHERE run_id = v_run AND annullato_il IS NULL AND tabella = 'sys_reference_translations' LOOP
    IF r.azione = 'UPDATE' THEN
      UPDATE sys.sys_reference_translations SET text = r.riga_prima->>'text', source = r.riga_prima->>'source', updated_at = (r.riga_prima->>'updated_at')::timestamptz
       WHERE reference_translation_id = (r.riga_prima->>'reference_translation_id')::uuid;
    ELSE
      DELETE FROM sys.sys_reference_translations
       WHERE entity_table = r.riga_prima->>'entity_table' AND entity_id = (r.riga_prima->>'entity_id')::uuid
         AND field = r.riga_prima->>'field' AND locale = 'en';
    END IF;
  END LOOP;

  -- post-condizione: i posti vacanti sono spenti e senza titolari; nessun nodo del grafo li ricorda
  SELECT count(*) INTO nn FROM sys.sys_positions x
   WHERE x.position_id IN (SELECT chiave FROM staging.rtl_rete_commerciale_undo
                            WHERE run_id = v_run AND annullato_il IS NULL AND azione = 'INSERT' AND tabella = 'sys_positions')
     AND (x.position_is_active OR EXISTS (SELECT 1 FROM sys.sys_visualization_nodes g WHERE g.node_source_entity_id = x.position_id));
  IF nn <> 0 THEN RAISE EXCEPTION 'post-condizione: % posti vacanti ancora attivi o con un nodo nel grafo', nn; END IF;

  UPDATE staging.rtl_rete_commerciale_undo SET annullato_il = clock_timestamp()
   WHERE run_id = v_run AND annullato_il IS NULL;
  RAISE NOTICE 'inversa: % righe del giornale annullate', n;
END $$;

SELECT d.regola, d.violazioni FROM sys.fn_organization_integrity_violations() d ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'INVERSA APPLICATA.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO dell''inversa: niente scritto (ROLLBACK).'
\endif
