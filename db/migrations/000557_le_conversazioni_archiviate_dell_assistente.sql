-- ============================================================================================
-- 000557 — Le conversazioni dell'assistente si archiviano (richiesta di Enzo del 2026-12-07).
--
-- IL BISOGNO. L'elenco delle conversazioni nella finestra dell'assistente cresce senza fine: la
-- persona vuole toglierne dalla vista una o tante insieme, senza perderle (archiviare), oppure
-- toglierle davvero (eliminare). Eliminare non chiede niente al database: le figlie seguono per ON
-- DELETE CASCADE (000483). Archiviare chiede di sapere quando una conversazione è stata messa da
-- parte: è questa colonna. NULL = attiva, una data = archiviata da allora. Ripristinare la rimette
-- a NULL.
--
-- CHI SCRIVE. Solo la persona che possiede la conversazione, con i suoi cookie, attraverso
-- `POST /v1/agent-conversations/manage` (modulo `agent-conversations`): un gettone d'agente non
-- archivia né elimina le conversazioni (lo rifiuta il servizio).
--
-- IDEMPOTENTE: ADD COLUMN IF NOT EXISTS, CREATE INDEX IF NOT EXISTS; nessuna riga esistente cambia
-- (tutte restano attive, colonna NULL).
-- ROLLBACK DICHIARATO: DROP INDEX IF EXISTS sys.sys_agent_conversations_attive_ix;
--   ALTER TABLE sys.sys_agent_conversations DROP COLUMN IF EXISTS agent_conversation_archived_at;
--   (si perde solo l'informazione su quali conversazioni erano archiviate).
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

ALTER TABLE sys.sys_agent_conversations
  ADD COLUMN IF NOT EXISTS agent_conversation_archived_at timestamptz;

COMMENT ON COLUMN sys.sys_agent_conversations.agent_conversation_archived_at IS
  'Quando la persona ha archiviato la conversazione; NULL = attiva (000557, richiesta di Enzo del 2026-12-07).';

-- L'elenco si legge per persona, separando attive e archiviate, dalla più recente.
CREATE INDEX IF NOT EXISTS sys_agent_conversations_attive_ix
  ON sys.sys_agent_conversations (agent_conversation_tenant_id, agent_conversation_user_id,
                                  (agent_conversation_archived_at IS NULL), agent_conversation_updated_at DESC);

COMMIT;
