-- ============================================================================
-- RTL Bank: ogni filiale dell'organigramma ha il suo record sede in sys.sys_branches, e le due sedi che non sono
-- filiali (MI-HQ, MI-OPS) sono dichiarate tali.
--
--   psql -v ON_ERROR_STOP=1 [-v applica=1] -f db/scripts/rtl-organizzazione/filiali-sedi.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK). Fuori catena, con giornale e inversa
-- (filiali-sedi-inversa.sql -v run_id=<uuid>).
--
-- PERCHÉ: l'organigramma legge le 10 unità di tipo BRANCH, la pagina Filiali legge sys.sys_branches, che ne aveva solo 3
-- (BG-CEN, BS-CEN, MI-CEN) più MI-HQ (ancorata alla società) e MI-OPS (ancorata alla Divisione Operations): 5 righe contro 10.
-- COSA FA: crea il record sede delle 7 filiali che non lo hanno (codice = codice dell'unità senza «FIL-», indirizzo nella
-- città della filiale: dato di un tenant dimostrativo, generato) e aggiunge a MI-HQ e MI-OPS branch_metadata.tipo_sede
-- (SEDE_CENTRALE, CENTRO_OPERATIVO). Le righe restano (storia36 usa la città di MI-HQ); la pagina Filiali elenca le sedi
-- ancorate a un'unità di tipo BRANCH.
-- GUARDIE: le filiali senza record sono esattamente quelle 7; nessuna corsa aperta. POST-CONDIZIONI: ogni filiale attiva ha
-- un solo record, le altre righe di sys_branches sono identiche tranne la metadata delle due sedi, nessuna unità toccata.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;
CREATE TABLE IF NOT EXISTS staging.rtl_filiali_sedi_undo (
  undo_id bigserial PRIMARY KEY, run_id uuid NOT NULL, chiave uuid NOT NULL, azione text NOT NULL CHECK (azione IN ('INSERT','UPDATE')),
  riga_prima jsonb, riga_dopo jsonb, eseguito_il timestamptz NOT NULL DEFAULT clock_timestamp(), annullato_il timestamptz
);
SELECT EXISTS (SELECT 1 FROM staging.rtl_filiali_sedi_undo WHERE annullato_il IS NULL) AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: il giornale ha una corsa aperta. Niente da fare.'
  ROLLBACK;
  \quit
\endif
LOCK TABLE sys.sys_branches IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id;

CREATE TEMP TABLE nuove ON COMMIT DROP AS
SELECT * FROM (VALUES
 ('FIL-CO-CEN',  'Filiale Como',                  'Via Vittorio Emanuele II 38', 'Como',                '22100', 'CO'),
 ('FIL-BG-DAL',  'Filiale Dalmine',               'Via Guglielmo Marconi 14',    'Dalmine',             '24044', 'BG'),
 ('FIL-MI-PRO',  'Filiale Milano Porta Romana',   'Corso di Porta Romana 61',    'Milano',              '20122', 'MI'),
 ('FIL-MI-SEM',  'Filiale Milano Sempione',       'Corso Sempione 33',           'Milano',              '20154', 'MI'),
 ('FIL-MB-MON',  'Filiale Monza',                 'Via Italia 21',               'Monza',               '20900', 'MB'),
 ('FIL-MI-SSG',  'Filiale Sesto San Giovanni',    'Viale Antonio Gramsci 54',    'Sesto San Giovanni',  '20099', 'MI'),
 ('FIL-VA-CEN',  'Filiale Varese',                'Corso Matteotti 25',          'Varese',              '21100', 'VA')
) AS v(codice, nome, indirizzo, citta, cap, provincia);

CREATE TEMP TABLE sel ON COMMIT DROP AS
SELECT u.organization_unit_id AS id, n.*
  FROM nuove n JOIN sys.sys_organization_units u
    ON u.organization_unit_code = n.codice AND u.organization_unit_tenant_id = (SELECT tenant FROM ctx)
 WHERE u.organization_unit_type = 'BRANCH' AND u.organization_unit_is_active;

CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS
SELECT (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.branch_id)) FROM sys.sys_branches t
         WHERE t.branch_code NOT IN ('MI-HQ','MI-OPS')) AS altre_righe,
       (SELECT count(*) FROM sys.sys_branches WHERE branch_tenant_id = (SELECT tenant FROM ctx)) AS n_righe,
       (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t) AS unita;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM sel;
  IF n <> 7 THEN RAISE EXCEPTION 'guardia: attese 7 filiali attive, trovate %; niente scritto', n; END IF;
  SELECT count(*) INTO n FROM sel s WHERE EXISTS (SELECT 1 FROM sys.sys_branches b WHERE b.branch_organization_unit_id = s.id);
  IF n <> 0 THEN RAISE EXCEPTION 'guardia: % filiali hanno già un record sede; niente scritto', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_branches b JOIN sel s ON b.branch_code = regexp_replace(s.codice, '^FIL-', '')
   WHERE b.branch_tenant_id = (SELECT tenant FROM ctx);
  IF n <> 0 THEN RAISE EXCEPTION 'guardia: un codice sede esiste già; niente scritto'; END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_units u
   WHERE u.organization_unit_tenant_id = (SELECT tenant FROM ctx) AND u.organization_unit_type = 'BRANCH' AND u.organization_unit_is_active
     AND NOT EXISTS (SELECT 1 FROM sys.sys_branches b WHERE b.branch_organization_unit_id = u.organization_unit_id)
     AND u.organization_unit_id NOT IN (SELECT id FROM sel);
  IF n <> 0 THEN RAISE EXCEPTION 'guardia: % altre filiali senza record, oltre le 7 attese; niente scritto', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_branches WHERE branch_tenant_id = (SELECT tenant FROM ctx) AND branch_code IN ('MI-HQ','MI-OPS');
  IF n <> 2 THEN RAISE EXCEPTION 'guardia: attese le righe MI-HQ e MI-OPS, trovate %; niente scritto', n; END IF;
