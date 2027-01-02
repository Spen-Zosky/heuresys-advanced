-- Ritorno di riallinea_risorsa_20261214.sql: resource_id torna l'id della segnalazione
-- per gli avvisi elencati, quelli stampati dalla corsa in avanti.
-- Uso: psql -v ON_ERROR_STOP=1 -v ids="'uuid1','uuid2',..." -f questo file
\set ON_ERROR_STOP on
BEGIN;
UPDATE sys.sys_inbox_notifications n
   SET notification_resource_id = s.agent_signal_id
  FROM sys.sys_agent_signals s
 WHERE n.notification_id = s.agent_signal_notification_id
   AND s.agent_signal_subject_type = 'POSITION'
   AND n.notification_resource_type = 'POSITION'
   AND n.notification_resource_id = s.agent_signal_subject_id
   AND s.agent_signal_notification_id IN (SELECT unnest(ARRAY[:ids]::uuid[]));
COMMIT;
