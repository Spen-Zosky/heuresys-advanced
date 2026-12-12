-- ============================================================================
-- RTL Bank: i titoli dei responsabili seguono la nomenclatura decisa da Enzo il 2026-11-28.
--
--   psql -v ON_ERROR_STOP=1 [-v applica=1] -f db/scripts/rtl-organizzazione/nomenclatura-titoli.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK). Fuori catena, con giornale e inversa
-- (nomenclatura-titoli-inversa.sql -v run_id=<uuid>).
--
-- PRIMA: la migrazione 000532 (forme dei titoli, attributo «funzione di controllo», titolo originale) e
-- lo script direzione-organizzazione.sql (la Direzione Organizzazione e Processi esiste).
--
-- COSA FA, in quest'ordine:
--   A. le quattro funzioni di controllo prendono l'attributo: DIR-AML, DIR-COMPL, DIR-RISKM, DIR-AUDIT;
--   B. Marketing e Comunicazione (DIV-MKT, nessuna unità sotto) diventa Direzione a staff del Direttore
--      Generale: tipo DEPARTMENT, nome «Direzione Marketing e Comunicazione», legame STAFF; il codice resta
--      DIV-MKT, perché lo citano attività dei processi e matrici di responsabilità;
--   C. il titolo della posizione principale di ogni responsabile di unità attiva prende la forma canonica
--      (sys.fn_titolo_responsabile), e il titolo di prima resta in position_title_original;
--   D. l'inglese dei titoli cambiati e del nome nuovo di Marketing;
--   E. i bacini di successione delle posizioni cambiate prendono il nome «Successione — <titolo>»
--      (regola C5l della storia);
--   F. l'organizzazione ghost si riforma (sys.sys_ghost_riforma): Marketing passa da DIVISIONE a DIREZIONE.
-- NON CAMBIA: nessuna assegnazione, nessuna persona, nessun padre, nessun codice, nessun contratto (il
-- titolo del contratto è quello firmato), nessuno scenario salvato, nessun ruolo professionale.
-- GUARDIE: migrazione applicata; DIR-ORG attiva; DIV-MKT attiva, di tipo DIVISION, sotto DG, senza unità
-- sotto; le quattro funzioni di controllo attive; nessuna corsa aperta nel giornale.
-- POST-CONDIZIONI: nessuna regola dell'organigramma peggiora; le regole della storia C5c, C5g, C5l che
-- passavano passano ancora; impronte invariate di assegnazioni, persone, unità diverse da DIV-MKT e dalle
-- quattro funzioni, posizioni non cambiate; restano 6 Divisioni attive.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.rtl_nomenclatura_titoli_undo (
  undo_id      bigserial PRIMARY KEY,
  run_id       uuid        NOT NULL,
  azione       varchar(8)  NOT NULL CHECK (azione IN ('INSERT', 'UPDATE')),
  tabella      text        NOT NULL,
  chiave       uuid        NOT NULL,
  riga_prima   jsonb,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);

SELECT EXISTS (SELECT 1 FROM staging.rtl_nomenclatura_titoli_undo WHERE annullato_il IS NULL) AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: il giornale ha una corsa aperta. Niente da fare.'
  ROLLBACK;
  \quit
\endif

LOCK TABLE sys.sys_organization_units, sys.sys_positions, sys.sys_succession_pools IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id;

CREATE TEMP TABLE un ON COMMIT DROP AS
SELECT organization_unit_code AS c, organization_unit_id AS id, organization_unit_type AS tipo,
       organization_unit_parent_id AS padre, organization_unit_is_active AS att
  FROM sys.sys_organization_units WHERE organization_unit_tenant_id = (SELECT tenant FROM ctx);

