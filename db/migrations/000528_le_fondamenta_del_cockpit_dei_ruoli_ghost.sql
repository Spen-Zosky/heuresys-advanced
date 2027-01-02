-- ============================================================================================
-- 000528 — Le fondamenta del cockpit dei ruoli ghost: il catalogo degli strumenti, le soglie,
--          le fotografie e il riconoscimento degli allarmi.
--          (ADR-0063 D2 e D3; proposte P-01, P-02 e P-03 del documento «Cockpit HR e
--          Organizzazione: proposte strutturali da approvare», approvate da Enzo il 2026-11-28)
--
-- IL FATTO. Ogni ruolo dell'organizzazione ghost governa il suo perimetro da un cockpit: parametri
-- di volo, spie, allarmi di tre livelli (avviso, attenzione, informazione) e interventi da
-- confermare. Il prototipo del ruolo HRMS_MANAGER, la divisione Risorse Umane e Organizzazione,
-- legge i dati veri di RTL, ma nel database mancavano tre cose: l'elenco degli strumenti con la
-- loro definizione, le soglie che decidono il colore e la storia dei valori, senza la quale non
-- c'è una tendenza mensile o trimestrale. Mancava anche la traccia di chi ha visto un allarme e
-- di chi l'ha accantonato, e per quanto (ISA-18.2).
--
-- PERCHÉ NON SI RIUSANO LE TABELLE DEI KPI. `sys_kpi_definitions`, `sys_kpi_targets` e
-- `sys_kpi_measurements` (000015) descrivono gli indicatori di prestazione del business, con
-- obiettivi e misure per persona o per posizione (`sys_kpi_targets_scope_check` lo pretende).
-- Uno strumento del cockpit misura invece lo stato dell'organizzazione intera o di un'unità
-- (quota di posizioni coperte, obiettivi in ritardo, formazioni scadute). Metterli insieme
-- gonfierebbe il catalogo del business con strumenti di governo e renderebbe falsi i conteggi dei
-- KPI che il cockpit stesso controlla. Il collegamento resta possibile: uno strumento che è anche
-- un KPI del business lo dichiara in `cockpit_indicator_kpi_definition_id`.
--
-- PERCHÉ LA P-03 QUI È SOLO A METÀ. Il documento proponeva di legare le proposte dell'agente
-- (`sys_agent_proposals`) all'allarme che le ha fatte nascere. Rileggendo la 000483: quella
-- tabella tiene le proposte della conversazione con l'assistente, che scadono entro un'ora per
-- vincolo (`sys_agent_proposals_expiry_ck`). Un intervento preparato dal cockpit vive giorni e
-- passa per una conferma della persona: ha bisogno di una tabella sua, che arriva con il modulo
-- degli interventi. Qui c'è l'altra metà, il riconoscimento e l'accantonamento degli allarmi.
--
-- LA MISURA (produzione, 2026-11-28, sola lettura, ruolo heuresys_agenti): i valori del prototipo
-- sono in /mnt/project-files/cockpit-hrms/MISURE_RTL_cockpit-hrms_20261128.json; le tabelle qui
-- create non esistono. Le soglie scritte sotto sono quelle del prototipo.
--
-- CHE COSA CREA. Solo aggiunte; nessuna tabella esistente cambia.
--   · `sys.sys_cockpit_indicators`: il catalogo degli strumenti, della piattaforma e non di un
--     tenant (come i ruoli): codice, ruolo ghost che lo governa, squadra del Capo (i sette pannelli),
--     nome e definizione in italiano (inglese in sys_reference_translations, ADR-0029 e ADR-0062),
--     tabelle da cui si calcola, unità, verso, cadenza, se sta nel quadro principale.
--   · `sys.sys_cockpit_thresholds`: le soglie per tenant. Un valore è AVVISO sotto
--     `red_below` o sopra `red_above`, ATTENZIONE sotto `amber_below` o sopra `amber_above`,
--     altrimenti VERDE; uno strumento senza soglie è NEUTRO. Una soglia nasce PROPOSTA e diventa
--     APPROVATA solo con chi l'ha approvata e quando (vincolo); una sola APPROVATA e una sola
--     PROPOSTA aperte per strumento e tenant.
--   · `sys.sys_cockpit_indicator_snapshots`: la fotografia di uno strumento a una data, per il
--     tenant intero o per un'unità: valore, numeratore e denominatore, stato, data del dato
--     sottostante e, se lo strumento è in avaria, il perché. La riempirà il giro notturno del modulo
--     del cockpit: vuota finché non gira.
--   · `sys.sys_cockpit_alert_acks`: il registro, solo in aggiunta, di chi ha riconosciuto,
--     accantonato o ripristinato un allarme. Accantonare chiede il motivo e una scadenza entro
--     90 giorni (ISA-18.2: un allarme non si spegne per sempre).
--   · Guardie: l'unità e la soglia di una fotografia, la persona di un'approvazione, la persona e
--     la fotografia di un riconoscimento stanno nello stesso tenant della riga (I5, FK più
--     guardia, mai RLS). Una soglia nasce proposta e solo una persona la approva; una soglia
--     approvata o ritirata non si riscrive (ADR-0063 D3).
--   · I dati: i 39 strumenti del cockpit HRMS_MANAGER e, per ogni tenant, le soglie proposte
--     dall'agente per i 34 strumenti che ne hanno. Restano PROPOSTE: le approva la persona che
--     tiene il ruolo, dal cockpit (ADR-0063 D3). Il seed porta a uno stato dichiarato: il catalogo
--     coincide con questo file; una soglia proposta dall'agente e non ancora decisa coincide con
--     questo file; una soglia che una persona ha approvato o ritirato non si tocca, e per quello
--     strumento l'agente non ripropone niente.
--
-- CLASSIFICAZIONE E REGISTRO: quattro tabelle classificate in 000429 e registrate in 000062, file
--   di numero minore, emendati come per la 000522 e la 000523. Le tabelle ancora vuote hanno il
--   loro motivo in db/scripts/audit-storia36-empty-tables.txt.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli DROP/ADD, funzioni CREATE OR REPLACE, trigger DROP IF EXISTS
--   e CREATE, seed con ON CONFLICT e con la condizione sulle righe decise da una persona.
-- ROLLBACK DICHIARATO (le tabelle sono nuove; si perdono le fotografie, le soglie approvate e i
--   riconoscimenti, e lo si dichiara):
--   DELETE FROM sys.sys_reference_translations WHERE entity_table = 'sys_cockpit_indicators';
--   DELETE FROM sys.sys_translatable_field WHERE entity_table = 'sys_cockpit_indicators';
--   DROP TABLE sys.sys_cockpit_alert_acks, sys.sys_cockpit_indicator_snapshots,
--              sys.sys_cockpit_thresholds, sys.sys_cockpit_indicators;
--   DROP FUNCTION sys.sys_cockpit_guardia_tenant(), sys.sys_cockpit_alert_acks_solo_aggiunta(),
--                 sys.sys_cockpit_campi_cambiati(jsonb, jsonb, text[], text[]);
--   e le righe in 000429, 000062 e audit-storia36-empty-tables.txt.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ── 0. La misura prima ──────────────────────────────────────────────────────────────────────
CREATE TEMP TABLE _prima_000528 ON COMMIT DROP AS
SELECT (SELECT count(*) FROM sys.sys_tenancies)          AS tenant,
       (SELECT count(*) FROM sys.sys_users)              AS persone,
       (SELECT count(*) FROM sys.sys_organization_units) AS unita,
       (SELECT count(*) FROM sys.sys_kpi_definitions)    AS kpi;

