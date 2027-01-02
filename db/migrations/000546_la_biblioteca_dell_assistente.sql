-- ============================================================================================
-- 000546 — La biblioteca dell'assistente: le tabelle del RAG vettoriale, vuote
--          (ADR-0065 D2, D3, D6, D7, D9, D12; piano docs/piani/PIANO_rag-assistente_20261130.md, voce R1).
--
-- IL FATTO. L'assistente di pagina legge i dati vivi con la sessione della persona e trova i
-- concetti per parole e sinonimi scritti a mano; non conosce documenti, ADR o guide, e non ha
-- accesso al web. ADR-0065 gli dà una biblioteca in tre scaffali (piattaforma, tenant, testi sulle
-- persone), cercata per parole e per significato insieme, con i permessi di chi chiede. Questa
-- migrazione crea SOLO le strutture, vuote: nessun dato, nessuna chiamata a Voyage. Le caricano i
-- passi R2-R5 del piano.
--
-- CHE COSA CREA.
--   ① sys_assistant_knowledge_sources  — una fonte indicizzata (una pagina del wiki, un ADR, un
--      documento del tenant, una riga di una tabella di business) con la sua CHIAVE D'ACCESSO
--      (ADR-0065 D2): tenant o piattaforma, scaffale, tipo, riferimento e link, data, impronta,
--      pubblico (TUTTI, TECNICO per D8, DOCUMENTO per D6, PERIMETRO per gli scaffali 2 e 3),
--      permesso richiesto, unità del perimetro, classe di dati (ADR-0036) e, per lo scaffale 3, la
--      persona a cui il testo si riferisce;
--   ② sys_assistant_knowledge_texts    — un testo distinto con il suo vettore (vector(1024), D7) e
--      il suo indice testuale. D7 ammette halfvec se lo spazio lo chiede: R0 ha misurato che il tetto
--      sta nei 57 GB liberi anche a precisione piena (circa 600 MB), e halfvec chiede pgvector 0.7,
--      che l'Ubuntu 24.04 dei pacchetti non ha (0.6.0). Precisione piena, come le tabelle della 000060. D12: molti testi sulle persone si ripetono identici fra righe diverse
--      (le motivazioni degli straordinari: 12.732 righe, 13 testi, misura R0): un vettore per testo
--      distinto NEL TENANT, condiviso fra le righe; mai fra tenant diversi (I5);
--   ③ sys_assistant_knowledge_chunks   — il pezzo: una fonte, un testo, una posizione (pagina,
--      paragrafo, titolo). La chiave d'accesso sta sulla fonte, quindi ogni riga ha la sua anche
--      quando il testo è condiviso: la batteria anti-fuga riconosce un pezzo dalla fonte, non dal
--      testo (D12);
--   ④ sys_assistant_knowledge_refresh_queue — il registro dei pezzi da rifare (D9), scritto al
--      cambio del dato e svuotato dal giro ogni 15 minuti (R5);
--   ⑤ sys_content_document_audiences   — il pubblico dichiarato di un documento aziendale (D6):
--      tutto il tenant, un ruolo, un'unità con le sottostanti, o riservato. Un documento senza righe
--      resta com'è oggi: lo legge chi ha `content:read` nel tenant;
--   ⑥ sys_assistant_tenant_settings    — l'interruttore per tenant della ricerca web (D5): acceso su
--      RTL, spento per default su ogni altro tenant;
--   e il permesso `assistant_web_search:use` (D5: la ricerca web è un permesso per ruolo).
--
-- I CANCELLI CHE STANNO GIA' QUI (il resto è nell'API, R2-R5b):
--   · lo scaffale 1 non ha tenant, gli scaffali 2 e 3 sì; un pezzo dello scaffale 3 porta sempre la
--     persona a cui si riferisce, e nessun altro scaffale la porta;
--   · non entrano mai (D12), per nome della tabella: le segnalazioni whistleblowing; le tabelle
--     anonime per costruzione (questionari, rilevazioni lampo, segnalazioni di clima, feedback a 360
--     gradi: le stesse che il faldone tratta come `anonima`); i punteggi e le previsioni calcolate
--     (talento, rischio di uscita, prontezza, successione, aderenza, stime delle uscite), che restano
--     letture dal vivo. Una tabella nuova di questi generi va aggiunta qui;
--   · le classi CREDENTIAL e SPECIAL_CATEGORY non entrano mai;
--   · un testo, la fonte e il pezzo stanno nello stesso tenant (FK composta più trigger, non fidato
--     al caricatore), e il tenant di una fonte o di un testo non cambia dopo la nascita: la ricerca
--     filtrata per tenant non incontra mai un testo di un altro tenant;
--   · la persona e l'unità di una fonte sono del tenant della fonte; una fonte della piattaforma
--     non porta né unità né persona.
--
-- NIENTE RLS (I5): il filtro per tenant, permesso e perimetro lo fa l'API prima del calcolo di
-- vicinanza (ADR-0065 D3a).
--
-- CASCADE VERSO LA PERSONA. Il segnalibro di un testo sulla persona si cancella con lei: emendata
--   l'allowlist della 000303 (sentinella sys.v_history_cascade_to_users), nome del vincolo qui.
-- GDPR. `sys_assistant_knowledge_sources` è nel registro come DERIVED, DELETE, SUBJECT.
-- CLASSIFICAZIONE E REGISTRO: le tabelle sono classificate in 000429 e registrate in 000062, file
--   di numero minore, come per la 000483.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli in forma DROP/ADD, ON CONFLICT DO NOTHING. Nessuna
--   cancellazione, nessun dato scritto oltre al permesso e all'interruttore di RTL.
-- ROLLBACK DICHIARATO (elenco esplicito, solo su tabelle vuote):
--   DELETE FROM sys.sys_gdpr_data_map WHERE (gdpr_map_table_schema, gdpr_map_table_name,
--     gdpr_map_subject_fk) = ('sys','sys_assistant_knowledge_sources','knowledge_source_subject_user_id');
--   DELETE FROM sys.sys_auth_role_permissions WHERE auth_permission_id = (SELECT auth_permission_id
--     FROM sys.sys_auth_permissions WHERE auth_permission_code = 'assistant_web_search:use');
--   DELETE FROM sys.sys_reference_translations WHERE entity_table = 'sys_auth_permissions'
--     AND entity_id = (SELECT auth_permission_id FROM sys.sys_auth_permissions
--                       WHERE auth_permission_code = 'assistant_web_search:use');
--   DELETE FROM sys.sys_auth_permissions WHERE auth_permission_code = 'assistant_web_search:use';
--   DROP TABLE sys.sys_assistant_knowledge_chunks, sys.sys_assistant_knowledge_texts,
--     sys.sys_assistant_knowledge_refresh_queue, sys.sys_assistant_knowledge_sources,
--     sys.sys_content_document_audiences, sys.sys_assistant_tenant_settings;
--   e le righe in 000429, 000062 e 000303.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;

