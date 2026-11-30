-- ============================================================================
-- 000540 — Il nome di una variante di blueprint è un'etichetta, non la descrizione.
--
-- Difetto visto il 2026-11-30 sulla pagina /blueprints (riquadro Attivazioni): la variante
-- accolta da un pacchetto del datastore aveva come nome le prime 250 lettere della sua
-- descrizione, e il menu «Variante» usciva dal bordo.
-- Causa: db/scripts/pacchetto/accogli-pacchetto.mjs scriveva descrizione.slice(0, 250) nel nome
-- (emendato nello stesso commit: ADR-0035, la fonte).
-- Qui si corregge l'esemplare già presente: solo le varianti il cui nome è lungo più di 80
-- caratteri E coincide con l'inizio della descrizione (nessun nome scritto da una persona
-- viene toccato). Il nome diventa la prima frase, al massimo 80 caratteri, tagliata a parola.
-- La descrizione resta com'è. Idempotente: al secondo giro il nome è corto e non si tocca.
-- ROLLBACK: giornale in staging.blueprint_variant_name_undo (nome precedente per variante).
-- ============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS staging.blueprint_variant_name_undo (
  blueprint_variant_id uuid PRIMARY KEY,
  name_before          varchar(255) NOT NULL,
  saved_at             timestamptz  NOT NULL DEFAULT now()
);

WITH cand AS (
  SELECT v.blueprint_variant_id AS id, v.blueprint_variant_name AS nome,
         trim(trailing '.' FROM trim((regexp_match(v.blueprint_variant_name, '^(.*?)(\.\s|\s—\s|:\s|$)'))[1])) AS frase
    FROM sys.sys_blueprint_variants v
   WHERE length(v.blueprint_variant_name) > 80
     AND v.blueprint_variant_description IS NOT NULL
     AND left(v.blueprint_variant_description, 250) = v.blueprint_variant_name
), nuovo AS (
  SELECT id, nome,
         CASE WHEN length(frase) <= 80 THEN frase
              ELSE coalesce(nullif(regexp_replace(left(frase, 80), '\s+\S*$', ''), ''), left(frase, 79)) || '…' END AS n
    FROM cand
), giornale AS (
  INSERT INTO staging.blueprint_variant_name_undo (blueprint_variant_id, name_before)
  SELECT id, nome FROM nuovo WHERE n <> '' ON CONFLICT (blueprint_variant_id) DO NOTHING
  RETURNING 1
)
UPDATE sys.sys_blueprint_variants v SET blueprint_variant_name = nuovo.n, updated_at = now()
  FROM nuovo WHERE v.blueprint_variant_id = nuovo.id AND nuovo.n <> '';

COMMIT;