-- Guardie.
DO $$
DECLARE n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'sys' AND table_name = 'sys_positions'
                    AND column_name = 'position_title_original')
     OR to_regprocedure('sys.fn_titolo_responsabile(uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'guardia: manca la migrazione 000532';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM un WHERE c = 'DIR-ORG' AND att) THEN
    RAISE EXCEPTION 'guardia: la Direzione Organizzazione e Processi non c''è (prima direzione-organizzazione.sql)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM un WHERE c = 'DIV-MKT' AND att AND tipo = 'DIVISION'
                    AND padre = (SELECT id FROM un WHERE c = 'DG')) THEN
    RAISE EXCEPTION 'guardia: DIV-MKT non è una Divisione attiva sotto la Direzione Generale';
  END IF;
  SELECT count(*) INTO n FROM un WHERE att AND padre = (SELECT id FROM un WHERE c = 'DIV-MKT');
  IF n > 0 THEN RAISE EXCEPTION 'guardia: DIV-MKT ha % unità sotto, non può diventare una Direzione', n; END IF;
  SELECT count(*) INTO n FROM un WHERE att AND c IN ('DIR-AML', 'DIR-COMPL', 'DIR-RISKM', 'DIR-AUDIT');
  IF n <> 4 THEN RAISE EXCEPTION 'guardia: attese 4 funzioni di controllo attive, trovate %', n; END IF;
END $$;

-- Misura prima: regole dell'organigramma, regole della storia, impronte.
CREATE TEMP TABLE regole_prima ON COMMIT DROP AS
SELECT regola, violazioni FROM sys.fn_organization_integrity_violations();

CREATE TEMP TABLE storia_prima(regola text, passa boolean) ON COMMIT DROP;
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['storia36_check_c5c', 'storia36_check_c5g', 'storia36_check_c5l'] LOOP
    IF to_regprocedure('staging.' || f || '()') IS NULL THEN CONTINUE; END IF;
    BEGIN
      EXECUTE 'SELECT staging.' || f || '()';
      INSERT INTO storia_prima VALUES (f, true);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO storia_prima VALUES (f, false);
    END;
  END LOOP;
END $$;

CREATE TEMP TABLE toccate ON COMMIT DROP AS
SELECT id FROM un WHERE c IN ('DIV-MKT', 'DIR-AML', 'DIR-COMPL', 'DIR-RISKM', 'DIR-AUDIT');

-- Il titolo canonico dipende dal tipo e dalla funzione di controllo: si calcola dopo A e B.
CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS SELECT
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t) AS persone,
  (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
    WHERE t.organization_unit_id NOT IN (SELECT id FROM toccate)) AS altre_unita;

-- Le sentinelle che riguardano unità, posizioni, ruoli e traduzioni: nessuna deve crescere.
CREATE TEMP TABLE sentinelle_prima(vista text, n bigint) ON COMMIT DROP;
DO $$
DECLARE v text; n bigint;
BEGIN
  FOREACH v IN ARRAY ARRAY['v_ruoli_fuori_modello', 'v_direzione_del_dato_violata', 'v_reference_translation_orphans', 'v_reference_translations_senza_soggetto', 'v_tenant_processes_parent_defects', 'v_orphan_position_assignments', 'v_positions_without_job_role', 'v_tenant_boundary_violations'] LOOP
    IF to_regclass('sys.' || v) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM sys.%I', v) INTO n;
    INSERT INTO sentinelle_prima VALUES (v, n);
  END LOOP;
END $$;

-- A. Le funzioni di controllo.
INSERT INTO staging.rtl_nomenclatura_titoli_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_organization_units', u.organization_unit_id, to_jsonb(u)
  FROM sys.sys_organization_units u WHERE u.organization_unit_id IN (SELECT id FROM toccate);

UPDATE sys.sys_organization_units u
   SET organization_unit_control_function = f.funzione, updated_at = now()
  FROM (VALUES ('DIR-AML', 'ANTIRICICLAGGIO'), ('DIR-COMPL', 'COMPLIANCE'),
               ('DIR-RISKM', 'RISK_MANAGEMENT'), ('DIR-AUDIT', 'INTERNAL_AUDIT')) AS f(c, funzione)
 WHERE u.organization_unit_id = (SELECT id FROM un WHERE un.c = f.c);

