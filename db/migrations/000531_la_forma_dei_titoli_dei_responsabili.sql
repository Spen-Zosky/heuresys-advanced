-- ============================================================================
-- 000531 — La forma dei titoli dei responsabili di unità.
--
-- DECISIONE. Enzo, 2026-11-28 (thread «Distinguere capo divisione e capo direzione», documento
-- PROPOSTA_capo-divisione-e-capo-direzione_20261128.md, sezione 9): «Direttore» resta solo al
-- Direttore Generale e al Direttore di Filiale; chi guida una Divisione, una Direzione o un Ufficio è
-- «Responsabile della Divisione / della Direzione / dell'Ufficio» seguito dal nome dell'unità; chi guida
-- una funzione aziendale di controllo (Circolare 285) è «Responsabile della Funzione ...». Il titolo
-- originale della banca, i sinonimi, il livello e l'inquadramento contrattuale restano informazioni
-- distinte.
--
-- COSA FA (solo struttura, nessun titolo cambia qui):
--   · sui tipi di unità la forma del titolo del responsabile, in italiano e in inglese, con il segnaposto
--     {unita}, e i sinonimi che si riconoscono ma non si scrivono mai come titolo;
--   · sulle unità l'attributo «funzione di controllo» (nullo per le altre);
--   · sulle posizioni il titolo originale usato dalla banca, accanto al titolo canonico;
--   · la funzione sys.fn_titolo_responsabile(unità, lingua) che ricava il titolo canonico.
-- NON FA: non scrive nessun titolo né nessun attributo sulle unità di un tenant. La correzione dei titoli
-- di RTL è fuori catena (db/scripts/rtl-organizzazione/nomenclatura-titoli.sql), con giornale e inversa.
-- La sentinella dei titoli fuori forma arriva con una migrazione successiva, dopo la correzione.
-- Filiale: il titolo resta «Direttore di Filiale» senza la sede, che è il nome dell'unità; così le regole
-- della storia che riconoscono «lo stesso mestiere» dal titolo (C5g) restano vere.
-- POST-CONDIZIONE: righe e impronta di unità e posizioni invariate, tranne le colonne nuove.
-- IDEMPOTENTE: IF NOT EXISTS ovunque, vincoli solo se assenti, stato dichiarato sui sette tipi.
-- Authored: 2026-11-28.
-- ============================================================================
BEGIN;

DO $$
DECLARE u_h text; u_h2 text; p_h text; p_h2 text;
BEGIN
  SELECT coalesce(md5(string_agg((to_jsonb(t) - 'organization_unit_control_function')::text, '|' ORDER BY t.organization_unit_id)), '')
    INTO u_h FROM sys.sys_organization_units t;
  SELECT coalesce(md5(string_agg((to_jsonb(t) - 'position_title_original')::text, '|' ORDER BY t.position_id)), '')
    INTO p_h FROM sys.sys_positions t;

  ALTER TABLE sys.sys_organization_unit_types ADD COLUMN IF NOT EXISTS organization_unit_type_head_title_it varchar(160);
  ALTER TABLE sys.sys_organization_unit_types ADD COLUMN IF NOT EXISTS organization_unit_type_head_title_en varchar(160);
  ALTER TABLE sys.sys_organization_unit_types ADD COLUMN IF NOT EXISTS organization_unit_type_head_title_synonyms_it text[] NOT NULL DEFAULT '{}';
  ALTER TABLE sys.sys_organization_unit_types ADD COLUMN IF NOT EXISTS organization_unit_type_head_title_synonyms_en text[] NOT NULL DEFAULT '{}';

  ALTER TABLE sys.sys_organization_units ADD COLUMN IF NOT EXISTS organization_unit_control_function varchar(32);
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sys_organization_units_control_function_check') THEN
    ALTER TABLE sys.sys_organization_units ADD CONSTRAINT sys_organization_units_control_function_check
      CHECK (organization_unit_control_function IS NULL
          OR organization_unit_control_function IN ('ANTIRICICLAGGIO', 'COMPLIANCE', 'RISK_MANAGEMENT', 'INTERNAL_AUDIT'));
  END IF;

  ALTER TABLE sys.sys_positions ADD COLUMN IF NOT EXISTS position_title_original varchar(255);

  SELECT coalesce(md5(string_agg((to_jsonb(t) - 'organization_unit_control_function')::text, '|' ORDER BY t.organization_unit_id)), '')
    INTO u_h2 FROM sys.sys_organization_units t;
  SELECT coalesce(md5(string_agg((to_jsonb(t) - 'position_title_original')::text, '|' ORDER BY t.position_id)), '')
    INTO p_h2 FROM sys.sys_positions t;
  IF u_h <> u_h2 OR p_h <> p_h2 THEN
    RAISE EXCEPTION '000531: unità o posizioni cambiate oltre le colonne nuove';
  END IF;
END $$;

COMMENT ON COLUMN sys.sys_organization_unit_types.organization_unit_type_head_title_it IS
  'Forma del titolo del responsabile di un''unità di questo tipo, con il segnaposto {unita} per il nome dell''unità (000531).';
COMMENT ON COLUMN sys.sys_organization_unit_types.organization_unit_type_head_title_en IS
  'Forma inglese del titolo del responsabile, con il segnaposto {unit} per il nome inglese dell''unità (000531).';
