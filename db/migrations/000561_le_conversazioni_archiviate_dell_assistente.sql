-- ============================================================================================
-- 000561 — Le conversazioni dell'assistente si archiviano (richiesta di Enzo del 2026-12-07).
--
-- IL BISOGNO. L'elenco delle conversazioni nella finestra dell'assistente cresce senza fine: la
-- persona vuole toglierne dalla vista una o tante insieme, senza perderle (archiviare), oppure
-- toglierle davvero (eliminare). Eliminare non chiede niente al database: le figlie seguono per ON
-- DELETE CASCADE (000483). Archiviare chiede di sapere quando una conversazione è stata messa da
-- parte: è questa colonna. NULL = attiva, una data = archiviata da allora. Ripristinare la rimette
-- a NULL.
--
-- CHI SCRIVE. Archivia, ripristina ed elimina solo la persona che possiede la conversazione, con i
-- suoi cookie, attraverso `POST /v1/agent-conversations/manage` (modulo `agent-conversations`): un
-- gettone d'agente lì è rifiutato dal servizio. Una nuova domanda nella conversazione (anche quella
-- che arriva dal gateway con il gettone d'agente, `POST /:id/activities`) la riattiva: la colonna
-- torna NULL.
--
-- NESSUN INDICE NUOVO. L'elenco legge per persona (tenant, utente) e trova le righe con l'indice
-- per proprietario della 000483; le conversazioni di una persona sono poche centinaia al più, e un
-- indice su (archived_at IS NULL) non verrebbe abbinato al filtro di list() e peserebbe solo sulle
-- scritture (revisione indipendente del 2026-12-08).
--
-- IDEMPOTENTE: ADD COLUMN IF NOT EXISTS; nessuna riga esistente cambia (tutte restano attive,
-- colonna NULL).
-- ROLLBACK DICHIARATO, in quest'ordine (la colonna tolta per prima spegnerebbe l'assistente: il
-- codice nuovo la legge e risponderebbe 42703):
--   1. revert del codice che usa la colonna (modulo agent-conversations, contratto condiviso,
--      finestra dell'assistente) e suo rilascio;
--   2. emendamento di questo file secondo ADR-0035 (la catena si riapplica a ogni deploy);
--   3. ALTER TABLE sys.sys_agent_conversations DROP COLUMN IF EXISTS agent_conversation_archived_at;
--   (si perde solo l'informazione su quali conversazioni erano archiviate).
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

ALTER TABLE sys.sys_agent_conversations
  ADD COLUMN IF NOT EXISTS agent_conversation_archived_at timestamptz;

COMMENT ON COLUMN sys.sys_agent_conversations.agent_conversation_archived_at IS
  'Quando la persona ha archiviato la conversazione; NULL = attiva (000561, richiesta di Enzo del 2026-12-07).';

COMMIT;
