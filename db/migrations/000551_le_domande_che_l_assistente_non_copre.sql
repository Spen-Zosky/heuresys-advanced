-- ============================================================================================
-- 000551 — Le domande che l'assistente non copre: il registro delle strade e le proposte
--          settimanali (ADR-0065 D11 livello 4; piano docs/piani/PIANO_rag-assistente_20261130.md,
--          voce R3b).
--
-- IL FATTO. ADR-0065 D11 vuole che ogni domanda che la mappa dei concetti non copre entri in un
-- registro senza dati del tenant, che un agente la raggruppi ogni settimana e proponga un sinonimo,
-- un concetto nuovo o un documento nuovo, e che la copertura si misuri ogni settimana (quota di
-- domande risposte con un concetto, con la biblioteca, con il web, non coperte). Questa migrazione
-- crea le due tabelle, vuote.
--
-- CHE COSA CREA.
--   ① sys_assistant_question_routes   — una riga per giro dell'assistente: la strada che ha preso
--      la risposta (CONCETTO, BIBLIOTECA, WEB, NON_COPERTA), la settimana, i ruoli di chi chiedeva
--      e la pagina da cui chiedeva, ridotta a modello (senza identificativi). Per le sole domande
--      NON_COPERTA, la domanda resa generica. NON porta la persona: né il suo id, né la
--      conversazione. Il tenant c'è, per misurare la copertura per tenant (I5), ed è l'unico legame;
--   ② sys_assistant_knowledge_proposals — le proposte della settimana per la mappa dei concetti e la
--      biblioteca: un sinonimo o una descrizione migliore per un concetto esistente (SINONIMO), un
--      concetto nuovo (CONCETTO), un documento nuovo (DOCUMENTO). Sono della piattaforma, senza
--      tenant: le scrive il giro settimanale dalle domande generiche, le decide il mandato di
--      piattaforma nel Backstage. Niente entra nella mappa senza approvazione: l'approvazione segna
--      la proposta, e la modifica della mappa resta una PR con le sue prove.
--
-- I CANCELLI CHE STANNO GIA' QUI (il resto è nell'API, che toglie anche nomi e cognomi del tenant):
--   · la domanda generica e i termini di una proposta non contengono cifre né «@»: niente importi,
--     date, codici, matricole, indirizzi di posta;
--   · la pagina è un modello di percorso (`/organization/units/:id`), mai un identificativo;
--   · la domanda generica c'è solo sulle righe NON_COPERTA;
--   · una proposta SINONIMO nomina il concetto, le altre no; lo stato decide la data della decisione.
--
-- NIENTE RLS (I5): il filtro per tenant lo fa l'API.
-- NIENTE PERSONA, quindi nessuna voce nel registro GDPR e nessun CASCADE verso sys_users.
-- CLASSIFICAZIONE E REGISTRO: le tabelle sono classificate in 000429 (infrastruttura: telemetria e
--   governo della mappa, non dato del cliente) e registrate in 000062, file di numero minore.
-- IDEMPOTENTE: IF NOT EXISTS, vincoli in forma DROP/ADD. Nessun dato scritto.
-- ROLLBACK DICHIARATO (elenco esplicito, solo su tabelle vuote o di sola telemetria):
--   DROP TABLE sys.sys_assistant_question_routes, sys.sys_assistant_knowledge_proposals;
--   e le righe in 000429, 000062 e in db/scripts/audit-storia36-empty-tables.txt.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

-- ── ① le strade delle risposte ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_assistant_question_routes (
  question_route_id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_route_tenant_id         uuid NOT NULL REFERENCES sys.sys_tenancies(tenant_id) ON DELETE CASCADE,
  -- il lunedì della settimana del giro
  question_route_week              date NOT NULL,
  question_route_route             varchar(16) NOT NULL,
  question_route_roles             varchar(64)[] NOT NULL DEFAULT '{}',
  question_route_page              varchar(200),
  question_route_generic_question  varchar(300)
  -- Nessun istante più fine della settimana (revisione indipendente del 2026-12-01): un'ora
  -- esatta, con tenant, ruoli e pagina, si incrocerebbe con le conversazioni e direbbe chi ha chiesto.
);

