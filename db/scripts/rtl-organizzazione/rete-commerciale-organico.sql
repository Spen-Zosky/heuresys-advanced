-- ============================================================================
-- RTL Bank: i testi «Perché questo organico» e l'organico previsto delle unità toccate dal riordino della rete
-- commerciale dicono la rete di oggi (Direzione Rete Commerciale sotto la Divisione Retail Banking).
--
--   psql -v ON_ERROR_STOP=1 [-v applica=1] -f db/scripts/rtl-organizzazione/rete-commerciale-organico.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK). Fuori catena, con giornale e inversa
-- (rete-commerciale-organico-inversa.sql -v run_id=<uuid>).
--
-- PERCHÉ: dopo il riordino la nota di DIR-COORD, di DIV-RETAIL e di tre filiali diceva ancora «Divisione
-- Commerciale» e «le Direzioni di Filiale riportano alla Divisione»; la nota di DIR-RETE era la copia di quella di
-- DIR-COORD. L'organico previsto (4 contro 7 persone, 3 contro 1, 1 contro 5-8) non era quello delle persone vere.
-- COSA FA: riscrive la nota delle 6 unità e porta l'organico previsto al numero di persone con assegnazione attiva
-- nelle posizioni dell'unità (misurato dentro lo script). Le altre sette filiali non hanno nota né organico previsto:
-- restano così.
-- GUARDIE: la nota di prima è proprio quella vecchia (contiene «Divisione Commerciale» o, per DIR-RETE, la frase
-- copiata «Direzione Rete Commerciale: funzione di coordinamento»); nessuna corsa aperta. POST-CONDIZIONI: cambiano
-- solo nota, organico previsto e updated_at di queste 6 unità (impronta del resto identica).
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;
CREATE TABLE IF NOT EXISTS staging.rtl_rete_commerciale_organico_undo (
  undo_id bigserial PRIMARY KEY, run_id uuid NOT NULL, chiave uuid NOT NULL, riga_prima jsonb NOT NULL,
  eseguito_il timestamptz NOT NULL DEFAULT clock_timestamp(), annullato_il timestamptz
);
ALTER TABLE staging.rtl_rete_commerciale_organico_undo ADD COLUMN IF NOT EXISTS riga_dopo jsonb;
SELECT EXISTS (SELECT 1 FROM staging.rtl_rete_commerciale_organico_undo WHERE annullato_il IS NULL) AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: il giornale ha una corsa aperta. Niente da fare.'
  ROLLBACK;
  \quit
\endif
LOCK TABLE sys.sys_organization_units IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id;

CREATE TEMP TABLE nuova ON COMMIT DROP AS
SELECT * FROM (VALUES
 ('DIR-COORD', 'Direzione Rete Commerciale: coordina le dieci filiali, che riportano al suo responsabile, e risponde alla Divisione Retail Banking (catena: capo divisione, capo direzione, capo filiale). Organico della direzione: il responsabile, i due coordinatori territoriali (Milano e Provincia, Brescia-Bergamo) e lo staff di direzione; le persone delle filiali sono contate nelle filiali.'),
 ('DIR-RETE', 'Direzione Governo e Supporto Rete: direzione di servizio alla rete commerciale nella Divisione Retail Banking: customer care e qualità, qualità e supporto rete, assistenza clienti e reclami, gestione cassa e pagamenti. Non ha filiali sotto di sé: dipendono dalla Direzione Rete Commerciale.'),
 ('DIV-RETAIL', 'Divisione Retail Banking: livello di coordinamento (capo divisione) della Direzione Rete Commerciale e della Direzione Governo e Supporto Rete; le filiali dipendono dalla Direzione Rete Commerciale. Team di divisione ridotto: lo staff operativo è nelle direzioni sottostanti.'),
 ('FIL-MI-PRO', 'Filiale Milano Porta Romana: unità periferica della rete commerciale, risponde alla Direzione Rete Commerciale (Divisione Retail Banking). Organico: il direttore di filiale e le persone della filiale.'),
 ('FIL-MI-SEM', 'Filiale Milano Sempione: unità periferica della rete commerciale, risponde alla Direzione Rete Commerciale (Divisione Retail Banking). Organico: il direttore di filiale e le persone della filiale.'),
 ('FIL-VA-CEN', 'Filiale Varese: unità periferica della rete commerciale, risponde alla Direzione Rete Commerciale (Divisione Retail Banking). Organico: il direttore di filiale e le persone della filiale.')
) AS v(codice, nota);