-- B. Marketing e Comunicazione diventa Direzione a staff del Direttore Generale.
UPDATE sys.sys_organization_units
   SET organization_unit_type = 'DEPARTMENT',
       organization_unit_type_id = (SELECT organization_unit_type_id FROM sys.sys_organization_unit_types
                                     WHERE organization_unit_type_code = 'DEPARTMENT'),
       organization_unit_name = 'Direzione Marketing e Comunicazione',
       organization_unit_relation = 'STAFF',
       updated_at = now()
 WHERE organization_unit_id = (SELECT id FROM un WHERE c = 'DIV-MKT');

-- La storia dell'organigramma racconta il cambiamento (regola C6c: l'ultimo esito è il nome di oggi).
WITH ins AS (
  INSERT INTO sys.sys_organization_unit_history (
    organization_unit_history_unit_id, organization_unit_history_tenant_id, organization_unit_history_change_type,
    organization_unit_history_old_value, organization_unit_history_new_value, organization_unit_history_effective_at,
    organization_unit_history_notes, organization_unit_history_actor_user_id)
  SELECT (SELECT id FROM un WHERE c = 'DIV-MKT'), (SELECT tenant FROM ctx), 'RENAMED',
         jsonb_build_object('name', 'Divisione Marketing e Comunicazione'),
         jsonb_build_object('name', 'Direzione Marketing e Comunicazione'), (TIMESTAMP '2026-11-28 00:00' AT TIME ZONE 'Europe/Rome'),
         'Non ha unità sotto di sé: diventa una Direzione a staff del Direttore Generale (nomenclatura del 2026-11-28).',
         (SELECT organization_unit_manager_user_id FROM sys.sys_organization_units WHERE organization_unit_id = (SELECT id FROM un WHERE c IN ('DIV-HR', 'DIV-HRO')))
  RETURNING organization_unit_history_id
)
INSERT INTO staging.rtl_nomenclatura_titoli_undo (run_id, azione, tabella, chiave)
SELECT (SELECT run_id FROM ctx), 'INSERT', 'sys_organization_unit_history', organization_unit_history_id FROM ins;

-- L'inglese del nome nuovo, prima di ricavare i titoli inglesi che lo contengono.
CREATE TEMP TABLE en(entity_table text, entity_id uuid, field text, testo text) ON COMMIT DROP;
INSERT INTO en VALUES ('sys_organization_units', (SELECT id FROM un WHERE c = 'DIV-MKT'), 'name', 'Marketing and Communications Department');

INSERT INTO staging.rtl_nomenclatura_titoli_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), CASE WHEN t.reference_translation_id IS NULL THEN 'INSERT' ELSE 'UPDATE' END,
       'sys_reference_translations', coalesce(t.reference_translation_id, gen_random_uuid()),
       CASE WHEN t.reference_translation_id IS NULL
            THEN jsonb_build_object('entity_table', e.entity_table, 'entity_id', e.entity_id, 'field', e.field, 'locale', 'en')
            ELSE to_jsonb(t) END
  FROM en e LEFT JOIN sys.sys_reference_translations t
    ON t.entity_table = e.entity_table AND t.entity_id = e.entity_id AND t.field = e.field AND t.locale = 'en';

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT entity_table, entity_id, field, 'en', testo, 'LLM' FROM en
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
  SET text = EXCLUDED.text, source = 'LLM', updated_at = now()
  WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- C. I titoli dei responsabili.
