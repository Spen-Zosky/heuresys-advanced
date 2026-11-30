-- ============================================================================
-- RTL Bank: ripristino delle date dello storico delle unità riscritte dal selftest C6a(ii-bis).
--
--   psql -v ON_ERROR_STOP=1 [-v applica=1] -f db/scripts/rtl-organizzazione/ripristino-date-storico-unita.sql
--
-- Senza -v applica=1 è una prova a secco (ROLLBACK). Inversa: ripristino-date-storico-unita-inversa.sql.
--
-- IL FATTO. Il selftest C6a(ii-bis) di verify-storia36.sql portava tutte le date dello storico
-- delle unità di RTL al 2026-08-04 e non le annullava (corretto con ST_ALLOWED). Misurato in sola
-- lettura sulla produzione il 2026-11-29 23:57Z (storico-unita-rtl-32.csv): 9 righe su 32 non hanno
-- la data dovuta, ricavata dalle fonti:
--   A. 6 eventi del riordino 2025 (db/seeds/storia36/06_reorg.sql): DIR-AML, DIR-DEV, DIR-INFRA MOVED,
--      DIR-COMPL RENAMED, DIV-IT CREATED, DIV-RISK MERGED -> 2025-03-01 09:00 Roma (08:00 UTC).
--      Si aggiornano PER ID: la riga di DIR-COMPL (f56cbfbd...) e' nata come DIV-LEGAL::RENAMED e il
--      seed di oggi ne calcolerebbe un'altra (dc8023a8...): rilanciare il seed la duplicherebbe.
--   B. 3 spostamenti FIL-BG-CEN, FIL-BS-CEN, FIL-MI-CEN dell'11/11 (rtl-allinea/I_coerenza_storia.sql,
--      #228) -> 2026-08-04 23:59:59+02 (ora sono alle 00:00 del 2026-08-04 Roma, cioe' 22:00 UTC del 3 agosto).
-- NON TOCCA le 20 righe di agosto (migrazione 000280) ne' le 3 del 2026-11-28, che sono corrette.
-- GUARDIE: tutte e 9 le righe esistono e hanno la data attuale attesa (altrimenti niente e' scritto);
-- nessuna corsa aperta. POST-CONDIZIONI: le 9 righe hanno la data dovuta; totale e impronta delle
-- altre righe del tenant invariati.
-- ROLLBACK: giornale staging.rtl_ripristino_date_storico_undo + inversa.
-- ============================================================================
\set ON_ERROR_STOP on
\if :{?applica}
\else
  \set applica 0
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.rtl_ripristino_date_storico_undo (
  undo_id      bigserial PRIMARY KEY,
  run_id       uuid        NOT NULL,
  chiave       uuid        NOT NULL,
  data_prima   timestamptz NOT NULL,
  data_dopo    timestamptz NOT NULL,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);

SELECT EXISTS (SELECT 1 FROM staging.rtl_ripristino_date_storico_undo WHERE annullato_il IS NULL) AS gia_applicato \gset
\if :gia_applicato
  \echo 'GIÀ APPLICATO: il giornale ha una corsa aperta. Niente da fare.'
  ROLLBACK;
  \quit
\endif

LOCK TABLE sys.sys_organization_unit_history IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ctx ON COMMIT DROP AS
SELECT '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'::uuid AS tenant, gen_random_uuid() AS run_id;

CREATE TEMP TABLE bersagli ON COMMIT DROP AS
SELECT v.id::uuid AS id, v.prima::timestamptz AS prima, v.dopo::timestamptz AS dopo, v.fam_a
  FROM (VALUES
    ('b0ef7300-b84c-560e-855b-a8dceb25a5fa', '2026-08-03 22:00:00+00', '2025-03-01 08:00:00+00', true),
    ('f56cbfbd-23e0-5fdf-b636-c81baf1685d0', '2026-08-03 22:00:00+00', '2025-03-01 08:00:00+00', true),
    ('c2a0d08d-7955-5755-b124-21d054ec5a27', '2026-08-03 22:00:00+00', '2025-03-01 08:00:00+00', true),
    ('33c96f97-1377-588e-9206-242b25d16413', '2026-08-03 22:00:00+00', '2025-03-01 08:00:00+00', true),
    ('ec793305-ef2e-58d3-8310-2c0c99a46fc7', '2026-08-03 22:00:00+00', '2025-03-01 08:00:00+00', true),
    ('5430f6da-1192-5281-8484-85168dba0f01', '2026-08-03 22:00:00+00', '2025-03-01 08:00:00+00', true),
    ('fff61e41-dbd8-4fa8-9c73-f88db0572a25', '2026-08-03 22:00:00+00', '2026-08-04 21:59:59+00', false),
    ('0ed5cdbc-5aa2-4efa-b34d-ffb2f96caea9', '2026-08-03 22:00:00+00', '2026-08-04 21:59:59+00', false),
    ('3643f99b-87e3-477c-b28f-e0282dc7777e', '2026-08-03 22:00:00+00', '2026-08-04 21:59:59+00', false)
  ) AS v(id, prima, dopo, fam_a);

CREATE TEMP TABLE misura_prima ON COMMIT DROP AS
SELECT count(*) AS totale,
       md5(string_agg(h.organization_unit_history_id::text || h.organization_unit_history_effective_at::text, ',' ORDER BY h.organization_unit_history_id)
           FILTER (WHERE h.organization_unit_history_id NOT IN (SELECT id FROM bersagli))) AS impronta_altre
  FROM sys.sys_organization_unit_history h
 WHERE h.organization_unit_history_tenant_id = (SELECT tenant FROM ctx);

-- Guardia: tutte e 9 le righe esistono, del tenant, con la data attuale attesa.
DO $$
DECLARE n int;
BEGIN
  RAISE NOTICE 'run_id: %', (SELECT run_id FROM ctx);
  SELECT count(*) INTO n FROM bersagli b JOIN sys.sys_organization_unit_history h ON h.organization_unit_history_id = b.id
   WHERE h.organization_unit_history_tenant_id = (SELECT tenant FROM ctx)
     AND h.organization_unit_history_effective_at = b.prima;
  IF n <> 9 THEN
    RAISE EXCEPTION 'guardia: % righe su 9 hanno la data attuale attesa: niente e'' scritto', n;
  END IF;
END $$;

INSERT INTO staging.rtl_ripristino_date_storico_undo (run_id, chiave, data_prima, data_dopo)
SELECT (SELECT run_id FROM ctx), id, prima, dopo FROM bersagli;


UPDATE sys.sys_organization_unit_history h
   SET organization_unit_history_effective_at = b.dopo
  FROM bersagli b
 WHERE h.organization_unit_history_id = b.id;

-- Post-condizioni.
DO $$
DECLARE n bigint; imp text; tot bigint;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_organization_unit_history h JOIN bersagli b ON b.id = h.organization_unit_history_id
   WHERE h.organization_unit_history_effective_at <> b.dopo;
  IF n > 0 THEN RAISE EXCEPTION 'post-condizione: % righe non hanno la data attesa', n; END IF;
  SELECT count(*), md5(string_agg(h.organization_unit_history_id::text || h.organization_unit_history_effective_at::text, ',' ORDER BY h.organization_unit_history_id)
           FILTER (WHERE h.organization_unit_history_id NOT IN (SELECT id FROM bersagli)))
    INTO tot, imp
    FROM sys.sys_organization_unit_history h WHERE h.organization_unit_history_tenant_id = (SELECT tenant FROM ctx);
  IF tot <> (SELECT totale FROM misura_prima) OR imp IS DISTINCT FROM (SELECT impronta_altre FROM misura_prima) THEN
    RAISE EXCEPTION 'post-condizione: le righe non toccate sono cambiate';
  END IF;
  RAISE NOTICE 'ripristinate % righe (di cui % del riordino 2025)', (SELECT count(*) FROM bersagli), (SELECT count(*) FROM bersagli WHERE fam_a);
END $$;

SELECT (organization_unit_history_effective_at AT TIME ZONE 'Europe/Rome')::date AS giorno, count(*)
  FROM sys.sys_organization_unit_history WHERE organization_unit_history_tenant_id = (SELECT tenant FROM ctx)
 GROUP BY 1 ORDER BY 1;

\if :applica
  COMMIT;
  \echo 'APPLICATO.'
\else
  ROLLBACK;
  \echo 'PROVA A SECCO: niente scritto (ROLLBACK).'
\endif