CREATE TEMP TABLE sel ON COMMIT DROP AS
SELECT u.organization_unit_id AS id, n.codice, n.nota,
       (SELECT count(*) FROM sys.sys_positions p
          JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_position_id = p.position_id
           AND a.user_position_assignment_status = 'ACTIVE'
         WHERE p.position_organization_unit_id = u.organization_unit_id)::int AS persone
  FROM nuova n JOIN sys.sys_organization_units u
    ON u.organization_unit_code = n.codice AND u.organization_unit_tenant_id = (SELECT tenant FROM ctx);

CREATE TEMP TABLE impronta_prima ON COMMIT DROP AS
SELECT (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
         WHERE t.organization_unit_id NOT IN (SELECT id FROM sel)) AS altre_unita,
       (SELECT count(*) FROM sys.sys_organization_units) AS n_unita,
       (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM sel;
  IF n <> 6 THEN RAISE EXCEPTION 'guardia: attese 6 unità, trovate %', n; END IF;
  SELECT count(*) INTO n FROM sel s JOIN sys.sys_organization_units u ON u.organization_unit_id = s.id
   WHERE u.organization_unit_headcount_note ~ 'Divisione Commerciale'
      OR (s.codice = 'DIR-RETE' AND u.organization_unit_headcount_note LIKE 'Direzione Rete Commerciale: funzione di coordinamento%');
  IF n <> 6 THEN RAISE EXCEPTION 'guardia: attese 6 note con il testo vecchio, trovate %; niente scritto', n; END IF;
  -- le note affermano che le 10 filiali stanno sotto la Direzione Rete Commerciale: il riordino deve essere già applicato
  SELECT count(*) INTO n FROM sys.sys_organization_units f
   WHERE f.organization_unit_parent_id = (SELECT id FROM sel WHERE codice = 'DIR-COORD') AND f.organization_unit_is_active
     AND f.organization_unit_type = 'BRANCH';
  IF n <> 10 THEN RAISE EXCEPTION 'guardia: sotto DIR-COORD attese 10 filiali (riordino non applicato?), trovate %; niente scritto', n; END IF;
END $$;

INSERT INTO staging.rtl_rete_commerciale_organico_undo (run_id, chiave, riga_prima)
SELECT (SELECT run_id FROM ctx), u.organization_unit_id, to_jsonb(u)
  FROM sys.sys_organization_units u WHERE u.organization_unit_id IN (SELECT id FROM sel);

UPDATE sys.sys_organization_units u
   SET organization_unit_headcount_note = s.nota, organization_unit_planned_headcount = s.persone, updated_at = now()
  FROM sel s WHERE u.organization_unit_id = s.id;

-- il giornale tiene anche ciò che la corsa ha scritto: l'inversa ne pretende l'uguaglianza esatta
UPDATE staging.rtl_rete_commerciale_organico_undo g
   SET riga_dopo = jsonb_build_object('nota', u.organization_unit_headcount_note, 'organico', u.organization_unit_planned_headcount)
  FROM sys.sys_organization_units u
 WHERE g.run_id = (SELECT run_id FROM ctx) AND u.organization_unit_id = g.chiave;

DO $$
DECLARE p record; i record; n int;
BEGIN
  SELECT * INTO p FROM impronta_prima;
  SELECT (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.organization_unit_id)) FROM sys.sys_organization_units t
           WHERE t.organization_unit_id NOT IN (SELECT id FROM sel)) AS altre_unita,
         (SELECT count(*) FROM sys.sys_organization_units) AS n_unita,
         (SELECT md5(string_agg(to_jsonb(t)::text, '|' ORDER BY t.user_position_assignment_id)) FROM sys.sys_user_position_assignments t) AS assegnazioni
    INTO i;
  IF (p.altre_unita, p.n_unita, p.assegnazioni) IS DISTINCT FROM (i.altre_unita, i.n_unita, i.assegnazioni) THEN
    RAISE EXCEPTION 'post-condizione: è cambiato qualcosa fuori dalle 6 unità';
  END IF;
  SELECT count(*) INTO n FROM sel s JOIN sys.sys_organization_units u ON u.organization_unit_id = s.id
   WHERE u.organization_unit_planned_headcount = s.persone AND u.organization_unit_headcount_note = s.nota
     AND u.organization_unit_headcount_note !~ 'Divisione Commerciale';
  IF n <> 6 THEN RAISE EXCEPTION 'post-condizione: attese 6 unità con nota e organico nuovi, trovate %', n; END IF;
END $$;

SELECT 'run_id' AS voce, run_id::text AS valore FROM ctx
UNION ALL SELECT s.codice, s.persone::text FROM sel s ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK).'
\endif