ALTER TABLE sys.sys_assistant_question_routes DROP CONSTRAINT IF EXISTS sys_assistant_question_routes_route_ck;
ALTER TABLE sys.sys_assistant_question_routes ADD CONSTRAINT sys_assistant_question_routes_route_ck
  CHECK (question_route_route IN ('CONCETTO', 'BIBLIOTECA', 'WEB', 'NON_COPERTA'));
ALTER TABLE sys.sys_assistant_question_routes DROP CONSTRAINT IF EXISTS sys_assistant_question_routes_week_ck;
ALTER TABLE sys.sys_assistant_question_routes ADD CONSTRAINT sys_assistant_question_routes_week_ck
  CHECK (extract(isodow FROM question_route_week) = 1);
ALTER TABLE sys.sys_assistant_question_routes DROP CONSTRAINT IF EXISTS sys_assistant_question_routes_page_ck;
ALTER TABLE sys.sys_assistant_question_routes ADD CONSTRAINT sys_assistant_question_routes_page_ck
  CHECK (question_route_page IS NULL
         OR (question_route_page ~ '^/[a-z0-9/_:.\[\]-]*$'
             AND question_route_page !~ '[0-9a-f]{8}-[0-9a-f]{4}-'
             AND question_route_page !~ '/[0-9]+(/|$)'));
ALTER TABLE sys.sys_assistant_question_routes DROP CONSTRAINT IF EXISTS sys_assistant_question_routes_question_ck;
ALTER TABLE sys.sys_assistant_question_routes ADD CONSTRAINT sys_assistant_question_routes_question_ck
  CHECK (question_route_generic_question IS NULL
         OR (question_route_route = 'NON_COPERTA'
             AND question_route_generic_question !~ '[0-9@]'
             AND length(btrim(question_route_generic_question)) >= 2));

CREATE INDEX IF NOT EXISTS sys_assistant_question_routes_week_idx
  ON sys.sys_assistant_question_routes (question_route_week, question_route_route);
CREATE INDEX IF NOT EXISTS sys_assistant_question_routes_tenant_idx
  ON sys.sys_assistant_question_routes (question_route_tenant_id, question_route_week);

COMMENT ON TABLE sys.sys_assistant_question_routes IS
  'ADR-0065 D11 (mig 000551): la strada di ogni giro dell''assistente, senza la persona; la domanda resa generica solo per le non coperte.';

