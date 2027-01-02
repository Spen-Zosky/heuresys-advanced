-- @migrate: once
-- ============================================================================================
-- 000565 — Le soglie degli obiettivi «più basso è meglio» stanno dalla parte giusta.
--
-- Difetto visto dal vivo il 2026-12-13 nei cockpit delle unità (thread «Completare i cockpit del
-- Backstage»): con obiettivo 5 giorni il cockpit diceva «minimo 3, eccellente 7», in 11 obiettivi
-- di RTL su 10 indicatori «più basso è meglio».
-- Causa: la corsa del datastore p20261010010521tjb dà un intervallo (il valore più basso e il più
-- alto); db/scripts/rtl-allinea/genera_R_corsa.py lo scriveva così com'era in minimo accettabile
-- (kpi_target_minimum_value) e traguardo d'eccellenza (kpi_target_stretch_value), che per chi deve
-- scendere vanno al contrario: il limite accettabile è il valore alto, l'eccellenza quello basso
-- (come già legge spiaObiettivo in apps/api/src/modules/cockpit/service.ts). La fonte è emendata
-- nello stesso ramo (genera_R_corsa.py e R_formazione_obiettivi.sql: ADR-0035, forma 1).
-- Qui si corregge l'esemplare già presente (forma 3, in aggiunta alla 1): solo gli obiettivi nati
-- da quella corsa (metadata allinea = R) di indicatori LOWER_IS_BETTER, mai girati prima, con le
-- soglie ancora dalla parte sbagliata (minimo sotto l'obiettivo o eccellenza sopra, nessuna delle
-- due già dalla parte giusta). Si girano le due soglie; il valore dell'obiettivo resta.
-- `@migrate: once`: la fonte è emendata e il file non porta guardie vive, così una soglia corretta a
-- mano, o una polarità cambiata più tardi da una persona con una proposta approvata (#808), non
-- viene rigirata a ogni deploy (su un database nuovo gira comunque).
-- Misura prima, dal vivo:
--   SELECT count(*), count(DISTINCT t.kpi_target_kpi_id) FROM sys.sys_kpi_targets t
--     JOIN sys.sys_kpi_definitions k ON k.kpi_definition_id = t.kpi_target_kpi_id
--    WHERE k.kpi_definition_polarity = 'LOWER_IS_BETTER' AND t.kpi_target_metadata->>'allinea' = 'R'
--      AND (t.kpi_target_minimum_value < t.kpi_target_target_value
--           OR t.kpi_target_stretch_value > t.kpi_target_target_value);
--   (collaudo del 13/12/2026: 11 obiettivi su 10 indicatori; il numero si rimisura, non si scrive)
-- Post-condizioni (EXCEPTION): righe girate = righe del giornale = righe con il segno
-- `soglie_girate`; nessun obiettivo LOWER/R girabile resta fuori dal giornale (una riga riportata
-- indietro con il rollback sta nel giornale e non si rigira); valore dell'obiettivo delle righe
-- girate e tutte le altre righe di sys_kpi_targets identiche a prima (impronta md5).
-- ROLLBACK (solo dove le soglie valgono ancora quelle scritte qui):
--   UPDATE sys.sys_kpi_targets t SET kpi_target_minimum_value = u.minimum_before,
--          kpi_target_stretch_value = u.stretch_before,
--          kpi_target_metadata = t.kpi_target_metadata - 'soglie_girate'
--     FROM staging.kpi_target_soglie_undo u
--    WHERE u.kpi_target_id = t.kpi_target_id
--      AND t.kpi_target_minimum_value IS NOT DISTINCT FROM u.minimum_after
--      AND t.kpi_target_stretch_value IS NOT DISTINCT FROM u.stretch_after;
-- Chi legge queste soglie fuori di qui: il datastore (apps/api/src/rtl_lettura.ts, la 3104) le
-- legge come intervallo minimo-massimo; avvisato prima dell'unione (governo cooperante).
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

CREATE TABLE IF NOT EXISTS staging.kpi_target_soglie_undo (
  kpi_target_id   uuid PRIMARY KEY,
  minimum_before  numeric(18,4),
  stretch_before  numeric(18,4),
  minimum_after   numeric(18,4),
  stretch_after   numeric(18,4),
  saved_at        timestamptz NOT NULL DEFAULT now()
);

-- l'impronta di ciò che non deve cambiare, presa prima
CREATE TEMP TABLE _prima_soglie ON COMMIT DROP AS
SELECT t.kpi_target_id, t.kpi_target_target_value AS obiettivo,
       md5(row(t.kpi_target_id, t.kpi_target_tenant_id, t.kpi_target_kpi_id, t.kpi_target_position_id,
               t.kpi_target_user_id, t.kpi_target_period_start, t.kpi_target_period_end,
               t.kpi_target_target_value, t.kpi_target_minimum_value, t.kpi_target_stretch_value,
               t.kpi_target_unit, t.kpi_target_metadata)::text) AS impronta
  FROM sys.sys_kpi_targets t;

-- le candidate, riverificate qui e non ereditate dalla misura
CREATE TEMP TABLE _girare_soglie ON COMMIT DROP AS
SELECT t.kpi_target_id
  FROM sys.sys_kpi_targets t
  JOIN sys.sys_kpi_definitions k ON k.kpi_definition_id = t.kpi_target_kpi_id
 WHERE k.kpi_definition_polarity = 'LOWER_IS_BETTER'
   AND t.kpi_target_metadata->>'allinea' = 'R'
   AND NOT (t.kpi_target_metadata ? 'soglie_girate')
   AND NOT EXISTS (SELECT 1 FROM staging.kpi_target_soglie_undo u WHERE u.kpi_target_id = t.kpi_target_id)
   AND coalesce(t.kpi_target_minimum_value, t.kpi_target_target_value) <= t.kpi_target_target_value
   AND coalesce(t.kpi_target_stretch_value, t.kpi_target_target_value) >= t.kpi_target_target_value
   AND (t.kpi_target_minimum_value < t.kpi_target_target_value
        OR t.kpi_target_stretch_value > t.kpi_target_target_value);

-- il giornale, prima della scrittura
INSERT INTO staging.kpi_target_soglie_undo (kpi_target_id, minimum_before, stretch_before, minimum_after, stretch_after)
SELECT t.kpi_target_id, t.kpi_target_minimum_value, t.kpi_target_stretch_value,
       t.kpi_target_stretch_value, t.kpi_target_minimum_value
  FROM sys.sys_kpi_targets t JOIN _girare_soglie g USING (kpi_target_id);

UPDATE sys.sys_kpi_targets t
   SET kpi_target_minimum_value = u.minimum_after,
       kpi_target_stretch_value = u.stretch_after,
       kpi_target_metadata = t.kpi_target_metadata || jsonb_build_object('soglie_girate', '000565')
  FROM staging.kpi_target_soglie_undo u
  JOIN _girare_soglie g USING (kpi_target_id)
 WHERE u.kpi_target_id = t.kpi_target_id;

DO $$
DECLARE n_girare int; n_giornale int; n_segno int;
BEGIN
  SELECT count(*) INTO n_girare FROM _girare_soglie;
  SELECT count(*) INTO n_giornale FROM staging.kpi_target_soglie_undo u JOIN _girare_soglie g USING (kpi_target_id);
  SELECT count(*) INTO n_segno FROM sys.sys_kpi_targets t JOIN _girare_soglie g USING (kpi_target_id)
   WHERE t.kpi_target_metadata->>'soglie_girate' = '000565';
  IF n_girare <> n_giornale OR n_girare <> n_segno THEN
    RAISE EXCEPTION '000565: girate %, nel giornale %, con il segno %: dovevano coincidere', n_girare, n_giornale, n_segno;
  END IF;
  IF EXISTS (SELECT 1 FROM sys.sys_kpi_targets t
               JOIN sys.sys_kpi_definitions k ON k.kpi_definition_id = t.kpi_target_kpi_id
              WHERE k.kpi_definition_polarity = 'LOWER_IS_BETTER'
                AND t.kpi_target_metadata->>'allinea' = 'R'
                AND NOT (t.kpi_target_metadata ? 'soglie_girate')
                AND NOT EXISTS (SELECT 1 FROM staging.kpi_target_soglie_undo u WHERE u.kpi_target_id = t.kpi_target_id)
                AND coalesce(t.kpi_target_minimum_value, t.kpi_target_target_value) <= t.kpi_target_target_value
                AND coalesce(t.kpi_target_stretch_value, t.kpi_target_target_value) >= t.kpi_target_target_value
                AND (t.kpi_target_minimum_value < t.kpi_target_target_value
                     OR t.kpi_target_stretch_value > t.kpi_target_target_value)) THEN
    RAISE EXCEPTION '000565: restano obiettivi «più basso è meglio» con le soglie dalla parte sbagliata';
  END IF;
  -- ciò che NON doveva cambiare: il valore dell'obiettivo delle girate, e ogni altra riga
  IF EXISTS (SELECT 1 FROM _prima_soglie p JOIN _girare_soglie g USING (kpi_target_id)
               JOIN sys.sys_kpi_targets t USING (kpi_target_id)
              WHERE t.kpi_target_target_value IS DISTINCT FROM p.obiettivo) THEN
    RAISE EXCEPTION '000565: il valore di un obiettivo girato è cambiato, e non doveva';
  END IF;
  IF (SELECT count(*) FROM sys.sys_kpi_targets) <> (SELECT count(*) FROM _prima_soglie)
  OR EXISTS (SELECT 1 FROM _prima_soglie p
               LEFT JOIN sys.sys_kpi_targets t USING (kpi_target_id)
              WHERE NOT EXISTS (SELECT 1 FROM _girare_soglie g WHERE g.kpi_target_id = p.kpi_target_id)
                AND p.impronta IS DISTINCT FROM
                    md5(row(t.kpi_target_id, t.kpi_target_tenant_id, t.kpi_target_kpi_id, t.kpi_target_position_id,
                            t.kpi_target_user_id, t.kpi_target_period_start, t.kpi_target_period_end,
                            t.kpi_target_target_value, t.kpi_target_minimum_value, t.kpi_target_stretch_value,
                            t.kpi_target_unit, t.kpi_target_metadata)::text)) THEN
    RAISE EXCEPTION '000565: un obiettivo fuori dal giornale è cambiato, e non doveva';
  END IF;
  RAISE NOTICE '000565: % obiettivi «più basso è meglio» con le soglie girate', n_girare;
END $$;

COMMIT;