-- ── ① le fonti, con la chiave d'accesso ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_assistant_knowledge_sources (
  knowledge_source_id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL = piattaforma (scaffale 1)
  knowledge_source_tenant_id        uuid REFERENCES sys.sys_tenancies(tenant_id),
  knowledge_source_shelf            varchar(12) NOT NULL,
  -- per esempio wiki, adr, guida, concetto, documento, processo, valutazione
  knowledge_source_kind             varchar(40) NOT NULL,
  -- il riferimento stabile della fonte: un percorso del repo o `tabella:id`
  knowledge_source_ref              varchar(300) NOT NULL,
  -- per gli scaffali 2 e 3: la riga di business da cui il testo viene (la rilettura dal vivo, D3b)
  knowledge_source_table            varchar(63),
  knowledge_source_row_id           uuid,
  knowledge_source_title            varchar(300) NOT NULL,
  -- il link cliccabile della fonte (una pagina dell'app o un documento)
  knowledge_source_link             varchar(500),
  knowledge_source_date             date,
  -- impronta SHA-256 del testo intero: se non cambia, il giro non rifà niente (D9)
  knowledge_source_hash             char(64) NOT NULL,
  knowledge_source_audience         varchar(12) NOT NULL,
  knowledge_source_permission_code  varchar(120),
  knowledge_source_unit_id          uuid REFERENCES sys.sys_organization_units(organization_unit_id),
  knowledge_source_data_class       varchar(20),
  -- scaffale 3: la persona a cui il testo si riferisce (I16-I22 si applicano a lei)
  knowledge_source_subject_user_id  uuid
    CONSTRAINT sys_assistant_knowledge_sources_subject_fk REFERENCES sys.sys_users(user_id) ON DELETE CASCADE,
  knowledge_source_indexed_at       timestamptz NOT NULL DEFAULT now(),
  knowledge_source_created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_shelf_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_shelf_ck
  CHECK (knowledge_source_shelf IN ('PIATTAFORMA', 'TENANT', 'PERSONE'));
-- lo scaffale 1 non ha tenant, gli altri due sì
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_tenant_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_tenant_ck
  CHECK ((knowledge_source_shelf = 'PIATTAFORMA') = (knowledge_source_tenant_id IS NULL));
-- solo lo scaffale 3 porta la persona, e la porta sempre; la sua fonte è una riga di business
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_subject_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_subject_ck
  CHECK ((knowledge_source_shelf = 'PERSONE') = (knowledge_source_subject_user_id IS NOT NULL)
         AND (knowledge_source_shelf <> 'PERSONE'
              OR (knowledge_source_table IS NOT NULL AND knowledge_source_row_id IS NOT NULL)));
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_row_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_row_ck
  CHECK ((knowledge_source_table IS NULL) = (knowledge_source_row_id IS NULL)
         AND (knowledge_source_table IS NULL OR knowledge_source_table ~ '^sys_[a-z0-9_]+$'));
-- D12: whistleblowing, tabelle anonime per costruzione, punteggi e previsioni calcolate non entrano
-- mai (elenco nell'intestazione).
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_excluded_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_excluded_ck
  CHECK (knowledge_source_table IS NULL
         OR knowledge_source_table NOT IN (
           'sys_whistleblowing_reports',
           'sys_survey_responses', 'sys_engagement_survey_responses', 'sys_pulse_checks',
           'sys_engagement_feedback', 'sys_feedback_360_responses',
           'sys_talent_scores', 'sys_flight_risk_scores', 'sys_model_predictions', 'sys_readiness_scores',
           'sys_succession_scores', 'sys_succession_readiness_scores', 'sys_employee_position_fit_scores',
           'sys_attrition_forecasts'));
-- una fonte della piattaforma non ha perimetro di tenant: niente unità
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_unit_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_unit_ck
  CHECK (knowledge_source_shelf <> 'PIATTAFORMA' OR knowledge_source_unit_id IS NULL);
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_kind_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_kind_ck
  CHECK (knowledge_source_kind ~ '^[a-z][a-z0-9_]*$');
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_hash_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_hash_ck
  CHECK (knowledge_source_hash ~ '^[0-9a-f]{64}$');
-- TUTTI: lo vede ogni persona del pubblico (le guide d'uso, D8); TECNICO: solo PLATFORM_ADMIN e
-- HRMS_MANAGER (ADR e documenti tecnici, D8); DOCUMENTO: il pubblico dichiarato del documento (D6);
-- PERIMETRO: la regola della riga di business, perimetro e mandati (I16-I22).
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_audience_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_audience_ck
  CHECK (knowledge_source_audience IN ('TUTTI', 'TECNICO', 'DOCUMENTO', 'PERIMETRO')
         AND (knowledge_source_shelf <> 'PERSONE' OR knowledge_source_audience = 'PERIMETRO'));
-- le classi di ADR-0036; credenziali e categorie particolari non entrano mai nella biblioteca
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_class_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_class_ck
  CHECK (knowledge_source_data_class IS NULL
         OR knowledge_source_data_class IN ('PERSONAL', 'COMPENSATION', 'SKILL', 'EVALUATION', 'ACTIVITY'));
ALTER TABLE sys.sys_assistant_knowledge_sources DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_sources_title_ck;
ALTER TABLE sys.sys_assistant_knowledge_sources ADD CONSTRAINT sys_assistant_knowledge_sources_title_ck
  CHECK (length(btrim(knowledge_source_title)) > 0);

CREATE UNIQUE INDEX IF NOT EXISTS sys_assistant_knowledge_sources_ref_uq
  ON sys.sys_assistant_knowledge_sources (knowledge_source_tenant_id, knowledge_source_kind, knowledge_source_ref)
  NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_sources_access_idx
  ON sys.sys_assistant_knowledge_sources (knowledge_source_tenant_id, knowledge_source_shelf, knowledge_source_audience);
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_sources_row_idx
  ON sys.sys_assistant_knowledge_sources (knowledge_source_table, knowledge_source_row_id)
  WHERE knowledge_source_table IS NOT NULL;
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_sources_subject_idx
  ON sys.sys_assistant_knowledge_sources (knowledge_source_subject_user_id)
  WHERE knowledge_source_subject_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_sources_unit_idx
  ON sys.sys_assistant_knowledge_sources (knowledge_source_unit_id)
  WHERE knowledge_source_unit_id IS NOT NULL;

-- ── ② i testi distinti, con il vettore e l'indice testuale ───────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_assistant_knowledge_texts (
  knowledge_text_id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL = piattaforma; un testo non è mai condiviso fra tenant diversi (I5)
  knowledge_text_tenant_id          uuid REFERENCES sys.sys_tenancies(tenant_id),
  knowledge_text_content            text NOT NULL,
  knowledge_text_hash               char(64) NOT NULL,
  -- la ricerca per parole (D4); `italian` toglie le desinenze, la lingua dei testi del tenant
  knowledge_text_tsv                tsvector GENERATED ALWAYS AS (to_tsvector('italian'::regconfig, knowledge_text_content)) STORED,
  -- NULL finché il caricatore non l'ha calcolato: il pezzo si trova per parole anche senza
  knowledge_text_embedding          vector(1024),
  knowledge_text_model_id           varchar(60),
  knowledge_text_embedded_at        timestamptz,
  knowledge_text_created_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_assistant_knowledge_texts DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_texts_hash_ck;
ALTER TABLE sys.sys_assistant_knowledge_texts ADD CONSTRAINT sys_assistant_knowledge_texts_hash_ck
  CHECK (knowledge_text_hash ~ '^[0-9a-f]{64}$');
-- un pezzo è un pezzo, non un documento intero (circa 1.500 caratteri nella misura R0)
ALTER TABLE sys.sys_assistant_knowledge_texts DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_texts_size_ck;
ALTER TABLE sys.sys_assistant_knowledge_texts ADD CONSTRAINT sys_assistant_knowledge_texts_size_ck
  CHECK (length(btrim(knowledge_text_content)) > 0 AND length(knowledge_text_content) <= 8000);
-- un vettore porta sempre il modello che l'ha calcolato e quando: un cambio di modello è un ricalcolo (D7)
ALTER TABLE sys.sys_assistant_knowledge_texts DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_texts_model_ck;
ALTER TABLE sys.sys_assistant_knowledge_texts ADD CONSTRAINT sys_assistant_knowledge_texts_model_ck
  CHECK ((knowledge_text_embedding IS NULL) = (knowledge_text_model_id IS NULL)
         AND (knowledge_text_embedding IS NULL) = (knowledge_text_embedded_at IS NULL));

CREATE UNIQUE INDEX IF NOT EXISTS sys_assistant_knowledge_texts_hash_uq
  ON sys.sys_assistant_knowledge_texts (knowledge_text_tenant_id, knowledge_text_hash)
  NULLS NOT DISTINCT;
-- serve al vincolo di tenant del pezzo (FK composta qui sotto)
CREATE UNIQUE INDEX IF NOT EXISTS sys_assistant_knowledge_texts_tenant_uq
  ON sys.sys_assistant_knowledge_texts (knowledge_text_id, knowledge_text_tenant_id);
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_texts_hnsw_idx
  ON sys.sys_assistant_knowledge_texts USING hnsw (knowledge_text_embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_texts_tsv_idx
  ON sys.sys_assistant_knowledge_texts USING gin (knowledge_text_tsv);
-- i testi ancora senza vettore, per il caricatore
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_texts_pending_idx
  ON sys.sys_assistant_knowledge_texts (knowledge_text_created_at)
  WHERE knowledge_text_embedding IS NULL;

-- Il tenant di una fonte o di un testo nasce e non cambia: un UPDATE che lo spostasse renderebbe un
-- pezzo della piattaforma, visibile a tutti, un segnalibro su un testo di un tenant (la FK composta
-- del pezzo non vede le righe con il tenant NULL). La persona e l'unità di una fonte stanno nel suo
-- tenant (I5): un perimetro di un altro tenant non è un perimetro.
CREATE OR REPLACE FUNCTION sys.sys_assistant_knowledge_sources_guard()
RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE v uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.knowledge_source_tenant_id IS DISTINCT FROM OLD.knowledge_source_tenant_id THEN
    RAISE EXCEPTION 'biblioteca dell''assistente: il tenant di una fonte non cambia' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.knowledge_source_subject_user_id IS NOT NULL THEN
    SELECT user_tenant_id INTO v FROM sys.sys_users WHERE user_id = NEW.knowledge_source_subject_user_id;
    IF v IS DISTINCT FROM NEW.knowledge_source_tenant_id THEN
      RAISE EXCEPTION 'biblioteca dell''assistente: la persona della fonte non è del suo tenant' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF NEW.knowledge_source_unit_id IS NOT NULL THEN
    SELECT organization_unit_tenant_id INTO v FROM sys.sys_organization_units WHERE organization_unit_id = NEW.knowledge_source_unit_id;
    IF v IS DISTINCT FROM NEW.knowledge_source_tenant_id THEN
      RAISE EXCEPTION 'biblioteca dell''assistente: l''unità della fonte non è del suo tenant' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS sys_assistant_knowledge_sources_guard_trg ON sys.sys_assistant_knowledge_sources;
CREATE TRIGGER sys_assistant_knowledge_sources_guard_trg
  BEFORE INSERT OR UPDATE ON sys.sys_assistant_knowledge_sources
  FOR EACH ROW EXECUTE FUNCTION sys.sys_assistant_knowledge_sources_guard();

CREATE OR REPLACE FUNCTION sys.sys_assistant_knowledge_texts_guard()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF NEW.knowledge_text_tenant_id IS DISTINCT FROM OLD.knowledge_text_tenant_id THEN
    RAISE EXCEPTION 'biblioteca dell''assistente: il tenant di un testo non cambia' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS sys_assistant_knowledge_texts_guard_trg ON sys.sys_assistant_knowledge_texts;
CREATE TRIGGER sys_assistant_knowledge_texts_guard_trg
  BEFORE UPDATE ON sys.sys_assistant_knowledge_texts
  FOR EACH ROW EXECUTE FUNCTION sys.sys_assistant_knowledge_texts_guard();

-- ── ③ i pezzi: una fonte, un testo, una posizione ───────────────────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS sys_assistant_knowledge_sources_tenant_uq
  ON sys.sys_assistant_knowledge_sources (knowledge_source_id, knowledge_source_tenant_id);

CREATE TABLE IF NOT EXISTS sys.sys_assistant_knowledge_chunks (
  knowledge_chunk_id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_chunk_source_id         uuid NOT NULL
    REFERENCES sys.sys_assistant_knowledge_sources(knowledge_source_id) ON DELETE CASCADE,
  knowledge_chunk_text_id           uuid NOT NULL
    REFERENCES sys.sys_assistant_knowledge_texts(knowledge_text_id),
  -- ripetuto dalla fonte e dal testo, perché il vincolo qui sotto li tenga uguali
  knowledge_chunk_tenant_id         uuid REFERENCES sys.sys_tenancies(tenant_id),
  knowledge_chunk_ord               integer NOT NULL,
  -- dove sta nella fonte: pagina, paragrafo, titolo (D6: risposte con pagina e paragrafo)
  knowledge_chunk_page              integer,
  knowledge_chunk_locator           varchar(300),
  knowledge_chunk_created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sys_assistant_knowledge_chunks_ord_uq UNIQUE (knowledge_chunk_source_id, knowledge_chunk_ord)
);

-- il pezzo, la sua fonte e il suo testo stanno nello stesso tenant (o tutti nella piattaforma).
-- MATCH SIMPLE non controlla le righe con una colonna NULL, quindi la piattaforma ha il suo CHECK.
ALTER TABLE sys.sys_assistant_knowledge_chunks DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_chunks_source_tenant_fk;
ALTER TABLE sys.sys_assistant_knowledge_chunks ADD CONSTRAINT sys_assistant_knowledge_chunks_source_tenant_fk
  FOREIGN KEY (knowledge_chunk_source_id, knowledge_chunk_tenant_id)
  REFERENCES sys.sys_assistant_knowledge_sources (knowledge_source_id, knowledge_source_tenant_id) ON DELETE CASCADE;
ALTER TABLE sys.sys_assistant_knowledge_chunks DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_chunks_text_tenant_fk;
ALTER TABLE sys.sys_assistant_knowledge_chunks ADD CONSTRAINT sys_assistant_knowledge_chunks_text_tenant_fk
  FOREIGN KEY (knowledge_chunk_text_id, knowledge_chunk_tenant_id)
  REFERENCES sys.sys_assistant_knowledge_texts (knowledge_text_id, knowledge_text_tenant_id);
ALTER TABLE sys.sys_assistant_knowledge_chunks DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_chunks_ord_ck;
ALTER TABLE sys.sys_assistant_knowledge_chunks ADD CONSTRAINT sys_assistant_knowledge_chunks_ord_ck
  CHECK (knowledge_chunk_ord >= 1 AND (knowledge_chunk_page IS NULL OR knowledge_chunk_page >= 1));

CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_chunks_text_idx
  ON sys.sys_assistant_knowledge_chunks (knowledge_chunk_text_id);
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_chunks_tenant_idx
  ON sys.sys_assistant_knowledge_chunks (knowledge_chunk_tenant_id);

-- Un pezzo della piattaforma non può puntare a una fonte o a un testo di un tenant: la FK composta
-- non lo vede (MATCH SIMPLE salta le righe con il tenant NULL), quindi lo controlla un trigger.
CREATE OR REPLACE FUNCTION sys.sys_assistant_knowledge_chunks_tenant_guard()
RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE v_src uuid; v_txt uuid;
BEGIN
  SELECT knowledge_source_tenant_id INTO v_src
    FROM sys.sys_assistant_knowledge_sources WHERE knowledge_source_id = NEW.knowledge_chunk_source_id;
  SELECT knowledge_text_tenant_id INTO v_txt
    FROM sys.sys_assistant_knowledge_texts WHERE knowledge_text_id = NEW.knowledge_chunk_text_id;
  IF v_src IS DISTINCT FROM NEW.knowledge_chunk_tenant_id OR v_txt IS DISTINCT FROM NEW.knowledge_chunk_tenant_id THEN
    RAISE EXCEPTION 'biblioteca dell''assistente: il pezzo, la fonte e il testo devono stare nello stesso tenant'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS sys_assistant_knowledge_chunks_tenant_trg ON sys.sys_assistant_knowledge_chunks;
CREATE TRIGGER sys_assistant_knowledge_chunks_tenant_trg
  BEFORE INSERT OR UPDATE ON sys.sys_assistant_knowledge_chunks
  FOR EACH ROW EXECUTE FUNCTION sys.sys_assistant_knowledge_chunks_tenant_guard();

-- ── ④ il registro dei pezzi da rifare ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_assistant_knowledge_refresh_queue (
  knowledge_refresh_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_refresh_tenant_id       uuid REFERENCES sys.sys_tenancies(tenant_id),
  -- la riga di business cambiata (scaffali 2 e 3) o il riferimento della fonte (scaffale 1)
  knowledge_refresh_table           varchar(63),
  knowledge_refresh_row_id          uuid,
  knowledge_refresh_ref             varchar(300),
  knowledge_refresh_reason          varchar(12) NOT NULL,
  knowledge_refresh_enqueued_at     timestamptz NOT NULL DEFAULT now(),
  knowledge_refresh_processed_at    timestamptz,
  knowledge_refresh_attempts        integer NOT NULL DEFAULT 0,
  knowledge_refresh_last_error      varchar(500)
);

ALTER TABLE sys.sys_assistant_knowledge_refresh_queue DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_refresh_reason_ck;
ALTER TABLE sys.sys_assistant_knowledge_refresh_queue ADD CONSTRAINT sys_assistant_knowledge_refresh_reason_ck
  CHECK (knowledge_refresh_reason IN ('CAMBIO', 'CANCELLATO', 'RILASCIO', 'CONTROLLO'));
ALTER TABLE sys.sys_assistant_knowledge_refresh_queue DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_refresh_target_ck;
ALTER TABLE sys.sys_assistant_knowledge_refresh_queue ADD CONSTRAINT sys_assistant_knowledge_refresh_target_ck
  CHECK ((knowledge_refresh_table IS NULL) = (knowledge_refresh_row_id IS NULL)
         AND (knowledge_refresh_table IS NOT NULL OR knowledge_refresh_ref IS NOT NULL)
         AND (knowledge_refresh_table IS NULL OR knowledge_refresh_table ~ '^sys_[a-z0-9_]+$'));
ALTER TABLE sys.sys_assistant_knowledge_refresh_queue DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_refresh_attempts_ck;
ALTER TABLE sys.sys_assistant_knowledge_refresh_queue ADD CONSTRAINT sys_assistant_knowledge_refresh_attempts_ck
  CHECK (knowledge_refresh_attempts >= 0);

-- una sola voce in attesa per riga: il secondo cambio prima del giro non raddoppia il lavoro
CREATE UNIQUE INDEX IF NOT EXISTS sys_assistant_knowledge_refresh_pending_uq
  ON sys.sys_assistant_knowledge_refresh_queue
     (knowledge_refresh_tenant_id, knowledge_refresh_table, knowledge_refresh_row_id, knowledge_refresh_ref)
  NULLS NOT DISTINCT
  WHERE knowledge_refresh_processed_at IS NULL;
CREATE INDEX IF NOT EXISTS sys_assistant_knowledge_refresh_todo_idx
  ON sys.sys_assistant_knowledge_refresh_queue (knowledge_refresh_enqueued_at)
  WHERE knowledge_refresh_processed_at IS NULL;

-- ── ⑤ il pubblico dichiarato di un documento aziendale ─────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_content_document_audiences (
  document_audience_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_audience_document_id     uuid NOT NULL
    REFERENCES sys.sys_content_documents(document_id) ON DELETE CASCADE,
  document_audience_tenant_id       uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id),
  -- TENANT: chi legge i contenuti nel tenant; RUOLO: chi tiene il ruolo; UNITA: le persone
  -- dell'unità (e delle sottostanti, se dichiarato); RISERVATO: solo chi gestisce i contenuti
  document_audience_kind            varchar(10) NOT NULL,
  document_audience_role_code       varchar(64),
  document_audience_unit_id         uuid REFERENCES sys.sys_organization_units(organization_unit_id),
  document_audience_with_descendants boolean NOT NULL DEFAULT true,
  document_audience_created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_content_document_audiences DROP CONSTRAINT IF EXISTS sys_content_document_audiences_kind_ck;
ALTER TABLE sys.sys_content_document_audiences ADD CONSTRAINT sys_content_document_audiences_kind_ck
  CHECK (document_audience_kind IN ('TENANT', 'RUOLO', 'UNITA', 'RISERVATO')
         AND (document_audience_kind = 'RUOLO') = (document_audience_role_code IS NOT NULL)
         AND (document_audience_kind = 'UNITA') = (document_audience_unit_id IS NOT NULL));
ALTER TABLE sys.sys_content_document_audiences DROP CONSTRAINT IF EXISTS sys_content_document_audiences_role_ck;
ALTER TABLE sys.sys_content_document_audiences ADD CONSTRAINT sys_content_document_audiences_role_ck
  CHECK (document_audience_role_code IS NULL OR document_audience_role_code ~ '^[A-Z][A-Z0-9_]*$');

CREATE UNIQUE INDEX IF NOT EXISTS sys_content_document_audiences_uq
  ON sys.sys_content_document_audiences
     (document_audience_document_id, document_audience_kind, document_audience_role_code, document_audience_unit_id)
  NULLS NOT DISTINCT;
CREATE INDEX IF NOT EXISTS sys_content_document_audiences_tenant_idx
  ON sys.sys_content_document_audiences (document_audience_tenant_id);

-- il pubblico sta nel tenant del documento (I5): un'unità di un altro tenant non è un pubblico
CREATE OR REPLACE FUNCTION sys.sys_content_document_audiences_tenant_guard()
RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE v_doc uuid; v_unit uuid;
BEGIN
  SELECT document_tenant_id INTO v_doc FROM sys.sys_content_documents
   WHERE document_id = NEW.document_audience_document_id;
  IF v_doc IS DISTINCT FROM NEW.document_audience_tenant_id THEN
    RAISE EXCEPTION 'pubblico di un documento: il tenant non è quello del documento' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.document_audience_unit_id IS NOT NULL THEN
    SELECT organization_unit_tenant_id INTO v_unit FROM sys.sys_organization_units
     WHERE organization_unit_id = NEW.document_audience_unit_id;
    IF v_unit IS DISTINCT FROM NEW.document_audience_tenant_id THEN
      RAISE EXCEPTION 'pubblico di un documento: l''unità non è del tenant del documento' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS sys_content_document_audiences_tenant_trg ON sys.sys_content_document_audiences;
CREATE TRIGGER sys_content_document_audiences_tenant_trg
  BEFORE INSERT OR UPDATE ON sys.sys_content_document_audiences
  FOR EACH ROW EXECUTE FUNCTION sys.sys_content_document_audiences_tenant_guard();

-- ── ⑥ l'interruttore per tenant della ricerca web ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_assistant_tenant_settings (
  assistant_setting_tenant_id       uuid PRIMARY KEY REFERENCES sys.sys_tenancies(tenant_id),
  assistant_setting_web_search      boolean NOT NULL DEFAULT false,
  -- chi l'ha deciso: paternità, non appartenenza (ON DELETE SET NULL)
  assistant_setting_decided_by      uuid REFERENCES sys.sys_users(user_id) ON DELETE SET NULL,
  assistant_setting_decided_at      timestamptz NOT NULL DEFAULT now(),
  assistant_setting_note            varchar(500)
);

-- RTL è un tenant demo con dati generati: la ricerca web vi parte accesa (ADR-0065 D5). Solo se la
-- riga manca: dopo, l'interruttore è una scelta del tenant e la catena non la riscrive.
INSERT INTO sys.sys_assistant_tenant_settings
  (assistant_setting_tenant_id, assistant_setting_web_search, assistant_setting_note)
SELECT t.tenant_id, true, 'ADR-0065 D5: acceso su RTL, tenant demo con dati generati (mig 000546)'
  FROM sys.sys_tenancies t
 WHERE t.tenant_code = 'RTL_BANK'
ON CONFLICT (assistant_setting_tenant_id) DO NOTHING;

COMMENT ON TABLE sys.sys_assistant_knowledge_sources IS
  '000546 (ADR-0065 D2) — una fonte della biblioteca dell''assistente con la sua chiave d''accesso: tenant o piattaforma, scaffale, pubblico, permesso, unità, classe di dati, persona a cui si riferisce. Per gli scaffali 2 e 3 è un segnalibro: il testo si rilegge dal vivo con la sessione della persona (D3b).';
COMMENT ON TABLE sys.sys_assistant_knowledge_texts IS
  '000546 (ADR-0065 D4, D7, D12) — un testo distinto nel tenant, con il vettore voyage (vector 1024) e l''indice testuale. Condiviso fra le righe che lo ripetono, mai fra tenant.';
COMMENT ON TABLE sys.sys_assistant_knowledge_chunks IS
  '000546 (ADR-0065 D2, D6) — un pezzo della biblioteca: fonte, testo e posizione (pagina, paragrafo). Fonte, testo e pezzo stanno nello stesso tenant.';
COMMENT ON TABLE sys.sys_assistant_knowledge_refresh_queue IS
  '000546 (ADR-0065 D9) — i pezzi da rifare, scritti al cambio del dato e svuotati dal giro ogni 15 minuti.';
COMMENT ON TABLE sys.sys_content_document_audiences IS
  '000546 (ADR-0065 D6) — il pubblico dichiarato di un documento aziendale. Senza righe il documento lo legge chi ha content:read nel tenant.';
COMMENT ON TABLE sys.sys_assistant_tenant_settings IS
  '000546 (ADR-0065 D5) — le scelte del tenant sull''assistente: l''interruttore della ricerca web, spento per default.';

-- ---------------------------------------------------------------- il permesso
INSERT INTO sys.sys_auth_permissions
  (auth_permission_code, auth_permission_name, auth_permission_resource, auth_permission_action)
SELECT 'assistant_web_search:use', 'Usare la ricerca web dell''assistente', 'assistant_web_search', 'use'
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_auth_permissions WHERE auth_permission_code = 'assistant_web_search:use');

-- TENANT_ADMIN cerca sul web come gli altri ruoli di governo (guardia D-57, 000210).
-- TENANT_ADMIN-ALLOWLIST-EXTEND
CREATE TEMP TABLE _ta_extend_000546(code text PRIMARY KEY);
INSERT INTO _ta_extend_000546(code) VALUES
    ('assistant_web_search:use');
DROP TABLE _ta_extend_000546;

-- D5: un permesso per ruolo. Lo ricevono i ruoli che governano o guidano persone e processi; non la
-- persona di base (USER) né i ruoli di sola lettura o di custodia. Elenco esplicito: un ruolo nuovo
-- non lo riceve in silenzio. L'interruttore del tenant decide comunque se lo strumento esiste.
INSERT INTO sys.sys_auth_role_permissions (auth_role_id, auth_permission_id)
SELECT r.auth_role_id, p.auth_permission_id
  FROM sys.sys_auth_roles r
  JOIN sys.sys_auth_permissions p ON p.auth_permission_code = 'assistant_web_search:use'
 WHERE r.retired_at IS NULL
   AND r.auth_role_code IN ('PLATFORM_ADMIN', 'TENANT_ADMIN', 'HRMS_MANAGER', 'CEO', 'ORG_DIRECTOR',
                            'MANAGER', 'PEOPLE_MANAGER', 'BRANCH_MANAGER', 'TEAM_LEADER',
                            'PROCESS_OWNER', 'BLUEPRINT_MANAGER', 'RECRUITER')
ON CONFLICT (auth_role_id, auth_permission_id) DO NOTHING;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_auth_permissions', p.auth_permission_id, 'name', 'en',
       'Use the assistant''s web search', 'MANUAL'
  FROM sys.sys_auth_permissions p
 WHERE p.auth_permission_code = 'assistant_web_search:use'
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------- GDPR
INSERT INTO sys.sys_gdpr_data_map (
  gdpr_map_table_schema, gdpr_map_table_name, gdpr_map_subject_fk,
  gdpr_map_data_class, gdpr_map_erasure_strategy, gdpr_map_reference_kind,
  gdpr_map_retention_days, gdpr_map_age_column, gdpr_map_legal_basis
) VALUES
  ('sys', 'sys_assistant_knowledge_sources', 'knowledge_source_subject_user_id',
   'DERIVED', 'DELETE', 'SUBJECT', NULL, NULL,
   'Segnalibro della biblioteca dell''assistente su un testo che riguarda la persona (ADR-0065 D1, '
   'scaffale 3, mig 000546): derivato dalla riga di business, che resta la fonte. Si cancella con la '
   'persona; i pezzi seguono per ON DELETE CASCADE.')
ON CONFLICT (gdpr_map_table_schema, gdpr_map_table_name, gdpr_map_subject_fk) DO NOTHING;

COMMIT;

-- ============================================================================================
-- POST-CONDIZIONI
-- ============================================================================================
DO $$
DECLARE n_tab int; n_cl int; n_rr int; n_idx int; n_ck int; n_gdpr int; n_trad int; n_grant int; n_righe bigint;
BEGIN
  SELECT count(*) INTO n_tab FROM information_schema.tables
   WHERE table_schema = 'sys' AND table_name IN (
     'sys_assistant_knowledge_sources', 'sys_assistant_knowledge_texts', 'sys_assistant_knowledge_chunks',
     'sys_assistant_knowledge_refresh_queue', 'sys_content_document_audiences', 'sys_assistant_tenant_settings');
  IF n_tab <> 6 THEN RAISE EXCEPTION '000546: le tabelle sono % invece di 6', n_tab; END IF;

  SELECT count(*) INTO n_cl FROM sys.sys_classificazione_direzione_dato
   WHERE tabella IN ('sys_assistant_knowledge_sources', 'sys_assistant_knowledge_texts', 'sys_assistant_knowledge_chunks',
     'sys_assistant_knowledge_refresh_queue', 'sys_content_document_audiences', 'sys_assistant_tenant_settings');
  SELECT count(*) INTO n_rr FROM sys.sys_reconciliation_registry
   WHERE reconciliation_registry_table_name IN ('sys_assistant_knowledge_sources', 'sys_assistant_knowledge_texts',
     'sys_assistant_knowledge_chunks', 'sys_assistant_knowledge_refresh_queue', 'sys_content_document_audiences',
     'sys_assistant_tenant_settings');
  IF n_cl <> 6 OR n_rr <> 6 THEN
    RAISE EXCEPTION '000546: tabelle classificate in 000429: % su 6; registrate in 000062: % su 6', n_cl, n_rr;
  END IF;

  -- l'indice vettoriale e quello testuale ci sono, del tipo giusto
  SELECT count(*) INTO n_idx FROM pg_indexes
   WHERE schemaname = 'sys' AND tablename = 'sys_assistant_knowledge_texts'
     AND ((indexname = 'sys_assistant_knowledge_texts_hnsw_idx' AND indexdef ILIKE '%USING hnsw%vector_cosine_ops%')
       OR (indexname = 'sys_assistant_knowledge_texts_tsv_idx' AND indexdef ILIKE '%USING gin%'));
  IF n_idx <> 2 THEN RAISE EXCEPTION '000546: indici HNSW e GIN presenti: % su 2', n_idx; END IF;

  SELECT count(*) INTO n_ck FROM pg_constraint
   WHERE conname IN ('sys_assistant_knowledge_sources_tenant_ck', 'sys_assistant_knowledge_sources_subject_ck',
                     'sys_assistant_knowledge_sources_excluded_ck', 'sys_assistant_knowledge_sources_class_ck',
                     'sys_assistant_knowledge_chunks_source_tenant_fk', 'sys_assistant_knowledge_chunks_text_tenant_fk');
  IF n_ck <> 6 THEN RAISE EXCEPTION '000546: i vincoli di tenant, persona, esclusioni e classi sono % invece di 6', n_ck; END IF;

  SELECT count(*) INTO n_gdpr FROM sys.sys_gdpr_data_map
   WHERE gdpr_map_table_schema = 'sys' AND gdpr_map_table_name = 'sys_assistant_knowledge_sources'
     AND gdpr_map_erasure_strategy = 'DELETE' AND gdpr_map_reference_kind = 'SUBJECT';
  IF n_gdpr <> 1 THEN RAISE EXCEPTION '000546: la biblioteca non è nel registro GDPR (%)', n_gdpr; END IF;

  SELECT count(*) INTO n_trad FROM sys.sys_reference_translations t
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = t.entity_id
   WHERE t.entity_table = 'sys_auth_permissions' AND t.locale = 'en' AND t.field = 'name'
     AND p.auth_permission_code = 'assistant_web_search:use';
  IF n_trad <> 1 THEN RAISE EXCEPTION '000546: la traduzione EN del permesso manca (%)', n_trad; END IF;

  -- PLATFORM_ADMIN e HRMS_MANAGER hanno la concessione (una revoca successiva resta una scelta
  -- legittima e non fa cadere il deploy: si conta la riga, non il suo stato); USER mai
  SELECT count(*) INTO n_grant
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE p.auth_permission_code = 'assistant_web_search:use'
     AND r.auth_role_code IN ('PLATFORM_ADMIN', 'HRMS_MANAGER');
  IF n_grant <> 2 THEN RAISE EXCEPTION '000546: assistant_web_search:use a PLATFORM_ADMIN e HRMS_MANAGER: % su 2', n_grant; END IF;
  SELECT count(*) INTO n_grant
    FROM sys.sys_auth_role_permissions rp
    JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
    JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
   WHERE p.auth_permission_code = 'assistant_web_search:use' AND r.auth_role_code = 'USER';
  IF n_grant <> 0 THEN RAISE EXCEPTION '000546: USER non deve avere assistant_web_search:use'; END IF;

  -- D5: l'interruttore della ricerca web di RTL esiste (acceso alla nascita; poi lo decide il tenant)
  IF EXISTS (SELECT 1 FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK')
     AND NOT EXISTS (SELECT 1 FROM sys.sys_assistant_tenant_settings st
                       JOIN sys.sys_tenancies t ON t.tenant_id = st.assistant_setting_tenant_id
                      WHERE t.tenant_code = 'RTL_BANK') THEN
    RAISE EXCEPTION '000546: manca l''interruttore della ricerca web di RTL';
  END IF;

  -- R1 crea strutture vuote: il caricamento è dei passi R2-R5
  SELECT (SELECT count(*) FROM sys.sys_assistant_knowledge_sources)
       + (SELECT count(*) FROM sys.sys_assistant_knowledge_texts)
       + (SELECT count(*) FROM sys.sys_assistant_knowledge_chunks) INTO n_righe;
  RAISE NOTICE '000546 ok: 6 tabelle, HNSW e GIN, permesso, registro GDPR; righe nella biblioteca: %', n_righe;
END $$;