-- ── ② le proposte della settimana ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sys.sys_assistant_knowledge_proposals (
  knowledge_proposal_id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_proposal_week         date NOT NULL,
  knowledge_proposal_kind         varchar(16) NOT NULL,
  knowledge_proposal_concept_id   varchar(80),
  knowledge_proposal_terms        varchar(300) NOT NULL,
  -- al più dieci domande generiche del gruppo, come esempio per chi decide
  knowledge_proposal_questions    jsonb NOT NULL DEFAULT '[]'::jsonb,
  knowledge_proposal_occurrences  integer NOT NULL,
  knowledge_proposal_tenants      integer NOT NULL,
  knowledge_proposal_status       varchar(16) NOT NULL DEFAULT 'PROPOSTA',
  knowledge_proposal_decided_at   timestamptz,
  knowledge_proposal_dedupe_key   varchar(200) NOT NULL,
  knowledge_proposal_created_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sys.sys_assistant_knowledge_proposals DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_proposals_kind_ck;
ALTER TABLE sys.sys_assistant_knowledge_proposals ADD CONSTRAINT sys_assistant_knowledge_proposals_kind_ck
  CHECK (knowledge_proposal_kind IN ('SINONIMO', 'CONCETTO', 'DOCUMENTO')
         AND (knowledge_proposal_kind = 'SINONIMO') = (knowledge_proposal_concept_id IS NOT NULL));
ALTER TABLE sys.sys_assistant_knowledge_proposals DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_proposals_status_ck;
ALTER TABLE sys.sys_assistant_knowledge_proposals ADD CONSTRAINT sys_assistant_knowledge_proposals_status_ck
  CHECK (knowledge_proposal_status IN ('PROPOSTA', 'APPROVATA', 'RIFIUTATA')
         AND (knowledge_proposal_status = 'PROPOSTA') = (knowledge_proposal_decided_at IS NULL));
ALTER TABLE sys.sys_assistant_knowledge_proposals DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_proposals_text_ck;
ALTER TABLE sys.sys_assistant_knowledge_proposals ADD CONSTRAINT sys_assistant_knowledge_proposals_text_ck
  CHECK (knowledge_proposal_terms !~ '[0-9@]'
         AND length(btrim(knowledge_proposal_terms)) >= 2
         AND jsonb_typeof(knowledge_proposal_questions) = 'array'
         AND jsonb_array_length(knowledge_proposal_questions) <= 10
         AND knowledge_proposal_questions::text !~ '[0-9@]');
ALTER TABLE sys.sys_assistant_knowledge_proposals DROP CONSTRAINT IF EXISTS sys_assistant_knowledge_proposals_counts_ck;
ALTER TABLE sys.sys_assistant_knowledge_proposals ADD CONSTRAINT sys_assistant_knowledge_proposals_counts_ck
  CHECK (knowledge_proposal_occurrences > 0 AND knowledge_proposal_tenants > 0
         AND extract(isodow FROM knowledge_proposal_week) = 1);

CREATE UNIQUE INDEX IF NOT EXISTS sys_assistant_knowledge_proposals_dedupe_uq
  ON sys.sys_assistant_knowledge_proposals (knowledge_proposal_week, knowledge_proposal_dedupe_key);

COMMENT ON TABLE sys.sys_assistant_knowledge_proposals IS
  'ADR-0065 D11 (mig 000551): proposte settimanali per la mappa dei concetti e la biblioteca, decise dal mandato di piattaforma.';
COMMENT ON COLUMN sys.sys_assistant_knowledge_proposals.knowledge_proposal_concept_id IS
  'Identificativo di un concetto della mappa dell''assistente (docs/kb/atlas/agent-operations.json), non una riga del database: senza FK di proposito.';

COMMIT;

-- ── post-condizioni ────────────────────────────────────────────────────────────────────────
DO $$
DECLARE n_tab int; n_ck int; n_class int; n_reg int;
BEGIN
  SELECT count(*) INTO n_tab FROM information_schema.tables
   WHERE table_schema = 'sys' AND table_name IN ('sys_assistant_question_routes', 'sys_assistant_knowledge_proposals');
  IF n_tab <> 2 THEN RAISE EXCEPTION '000551: tabelle presenti % su 2', n_tab; END IF;

  SELECT count(*) INTO n_ck FROM pg_constraint
   WHERE conrelid IN ('sys.sys_assistant_question_routes'::regclass, 'sys.sys_assistant_knowledge_proposals'::regclass)
     AND conname IN ('sys_assistant_question_routes_route_ck', 'sys_assistant_question_routes_week_ck',
                     'sys_assistant_question_routes_page_ck', 'sys_assistant_question_routes_question_ck',
                     'sys_assistant_knowledge_proposals_kind_ck', 'sys_assistant_knowledge_proposals_status_ck',
                     'sys_assistant_knowledge_proposals_text_ck', 'sys_assistant_knowledge_proposals_counts_ck');
  IF n_ck <> 8 THEN RAISE EXCEPTION '000551: vincoli presenti % su 8', n_ck; END IF;

  -- nessuna colonna verso la persona: il registro non deve poter dire chi ha chiesto
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'sys'
                AND table_name IN ('sys_assistant_question_routes', 'sys_assistant_knowledge_proposals')
                AND (column_name LIKE '%user%' OR column_name LIKE '%conversation%' OR column_name LIKE '%subject%')) THEN
    RAISE EXCEPTION '000551: una colonna lega il registro a una persona';
  END IF;
  -- e nessun istante più fine della settimana nel registro delle strade
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'sys' AND table_name = 'sys_assistant_question_routes'
                AND data_type LIKE 'timestamp%') THEN
    RAISE EXCEPTION '000551: il registro delle strade tiene un istante più fine della settimana';
  END IF;

  SELECT count(*) INTO n_class FROM sys.sys_classificazione_direzione_dato
   WHERE tabella IN ('sys_assistant_question_routes', 'sys_assistant_knowledge_proposals');
  SELECT count(*) INTO n_reg FROM sys.sys_reconciliation_registry
   WHERE reconciliation_registry_table_name IN ('sys_assistant_question_routes', 'sys_assistant_knowledge_proposals');
  IF n_class <> 2 OR n_reg <> 2 THEN
    RAISE EXCEPTION '000551: tabelle classificate in 000429: % su 2; registrate in 000062: % su 2', n_class, n_reg;
  END IF;

  RAISE NOTICE '000551 ok: 2 tabelle, 8 vincoli, nessun legame con la persona';
END $$;