CREATE TEMP TABLE cambi ON COMMIT DROP AS
SELECT p.position_id, p.position_code, u.organization_unit_code AS unita, p.position_title AS vecchio,
       sys.fn_titolo_responsabile(u.organization_unit_id, 'it') AS nuovo,
       sys.fn_titolo_responsabile(u.organization_unit_id, 'en') AS nuovo_en
  FROM sys.sys_organization_units u
  JOIN sys.sys_user_position_assignments a
    ON a.user_position_assignment_user_id = u.organization_unit_manager_user_id
   AND a.user_position_assignment_status = 'ACTIVE' AND a.user_position_assignment_kind = 'PRIMARY'
  JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
                           -- la posizione principale del responsabile sta nell'unità che guida (revisione #606, C2)
                          AND p.position_organization_unit_id = u.organization_unit_id
 WHERE u.organization_unit_tenant_id = (SELECT tenant FROM ctx)
   AND u.organization_unit_is_active
   AND sys.fn_titolo_responsabile(u.organization_unit_id, 'it') IS NOT NULL
   AND p.position_title IS DISTINCT FROM sys.fn_titolo_responsabile(u.organization_unit_id, 'it');

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) - count(DISTINCT position_id) INTO n FROM cambi;
  IF n > 0 THEN RAISE EXCEPTION 'guardia: una posizione guiderebbe due unità con due titoli diversi'; END IF;
  -- Il titolo è della posizione: con più titolari attivi cambierebbe anche per chi non guida l'unità.
  IF EXISTS (SELECT 1 FROM cambi c
              WHERE (SELECT count(*) FROM sys.sys_user_position_assignments x
                      WHERE x.user_position_assignment_position_id = c.position_id
                        AND x.user_position_assignment_status = 'ACTIVE') > 1) THEN
    RAISE EXCEPTION 'guardia: una posizione da rinominare ha più di un titolare attivo';
  END IF;
END $$;

INSERT INTO staging.rtl_nomenclatura_titoli_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_positions', p.position_id, to_jsonb(p)
  FROM sys.sys_positions p WHERE p.position_id IN (SELECT position_id FROM cambi);

CREATE TEMP TABLE impronta_posizioni_prima ON COMMIT DROP AS
SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) AS h
  FROM sys.sys_positions t WHERE t.position_id NOT IN (SELECT position_id FROM cambi);

UPDATE sys.sys_positions p
   SET position_title_original = coalesce(p.position_title_original, p.position_title),
       position_title = c.nuovo,
       updated_at = now()
  FROM cambi c WHERE p.position_id = c.position_id;

-- D. L'inglese dei titoli cambiati.
TRUNCATE en;
INSERT INTO en SELECT 'sys_positions', position_id, 'title', nuovo_en FROM cambi WHERE nuovo_en IS NOT NULL;

INSERT INTO staging.rtl_nomenclatura_titoli_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), CASE WHEN t.reference_translation_id IS NULL THEN 'INSERT' ELSE 'UPDATE' END,
       'sys_reference_translations', coalesce(t.reference_translation_id, gen_random_uuid()),
       CASE WHEN t.reference_translation_id IS NULL
            THEN jsonb_build_object('entity_table', e.entity_table, 'entity_id', e.entity_id, 'field', e.field, 'locale', 'en')
            ELSE to_jsonb(t) END
  FROM en e LEFT JOIN sys.sys_reference_translations t
    ON t.entity_table = e.entity_table AND t.entity_id = e.entity_id AND t.field = e.field AND t.locale = 'en';

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT entity_table, entity_id, field, 'en', testo, 'LLM' FROM en
ON CONFLICT (entity_table, entity_id, field, locale) DO UPDATE
  SET text = EXCLUDED.text, source = 'LLM', updated_at = now()
  WHERE sys_reference_translations.text IS DISTINCT FROM EXCLUDED.text;

-- E. I bacini di successione delle posizioni cambiate (solo quelli che portavano il nome derivato).
INSERT INTO staging.rtl_nomenclatura_titoli_undo (run_id, azione, tabella, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), 'UPDATE', 'sys_succession_pools', sp.succession_pool_id, to_jsonb(sp)
  FROM sys.sys_succession_pools sp JOIN cambi c ON c.position_id = sp.succession_pool_position_id
 WHERE sp.succession_pool_name = 'Successione — ' || c.vecchio;

UPDATE sys.sys_succession_pools sp
   SET succession_pool_name = 'Successione — ' || c.nuovo, updated_at = now()
  FROM cambi c
 WHERE c.position_id = sp.succession_pool_position_id
   AND sp.succession_pool_name = 'Successione — ' || c.vecchio;

-- F. L'organizzazione ghost si riforma sull'albero nuovo.
CREATE TEMP TABLE riforma ON COMMIT DROP AS
SELECT * FROM sys.sys_ghost_riforma((SELECT tenant FROM ctx));