END $$;

-- 1) i 7 record sede nuovi
WITH ins AS (
  INSERT INTO sys.sys_branches
    (branch_organization_unit_id, branch_tenant_id, branch_code, branch_address_line1, branch_city,
     branch_postal_code, branch_country_code, branch_region_code, branch_metadata)
  SELECT s.id, (SELECT tenant FROM ctx), regexp_replace(s.codice, '^FIL-', ''), s.indirizzo, s.citta, s.cap, 'IT', s.provincia,
         jsonb_build_object('name', s.nome, 'tipo_sede', 'FILIALE', 'fonte', 'filiali-sedi.sql (tenant dimostrativo, indirizzo generato)')
    FROM sel s
  RETURNING branch_id
)
INSERT INTO staging.rtl_filiali_sedi_undo (run_id, chiave, azione, riga_prima)
SELECT (SELECT run_id FROM ctx), branch_id, 'INSERT', NULL FROM ins;

-- 2) MI-HQ e MI-OPS sono sedi che non sono filiali
INSERT INTO staging.rtl_filiali_sedi_undo (run_id, chiave, azione, riga_prima)
SELECT (SELECT run_id FROM ctx), branch_id, 'UPDATE', to_jsonb(b) FROM sys.sys_branches b
 WHERE branch_tenant_id = (SELECT tenant FROM ctx) AND branch_code IN ('MI-HQ','MI-OPS');

UPDATE sys.sys_branches b
   SET branch_metadata = b.branch_metadata || jsonb_build_object('tipo_sede', CASE b.branch_code WHEN 'MI-HQ' THEN 'SEDE_CENTRALE' ELSE 'CENTRO_OPERATIVO' END),
       updated_at = now()
 WHERE b.branch_tenant_id = (SELECT tenant FROM ctx) AND b.branch_code IN ('MI-HQ','MI-OPS');

UPDATE staging.rtl_filiali_sedi_undo g SET riga_dopo = to_jsonb(b)
  FROM sys.sys_branches b WHERE g.run_id = (SELECT run_id FROM ctx) AND g.chiave = b.branch_id;

DO $$
DECLARE p record; i record; n int;
BEGIN
  SELECT * INTO p FROM impronta_prima;
  SELECT (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.branch_id)) FROM sys.sys_branches t
           WHERE t.branch_code NOT IN ('MI-HQ','MI-OPS')
             AND t.branch_id NOT IN (SELECT chiave FROM staging.rtl_filiali_sedi_undo WHERE run_id = (SELECT run_id FROM ctx))) AS altre_righe,
         (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t) AS unita
    INTO i;
  -- le righe esistenti diverse da MI-HQ/MI-OPS sono identiche (impronta prima calcolata sulle sole esistenti)
  IF p.altre_righe IS DISTINCT FROM i.altre_righe THEN RAISE EXCEPTION 'post-condizione: è cambiata una riga di sys_branches fuori dalle attese'; END IF;
  IF p.unita IS DISTINCT FROM i.unita THEN RAISE EXCEPTION 'post-condizione: è cambiata una unità organizzativa'; END IF;
  SELECT count(*) INTO n FROM sys.sys_branches WHERE branch_tenant_id = (SELECT tenant FROM ctx);
  IF n <> p.n_righe + 7 THEN RAISE EXCEPTION 'post-condizione: attese % righe, trovate %', p.n_righe + 7, n; END IF;
  SELECT count(*) INTO n FROM sys.sys_organization_units u
   WHERE u.organization_unit_tenant_id = (SELECT tenant FROM ctx) AND u.organization_unit_type = 'BRANCH' AND u.organization_unit_is_active
     AND (SELECT count(*) FROM sys.sys_branches b WHERE b.branch_organization_unit_id = u.organization_unit_id) <> 1;
  IF n <> 0 THEN RAISE EXCEPTION 'post-condizione: % filiali attive senza un solo record sede', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_branches WHERE branch_tenant_id = (SELECT tenant FROM ctx) AND branch_metadata ? 'tipo_sede';
  IF n <> 9 THEN RAISE EXCEPTION 'post-condizione: attese 9 righe con tipo_sede, trovate %', n; END IF;
END $$;

SELECT 'run_id' AS voce, run_id::text AS valore FROM ctx
UNION ALL SELECT 'righe sede RTL', count(*)::text FROM sys.sys_branches WHERE branch_tenant_id = (SELECT tenant FROM ctx) ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK).'
\endif
