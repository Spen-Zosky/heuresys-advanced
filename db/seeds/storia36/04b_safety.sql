-- ============================================================================
-- storia36 C4 — SICUREZZA SUL LAVORO (D.Lgs 81/08 e decreti attuativi).
--
-- Piano:   docs/superpowers/plans/2026-07-27-rtl-storia-36-mesi.md (Task C4)
-- Dominio: docs/kb/storia36/DOMINIO_FORMAZIONE_OBBLIGATORIA.md §5
--
-- Il dataset RTL portava un solo schema di sicurezza («Sicurezza Base D.Lgs
-- 81/08», 42 persone su 158) e la cornice si fermava lì: 116 lavoratori attivi
-- senza alcun record su un obbligo che l'art. 37 pone per OGNI lavoratore, e
-- nessuna traccia delle figure che la norma distingue — preposti, dirigenti,
-- datore di lavoro, squadre di emergenza.
--
-- Le platee NON sono elenchi scritti a mano: si derivano dai fatti gia' presenti.
--   · lavoratori   → tutti gli attivi (l'obbligo non ha eccezioni)
--   · preposti     → chi ha almeno un riporto diretto nell'organigramma (32)
--   · dirigenti    → l'inquadramento contrattuale «Dirigente» (9)
--   · datore di lavoro → chi occupa la posizione al vertice, senza riporto (1)
--   · squadre di emergenza → due addetti per SEDE, e la sede di ciascuno si
--     ricava risalendo l'albero delle unita' fino alla filiale piu' vicina
--     (vista `staging.storia36_sede_personale`: MI-HQ 137, MI-OPS 11, MI-CEN 10)
--
-- Le cadenze le fissa la LEGGE, non la mediana del dato
-- (`staging.storia36_cert_validity_di_legge`): lavoratori 5 anni, preposti 2,
-- dirigenti 5, datore di lavoro 5, antincendio 5, primo soccorso 3.
--
-- La catena parte un ciclo PRIMA dell'apertura della finestra, cosi' i 36 mesi
-- della storia sono coperti per intero e resta un anello precedente a fare da
-- ancora. Il rinnovo si ottiene PRIMA della scadenza (mai dopo: un'abilitazione
-- non ammette scoperture — C4b(iv)).
--
-- PERIMETRO DICHIARATO: qui si scrive l'ABILITAZIONE, non le ore. La formazione
-- sicurezza in banca e' tenuta dal servizio di prevenzione e protezione, non dal
-- catalogo formativo: non genera evidenze nel registro dei corsi e quindi non
-- concorre al monte-ore di C4a. E' una scelta dichiarata, non una dimenticanza.
--
-- Idempotente: id uuid_generate_v5 su (utente, schema, progressivo). Twice-run 0.
-- ============================================================================

\set ON_ERROR_STOP on
SET client_encoding = 'UTF8';

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.h(t text) RETURNS int LANGUAGE sql IMMUTABLE AS
$fn$ SELECT ('x'||substr(md5(t),1,8))::bit(32)::int & 2147483647 $fn$;

DO $$
DECLARE
  c_rtl   constant uuid := '86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
  c_ns    constant uuid := '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
  c_start constant date := DATE '2023-08-01';
  c_to    date;
  v_n     bigint := 0;
  v_tot   bigint := 0;
  v_costruita boolean;
BEGIN
  SELECT staging.storia36_c4_frontier() INTO STRICT c_to;
  -- la storia e' gia' stata costruita se questo seed ha gia' girato almeno una volta
  SELECT EXISTS (SELECT 1 FROM staging.storia36_runs WHERE seed_file = '04b_safety.sql')
    INTO v_costruita;
  IF c_to IS NULL THEN
    RAISE EXCEPTION 'storia36 C4/sicurezza: nessuna presenza nel tenant RTL — eseguire prima il C1';
  END IF;

  CREATE TEMP TABLE _scope ON COMMIT DROP AS
  SELECT u.user_id, u.user_email, min(e.user_employment_hire_date) AS hire
    FROM sys.sys_users u
    JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
   WHERE u.user_tenant_id = c_rtl AND u.user_status = 'ACTIVE'
     AND e.user_employment_hire_date IS NOT NULL
   GROUP BY 1, 2;

  -- --------------------------------------------------------------------------
  -- Le platee, ciascuna con il proprio ancoraggio nel dato
  -- --------------------------------------------------------------------------
  CREATE TEMP TABLE _obbligo ON COMMIT DROP AS
  SELECT s.user_id, s.hire, 'Sicurezza Base D.Lgs 81/08'::text AS nome
    FROM _scope s
  UNION ALL
  SELECT s.user_id, s.hire, 'Aggiornamento preposti (D.Lgs 81/08 art. 37)'
    FROM _scope s
   WHERE EXISTS (
     SELECT 1 FROM sys.sys_user_position_assignments a
      JOIN sys.sys_positions p ON p.position_reports_to_position_id = a.user_position_assignment_position_id
     WHERE a.user_position_assignment_user_id = s.user_id
       AND a.user_position_assignment_kind = 'PRIMARY'
       AND a.user_position_assignment_status = 'ACTIVE')
  UNION ALL
  SELECT s.user_id, s.hire, 'Formazione dirigenti per la sicurezza (D.Lgs 81/08)'
    FROM _scope s
    JOIN sys.sys_user_contracts ct ON ct.user_contract_user_id = s.user_id
   WHERE ct.user_contract_ccnl_level = 'Dirigente'
  UNION ALL
  SELECT s.user_id, s.hire, 'Formazione datore di lavoro (D.Lgs 81/08)'
    FROM _scope s
   WHERE EXISTS (
     SELECT 1 FROM sys.sys_user_position_assignments a
      JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
     WHERE a.user_position_assignment_user_id = s.user_id
       AND a.user_position_assignment_kind = 'PRIMARY'
       AND a.user_position_assignment_status = 'ACTIVE'
       AND p.position_reports_to_position_id IS NULL)
  UNION ALL
  SELECT x.user_id, s.hire, x.nome
    FROM (
      SELECT sp.user_id, f.nome,
             -- chi e' gia' addetto (attestato valido alla frontiera) resta addetto: la squadra
             -- non cambia ne' cresce a ogni variazione della sede; il caso sceglie solo i
             -- posti liberi (revisione di #760, platee che crescevano per hash)
             row_number() OVER (PARTITION BY sp.branch_code, f.nome
                                ORDER BY EXISTS (
                                           SELECT 1 FROM sys.sys_user_certifications c
                                            WHERE c.user_certification_user_id = sp.user_id
                                              AND c.user_certification_name = f.nome
                                              AND c.user_certification_expires_date >= c_to) DESC,
                                         pg_temp.h(sp.user_id::text || f.nome)) AS rango
        FROM staging.storia36_sede_personale sp
        CROSS JOIN (VALUES
          ('Addetto antincendio - rischio basso (DM 02/09/2021)'),
          ('Addetto primo soccorso - gruppo B (DM 388/2003)')) AS f(nome)
    ) x
    JOIN _scope s ON s.user_id = x.user_id
   WHERE x.rango <= 2;

  -- --------------------------------------------------------------------------
  -- Le catene: un anello per ciclo, dal ciclo che precede la finestra fino a
  -- superare la frontiera della storia.
  --
  -- DUE ORIGINI (2026-12-06, revisione di #760). Alla COSTRUZIONE la catena
  -- copre la finestra intera, come se la figura ci fosse sempre stata. Dopo, il
  -- seed gira ogni notte con l'avanzamento, e un obbligo che nasce dopo (una
  -- persona che diventa addetta della sua sede perche' le sedi sono state
  -- ri-ancorate, un nuovo preposto) non ha un passato: la sua catena parte dalla
  -- frontiera, con chiave propria (::NUOVO::) e l'ancora letta dal primo anello
  -- gia' scritto, cosi' la seconda corsa riscrive le stesse righe (0 nuove). Se
  -- le sedi tornano come prima, quelle abilitazioni restano vere: la formazione
  -- c'e' stata, dal giorno in cui e' nata.
  --
  -- NESSUN ANELLO DOPPIO (R1). Lo stesso periodo puo' averlo gia' coperto un'altra
  -- fonte: il rinnovo dell'avanzamento (13_avanzamento.sql, chiave ::CERT::), una
  -- migrazione (000291), una corsa precedente con un'altra ancora. Un anello non
  -- si scrive se la persona ha gia' un attestato dello stesso schema e dello
  -- stesso ente che scade entro mezzo ciclo dalla scadenza di questo.
  -- --------------------------------------------------------------------------
  INSERT INTO sys.sys_user_certifications (
    user_certification_id, user_certification_user_id, user_certification_tenant_id,
    user_certification_name, user_certification_issuer,
    user_certification_issued_date, user_certification_expires_date,
    user_certification_credential_id, user_certification_metadata)
  SELECT k.id, k.user_id, c_rtl, k.nome, 'INAIL', k.rilascio, k.scadenza, k.credenziale, k.meta
    FROM (
      SELECT uuid_generate_v5(c_ns, 'STORIA36::C4::SIC::'
                                    || CASE WHEN o.nuovo THEN 'NUOVO::' ELSE '' END
                                    || o.user_id || '::' || o.nome || '::' || g.n) AS id,
             o.user_id, o.nome, o.cad_days,
             -- rilasciata prima della scadenza precedente, mai prima dell'assunzione;
             -- il primo anello di una catena nuova cade esattamente sull'ancora
             CASE WHEN o.nuovo AND g.n = 1 THEN o.inizio
                  ELSE GREATEST(o.hire, (o.inizio + ((g.n - 1) * o.cad_days))::date
                                         - (pg_temp.h(o.user_id::text || o.nome || g.n || 'I') % 20))
             END AS rilascio,
             (o.inizio + (g.n * o.cad_days))::date AS scadenza,
             'ATT-' || upper(substr(md5(o.user_id::text || o.nome || g.n
                                        || CASE WHEN o.nuovo THEN 'N' ELSE '' END), 1, 10)) AS credenziale,
             jsonb_build_object('storia36', 'C4', 'blocco', 'sicurezza', 'progressivo', g.n)
               || CASE WHEN o.nuovo THEN jsonb_build_object('designazione', 'avanzamento')
                       ELSE '{}'::jsonb END AS meta,
             g.n, o.inizio
        FROM (
          SELECT ob.user_id, ob.hire, ob.nome, cad.d AS cad_days, nv.nuovo,
                 CASE WHEN nv.nuovo
                      THEN COALESCE(
                             (SELECT min(c.user_certification_issued_date)
                                FROM sys.sys_user_certifications c
                               WHERE c.user_certification_user_id = ob.user_id
                                 AND c.user_certification_name = ob.nome
                                 AND c.user_certification_metadata->>'designazione' = 'avanzamento'),
                             GREATEST(ob.hire, c_to - (pg_temp.h(ob.user_id::text || ob.nome || 'N') % 20)))
                      ELSE GREATEST(ob.hire, c_start - cad.d)
                 END AS inizio
            FROM _obbligo ob
            CROSS JOIN LATERAL (
              SELECT round(staging.storia36_cert_validity_di_legge(ob.nome) * 365)::int AS d) cad
            CROSS JOIN LATERAL (
              -- un obbligo e' NUOVO se la storia e' gia' stata costruita e la persona non
              -- ha nessun attestato di quello schema fuori dalle catene nuove
              SELECT v_costruita AND NOT EXISTS (
                       SELECT 1 FROM sys.sys_user_certifications c
                        WHERE c.user_certification_user_id = ob.user_id
                          AND c.user_certification_name = ob.nome
                          AND c.user_certification_metadata->>'designazione' IS DISTINCT FROM 'avanzamento')
                     AS nuovo) nv
           WHERE cad.d IS NOT NULL
             -- chi possiede gia' quello schema dal legacy tiene la propria storia:
             -- la sua catena la estende il seed 04 (INAIL e' schema abilitante)
             AND NOT EXISTS (
               SELECT 1 FROM sys.sys_user_certifications c
                WHERE c.user_certification_user_id = ob.user_id
                  AND c.user_certification_name = ob.nome
                  AND c.user_certification_metadata->>'storia36' IS NULL)
        ) o
        CROSS JOIN generate_series(1, 12) AS g(n)
       WHERE (o.inizio + ((g.n - 1) * o.cad_days))::date < c_to
    ) k
   WHERE NOT EXISTS (
     SELECT 1 FROM sys.sys_user_certifications c
      WHERE c.user_certification_user_id = k.user_id
        AND c.user_certification_name = k.nome
        AND c.user_certification_issuer = 'INAIL'
        AND c.user_certification_id <> k.id
        AND c.user_certification_expires_date BETWEEN k.scadenza - (k.cad_days / 2)
                                                  AND k.scadenza + (k.cad_days / 2))
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_tot := v_tot + v_n;
  RAISE NOTICE 'storia36 C4/sicurezza: abilitazioni inserite %', v_n;

  INSERT INTO staging.storia36_runs (cluster_code, seed_file, rows_written, twice_run_delta)
  VALUES ('C4', '04b_safety.sql', v_tot, v_tot);

  PERFORM staging.storia36_check_c4b(c_to);
  PERFORM staging.storia36_check_c4h(c_to);

  RAISE NOTICE 'storia36 C4/sicurezza OK: % righe (delta atteso 0 alla seconda corsa)', v_tot;
END $$;

COMMIT;
