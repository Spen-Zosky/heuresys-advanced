-- Riallinea la risorsa degli avvisi nati dai segnalatori degli agenti (14/12/2026).
-- Fino al fix di service.ts l'avviso portava resource_type POSITION con resource_id = id
-- della SEGNALAZIONE: la sentinella v_inbox_resource_consistency li vede orfani e la
-- 000170 li cancellerebbe al deploy. Qui resource_id diventa la posizione segnalata.
-- Misura prima, guardia, post-condizione, ritorno in riallinea_risorsa_20261214_ritorno.sql.
-- Uso: psql -v ON_ERROR_STOP=1 -v attesi=<n misurato> -f questo file
\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE bersaglio ON COMMIT DROP AS
SELECT n.notification_id, s.agent_signal_id, s.agent_signal_subject_id
  FROM sys.sys_agent_signals s
  JOIN sys.sys_inbox_notifications n ON n.notification_id = s.agent_signal_notification_id
 WHERE s.agent_signal_subject_type = 'POSITION'
   AND n.notification_resource_type = 'POSITION'
   AND n.notification_resource_id = s.agent_signal_id;

SELECT count(*) AS bersaglio FROM bersaglio \gset
SELECT count(*) AS avvisi_prima FROM sys.sys_inbox_notifications \gset
\echo bersaglio :bersaglio attesi :attesi
SELECT (:bersaglio = :attesi) AS guardia_ok \gset
\if :guardia_ok
\else
  \echo GUARDIA: il bersaglio non coincide con la misura, niente da fare
  ROLLBACK;
  \quit
\endif

-- ogni posizione bersaglio esiste davvero
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM bersaglio b WHERE NOT EXISTS
             (SELECT 1 FROM sys.sys_positions p WHERE p.position_id = b.agent_signal_subject_id)) THEN
    RAISE EXCEPTION 'una posizione segnalata non esiste: niente riallineo';
  END IF;
END $$;

UPDATE sys.sys_inbox_notifications n
   SET notification_resource_id = b.agent_signal_subject_id
  FROM bersaglio b
 WHERE n.notification_id = b.notification_id;

-- post-condizioni: nessun avviso di segnalazione orfano, nessun avviso sparito
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM sys.sys_agent_signals s
               JOIN sys.v_inbox_resource_consistency v ON v.notification_id = s.agent_signal_notification_id) THEN
    RAISE EXCEPTION 'restano avvisi di segnalazione orfani';
  END IF;
END $$;
SELECT count(*) AS avvisi_dopo FROM sys.sys_inbox_notifications \gset
SELECT (:avvisi_prima = :avvisi_dopo) AS conteggio_ok \gset
\if :conteggio_ok
\else
  \echo POST-CONDIZIONE: il numero degli avvisi è cambiato
  ROLLBACK;
  \quit
\endif
SELECT string_agg(quote_literal(notification_id::text), ',' ORDER BY notification_id) AS ids FROM bersaglio \gset
\echo riallineati :bersaglio avvisi; per il ritorno: -v ids="<elenco qui sotto>"
\echo :ids
COMMIT;
