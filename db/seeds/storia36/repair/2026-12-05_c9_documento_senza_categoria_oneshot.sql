-- ============================================================================
-- storia36 C9 — il documento pubblicato il 2026-12-02 senza categoria né data
--
-- «Istruzioni HR per il piano ferie» (document_id a1537599-…) è stato pubblicato
-- dal prodotto il 2026-12-02 alle 00:42 UTC senza categoria e senza data di
-- validità: il prodotto allora lo permetteva. Dal 05/12/2026 la pubblicazione
-- chiede la categoria e mette da sé la data (content/service.ts, repository.ts),
-- quindi il caso non si ripete; questo file sistema l'unico documento rimasto.
--
--  · categoria: «Persone e organizzazione», la stessa del «Regolamento ferie e
--    permessi», che è il documento di cui queste istruzioni sono l'attuazione;
--  · data di validità: il giorno della pubblicazione, ora italiana, cioè ciò che
--    il prodotto corretto avrebbe scritto.
--
-- ELENCO ESPLICITO: si tocca solo il document_id qui sotto, e solo se è ancora
-- pubblicato, di RTL, senza categoria o senza data e non scritto dalla storia.
--
-- USO
--   misura (nessuna scrittura, ROLLBACK):   psql -f <questo file>
--   scrittura, dopo aver letto la misura:   psql -v scrivi=1 -f <questo file>
-- RITORNO: staging.storia36_c9_documento_undo conserva categoria e data di
-- prima; si torna con un UPDATE da lì.
-- Idempotente: alla seconda corsa il documento non risponde più ai criteri.
-- ============================================================================

\set ON_ERROR_STOP on
SET client_encoding = 'UTF8';
\if :{?scrivi}
\else
  \set scrivi 0
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.storia36_c9_documento_undo (
  salvato_il    timestamptz NOT NULL DEFAULT now(),
  document_id   uuid PRIMARY KEY,
  categoria_prima uuid,
  data_prima    date
);

CREATE TEMP TABLE _bersaglio ON COMMIT DROP AS
SELECT d.document_id, d.document_category_id, d.document_effective_date,
       c.category_id AS categoria_nuova,
       (d.document_published_at AT TIME ZONE 'Europe/Rome')::date AS data_nuova
FROM sys.sys_content_documents d
JOIN sys.sys_content_categories c
  ON c.category_tenant_id = d.document_tenant_id AND c.category_name = 'Persone e organizzazione'
WHERE d.document_id = 'a1537599-de4d-4532-9fdb-9e2f7392253d'
  AND d.document_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
  AND d.document_status = 'published'
  AND d.document_published_at IS NOT NULL
  AND d.document_metadata->>'storia36' IS NULL
  AND (d.document_category_id IS NULL OR d.document_effective_date IS NULL);

SELECT 'misura' AS fase, count(*) AS documenti_da_sistemare FROM _bersaglio;
SELECT document_id, categoria_nuova, data_nuova FROM _bersaglio;

INSERT INTO staging.storia36_c9_documento_undo (document_id, categoria_prima, data_prima)
SELECT document_id, document_category_id, document_effective_date FROM _bersaglio
ON CONFLICT (document_id) DO NOTHING;

UPDATE sys.sys_content_documents d
   SET document_category_id    = COALESCE(d.document_category_id, b.categoria_nuova),
       document_effective_date = COALESCE(d.document_effective_date, b.data_nuova)
  FROM _bersaglio b
 WHERE d.document_id = b.document_id;

-- post-condizione: nessun pubblicato di RTL senza categoria o senza data,
-- e nessun altro documento toccato (updated_at non cambia: si guarda il bersaglio)
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_content_documents
   WHERE document_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
     AND document_status = 'published'
     AND (document_category_id IS NULL OR document_effective_date IS NULL);
  IF n > 0 THEN RAISE EXCEPTION 'C9 riparazione: restano % pubblicati senza categoria o data', n; END IF;
END $$;

SELECT CASE WHEN :scrivi::int = 1 THEN 'scrittura' ELSE 'misura (ROLLBACK)' END AS esito;
\if :scrivi
COMMIT;
\else
ROLLBACK;
\endif