-- ── 1. Il catalogo degli strumenti ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_indicators (
  cockpit_indicator_id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_indicator_code              varchar(64)  NOT NULL,
  cockpit_indicator_role_id           uuid NOT NULL REFERENCES sys.sys_auth_roles(auth_role_id) ON DELETE RESTRICT,
  cockpit_indicator_squad             varchar(24)  NOT NULL,
  cockpit_indicator_display_order     smallint     NOT NULL,
  cockpit_indicator_unit              varchar(16)  NOT NULL,
  cockpit_indicator_polarity          varchar(24)  NOT NULL,
  cockpit_indicator_cadence           varchar(16)  NOT NULL,
  cockpit_indicator_is_primary        boolean      NOT NULL DEFAULT false,
  cockpit_indicator_sources           text         NOT NULL,
  cockpit_indicator_name              varchar(160) NOT NULL,
  cockpit_indicator_definition        text         NOT NULL,
  cockpit_indicator_kpi_definition_id uuid REFERENCES sys.sys_kpi_definitions(kpi_definition_id) ON DELETE SET NULL,
  cockpit_indicator_is_active         boolean      NOT NULL DEFAULT true,
  created_at                          timestamptz  NOT NULL DEFAULT now(),
  updated_at                          timestamptz  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_indicators_code_uq
  ON sys.sys_cockpit_indicators (cockpit_indicator_code);
CREATE INDEX IF NOT EXISTS sys_cockpit_indicators_role_idx
  ON sys.sys_cockpit_indicators (cockpit_indicator_role_id, cockpit_indicator_display_order);

ALTER TABLE sys.sys_cockpit_indicators DROP CONSTRAINT IF EXISTS sys_cockpit_indicators_squad_check;
ALTER TABLE sys.sys_cockpit_indicators ADD CONSTRAINT sys_cockpit_indicators_squad_check
  CHECK (cockpit_indicator_squad IN ('TALENTI', 'COMPETENZE', 'OBIETTIVI', 'SELEZIONE',
                                     'ORGANIZZAZIONE', 'PROCESSI', 'AMMINISTRAZIONE'));
ALTER TABLE sys.sys_cockpit_indicators DROP CONSTRAINT IF EXISTS sys_cockpit_indicators_unit_check;
ALTER TABLE sys.sys_cockpit_indicators ADD CONSTRAINT sys_cockpit_indicators_unit_check
  CHECK (cockpit_indicator_unit IN ('PERCENTUALE', 'CONTEGGIO', 'GIORNI', 'RAPPORTO', 'PUNTEGGIO'));
-- gli stessi tre versi dei KPI del business (000015), così chi legge uno legge l'altro
ALTER TABLE sys.sys_cockpit_indicators DROP CONSTRAINT IF EXISTS sys_cockpit_indicators_polarity_check;
ALTER TABLE sys.sys_cockpit_indicators ADD CONSTRAINT sys_cockpit_indicators_polarity_check
  CHECK (cockpit_indicator_polarity IN ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER', 'TARGET_RANGE'));
ALTER TABLE sys.sys_cockpit_indicators DROP CONSTRAINT IF EXISTS sys_cockpit_indicators_cadence_check;
ALTER TABLE sys.sys_cockpit_indicators ADD CONSTRAINT sys_cockpit_indicators_cadence_check
  CHECK (cockpit_indicator_cadence IN ('GIORNALIERA', 'MENSILE', 'TRIMESTRALE'));
ALTER TABLE sys.sys_cockpit_indicators DROP CONSTRAINT IF EXISTS sys_cockpit_indicators_text_check;
ALTER TABLE sys.sys_cockpit_indicators ADD CONSTRAINT sys_cockpit_indicators_text_check
  CHECK (length(btrim(cockpit_indicator_name)) > 0 AND length(btrim(cockpit_indicator_definition)) > 0
     AND length(btrim(cockpit_indicator_sources)) > 0);

DROP TRIGGER IF EXISTS sys_cockpit_indicators_set_updated_at ON sys.sys_cockpit_indicators;
CREATE TRIGGER sys_cockpit_indicators_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_indicators
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_cockpit_indicators IS
  'ADR-0063 D2, mig 000528: catalogo degli strumenti del cockpit dei ruoli ghost, della piattaforma; nome e definizione in italiano, inglese in sys_reference_translations.';

-- ── 2. Le soglie, per tenant ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_thresholds (
  cockpit_threshold_id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_threshold_tenant_id    uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_threshold_indicator_id uuid NOT NULL REFERENCES sys.sys_cockpit_indicators(cockpit_indicator_id) ON DELETE CASCADE,
  cockpit_threshold_amber_below  numeric(18,4),
  cockpit_threshold_red_below    numeric(18,4),
  cockpit_threshold_amber_above  numeric(18,4),
  cockpit_threshold_red_above    numeric(18,4),
  cockpit_threshold_status       varchar(16) NOT NULL DEFAULT 'PROPOSTA',
  cockpit_threshold_origin       varchar(24) NOT NULL,
  cockpit_threshold_rationale    text,
  cockpit_threshold_approved_by  uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  cockpit_threshold_approved_at  timestamptz,
  cockpit_threshold_valid_from   date NOT NULL DEFAULT current_date,
  cockpit_threshold_valid_to     date,
  created_at                     timestamptz NOT NULL DEFAULT now(),
  updated_at                     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_cockpit_thresholds DROP CONSTRAINT IF EXISTS sys_cockpit_thresholds_status_check;
ALTER TABLE sys.sys_cockpit_thresholds ADD CONSTRAINT sys_cockpit_thresholds_status_check
  CHECK (cockpit_threshold_status IN ('PROPOSTA', 'APPROVATA', 'RITIRATA'));
ALTER TABLE sys.sys_cockpit_thresholds DROP CONSTRAINT IF EXISTS sys_cockpit_thresholds_origin_check;
ALTER TABLE sys.sys_cockpit_thresholds ADD CONSTRAINT sys_cockpit_thresholds_origin_check
  CHECK (cockpit_threshold_origin IN ('PROPOSTA_AGENTE', 'DECISIONE_PERSONA', 'NORMA', 'RIFERIMENTO_SETTORE'));
-- almeno un limite, e i limiti in ordine: il rosso sta oltre l'ambra
ALTER TABLE sys.sys_cockpit_thresholds DROP CONSTRAINT IF EXISTS sys_cockpit_thresholds_values_check;
ALTER TABLE sys.sys_cockpit_thresholds ADD CONSTRAINT sys_cockpit_thresholds_values_check
  CHECK (num_nonnulls(cockpit_threshold_amber_below, cockpit_threshold_red_below,
                      cockpit_threshold_amber_above, cockpit_threshold_red_above) > 0
     AND (cockpit_threshold_red_below IS NULL OR cockpit_threshold_amber_below IS NULL
          OR cockpit_threshold_red_below <= cockpit_threshold_amber_below)
     AND (cockpit_threshold_red_above IS NULL OR cockpit_threshold_amber_above IS NULL
          OR cockpit_threshold_amber_above <= cockpit_threshold_red_above)
     AND (cockpit_threshold_amber_below IS NULL OR cockpit_threshold_amber_above IS NULL
          OR cockpit_threshold_amber_below < cockpit_threshold_amber_above));
-- approvata vuol dire: chi e quando
ALTER TABLE sys.sys_cockpit_thresholds DROP CONSTRAINT IF EXISTS sys_cockpit_thresholds_approved_check;
ALTER TABLE sys.sys_cockpit_thresholds ADD CONSTRAINT sys_cockpit_thresholds_approved_check
  CHECK (cockpit_threshold_status <> 'APPROVATA' OR cockpit_threshold_approved_at IS NOT NULL);
ALTER TABLE sys.sys_cockpit_thresholds DROP CONSTRAINT IF EXISTS sys_cockpit_thresholds_validity_check;
ALTER TABLE sys.sys_cockpit_thresholds ADD CONSTRAINT sys_cockpit_thresholds_validity_check
  CHECK (cockpit_threshold_valid_to IS NULL OR cockpit_threshold_valid_to >= cockpit_threshold_valid_from);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_thresholds_one_approved_uq
  ON sys.sys_cockpit_thresholds (cockpit_threshold_tenant_id, cockpit_threshold_indicator_id)
  WHERE cockpit_threshold_status = 'APPROVATA' AND cockpit_threshold_valid_to IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_thresholds_one_proposed_uq
  ON sys.sys_cockpit_thresholds (cockpit_threshold_tenant_id, cockpit_threshold_indicator_id)
  WHERE cockpit_threshold_status = 'PROPOSTA' AND cockpit_threshold_valid_to IS NULL;
CREATE INDEX IF NOT EXISTS sys_cockpit_thresholds_indicator_idx
  ON sys.sys_cockpit_thresholds (cockpit_threshold_indicator_id);

DROP TRIGGER IF EXISTS sys_cockpit_thresholds_set_updated_at ON sys.sys_cockpit_thresholds;
CREATE TRIGGER sys_cockpit_thresholds_set_updated_at BEFORE UPDATE ON sys.sys_cockpit_thresholds
  FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();

COMMENT ON TABLE sys.sys_cockpit_thresholds IS
  'ADR-0063 D3, mig 000528: soglie degli strumenti del cockpit per tenant; nascono PROPOSTE, le approva la persona che tiene il ruolo.';

-- ── 3. Le fotografie ────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_indicator_snapshots (
  cockpit_snapshot_id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_snapshot_tenant_id    uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_snapshot_indicator_id uuid NOT NULL REFERENCES sys.sys_cockpit_indicators(cockpit_indicator_id) ON DELETE CASCADE,
  cockpit_snapshot_date         date NOT NULL,
  -- vuota = il tenant intero
  cockpit_snapshot_unit_id      uuid REFERENCES sys.sys_organization_units(organization_unit_id) ON DELETE CASCADE,
  cockpit_snapshot_value        numeric(18,4),
  cockpit_snapshot_numerator    numeric(18,4),
  cockpit_snapshot_denominator  numeric(18,4),
  cockpit_snapshot_state        varchar(16) NOT NULL,
  cockpit_snapshot_threshold_id uuid REFERENCES sys.sys_cockpit_thresholds(cockpit_threshold_id) ON DELETE SET NULL,
  cockpit_snapshot_data_as_of   date,
  cockpit_snapshot_inop_reason  text,
  cockpit_snapshot_computed_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_cockpit_indicator_snapshots DROP CONSTRAINT IF EXISTS sys_cockpit_snapshots_state_check;
ALTER TABLE sys.sys_cockpit_indicator_snapshots ADD CONSTRAINT sys_cockpit_snapshots_state_check
  CHECK (cockpit_snapshot_state IN ('VERDE', 'ATTENZIONE', 'AVVISO', 'NEUTRO', 'AVARIA'));
-- uno strumento in avaria dice perché e non ha un valore; gli altri hanno un valore
ALTER TABLE sys.sys_cockpit_indicator_snapshots DROP CONSTRAINT IF EXISTS sys_cockpit_snapshots_inop_check;
ALTER TABLE sys.sys_cockpit_indicator_snapshots ADD CONSTRAINT sys_cockpit_snapshots_inop_check
  CHECK ((cockpit_snapshot_state = 'AVARIA'
          AND cockpit_snapshot_inop_reason IS NOT NULL AND length(btrim(cockpit_snapshot_inop_reason)) > 0)
      OR (cockpit_snapshot_state <> 'AVARIA' AND cockpit_snapshot_value IS NOT NULL));
ALTER TABLE sys.sys_cockpit_indicator_snapshots DROP CONSTRAINT IF EXISTS sys_cockpit_snapshots_ratio_check;
ALTER TABLE sys.sys_cockpit_indicator_snapshots ADD CONSTRAINT sys_cockpit_snapshots_ratio_check
  CHECK (cockpit_snapshot_denominator IS NULL OR cockpit_snapshot_denominator >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS sys_cockpit_snapshots_uq
  ON sys.sys_cockpit_indicator_snapshots (cockpit_snapshot_tenant_id, cockpit_snapshot_indicator_id,
     cockpit_snapshot_date, COALESCE(cockpit_snapshot_unit_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS sys_cockpit_snapshots_series_idx
  ON sys.sys_cockpit_indicator_snapshots (cockpit_snapshot_indicator_id, cockpit_snapshot_tenant_id, cockpit_snapshot_date DESC);

COMMENT ON TABLE sys.sys_cockpit_indicator_snapshots IS
  'ADR-0063 D2, mig 000528: fotografia di uno strumento del cockpit a una data, per il tenant o per un''unità; la scrive il giro notturno del cockpit.';

-- ── 4. Il riconoscimento degli allarmi ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_cockpit_alert_acks (
  cockpit_alert_ack_id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cockpit_alert_ack_tenant_id     uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  cockpit_alert_ack_indicator_id  uuid NOT NULL REFERENCES sys.sys_cockpit_indicators(cockpit_indicator_id) ON DELETE CASCADE,
  cockpit_alert_ack_snapshot_id   uuid REFERENCES sys.sys_cockpit_indicator_snapshots(cockpit_snapshot_id) ON DELETE SET NULL,
  cockpit_alert_ack_user_id       uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  cockpit_alert_ack_action        varchar(16) NOT NULL,
  cockpit_alert_ack_reason        text,
  cockpit_alert_ack_shelved_until timestamptz,
  created_at                      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_cockpit_alert_acks DROP CONSTRAINT IF EXISTS sys_cockpit_alert_acks_action_check;
ALTER TABLE sys.sys_cockpit_alert_acks ADD CONSTRAINT sys_cockpit_alert_acks_action_check
  CHECK (cockpit_alert_ack_action IN ('RICONOSCIUTO', 'ACCANTONATO', 'RIPRISTINATO'));
-- accantonare chiede un motivo e una scadenza entro 90 giorni; le altre azioni non hanno scadenza
ALTER TABLE sys.sys_cockpit_alert_acks DROP CONSTRAINT IF EXISTS sys_cockpit_alert_acks_shelve_check;
ALTER TABLE sys.sys_cockpit_alert_acks ADD CONSTRAINT sys_cockpit_alert_acks_shelve_check
  CHECK ((cockpit_alert_ack_action = 'ACCANTONATO'
          AND cockpit_alert_ack_reason IS NOT NULL AND length(btrim(cockpit_alert_ack_reason)) > 0
          AND cockpit_alert_ack_shelved_until IS NOT NULL
          AND cockpit_alert_ack_shelved_until > created_at
          AND cockpit_alert_ack_shelved_until <= created_at + interval '90 days')
      OR (cockpit_alert_ack_action <> 'ACCANTONATO' AND cockpit_alert_ack_shelved_until IS NULL));

CREATE INDEX IF NOT EXISTS sys_cockpit_alert_acks_indicator_idx
  ON sys.sys_cockpit_alert_acks (cockpit_alert_ack_tenant_id, cockpit_alert_ack_indicator_id, created_at DESC);

COMMENT ON TABLE sys.sys_cockpit_alert_acks IS
  'ADR-0063 D3, mig 000528: registro solo in aggiunta dei riconoscimenti e degli accantonamenti degli allarmi del cockpit (ISA-18.2).';

-- Emendato il 2026-11-29 (PR #623, revisione indipendente): chi decide nel cockpit è una persona in
-- forza, la regola di personaInForza (apps/api/src/lib/scope/persone.ts): non SERVICE, non
-- DEACTIVATED, non cessata. La usano le guardie di questo file, della 000529 e della 000530.
CREATE OR REPLACE FUNCTION sys.sys_cockpit_persona_in_forza(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM sys.sys_users u
     WHERE u.user_id = p_user
       AND u.user_type IS DISTINCT FROM 'SERVICE'
       AND u.user_status IS DISTINCT FROM 'DEACTIVATED'
       AND NOT EXISTS (SELECT 1 FROM sys.sys_user_employment ue
                        WHERE ue.user_employment_user_id = u.user_id
                          AND ue.user_employment_termination_date <= (now() AT TIME ZONE 'Europe/Rome')::date))
$$;
COMMENT ON FUNCTION sys.sys_cockpit_persona_in_forza(uuid) IS
  '000528 (PR #623): vero se l''utenza è una persona in forza oggi (non SERVICE, non DEACTIVATED, non cessata). Chi approva, conferma, giudica, mette in coda o riconosce nel cockpit deve esserlo.';

-- il registro non si riscrive e non si cancella a mano: le sole modifiche ammesse sono quelle delle
-- cancellazioni a valle (la persona o la fotografia che se ne vanno diventano vuote; il tenant o lo
-- strumento che se ne vanno portano via la riga, da un vincolo dentro un altro trigger)
CREATE OR REPLACE FUNCTION sys.sys_cockpit_alert_acks_solo_aggiunta() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_campi text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF pg_trigger_depth() <= 1 THEN
      RAISE EXCEPTION 'sys_cockpit_alert_acks: il registro dei riconoscimenti non si cancella (riga %)', OLD.cockpit_alert_ack_id
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD), ARRAY[]::text[],
    ARRAY['cockpit_alert_ack_user_id=sys_users.user_id',
          'cockpit_alert_ack_snapshot_id=sys_cockpit_indicator_snapshots.cockpit_snapshot_id']);
  IF cardinality(v_campi) > 0 THEN
    RAISE EXCEPTION 'sys_cockpit_alert_acks: il registro dei riconoscimenti non si riscrive (riga %: %)',
      OLD.cockpit_alert_ack_id, array_to_string(v_campi, ', ') USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_alert_acks_solo_aggiunta ON sys.sys_cockpit_alert_acks;
CREATE TRIGGER sys_cockpit_alert_acks_solo_aggiunta BEFORE UPDATE OR DELETE ON sys.sys_cockpit_alert_acks
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_alert_acks_solo_aggiunta();

-- ── 5. Le guardie del tenant (I5) e della decisione (ADR-0063 D3) ─────────────────────────────
-- Emendato il 2026-11-28 prima del primo rilascio, dopo la revisione di sicurezza della PR #596:
-- la guardia controllava la soglia di una fotografia solo se non aveva già controllato l'unità,
-- non controllava la fotografia di un riconoscimento e lasciava nascere una soglia già approvata.
--
-- Il confronto dei campi. Restituisce i campi che sono cambiati fra OLD e NEW, salvo quelli
-- liberi e salvo quelli che diventano vuoti per un ON DELETE SET NULL. Un campo annullabile si
-- scrive `colonna=tabella.chiave`: il vuoto è ammesso solo se la riga a cui puntava non c'è più,
-- così chi ha deciso non si cancella a mano mentre la persona esiste ancora. La usano anche la
-- 000529 e la 000530.
CREATE OR REPLACE FUNCTION sys.sys_cockpit_campi_cambiati(
  p_new jsonb, p_old jsonb, p_liberi text[], p_annullabili text[]
) RETURNS text[]
LANGUAGE plpgsql STABLE AS $$
DECLARE v_campi text[] := '{}'; k text; v_ann text; v_tab text; v_chiave text; v_esiste boolean;
BEGIN
  FOR k IN SELECT jsonb_object_keys(p_new) ORDER BY 1 LOOP
    CONTINUE WHEN k = ANY (p_liberi || ARRAY['updated_at']);
    CONTINUE WHEN (p_new -> k) IS NOT DISTINCT FROM (p_old -> k);
    SELECT a INTO v_ann FROM unnest(p_annullabili) AS a WHERE split_part(a, '=', 1) = k;
    IF v_ann IS NOT NULL AND (p_new -> k) = 'null'::jsonb THEN
      v_tab := split_part(split_part(v_ann, '=', 2), '.', 1);
      v_chiave := split_part(split_part(v_ann, '=', 2), '.', 2);
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM sys.%I WHERE %I = $1)', v_tab, v_chiave)
        INTO v_esiste USING (p_old ->> k)::uuid;
      CONTINUE WHEN NOT v_esiste;
    END IF;
    v_campi := v_campi || k;
  END LOOP;
  RETURN v_campi;
END $$;
COMMENT ON FUNCTION sys.sys_cockpit_campi_cambiati(jsonb, jsonb, text[], text[]) IS
  '000528: i campi cambiati fra due versioni di una riga del cockpit, esclusi quelli liberi e quelli annullati da un ON DELETE SET NULL (la riga puntata non esiste più). Serve alle guardie che rendono immutabile una decisione presa.';

-- L'unità e la soglia di una fotografia, la persona che approva una soglia, la persona e la
-- fotografia di un riconoscimento stanno nello stesso tenant della riga; la soglia e la
-- fotografia parlano dello stesso strumento della riga. Ogni collegamento si controlla da sé.
-- Una soglia nasce PROPOSTA: diventa APPROVATA solo per un aggiornamento che porta chi approva,
-- e il quando lo scrive il database. Una soglia approvata non cambia più valori, autore o data:
-- si ritira soltanto; una soglia ritirata non cambia più.
-- Emendato il 2026-11-29 (PR #623): chi approva una soglia o riconosce un allarme è una persona in
-- forza; un riconoscimento nasce sempre con la sua persona; l'approvazione non cambia la soglia.
CREATE OR REPLACE FUNCTION sys.sys_cockpit_guardia_tenant() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_tenant uuid; v_indicatore uuid; v_altro uuid; v_altro_ind uuid; v_campi text[];
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) -> (TG_ARGV[0]) IS DISTINCT FROM to_jsonb(OLD) -> (TG_ARGV[0]) THEN
    RAISE EXCEPTION 'cockpit: una riga non cambia tenant' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_TABLE_NAME = 'sys_cockpit_indicator_snapshots' THEN
    v_tenant := NEW.cockpit_snapshot_tenant_id;
    v_indicatore := NEW.cockpit_snapshot_indicator_id;
    IF NEW.cockpit_snapshot_unit_id IS NOT NULL THEN
      SELECT organization_unit_tenant_id INTO v_altro FROM sys.sys_organization_units
       WHERE organization_unit_id = NEW.cockpit_snapshot_unit_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: l''unità della fotografia è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.cockpit_snapshot_threshold_id IS NOT NULL THEN
      SELECT cockpit_threshold_tenant_id, cockpit_threshold_indicator_id INTO v_altro, v_altro_ind
        FROM sys.sys_cockpit_thresholds WHERE cockpit_threshold_id = NEW.cockpit_snapshot_threshold_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la soglia della fotografia è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF v_altro_ind IS DISTINCT FROM v_indicatore THEN
        RAISE EXCEPTION 'cockpit: la soglia della fotografia è di un altro strumento' USING ERRCODE = 'check_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'sys_cockpit_thresholds' THEN
    v_tenant := NEW.cockpit_threshold_tenant_id;
    IF NEW.cockpit_threshold_approved_by IS NOT NULL THEN
      SELECT user_tenant_id INTO v_altro FROM sys.sys_users WHERE user_id = NEW.cockpit_threshold_approved_by;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la persona che approva la soglia è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.cockpit_threshold_status <> 'PROPOSTA' OR NEW.cockpit_threshold_approved_by IS NOT NULL
         OR NEW.cockpit_threshold_approved_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: una soglia nasce proposta; si approva dopo, da una persona' USING ERRCODE = 'check_violation';
      END IF;
    ELSIF OLD.cockpit_threshold_status = 'PROPOSTA' THEN
      IF NEW.cockpit_threshold_status = 'APPROVATA' THEN
        IF NEW.cockpit_threshold_approved_by IS NULL THEN
          RAISE EXCEPTION 'cockpit: una soglia si approva solo con la persona che la approva' USING ERRCODE = 'check_violation';
        END IF;
        IF NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_threshold_approved_by) THEN
          RAISE EXCEPTION 'cockpit: una soglia la approva una persona in forza, non un''utenza di servizio' USING ERRCODE = 'check_violation';
        END IF;
        NEW.cockpit_threshold_approved_at := now();
      ELSIF NEW.cockpit_threshold_approved_by IS NOT NULL OR NEW.cockpit_threshold_approved_at IS NOT NULL THEN
        RAISE EXCEPTION 'cockpit: una soglia non approvata non ha chi l''ha approvata' USING ERRCODE = 'check_violation';
      END IF;
      -- la decisione vale per ciò che la persona ha visto: nel passaggio cambiano solo stato,
      -- chi decide, quando e la fine della validità
      IF NEW.cockpit_threshold_status <> 'PROPOSTA' THEN
        v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
          ARRAY['cockpit_threshold_status', 'cockpit_threshold_approved_by', 'cockpit_threshold_approved_at',
                'cockpit_threshold_valid_to'], ARRAY[]::text[]);
        IF cardinality(v_campi) > 0 THEN
          RAISE EXCEPTION 'cockpit: la decisione su una soglia non ne cambia il contenuto (%)', array_to_string(v_campi, ', ')
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    ELSE
      IF OLD.cockpit_threshold_status = 'RITIRATA' AND NEW.cockpit_threshold_status <> 'RITIRATA' THEN
        RAISE EXCEPTION 'cockpit: una soglia ritirata non torna in vigore' USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.cockpit_threshold_status = 'PROPOSTA' THEN
        RAISE EXCEPTION 'cockpit: una soglia decisa non torna proposta' USING ERRCODE = 'check_violation';
      END IF;
      v_campi := sys.sys_cockpit_campi_cambiati(to_jsonb(NEW), to_jsonb(OLD),
        CASE WHEN OLD.cockpit_threshold_status = 'APPROVATA'
             THEN ARRAY['cockpit_threshold_status', 'cockpit_threshold_valid_to'] ELSE ARRAY[]::text[] END,
        ARRAY['cockpit_threshold_approved_by=sys_users.user_id']);
      IF cardinality(v_campi) > 0 THEN
        RAISE EXCEPTION 'cockpit: una soglia % non si riscrive (%)', lower(OLD.cockpit_threshold_status),
          array_to_string(v_campi, ', ') USING ERRCODE = 'check_violation';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'sys_cockpit_alert_acks' THEN
    v_tenant := NEW.cockpit_alert_ack_tenant_id;
    -- un riconoscimento nasce con la persona che lo dà: senza, non è un riconoscimento
    IF TG_OP = 'INSERT' AND NEW.cockpit_alert_ack_user_id IS NULL THEN
      RAISE EXCEPTION 'cockpit: un allarme si riconosce solo con la persona che lo riconosce' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.cockpit_alert_ack_user_id IS NOT NULL THEN
      SELECT user_tenant_id INTO v_altro FROM sys.sys_users WHERE user_id = NEW.cockpit_alert_ack_user_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la persona che riconosce l''allarme è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF TG_OP = 'INSERT' AND NOT sys.sys_cockpit_persona_in_forza(NEW.cockpit_alert_ack_user_id) THEN
        RAISE EXCEPTION 'cockpit: un allarme lo riconosce una persona in forza, non un''utenza di servizio' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    IF NEW.cockpit_alert_ack_snapshot_id IS NOT NULL THEN
      SELECT cockpit_snapshot_tenant_id, cockpit_snapshot_indicator_id INTO v_altro, v_altro_ind
        FROM sys.sys_cockpit_indicator_snapshots WHERE cockpit_snapshot_id = NEW.cockpit_alert_ack_snapshot_id;
      IF v_altro IS DISTINCT FROM v_tenant THEN
        RAISE EXCEPTION 'cockpit: la fotografia dell''allarme è di un altro tenant' USING ERRCODE = 'check_violation';
      END IF;
      IF v_altro_ind IS DISTINCT FROM NEW.cockpit_alert_ack_indicator_id THEN
        RAISE EXCEPTION 'cockpit: la fotografia dell''allarme è di un altro strumento' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sys_cockpit_snapshots_guardia_tenant ON sys.sys_cockpit_indicator_snapshots;
CREATE TRIGGER sys_cockpit_snapshots_guardia_tenant BEFORE INSERT OR UPDATE ON sys.sys_cockpit_indicator_snapshots
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_guardia_tenant('cockpit_snapshot_tenant_id');
DROP TRIGGER IF EXISTS sys_cockpit_thresholds_guardia_tenant ON sys.sys_cockpit_thresholds;
CREATE TRIGGER sys_cockpit_thresholds_guardia_tenant BEFORE INSERT OR UPDATE ON sys.sys_cockpit_thresholds
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_guardia_tenant('cockpit_threshold_tenant_id');
DROP TRIGGER IF EXISTS sys_cockpit_alert_acks_guardia_tenant ON sys.sys_cockpit_alert_acks;
CREATE TRIGGER sys_cockpit_alert_acks_guardia_tenant BEFORE INSERT OR UPDATE ON sys.sys_cockpit_alert_acks
  FOR EACH ROW EXECUTE FUNCTION sys.sys_cockpit_guardia_tenant('cockpit_alert_ack_tenant_id');

-- ── 6. Il catalogo del cockpit HRMS_MANAGER, stato dichiarato ───────────────────────────────
CREATE TEMP TABLE _strumenti_000528 (
  code varchar(64), squad varchar(24), ord smallint, unit varchar(16), polarity varchar(24),
  cadence varchar(16), is_primary boolean, sources text,
  name_it varchar(160), def_it text, name_en text, def_en text
) ON COMMIT DROP;

INSERT INTO _strumenti_000528 VALUES
  ('HR.TAL.CRITICAL_READY_NOW', 'TALENTI', 1, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'MENSILE', true, 'critical_positions, succession_pools, successor_candidates',
   'Critiche con successore pronto ora',
   'Quota delle posizioni critiche il cui miglior candidato del pool di successione è pronto ora.',
   'Critical roles with a ready-now successor',
   'Share of critical positions whose best succession pool candidate is ready now.'),
  ('HR.TAL.CRITICAL_NO_SUCCESSOR', 'TALENTI', 2, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'critical_positions, successor_candidates',
   'Critiche senza alcun successore',
   'Posizioni critiche senza nessun candidato di successione, a qualsiasi orizzonte.',
   'Critical roles with no successor',
   'Critical positions without any succession candidate, at any horizon.'),
  ('HR.TAL.COVERAGE_CALC_AGE', 'TALENTI', 3, 'GIORNI', 'LOWER_IS_BETTER', 'MENSILE', false, 'critical_role_coverage_status',
   'Età del calcolo di copertura dei ruoli critici',
   'Giorni trascorsi dall''ultimo calcolo salvato della copertura dei ruoli critici.',
   'Age of the critical role coverage calculation',
   'Days since the last stored calculation of critical role coverage.'),
  ('HR.TAL.FLIGHT_RISK_HIGH', 'TALENTI', 4, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'flight_risk_scores',
   'Persone a rischio di uscita alto',
   'Persone attive con punteggio di rischio di uscita nella fascia alta.',
   'People at high leaving risk',
   'Active people whose leaving risk score is in the high band.'),
  ('HR.TAL.EXIT_RATE_12M', 'TALENTI', 5, 'PERCENTUALE', 'LOWER_IS_BETTER', 'MENSILE', true, 'user_employment',
   'Uscite negli ultimi 12 mesi',
   'Rapporti di lavoro cessati negli ultimi 12 mesi sull''organico medio del periodo.',
   'Leavers in the last 12 months',
   'Employment relationships ended in the last 12 months over the average headcount of the period.'),
  ('HR.TAL.NINEBOX_TOP', 'TALENTI', 6, 'CONTEGGIO', 'HIGHER_IS_BETTER', 'TRIMESTRALE', false, 'performance_reviews',
   'Prestazione e potenziale alti',
   'Persone nella casella più alta della matrice prestazione e potenziale dell''ultimo ciclo chiuso.',
   'High performance and potential',
   'People in the top box of the performance and potential grid of the last closed cycle.'),
  ('HR.TAL.NINEBOX_BOTTOM', 'TALENTI', 7, 'CONTEGGIO', 'LOWER_IS_BETTER', 'TRIMESTRALE', false, 'performance_reviews',
   'Prestazione e potenziale bassi',
   'Persone nella casella più bassa della matrice prestazione e potenziale dell''ultimo ciclo chiuso.',
   'Low performance and potential',
   'People in the bottom box of the performance and potential grid of the last closed cycle.'),
  ('HR.COM.CRITICAL_GAP_POSITIONS', 'COMPETENZE', 8, 'PERCENTUALE', 'LOWER_IS_BETTER', 'MENSILE', false, 'v_positions_with_critical_skill_gap',
   'Posizioni con lacuna critica',
   'Quota delle posizioni coperte il cui titolare non ha almeno una competenza critica richiesta.',
   'Positions with a critical gap',
   'Share of filled positions whose holder lacks at least one required critical skill.'),
  ('HR.COM.POSITIONS_WITHOUT_REQUIREMENTS', 'COMPETENZE', 9, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'v_positions_with_critical_skill_gap',
   'Posizioni senza requisiti critici',
   'Posizioni coperte senza competenze critiche richieste, su cui la lacuna non si può misurare.',
   'Positions without critical requirements',
   'Filled positions without required critical skills, where the gap cannot be measured.'),
  ('HR.COM.MANDATORY_OVERDUE', 'COMPETENZE', 10, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'user_learning_assignments',
   'Formazione obbligatoria scaduta',
   'Assegnazioni formative obbligatorie aperte oltre la scadenza.',
   'Mandatory training overdue',
   'Open mandatory learning assignments past their due date.'),
  ('HR.COM.CERT_EXPIRING_90D', 'COMPETENZE', 11, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'user_certifications',
   'Certificazioni in scadenza a 90 giorni',
   'Certificazioni delle persone attive che scadono nei prossimi 90 giorni.',
   'Certifications expiring in 90 days',
   'Certifications of active people that expire in the next 90 days.'),
  ('HR.COM.TRAINING_COMPLETION', 'COMPETENZE', 12, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'MENSILE', false, 'user_learning_assignments',
   'Formazione completata',
   'Quota delle assegnazioni formative completate sul totale.',
   'Training completed',
   'Share of learning assignments completed out of all assignments.'),
  ('HR.OBV.REVIEW_CYCLE_COMPLETION', 'OBIETTIVI', 13, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'GIORNALIERA', true, 'review_cycles, performance_reviews',
   'Valutazioni dell''anno svolte',
   'Quota delle valutazioni del ciclo annuale in corso concluse sulle persone attese.',
   'Reviews of the year done',
   'Share of reviews of the current annual cycle completed over the people expected.'),
  ('HR.OBV.GOALS_OVERDUE', 'OBIETTIVI', 14, 'PERCENTUALE', 'LOWER_IS_BETTER', 'GIORNALIERA', true, 'goals',
   'Obiettivi aperti in ritardo',
   'Quota degli obiettivi aperti con la scadenza già passata.',
   'Open goals overdue',
   'Share of open goals whose due date has passed.'),
  ('HR.OBV.CALIBRATIONS_PAST_DATE', 'OBIETTIVI', 15, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'calibration_sessions',
   'Calibrazioni con data passata',
   'Sessioni di calibrazione pianificate con la data passata e mai chiuse.',
   'Calibrations past date',
   'Scheduled calibration sessions whose date has passed and that were never closed.'),
  ('HR.OBV.KPI_MEASURED', 'OBIETTIVI', 16, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'MENSILE', false, 'kpi_targets, kpi_measurements',
   'KPI dell''anno misurati',
   'Quota degli obiettivi numerici dell''anno in corso che hanno almeno una misura.',
   'KPIs of the year measured',
   'Share of numeric targets of the current year with at least one measurement.'),
  ('HR.OBV.OKR_CURRENT', 'OBIETTIVI', 17, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'TRIMESTRALE', false, 'okrs, okr_key_results',
   'Obiettivi chiave aziendali in corso',
   'Quota degli obiettivi chiave attivi il cui periodo comprende la data di oggi.',
   'Company key objectives current',
   'Share of active key objectives whose period includes today.'),
  ('HR.SEL.OPEN_REQUISITIONS_AGE', 'SELEZIONE', 18, 'GIORNI', 'LOWER_IS_BETTER', 'MENSILE', false, 'job_requisitions',
   'Età media delle richieste di personale aperte',
   'Giorni medi dall''apertura delle richieste di personale ancora aperte.',
   'Average age of open job requisitions',
   'Average days since opening of the job requisitions still open.'),
  ('HR.SEL.VACANT_OVER_90D', 'SELEZIONE', 19, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'positions, user_position_assignments',
   'Posizioni vacanti oltre 90 giorni',
   'Posizioni attive senza titolare da oltre 90 giorni.',
   'Positions vacant over 90 days',
   'Active positions without a holder for over 90 days.'),
  ('HR.SEL.TIME_TO_FILL', 'SELEZIONE', 20, 'GIORNI', 'LOWER_IS_BETTER', 'MENSILE', false, 'job_requisitions',
   'Tempo medio di copertura',
   'Giorni medi fra l''apertura e la copertura delle richieste di personale coperte.',
   'Average time to fill',
   'Average days between opening and filling of the filled job requisitions.'),
  ('HR.SEL.OFFER_ACCEPTANCE', 'SELEZIONE', 21, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'MENSILE', false, 'job_offers',
   'Offerte accettate',
   'Quota delle offerte concluse che sono state accettate.',
   'Offers accepted',
   'Share of closed offers that were accepted.'),
  ('HR.SEL.APPLICATIONS_IN_PROGRESS', 'SELEZIONE', 22, 'CONTEGGIO', 'TARGET_RANGE', 'MENSILE', false, 'candidate_applications',
   'Candidature in corso',
   'Candidature in screening, a colloquio o in offerta.',
   'Applications in progress',
   'Applications in screening, interviewing or at offer.'),
  ('HR.ORG.POSITIONS_FILLED', 'ORGANIZZAZIONE', 23, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'GIORNALIERA', true, 'positions, user_position_assignments',
   'Posizioni coperte',
   'Quota delle posizioni attive con un titolare in corso.',
   'Positions filled',
   'Share of active positions with a current holder.'),
  ('HR.ORG.SPAN_OF_CONTROL', 'ORGANIZZAZIONE', 24, 'RAPPORTO', 'TARGET_RANGE', 'MENSILE', false, 'positions, user_position_assignments',
   'Riporti diretti per responsabile',
   'Numero medio di riporti diretti dei responsabili con almeno un riporto.',
   'Direct reports per manager',
   'Average number of direct reports of managers with at least one report.'),
  ('HR.ORG.AGENT_SIGNALS_HIGH', 'ORGANIZZAZIONE', 25, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'agent_signals',
   'Segnalazioni degli agenti di gravità alta',
   'Segnalazioni aperte degli agenti con gravità alta, contate per soggetto.',
   'High severity agent signals',
   'Open agent signals with high severity, counted by subject.'),
  ('HR.ORG.AGENT_PROPOSALS_EXPIRED', 'ORGANIZZAZIONE', 26, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'agent_proposals',
   'Proposte dell''agente scadute senza esito',
   'Proposte dell''agente rimaste in attesa oltre la scadenza.',
   'Agent proposals expired without outcome',
   'Agent proposals left pending past their expiry.'),
  ('HR.ORG.OPEN_SCENARIOS', 'ORGANIZZAZIONE', 27, 'CONTEGGIO', 'TARGET_RANGE', 'MENSILE', false, 'scenarios',
   'Scenari what-if aperti',
   'Scenari what-if aperti nel tenant.',
   'Open what-if scenarios',
   'What-if scenarios open in the tenant.'),
  ('HR.ORG.CLIMATE_SCORE', 'ORGANIZZAZIONE', 28, 'PUNTEGGIO', 'HIGHER_IS_BETTER', 'TRIMESTRALE', true, 'surveys, survey_responses',
   'Clima, ultima rilevazione chiusa',
   'Punteggio medio, su dieci, dell''ultima rilevazione di clima chiusa.',
   'Climate, last closed survey',
   'Average score, out of ten, of the last closed climate survey.'),
  ('HR.ORG.CLIMATE_RESPONSE_RATE', 'ORGANIZZAZIONE', 29, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'TRIMESTRALE', false, 'surveys, survey_responses',
   'Partecipazione alla rilevazione di clima',
   'Quota delle persone invitate che hanno risposto all''ultima rilevazione di clima chiusa.',
   'Climate survey response rate',
   'Share of invited people who answered the last closed climate survey.'),
  ('HR.PRO.PROCESSES_WITHOUT_OWNER', 'PROCESSI', 30, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'tenant_processes',
   'Processi senza posizione titolare',
   'Processi attivi del tenant senza una posizione che ne risponda.',
   'Processes without an owner position',
   'Active tenant processes without an accountable position.'),
  ('HR.PRO.PROCESSES_WITHOUT_KPI', 'PROCESSI', 31, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'tenant_processes, process_kpi_templates',
   'Processi senza KPI di riferimento',
   'Processi attivi del tenant senza alcun KPI di riferimento.',
   'Processes without reference KPIs',
   'Active tenant processes without any reference KPI.'),
  ('HR.PRO.PROJECTS_PLANNED', 'PROCESSI', 32, 'PERCENTUALE', 'HIGHER_IS_BETTER', 'MENSILE', false, 'projects, project_phases',
   'Progetti con date e fasi',
   'Quota dei progetti attivi con la data di fine e almeno una fase.',
   'Projects with dates and phases',
   'Share of active projects with an end date and at least one phase.'),
  ('HR.AMM.LEAVE_PENDING_STARTED', 'AMMINISTRAZIONE', 33, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'time_off_requests',
   'Ferie in attesa con inizio passato',
   'Richieste di assenza ancora in attesa la cui data di inizio è passata.',
   'Leave pending with start date past',
   'Leave requests still pending whose start date has passed.'),
  ('HR.AMM.APPROVED_NOT_APPLIED', 'AMMINISTRAZIONE', 34, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'approval_requests',
   'Approvate e mai applicate',
   'Richieste approvate il cui effetto non è mai stato applicato.',
   'Approved but never applied',
   'Approved requests whose effect was never applied.'),
  ('HR.AMM.PAY_BELOW_BAND', 'AMMINISTRAZIONE', 35, 'PERCENTUALE', 'LOWER_IS_BETTER', 'MENSILE', false, 'user_contracts, position_compensation_profiles, compensation_bands',
   'Retribuzione sotto il minimo di fascia',
   'Quota delle persone attive pagate sotto il minimo della fascia della loro posizione.',
   'Pay below band minimum',
   'Share of active people paid below the band minimum of their position.'),
  ('HR.AMM.GENDER_PAY_GAP', 'AMMINISTRAZIONE', 36, 'PERCENTUALE', 'TARGET_RANGE', 'TRIMESTRALE', false, 'user_contracts, user_demographics',
   'Divario retributivo di genere a parità di livello',
   'Media ponderata per livello della differenza retributiva fra uomini e donne; negativo significa donne più alte.',
   'Gender pay gap at equal grade',
   'Grade weighted average of the pay difference between men and women; negative means women higher.'),
  ('HR.AMM.MANDATES_TO_RECONFIRM', 'AMMINISTRAZIONE', 37, 'CONTEGGIO', 'LOWER_IS_BETTER', 'MENSILE', false, 'v_mandato_da_riconfermare',
   'Mandati da riconfermare',
   'Concessioni di ruolo con mandato senza un atto che le riconfermi.',
   'Mandates to reconfirm',
   'Role grants with a mandate and no act that reconfirms them.'),
  ('HR.AMM.COMPLIANCE_EXCEPTIONS', 'AMMINISTRAZIONE', 38, 'CONTEGGIO', 'LOWER_IS_BETTER', 'GIORNALIERA', false, 'v_payslip_contract_mismatch, v_straordinari_non_autorizzati, v_persona_senza_secondo_fattore, gdpr_requests',
   'Eccezioni di conformità',
   'Somma di buste paga incoerenti, straordinari non autorizzati, persone senza secondo fattore e richieste privacy aperte. Le segnalazioni di illeciti non entrano: sono in isolamento assoluto (ADR-0036 §5).',
   'Compliance exceptions',
   'Sum of inconsistent payslips, unauthorised overtime, people without a second factor and open privacy requests. Whistleblowing reports are excluded: they are under absolute isolation (ADR-0036 §5).'),
  ('HR.AMM.ABSENCE_RATE_30D', 'AMMINISTRAZIONE', 39, 'PERCENTUALE', 'LOWER_IS_BETTER', 'MENSILE', false, 'attendance',
   'Assenze negli ultimi 30 giorni',
   'Quota dei giorni persona di malattia, ferie e permessi negli ultimi 30 giorni.',
   'Absence in the last 30 days',
   'Share of person days of sickness, holiday and paid leave in the last 30 days.');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.sys_auth_roles WHERE auth_role_code = 'HRMS_MANAGER') THEN
    RAISE EXCEPTION '000528: manca il ruolo HRMS_MANAGER, a cui appartiene il cockpit';
  END IF;
END $$;

INSERT INTO sys.sys_cockpit_indicators (
  cockpit_indicator_code, cockpit_indicator_role_id, cockpit_indicator_squad,
  cockpit_indicator_display_order, cockpit_indicator_unit, cockpit_indicator_polarity,
  cockpit_indicator_cadence, cockpit_indicator_is_primary, cockpit_indicator_sources,
  cockpit_indicator_name, cockpit_indicator_definition)
SELECT s.code, r.auth_role_id, s.squad, s.ord, s.unit, s.polarity, s.cadence, s.is_primary,
       s.sources, s.name_it, s.def_it
  FROM _strumenti_000528 s
  JOIN sys.sys_auth_roles r ON r.auth_role_code = 'HRMS_MANAGER'
ON CONFLICT (cockpit_indicator_code) DO UPDATE SET
  cockpit_indicator_role_id       = EXCLUDED.cockpit_indicator_role_id,
  cockpit_indicator_squad         = EXCLUDED.cockpit_indicator_squad,
  cockpit_indicator_display_order = EXCLUDED.cockpit_indicator_display_order,
  cockpit_indicator_unit          = EXCLUDED.cockpit_indicator_unit,
  cockpit_indicator_polarity      = EXCLUDED.cockpit_indicator_polarity,
  cockpit_indicator_cadence       = EXCLUDED.cockpit_indicator_cadence,
  cockpit_indicator_is_primary    = EXCLUDED.cockpit_indicator_is_primary,
  cockpit_indicator_sources       = EXCLUDED.cockpit_indicator_sources,
  cockpit_indicator_name          = EXCLUDED.cockpit_indicator_name,
  cockpit_indicator_definition    = EXCLUDED.cockpit_indicator_definition,
  cockpit_indicator_is_active     = true
WHERE (sys_cockpit_indicators.cockpit_indicator_role_id, sys_cockpit_indicators.cockpit_indicator_squad,
       sys_cockpit_indicators.cockpit_indicator_display_order, sys_cockpit_indicators.cockpit_indicator_unit,
       sys_cockpit_indicators.cockpit_indicator_polarity, sys_cockpit_indicators.cockpit_indicator_cadence,
       sys_cockpit_indicators.cockpit_indicator_is_primary, sys_cockpit_indicators.cockpit_indicator_sources,
       sys_cockpit_indicators.cockpit_indicator_name, sys_cockpit_indicators.cockpit_indicator_definition,
       sys_cockpit_indicators.cockpit_indicator_is_active)
  IS DISTINCT FROM
      (EXCLUDED.cockpit_indicator_role_id, EXCLUDED.cockpit_indicator_squad,
       EXCLUDED.cockpit_indicator_display_order, EXCLUDED.cockpit_indicator_unit,
       EXCLUDED.cockpit_indicator_polarity, EXCLUDED.cockpit_indicator_cadence,
       EXCLUDED.cockpit_indicator_is_primary, EXCLUDED.cockpit_indicator_sources,
       EXCLUDED.cockpit_indicator_name, EXCLUDED.cockpit_indicator_definition, true);

-- l'inglese, nel registro dei campi tradotti e nelle traduzioni (ADR-0029, ADR-0062)
INSERT INTO sys.sys_translatable_field (entity_table, entity_pk_column, field, entity_field_column, note)
VALUES
  ('sys_cockpit_indicators', 'cockpit_indicator_id', 'name',       'cockpit_indicator_name',       'strumenti del cockpit'),
  ('sys_cockpit_indicators', 'cockpit_indicator_id', 'definition', 'cockpit_indicator_definition', 'strumenti del cockpit')
ON CONFLICT (entity_table, field) DO UPDATE
  SET entity_pk_column = EXCLUDED.entity_pk_column,
      entity_field_column = EXCLUDED.entity_field_column,
      note = EXCLUDED.note;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_cockpit_indicators', i.cockpit_indicator_id, f.field, 'en', f.text, 'MANUAL'
  FROM _strumenti_000528 s
  JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
 CROSS JOIN LATERAL (VALUES ('name', s.name_en), ('definition', s.def_en)) AS f(field, text)
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
  SET text = EXCLUDED.text, source = EXCLUDED.source, updated_at = now()
WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- ── 7. Le soglie proposte dall'agente, per ogni tenant ──────────────────────────────────────
CREATE TEMP TABLE _soglie_000528 (
  code varchar(64), amber_below numeric, red_below numeric, amber_above numeric, red_above numeric
) ON COMMIT DROP;

INSERT INTO _soglie_000528 VALUES
  ('HR.TAL.CRITICAL_READY_NOW', 75, 50, NULL, NULL),
  ('HR.TAL.CRITICAL_NO_SUCCESSOR', NULL, NULL, 0, 1),
  ('HR.TAL.COVERAGE_CALC_AGE', NULL, NULL, 31, 92),
  ('HR.TAL.FLIGHT_RISK_HIGH', NULL, NULL, 0, 5),
  ('HR.TAL.EXIT_RATE_12M', NULL, NULL, 8, 12),
  ('HR.COM.CRITICAL_GAP_POSITIONS', NULL, NULL, 10, 25),
  ('HR.COM.POSITIONS_WITHOUT_REQUIREMENTS', NULL, NULL, 0, NULL),
  ('HR.COM.MANDATORY_OVERDUE', NULL, NULL, NULL, 0),
  ('HR.COM.TRAINING_COMPLETION', 80, 60, NULL, NULL),
  ('HR.OBV.REVIEW_CYCLE_COMPLETION', 95, 80, NULL, NULL),
  ('HR.OBV.GOALS_OVERDUE', NULL, NULL, 15, 30),
  ('HR.OBV.CALIBRATIONS_PAST_DATE', NULL, NULL, 0, NULL),
  ('HR.OBV.KPI_MEASURED', 80, 50, NULL, NULL),
  ('HR.OBV.OKR_CURRENT', 100, 50, NULL, NULL),
  ('HR.SEL.OPEN_REQUISITIONS_AGE', NULL, NULL, 90, 120),
  ('HR.SEL.VACANT_OVER_90D', NULL, NULL, 0, NULL),
  ('HR.SEL.TIME_TO_FILL', NULL, NULL, 60, 90),
  ('HR.SEL.OFFER_ACCEPTANCE', 75, 60, NULL, NULL),
  ('HR.ORG.POSITIONS_FILLED', 98, 95, NULL, NULL),
  ('HR.ORG.SPAN_OF_CONTROL', 4, NULL, 10, NULL),
  ('HR.ORG.AGENT_SIGNALS_HIGH', NULL, NULL, 0, NULL),
  ('HR.ORG.AGENT_PROPOSALS_EXPIRED', NULL, NULL, 0, NULL),
  ('HR.ORG.CLIMATE_SCORE', 7.5, 6.5, NULL, NULL),
  ('HR.ORG.CLIMATE_RESPONSE_RATE', 70, 50, NULL, NULL),
  ('HR.PRO.PROCESSES_WITHOUT_OWNER', NULL, NULL, 0, NULL),
  ('HR.PRO.PROCESSES_WITHOUT_KPI', NULL, NULL, 0, NULL),
  ('HR.PRO.PROJECTS_PLANNED', 100, 50, NULL, NULL),
  ('HR.AMM.LEAVE_PENDING_STARTED', NULL, NULL, 0, NULL),
  ('HR.AMM.APPROVED_NOT_APPLIED', NULL, NULL, 0, NULL),
  ('HR.AMM.PAY_BELOW_BAND', NULL, NULL, 10, 20),
  ('HR.AMM.GENDER_PAY_GAP', -5, -10, 5, 10),
  ('HR.AMM.MANDATES_TO_RECONFIRM', NULL, NULL, 0, NULL),
  ('HR.AMM.COMPLIANCE_EXCEPTIONS', NULL, NULL, NULL, 0),
  ('HR.AMM.ABSENCE_RATE_30D', NULL, NULL, 4, 6);

-- la guardia, ricontrollata qui e non ereditata dalla misura: per uno strumento su cui una persona
-- ha già deciso (approvata o ritirata), o con una soglia scritta da altri, l'agente non propone
INSERT INTO sys.sys_cockpit_thresholds (
  cockpit_threshold_tenant_id, cockpit_threshold_indicator_id,
  cockpit_threshold_amber_below, cockpit_threshold_red_below,
  cockpit_threshold_amber_above, cockpit_threshold_red_above,
  cockpit_threshold_status, cockpit_threshold_origin, cockpit_threshold_rationale)
SELECT t.tenant_id, i.cockpit_indicator_id,
       s.amber_below, s.red_below, s.amber_above, s.red_above,
       'PROPOSTA', 'PROPOSTA_AGENTE',
       'Soglia del prototipo del cockpit HRMS_MANAGER (28/11/2026), da approvare dalla persona che tiene il ruolo.'
  FROM _soglie_000528 s
  JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
 CROSS JOIN sys.sys_tenancies t
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_thresholds x
                    WHERE x.cockpit_threshold_tenant_id = t.tenant_id
                      AND x.cockpit_threshold_indicator_id = i.cockpit_indicator_id);

-- una proposta dell'agente non ancora decisa coincide con questo file
UPDATE sys.sys_cockpit_thresholds x
   SET cockpit_threshold_amber_below = s.amber_below,
       cockpit_threshold_red_below   = s.red_below,
       cockpit_threshold_amber_above = s.amber_above,
       cockpit_threshold_red_above   = s.red_above
  FROM _soglie_000528 s
  JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
 WHERE x.cockpit_threshold_indicator_id = i.cockpit_indicator_id
   AND x.cockpit_threshold_status = 'PROPOSTA'
   AND x.cockpit_threshold_origin = 'PROPOSTA_AGENTE'
   AND (x.cockpit_threshold_amber_below, x.cockpit_threshold_red_below,
        x.cockpit_threshold_amber_above, x.cockpit_threshold_red_above)
       IS DISTINCT FROM (s.amber_below, s.red_below, s.amber_above, s.red_above);

-- ── 8. Le post-condizioni ───────────────────────────────────────────────────────────────────
DO $$
DECLARE n_cat int; n_dich int; n_trad int; n_soglie_dich int; n_buchi int; n_tenant int;
BEGIN
  -- il registro dei riconoscimenti ha la guardia anche sulla cancellazione
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
                  WHERE c.relname = 'sys_cockpit_alert_acks' AND t.tgname = 'sys_cockpit_alert_acks_solo_aggiunta'
                    AND (t.tgtype & 8) <> 0 AND NOT t.tgisinternal) THEN
    RAISE EXCEPTION '000528: il registro dei riconoscimenti non ha la guardia sulla cancellazione';
  END IF;
  -- ciò che doveva cambiare: il catalogo coincide con il file, uno per uno
  SELECT count(*) INTO n_dich FROM _strumenti_000528;
  IF n_dich <> 39 THEN
    RAISE EXCEPTION '000528: il file dichiara % strumenti, attesi 39', n_dich;
  END IF;
  SELECT count(*) INTO n_cat
    FROM _strumenti_000528 s
    JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
    JOIN sys.sys_auth_roles r ON r.auth_role_id = i.cockpit_indicator_role_id AND r.auth_role_code = 'HRMS_MANAGER'
   WHERE i.cockpit_indicator_name = s.name_it AND i.cockpit_indicator_definition = s.def_it
     AND i.cockpit_indicator_squad = s.squad AND i.cockpit_indicator_is_active;
  IF n_cat <> 39 THEN
    RAISE EXCEPTION '000528: attesi 39 strumenti del cockpit HRMS_MANAGER come nel file, trovati %', n_cat;
  END IF;

  -- l'inglese c'è per ogni nome e ogni definizione
  SELECT count(*) INTO n_trad
    FROM sys.sys_reference_translations tr
    JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_id = tr.entity_id
    JOIN _strumenti_000528 s ON s.code = i.cockpit_indicator_code
   WHERE tr.entity_table = 'sys_cockpit_indicators' AND tr.locale = 'en'
     AND tr.text = CASE tr.field WHEN 'name' THEN s.name_en WHEN 'definition' THEN s.def_en END;
  IF n_trad <> 78 THEN
    RAISE EXCEPTION '000528: attese 78 traduzioni inglesi degli strumenti, trovate %', n_trad;
  END IF;

  -- ogni tenant ha, per ogni strumento con soglie, una soglia aperta (proposta o approvata)
  SELECT count(*) INTO n_soglie_dich FROM _soglie_000528;
  IF n_soglie_dich <> 34 THEN
    RAISE EXCEPTION '000528: il file dichiara % soglie, attese 34', n_soglie_dich;
  END IF;
  SELECT count(*) INTO n_buchi
    FROM _soglie_000528 s
    JOIN sys.sys_cockpit_indicators i ON i.cockpit_indicator_code = s.code
   CROSS JOIN sys.sys_tenancies t
   WHERE NOT EXISTS (SELECT 1 FROM sys.sys_cockpit_thresholds x
                      WHERE x.cockpit_threshold_tenant_id = t.tenant_id
                        AND x.cockpit_threshold_indicator_id = i.cockpit_indicator_id);
  IF n_buchi <> 0 THEN
    RAISE EXCEPTION '000528: % coppie tenant e strumento senza soglia', n_buchi;
  END IF;

  -- ciò che NON doveva cambiare, confrontato con il prima misurato in questa transazione
  IF (SELECT count(*) FROM sys.sys_tenancies) <> (SELECT tenant FROM _prima_000528)
  OR (SELECT count(*) FROM sys.sys_users) <> (SELECT persone FROM _prima_000528)
  OR (SELECT count(*) FROM sys.sys_organization_units) <> (SELECT unita FROM _prima_000528)
  OR (SELECT count(*) FROM sys.sys_kpi_definitions) <> (SELECT kpi FROM _prima_000528) THEN
    RAISE EXCEPTION '000528: tenant, persone, unità o KPI del business sono cambiati, e non dovevano';
  END IF;

  SELECT count(*) INTO n_tenant FROM sys.sys_tenancies;
  RAISE NOTICE '000528: 39 strumenti del cockpit HRMS_MANAGER, 78 traduzioni, soglie per % tenant (% righe di soglia in tutto).',
    n_tenant, (SELECT count(*) FROM sys.sys_cockpit_thresholds);
END $$;

-- Le tabelle nuove sono classificate (000429, I23) e registrate (000062) prima che questo file
-- le crei: se una manca, v_tabelle_non_classificate o il registro della riconciliazione la
-- vedrebbero scoperta dopo il deploy. Si controlla qui, dove la tabella nasce.
DO $$
DECLARE attese text[] := ARRAY['sys_cockpit_indicators', 'sys_cockpit_thresholds', 'sys_cockpit_indicator_snapshots', 'sys_cockpit_alert_acks']; n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_classificazione_direzione_dato WHERE tabella = ANY (attese);
  IF n <> 4 THEN
    RAISE EXCEPTION '000528: le quattro tabelle nuove non sono tutte classificate in 000429 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.sys_reconciliation_registry WHERE reconciliation_registry_table_name = ANY (attese);
  IF n <> 4 THEN
    RAISE EXCEPTION '000528: le quattro tabelle nuove non sono tutte registrate in 000062 (%)', n;
  END IF;
  SELECT count(*) INTO n FROM sys.v_tabelle_non_classificate WHERE tabella = ANY (attese);
  IF n <> 0 THEN
    RAISE EXCEPTION '000528: % tabelle nuove in v_tabelle_non_classificate', n;
  END IF;
END $$;

COMMIT;
