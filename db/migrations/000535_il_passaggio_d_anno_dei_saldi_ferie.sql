-- ─────────────────────────────────────────────────────────────────────────────
-- 000535 — Il passaggio d'anno dei saldi ferie diventa automatico.
--
-- ── IL FENOMENO, MISURATO (2026-11-29, produzione) ──────────────────────────
-- sys.sys_time_off_balances per RTL ha righe fino al 2026 e nessuna per il
-- 2027 (count = 0). Chi chiede ferie per gennaio trova `findBalanceAvailability`
-- (apps/api/src/modules/time-off/repository.ts) senza riga: nessun saldo,
-- nessuna richiesta. Prima del 29/12 vanno creati; ma farlo a mano una volta
-- lascia il difetto intatto per il 2028.
--
-- ── LA CLASSE ───────────────────────────────────────────────────────────────
-- Stessa forma dei contratti (000371) e dell'ascolto (000383): il tempo avanza
-- per tutti, e il seed 01_attendance_timeoff.sql semina i saldi per un elenco
-- di anni scritto nel codice (2023-2025 per l'inserimento, 2023-2026 per il
-- goduto). Dal 1/1/2027 le presenze nuove avrebbero lasciato il goduto del
-- 2027 senza saldo da aggiornare, e la batteria C1c sarebbe diventata rossa.
-- Qui la regola vive in un posto solo (AP-01) e gira ogni notte:
--   · `staging.saldo_ferie_diritto(...)` — il diritto annuo (CCNL Credito,
--     art. 58: aree professionali 23/25/28 per anzianità con le ex-festività,
--     QD 29, Dirigente 30, pro-rata nell'anno di assunzione; malattia 180 di
--     comporto; permessi personali 4). È la stessa regola che il seed 01
--     usava in linea: ora la chiama.
--   · `staging.saldi_ferie_rinnova(p_anno)` — l'INVARIANTE «ogni persona attiva
--     di RTL con data di assunzione ha un saldo per VACATION, SICK e PERSONAL
--     nell'anno corrente e, dal 1° dicembre, anche nel successivo». Scrive solo
--     le righe che mancano; a invariante vera scrive 0 righe.
--
-- ⚠ DICHIARATO: il 2026 importato dal legacy non segue questa regola per 39
--   persone su 158 (per esempio QD con 23/25/28 invece di 29). Non si tocca:
--   è un dato importato, e la discrepanza va decisa a parte. Il riporto dei
--   giorni non goduti (carryover) resta a 0 come in tutti i saldi esistenti.
--
-- ⚠ Il ritorno NON è duraturo da solo: la corsa delle 03:45 (e ogni deploy)
--   ricrea i saldi che mancano. Per un ritorno che resti, prima si ferma la
--   chiamata (il passo «garantisco i saldi ferie» di storia36.sh e la chiamata
--   in coda a questo file), poi si ripristina.
-- SENTINELLA: `sys.v_persona_attiva_senza_saldo_dell_anno` deve avere 0 righe;
--   se la chiamata smette di girare, la si vede prima che qualcuno non riesca
--   a chiedere ferie.
--
-- ROLLBACK: `staging.saldi_ferie_rinnova_undo`, una riga per saldo creato, tag
-- `SFR-YYYYMMDD`. Ripristino di una passata (toglie SOLO le righe create da
-- quella passata e ancora intatte — goduto, in attesa e rettifica a zero):
--   SELECT staging.saldi_ferie_ripristina('SFR-20261129');
-- ─────────────────────────────────────────────────────────────────────────────

-- ── (a) il diritto annuo, una regola in un posto solo ────────────────────────
CREATE OR REPLACE FUNCTION staging.saldo_ferie_diritto(
  p_tipo varchar, p_ccnl varchar, p_assunzione date, p_anno int)