COMMENT ON COLUMN sys.sys_organization_unit_types.organization_unit_type_head_title_synonyms_it IS
  'Sinonimi del titolo che si riconoscono in ricerca e nell''assistente, ma non si scrivono mai come titolo (000531).';
COMMENT ON COLUMN sys.sys_organization_unit_types.organization_unit_type_head_title_synonyms_en IS
  'Sinonimi inglesi del titolo del responsabile (000531).';
COMMENT ON COLUMN sys.sys_organization_units.organization_unit_control_function IS
  'Funzione aziendale di controllo presidiata dall''unità (Circolare 285): ANTIRICICLAGGIO, COMPLIANCE, RISK_MANAGEMENT, INTERNAL_AUDIT; nullo per le altre (000531).';
COMMENT ON COLUMN sys.sys_positions.position_title_original IS
  'Titolo originale usato dalla banca, conservato quando il titolo della posizione segue la forma canonica del tipo di unità (000531).';

-- Stato dichiarato delle forme e dei sinonimi, sui tipi che hanno un responsabile con un titolo proprio.
UPDATE sys.sys_organization_unit_types t
   SET organization_unit_type_head_title_it = f.it,
       organization_unit_type_head_title_en = f.en,
       organization_unit_type_head_title_synonyms_it = f.sin_it,
       organization_unit_type_head_title_synonyms_en = f.sin_en,
       updated_at = now()
  FROM (VALUES
    ('GENERAL_MANAGEMENT', 'Direttore Generale', 'General Manager',
       ARRAY['DG'], ARRAY['GM', 'Chief Executive Officer']),
    ('DIVISION', 'Responsabile della {unita}', 'Head of {unit}',
       ARRAY['Direttore di Divisione', 'Capo Divisione'], ARRAY['Division Director', 'Division Head']),
    ('DEPARTMENT', 'Responsabile della {unita}', 'Head of {unit}',
       ARRAY['Direttore della Direzione', 'Capo Direzione'], ARRAY['Department Director', 'Department Head']),
    ('OFFICE', 'Responsabile dell''{unita}', 'Head of {unit}',
       ARRAY['Capo Ufficio'], ARRAY['Office Manager']),
    ('AREA', 'Responsabile dell''{unita}', 'Head of {unit}',
       ARRAY['Capo Area', 'Area Manager'], ARRAY['Area Manager']),
    ('BRANCH', 'Direttore di Filiale', 'Branch Manager',
       ARRAY['Responsabile di Filiale', 'Titolare di Filiale', 'Preposto di Filiale'], ARRAY['Branch Head']),
    ('TEAM', 'Responsabile del {unita}', 'Head of {unit}',
       ARRAY['Team Leader', 'Capo Team'], ARRAY['Team Leader'])
  ) AS f(codice, it, en, sin_it, sin_en)
 WHERE t.organization_unit_type_code = f.codice
   AND (t.organization_unit_type_head_title_it IS DISTINCT FROM f.it
     OR t.organization_unit_type_head_title_en IS DISTINCT FROM f.en
     OR t.organization_unit_type_head_title_synonyms_it IS DISTINCT FROM f.sin_it
     OR t.organization_unit_type_head_title_synonyms_en IS DISTINCT FROM f.sin_en);

-- Il titolo canonico del responsabile di un'unità, nella lingua chiesta ('it' o 'en').
-- Nullo se il tipo non ha una forma (sede legale, stabilimento, magazzino) o se l'unità non esiste.
CREATE OR REPLACE FUNCTION sys.fn_titolo_responsabile(p_unit_id uuid, p_locale text DEFAULT 'it')
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE
           WHEN u.organization_unit_control_function IS NOT NULL THEN
             CASE WHEN p_locale = 'en'
                  THEN 'Head of the ' || CASE u.organization_unit_control_function
                         WHEN 'ANTIRICICLAGGIO' THEN 'Anti-Money Laundering'
                         WHEN 'COMPLIANCE' THEN 'Compliance'
                         WHEN 'RISK_MANAGEMENT' THEN 'Risk Management'
                         WHEN 'INTERNAL_AUDIT' THEN 'Internal Audit' END || ' Function'
                  ELSE 'Responsabile della Funzione ' || CASE u.organization_unit_control_function
                         WHEN 'ANTIRICICLAGGIO' THEN 'Antiriciclaggio'
                         WHEN 'COMPLIANCE' THEN 'Compliance'
                         WHEN 'RISK_MANAGEMENT' THEN 'Risk Management'
                         WHEN 'INTERNAL_AUDIT' THEN 'Internal Audit' END END
           WHEN p_locale = 'en' THEN
             replace(t.organization_unit_type_head_title_en, '{unit}',
                     coalesce(tr.text, u.organization_unit_name))
           ELSE replace(t.organization_unit_type_head_title_it, '{unita}', u.organization_unit_name)
         END
    FROM sys.sys_organization_units u
    JOIN sys.sys_organization_unit_types t ON t.organization_unit_type_id = u.organization_unit_type_id
    LEFT JOIN sys.sys_reference_translations tr
      ON tr.entity_table = 'sys_organization_units' AND tr.entity_id = u.organization_unit_id
     AND tr.field = 'name' AND tr.locale = 'en'
   WHERE u.organization_unit_id = p_unit_id;
$$;

COMMENT ON FUNCTION sys.fn_titolo_responsabile(uuid, text) IS
  'Titolo canonico del responsabile di un''unità, dalla forma del suo tipo o dalla sua funzione di controllo (000531).';

COMMIT;
