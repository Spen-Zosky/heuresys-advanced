-- ============================================================================
-- storia36 C4 — abilitazioni di sicurezza doppie e retrodatate (06/12/2026)
--
-- Revisione indipendente di #760 (R1, R3), misurata in produzione il
-- 2026-12-06 alle 07:10 UTC:
--
--  A  ANELLI DOPPI. 27 coppie (persona, schema, scadenza) di attestati INAIL
--     con due righe per lo stesso periodo: in ogni coppia una riga scritta da
--     04b_safety.sql e l'altra da un'altra fonte (23 dalla migrazione 000291,
--     4 dal rinnovo di 13_avanzamento.sql). C4b non le vede perche' guarda le
--     scoperture, non i doppioni. Si toglie la riga di 04b: l'altra fonte ha
--     scritto per prima, e il 04b corretto non la riscrive (salta un anello che
--     un altro attestato dello stesso schema copre gia').
--  B  CATENE RETRODATATE. Le abilitazioni che 04b_safety.sql ha scritto il
--     2026-12-06 dopo il ri-ancoraggio delle sedi (03:39 UTC) partivano dal
--     2023, come se quelle persone fossero sempre state addette della loro sede.
--     Si tolgono; il 04b corretto le riscrive come catene NUOVE che partono
--     dalla frontiera (chiave ::NUOVO::, metadata designazione=avanzamento).
--
-- ELENCO ESPLICITO: le righe si scelgono per criterio dichiarato e si stampano
-- prima di toglierle; il conteggio atteso si passa con -v atteso=<N> e, se al
-- momento della scrittura non coincide, il file si ferma senza scrivere.
--
-- USO
--   misura (nessuna scrittura, ROLLBACK):   psql -f <questo file>
--   scrittura, dopo aver letto la misura:   psql -v atteso=<N> -f <questo file>
--   poi, subito: psql -f db/seeds/storia36/04b_safety.sql (due volte: la
--   seconda scrive 0 righe) e la custodia.
-- RITORNO: staging.storia36_c4_sicurezza_doppioni_undo conserva ogni riga
-- tolta per intero (to_jsonb); si torna con
--   INSERT INTO sys.sys_user_certifications
--   SELECT (jsonb_populate_record(NULL::sys.sys_user_certifications, riga)).*
--     FROM staging.storia36_c4_sicurezza_doppioni_undo;
-- Idempotente: alla seconda corsa A e B trovano 0 righe.
-- ============================================================================

\set ON_ERROR_STOP on
SET client_encoding = 'UTF8';
\if :{?atteso}
  \set scrivi 1
\else
  \set scrivi 0
  \set atteso -1
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.storia36_c4_sicurezza_doppioni_undo (
  salvato_il  timestamptz NOT NULL DEFAULT now(),
  user_certification_id uuid PRIMARY KEY,
  motivo      text NOT NULL,
  riga        jsonb NOT NULL
);

CREATE TEMP TABLE _via ON COMMIT DROP AS
-- A: in ogni coppia doppia di attestati INAIL, la riga di 04b (blocco sicurezza,
-- senza origine di migrazione, senza rinnovo, non di una catena nuova) quando
-- l'altra riga della coppia viene da un'altra fonte
SELECT c.user_certification_id AS id, 'A doppione'::text AS motivo
  FROM sys.sys_user_certifications c
 WHERE c.user_certification_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
   AND c.user_certification_issuer = 'INAIL'
   AND c.user_certification_metadata->>'blocco' = 'sicurezza'
   AND NOT (c.user_certification_metadata ? 'origine')
   AND NOT (c.user_certification_metadata ? 'rinnovo_di')
   AND c.user_certification_metadata->>'designazione' IS NULL
   AND EXISTS (
     SELECT 1 FROM sys.sys_user_certifications o
      WHERE o.user_certification_user_id = c.user_certification_user_id
        AND o.user_certification_name = c.user_certification_name
        AND o.user_certification_issuer = c.user_certification_issuer
        AND o.user_certification_expires_date = c.user_certification_expires_date
        AND o.user_certification_id <> c.user_certification_id
        AND ((o.user_certification_metadata ? 'origine') OR (o.user_certification_metadata ? 'rinnovo_di')))
UNION
-- B: le catene di 04b scritte dopo il ri-ancoraggio delle sedi, retrodatate
SELECT c.user_certification_id, 'B retrodatata'
  FROM sys.sys_user_certifications c
 WHERE c.user_certification_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
   AND c.user_certification_issuer = 'INAIL'
   AND c.user_certification_metadata->>'blocco' = 'sicurezza'
   AND c.user_certification_metadata->>'designazione' IS NULL
   AND NOT (c.user_certification_metadata ? 'origine')
   AND c.created_at >= TIMESTAMPTZ '2026-12-06 03:30:00+00'
   -- limite superiore: solo la corsa di quella notte, non le righe che il 04b
   -- corretto scrive dopo (applicata in produzione il 2026-12-06 alle 13:34 UTC)
   AND c.created_at <  TIMESTAMPTZ '2026-12-06 04:00:00+00';

-- se una riga sta in A e in B si conta una volta sola
CREATE TEMP TABLE _elenco ON COMMIT DROP AS
SELECT id, min(motivo) AS motivo FROM _via GROUP BY id;

SELECT 'misura' AS fase, motivo, count(*) AS righe FROM _elenco GROUP BY motivo ORDER BY motivo;
SELECT count(*) AS totale_da_togliere FROM _elenco;
SELECT c.user_certification_user_id, c.user_certification_name, c.user_certification_issued_date,
       c.user_certification_expires_date, e.motivo
  FROM _elenco e JOIN sys.sys_user_certifications c ON c.user_certification_id = e.id
 ORDER BY e.motivo, 2, 1, 4;

-- guardia: alla scrittura il numero deve essere quello letto nella misura
-- (psql non sostituisce le variabili dentro $$: il valore passa da una tabella)
CREATE TEMP TABLE _atteso ON COMMIT DROP AS SELECT (:atteso)::int AS a;
DO $$
DECLARE n int; a int := (SELECT a FROM _atteso);
BEGIN
  SELECT count(*) INTO n FROM _elenco;
  IF a >= 0 AND n <> a THEN
    RAISE EXCEPTION 'C4 sicurezza: attese % righe, trovate % — niente scritto', a, n;
  END IF;
END $$;

INSERT INTO staging.storia36_c4_sicurezza_doppioni_undo (user_certification_id, motivo, riga)
SELECT c.user_certification_id, e.motivo, to_jsonb(c)
  FROM _elenco e JOIN sys.sys_user_certifications c ON c.user_certification_id = e.id
ON CONFLICT (user_certification_id) DO NOTHING;

DELETE FROM sys.sys_user_certifications c
 USING _elenco e
 WHERE c.user_certification_id = e.id;

-- post-condizioni: nessun doppione INAIL resta; ogni riga tolta sta nel giornale;
-- nessuna riga fuori dall'elenco e' sparita (attestati non INAIL invariati)
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (
    SELECT 1 FROM sys.sys_user_certifications
     WHERE user_certification_issuer = 'INAIL'
     GROUP BY user_certification_user_id, user_certification_name, user_certification_expires_date
    HAVING count(*) > 1) d;
  IF n > 0 THEN RAISE EXCEPTION 'C4 sicurezza: restano % coppie doppie', n; END IF;
  SELECT count(*) INTO n FROM _elenco e
   WHERE NOT EXISTS (SELECT 1 FROM staging.storia36_c4_sicurezza_doppioni_undo u
                      WHERE u.user_certification_id = e.id);
  IF n > 0 THEN RAISE EXCEPTION 'C4 sicurezza: % righe tolte senza giornale', n; END IF;
END $$;

SELECT CASE WHEN :scrivi::int = 1 THEN 'scrittura' ELSE 'misura (ROLLBACK)' END AS esito;
\if :scrivi
COMMIT;
\else
ROLLBACK;
\endif