-- Post-condizioni.
DO $$
DECLARE s record; n bigint; cresciute text;
BEGIN
  FOR s IN SELECT * FROM sentinelle_prima LOOP
    EXECUTE format('SELECT count(*) FROM sys.%I', s.vista) INTO n;
    IF n > s.n THEN cresciute := coalesce(cresciute || ', ', '') || s.vista || ' ' || s.n || '→' || n; END IF;
  END LOOP;
  IF cresciute IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: sentinelle cresciute: %', cresciute; END IF;
END $$;

DO $$
DECLARE peggiori int; p record; q record; n int; rotte text;
BEGIN
  SELECT count(*) INTO peggiori FROM sys.fn_organization_integrity_violations() d
    JOIN regole_prima r ON r.regola = d.regola WHERE d.violazioni > r.violazioni;
  IF peggiori > 0 THEN RAISE EXCEPTION 'post-condizione: % regole dell''organigramma peggiorano', peggiori; END IF;

  FOR q IN SELECT regola FROM storia_prima WHERE passa LOOP
    BEGIN
      EXECUTE 'SELECT staging.' || q.regola || '()';
    EXCEPTION WHEN OTHERS THEN
      rotte := coalesce(rotte || ', ', '') || q.regola || ' (' || SQLERRM || ')';
    END;
  END LOOP;
  IF rotte IS NOT NULL THEN RAISE EXCEPTION 'post-condizione: regole della storia rotte: %', rotte; END IF;

  SELECT * INTO p FROM impronta_prima;
  IF p.assegnazioni IS DISTINCT FROM (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t)
     OR p.persone IS DISTINCT FROM (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_id)) FROM sys.sys_users t)
     OR p.altre_unita IS DISTINCT FROM (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
                                          WHERE t.organization_unit_id NOT IN (SELECT id FROM toccate)) THEN
    RAISE EXCEPTION 'post-condizione: assegnazioni, persone o altre unità cambiate';
  END IF;
  IF (SELECT h FROM impronta_posizioni_prima) IS DISTINCT FROM
     (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.position_id)) FROM sys.sys_positions t
       WHERE t.position_id NOT IN (SELECT position_id FROM cambi)) THEN
    RAISE EXCEPTION 'post-condizione: posizioni fuori dall''elenco cambiate';
  END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_units
   WHERE organization_unit_tenant_id = (SELECT tenant FROM ctx) AND organization_unit_is_active AND organization_unit_type = 'DIVISION';
  IF n <> 6 THEN RAISE EXCEPTION 'post-condizione: attese 6 Divisioni attive, trovate %', n; END IF;
  SELECT count(*) INTO n FROM cambi c JOIN sys.sys_positions x ON x.position_id = c.position_id
   WHERE x.position_title IS DISTINCT FROM sys.fn_titolo_responsabile(
           (SELECT organization_unit_id FROM sys.sys_organization_units WHERE organization_unit_code = c.unita
               AND organization_unit_tenant_id = (SELECT tenant FROM ctx)), 'it');
  IF n > 0 THEN RAISE EXCEPTION 'post-condizione: % titoli non hanno la forma canonica', n; END IF;
END $$;

-- Esito.
SELECT 'run_id' AS voce, (SELECT run_id FROM ctx)::text AS valore
UNION ALL SELECT 'titoli cambiati', (SELECT count(*) FROM cambi)::text
UNION ALL SELECT 'bacini rinominati', (SELECT count(*) FROM staging.rtl_nomenclatura_titoli_undo
                                        WHERE run_id = (SELECT run_id FROM ctx) AND tabella = 'sys_succession_pools')::text
UNION ALL SELECT 'ghost aperte / chiuse', (SELECT aperte || ' / ' || chiuse FROM riforma)
UNION ALL SELECT 'righe nel giornale', (SELECT count(*) FROM staging.rtl_nomenclatura_titoli_undo WHERE run_id = (SELECT run_id FROM ctx))::text;

SELECT unita, vecchio, nuovo, nuovo_en FROM cambi ORDER BY unita;

SELECT d.regola, r.violazioni AS prima, d.violazioni AS dopo
  FROM sys.fn_organization_integrity_violations() d JOIN regole_prima r USING (regola) ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK). Per applicare: -v applica=1'
\endif