RETURNS numeric
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_tipo
    WHEN 'VACATION' THEN round(
      (CASE WHEN p_ccnl LIKE 'QD%' THEN 29
            WHEN p_ccnl = 'Dirigente' THEN 30
            WHEN p_anno - extract(year FROM p_assunzione) >= 10 THEN 28
            WHEN p_anno - extract(year FROM p_assunzione) >= 5  THEN 25
            ELSE 23 END)
      * CASE WHEN extract(year FROM p_assunzione) = p_anno
             THEN (13 - extract(month FROM p_assunzione)) / 12.0
             ELSE 1 END)
    WHEN 'SICK' THEN 180
    WHEN 'PERSONAL' THEN 4
  END
$$;

COMMENT ON FUNCTION staging.saldo_ferie_diritto(varchar, varchar, date, int) IS
  'Diritto annuo di RTL (CCNL Credito art. 58): ferie 23/25/28 per anzianità, QD 29, Dirigente 30, pro-rata nell''anno di assunzione; malattia 180; permessi 4. Usata dal seed 01 e da saldi_ferie_rinnova.';

-- ── (b) il giornale, PRIMA di qualunque scrittura ────────────────────────────
CREATE TABLE IF NOT EXISTS staging.saldi_ferie_rinnova_undo (
  balance_id    uuid        NOT NULL PRIMARY KEY,
  migrazione    varchar(16) NOT NULL,
  registrato_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saldi_ferie_rinnova_undo_tag_idx
  ON staging.saldi_ferie_rinnova_undo (migrazione);

COMMENT ON TABLE staging.saldi_ferie_rinnova_undo IS
  'Giornale di rollback del passaggio d''anno dei saldi ferie (000535): un saldo creato per riga, tag SFR-YYYYMMDD.';

-- ── (c) la funzione ricorrente ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION staging.saldi_ferie_rinnova(p_anno int DEFAULT NULL)
RETURNS TABLE (saldi_creati int, tag varchar)
LANGUAGE plpgsql AS $$
DECLARE
  c_rtl  constant uuid := '86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
  c_ns   constant uuid := '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
  v_tag  varchar(16) := 'SFR-' || to_char((now() AT TIME ZONE 'Europe/Rome')::date, 'YYYYMMDD');
  v_anno int := extract(year FROM (now() AT TIME ZONE 'Europe/Rome')::date)::int;
  v_anni int[];
  v_n    int := 0;
  v_doppi bigint;
  v_fuori_prima bigint;
  v_fuori_dopo  bigint;
BEGIN
  -- Gli anni da garantire: quello in corso, e dal 1° dicembre anche il
  -- successivo (le richieste di gennaio si fanno a dicembre). Un anno esplicito
  -- vale solo entro «anno in corso + 1»: oltre sarebbe scrivere nel futuro lontano.
  IF p_anno IS NOT NULL THEN
    IF p_anno < v_anno OR p_anno > v_anno + 1 THEN
      RAISE EXCEPTION 'saldi ferie: anno % fuori dal consentito (% o %)', p_anno, v_anno, v_anno + 1;
    END IF;
    v_anni := ARRAY[p_anno];
  ELSIF extract(month FROM (now() AT TIME ZONE 'Europe/Rome')::date) = 12 THEN
    v_anni := ARRAY[v_anno, v_anno + 1];
  ELSE
    v_anni := ARRAY[v_anno];
  END IF;

  -- POST-CONDIZIONE, parte 1: ciò che NON deve cambiare (saldi di altri anni
  -- e saldi già esistenti) si conta adesso e si ricontrolla dopo.
  SELECT count(*) INTO v_fuori_prima
    FROM sys.sys_time_off_balances WHERE balance_tenant_id = c_rtl;

  DROP TABLE IF EXISTS _sfr_nuovi;
  CREATE TEMP TABLE _sfr_nuovi ON COMMIT DROP AS
  SELECT uuid_generate_v5(c_ns, 'STORIA36::C1::BAL::' || s.user_id || '::' || t.lt || '::' || y.y) AS balance_id,
         s.user_id, t.lt, y.y,
         staging.saldo_ferie_diritto(t.lt, s.ccnl, s.hire, y.y) AS tot
    FROM (
      SELECT u.user_id, e.user_employment_hire_date AS hire, c.user_contract_ccnl_level AS ccnl
        FROM sys.sys_users u
        JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
        -- l'inquadramento è quello del contratto IN VIGORE e più recente, come in
        -- hierarchy-levels/repository.ts: una join nuda con più contratti darebbe
        -- due diritti diversi per lo stesso saldo, e ON CONFLICT ne terrebbe uno a caso
        LEFT JOIN LATERAL (
          SELECT c2.user_contract_ccnl_level
            FROM sys.sys_user_contracts c2
           WHERE c2.user_contract_user_id = u.user_id
             AND c2.user_contract_status = 'ACTIVE'
           ORDER BY c2.user_contract_start_date DESC, c2.user_contract_id
           LIMIT 1
        ) c ON true
       WHERE u.user_tenant_id = c_rtl
         AND u.user_status = 'ACTIVE'
         AND e.user_employment_hire_date IS NOT NULL
    ) s
   CROSS JOIN unnest(v_anni) AS y(y)
   CROSS JOIN (VALUES ('VACATION'), ('SICK'), ('PERSONAL')) AS t(lt)
   WHERE extract(year FROM s.hire) <= y.y
     AND NOT EXISTS (
       SELECT 1 FROM sys.sys_time_off_balances b
        WHERE b.balance_tenant_id = c_rtl
          AND b.balance_subject_user_id = s.user_id
          AND b.balance_leave_type = t.lt
          AND b.balance_year = y.y);

  -- GUARDIA: un saldo, un candidato. Due righe con lo stesso id vorrebbero dire
  -- due diritti per lo stesso saldo, e non si scrive niente finché non è chiaro.
  SELECT count(*) - count(DISTINCT balance_id) INTO v_doppi FROM _sfr_nuovi;
  IF v_doppi > 0 THEN
    RAISE EXCEPTION 'saldi ferie: % candidati doppi per lo stesso saldo (più contratti in vigore?): non scrivo', v_doppi;
  END IF;

  -- il giornale PRIMA della scrittura, e si procede solo se copre. Se un saldo
  -- è stato tolto per altra via e ricreato in un altro giorno, il tag segue
  -- l'ultima creazione: il ripristino di quel tag lo deve vedere.
  INSERT INTO staging.saldi_ferie_rinnova_undo (balance_id, migrazione)
  SELECT balance_id, v_tag FROM _sfr_nuovi
  ON CONFLICT (balance_id) DO UPDATE SET migrazione = EXCLUDED.migrazione, registrato_at = now();

  -- origine_dato resta 'IMPORT' come in tutte le righe della tabella: la 000438
  -- rigira a ogni deploy e pretende un solo valore distinto (MATERIALIZZAZIONE la romperebbe)
  INSERT INTO sys.sys_time_off_balances (
    balance_id, balance_tenant_id, balance_natural_key,
    balance_subject_user_id, balance_leave_type, balance_year,
    balance_total_days, balance_used_days, balance_pending_days,
    balance_carryover_days, balance_accrued_days, balance_adjustment_days,
    origine_dato)
  SELECT n.balance_id, c_rtl,
         'STORIA36::C1::BAL::' || n.user_id || '::' || n.lt || '::' || n.y,
         n.user_id, n.lt, n.y, n.tot, 0, 0, 0, n.tot, 0, 'IMPORT'
    FROM _sfr_nuovi n
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  -- POST-CONDIZIONE, parte 2: i saldi esistenti sono tutti ancora lì e le righe
  -- in più sono esattamente quelle create.
  SELECT count(*) INTO v_fuori_dopo
    FROM sys.sys_time_off_balances WHERE balance_tenant_id = c_rtl;
  IF v_fuori_dopo <> v_fuori_prima + v_n THEN
    RAISE EXCEPTION 'saldi ferie: righe prima %, create %, dopo %: annullo', v_fuori_prima, v_n, v_fuori_dopo;
  END IF;
  IF EXISTS (SELECT 1 FROM staging.saldi_ferie_rinnova_undo u
              WHERE u.migrazione = v_tag
                AND NOT EXISTS (SELECT 1 FROM sys.sys_time_off_balances b WHERE b.balance_id = u.balance_id)) THEN
    RAISE EXCEPTION 'saldi ferie: il giornale cita saldi che non esistono: annullo';
  END IF;

  RAISE NOTICE 'saldi ferie: anni %, create % righe, tag %', v_anni, v_n, v_tag;
  RETURN QUERY SELECT v_n, v_tag;
END $$;

COMMENT ON FUNCTION staging.saldi_ferie_rinnova(int) IS
  'Invariante: ogni persona attiva di RTL con assunzione ha i saldi VACATION/SICK/PERSONAL per l''anno in corso e, da dicembre, per il successivo. Idempotente: a invariante vera scrive 0 righe. Chiamata da storia36.sh avanzamento.';

-- ── (d) il ripristino, dichiarato e provabile ────────────────────────────────
CREATE OR REPLACE FUNCTION staging.saldi_ferie_ripristina(p_tag varchar)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE v_n int := 0;
BEGIN
  -- toglie solo le righe create da quella passata e ancora intatte
  DELETE FROM sys.sys_time_off_balances b
   USING staging.saldi_ferie_rinnova_undo u
   WHERE u.balance_id = b.balance_id AND u.migrazione = p_tag
     AND b.balance_used_days = 0 AND b.balance_pending_days = 0
     AND b.balance_adjustment_days = 0 AND b.balance_carryover_days = 0;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  DELETE FROM staging.saldi_ferie_rinnova_undo u
   WHERE u.migrazione = p_tag
     AND NOT EXISTS (SELECT 1 FROM sys.sys_time_off_balances b WHERE b.balance_id = u.balance_id);
  RAISE NOTICE 'saldi ferie: tolti % saldi dal tag %', v_n, p_tag;
  RETURN v_n;
END $$;

-- ── (d2) la sentinella dell'invariante ───────────────────────────────────────
-- Una riga per ogni persona attiva di RTL con assunzione che, per l'anno in corso
-- (e dal 1° dicembre anche per il successivo), non ha uno dei tre saldi.
CREATE OR REPLACE VIEW sys.v_persona_attiva_senza_saldo_dell_anno AS
SELECT u.user_id, y.y AS anno, t.lt AS tipo
  FROM sys.sys_users u
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
 CROSS JOIN LATERAL unnest(
         CASE WHEN extract(month FROM (now() AT TIME ZONE 'Europe/Rome')::date) = 12
              THEN ARRAY[extract(year FROM (now() AT TIME ZONE 'Europe/Rome')::date)::int, extract(year FROM (now() AT TIME ZONE 'Europe/Rome')::date)::int + 1]
              ELSE ARRAY[extract(year FROM (now() AT TIME ZONE 'Europe/Rome')::date)::int] END) AS y(y)
 CROSS JOIN (VALUES ('VACATION'), ('SICK'), ('PERSONAL')) AS t(lt)
 WHERE u.user_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
   AND u.user_status = 'ACTIVE'
   AND e.user_employment_hire_date IS NOT NULL
   AND extract(year FROM e.user_employment_hire_date) <= y.y
   AND NOT EXISTS (
     SELECT 1 FROM sys.sys_time_off_balances b
      WHERE b.balance_tenant_id = u.user_tenant_id
        AND b.balance_subject_user_id = u.user_id
        AND b.balance_leave_type = t.lt
        AND b.balance_year = y.y);

COMMENT ON VIEW sys.v_persona_attiva_senza_saldo_dell_anno IS
  'Sentinella (000535): una persona attiva di RTL senza un saldo ferie/malattia/permessi dell''anno (da dicembre anche del successivo). Deve avere 0 righe; la chiude staging.saldi_ferie_rinnova().';

-- ── (e) la prima passata, adesso ─────────────────────────────────────────────
-- La catena si riapplica a ogni deploy (ADR-0035): la chiamata è idempotente.
-- Oggi (novembre) garantisce solo l'anno in corso: in produzione non manca
-- nessun saldo 2026 (misurato il 29/11), quindi scrive 0 righe; il 2027 si
-- crea dal 1° dicembre dall'avanzamento notturno, o prima con
-- `SELECT * FROM staging.saldi_ferie_rinnova(2027)`.
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM staging.saldi_ferie_rinnova();
  RAISE NOTICE '000535: create=% tag=%', r.saldi_creati, r.tag;
END $$;
