-- ============================================================================
-- RTL, spettanze ferie 2026 allineate alla regola del CCNL Credito (decisione del
-- coordinatore del progetto, 2026-11-29: RTL è un tenant di prova, si allinea tutto alla catena).
-- FUORI CATENA: si lancia con l'involucro db/scripts/rtl-saldi-2026-allinea-ccnl.sh, che
-- impone il backup verificato, fa la prova e poi, solo con --esegui, la corsa vera.
-- Si lancia dopo il rilascio di 000535.
--
--   psql -v ON_ERROR_STOP=1 [-v prova=1] -f db/scripts/rtl-saldi-2026-allinea-ccnl.sql
--
-- Con -v prova=1 fa tutto e chiude con ROLLBACK: nessuna scrittura resta.
--
-- COSA FA: porta `balance_total_days` dei saldi VACATION 2026 di RTL al valore di
--   `staging.saldo_ferie_diritto()` (la regola di 000535) dove oggi differisce
--   (misurato il 2026-11-29: 39 persone su 158, il 2026 era un import del vecchio
--   sistema). NON tocca goduto, in attesa, riporto, rettifica, maturato.
-- ⚠ DICHIARATO: (1) la regola è la convenzione del progetto (000535), non il CCNL alla lettera
--   (quadri nell'anno di assunzione, ex festività variabili); (2) `balance_accrued_days` resta al
--   valore vecchio: dopo lo script maturato e totale divergono per le righe allineate, mentre nei
--   saldi creati dalla 000535 sono uguali; (3) una rettifica già presente non si tocca (si conta
--   e si stampa); (4) la tabella del giornale nasce da questo script, non dalla catena.
-- GUARDIA: solo righe con origine IMPORT (un gesto nativo non si sovrascrive,
--   000446 D5=C); la riga non deve restare con goduto oltre spettanza+riporto+
--   rettifica (se sì, si salta e si dice quale).
-- GIORNALE: staging.saldi_2026_allinea_undo (run_id, saldo, totale prima/dopo).
-- INVERSA: db/scripts/rtl-saldi-2026-allinea-ccnl-inversa.sql -v run_id=<uuid>.
-- POST-CONDIZIONI: i saldi toccati sono esattamente quelli dichiarati; ogni altra
--   colonna di ogni saldo di RTL è identica (impronta); le righe totali invariate.
-- ============================================================================
\if :{?prova}
\else
  \set prova 0
\endif

BEGIN;

CREATE TABLE IF NOT EXISTS staging.saldi_2026_allinea_undo (
  undo_id      bigserial   PRIMARY KEY,
  run_id       uuid        NOT NULL,
  balance_id   uuid        NOT NULL,
  totale_prima numeric(5,2) NOT NULL,
  totale_dopo  numeric(5,2) NOT NULL,
  eseguito_il  timestamptz NOT NULL DEFAULT clock_timestamp(),
  annullato_il timestamptz
);

LOCK TABLE sys.sys_time_off_balances IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  c_rtl constant uuid := '86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
  v_run uuid := gen_random_uuid();
  v_n_pre bigint; v_n_post bigint;
  v_h_pre text; v_h_post text;
  v_cand int; v_saltate int; v_fatte int; v_rett int;
  v_t_pre text; v_t_post text;
BEGIN
  IF to_regprocedure('staging.saldo_ferie_diritto(character varying,character varying,date,integer)') IS NULL THEN
    RAISE EXCEPTION 'manca staging.saldo_ferie_diritto (000535 non applicata): non procedo';
  END IF;

  -- impronta di tutto cio' che NON deve cambiare: ogni colonna tranne totale, aggiornamento e metadati
  SELECT count(*), md5(string_agg(concat_ws('|', balance_id, balance_natural_key, balance_subject_user_id,
           balance_leave_type, balance_year, balance_used_days, balance_pending_days, balance_carryover_days,
           balance_carryover_expires_at, balance_accrued_days, balance_adjustment_days, balance_adjustment_reason,
           origine_dato), ';' ORDER BY balance_id))
    INTO v_n_pre, v_h_pre
    FROM sys.sys_time_off_balances WHERE balance_tenant_id = c_rtl;

  CREATE TEMP TABLE _al ON COMMIT DROP AS
  SELECT b.balance_id, b.balance_total_days AS prima,
         staging.saldo_ferie_diritto('VACATION', c.user_contract_ccnl_level, e.user_employment_hire_date, 2026) AS dopo,
         b.balance_used_days, b.balance_carryover_days, b.balance_adjustment_days, b.origine_dato
    FROM sys.sys_time_off_balances b
    JOIN sys.sys_users u ON u.user_id = b.balance_subject_user_id AND u.user_status = 'ACTIVE'
    JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
    LEFT JOIN LATERAL (
      SELECT c2.user_contract_ccnl_level FROM sys.sys_user_contracts c2
       WHERE c2.user_contract_user_id = u.user_id AND c2.user_contract_status = 'ACTIVE'
       ORDER BY c2.user_contract_start_date DESC, c2.user_contract_id LIMIT 1) c ON true
   WHERE b.balance_tenant_id = c_rtl AND b.balance_year = 2026 AND b.balance_leave_type = 'VACATION'
     AND e.user_employment_hire_date IS NOT NULL
     AND extract(year FROM e.user_employment_hire_date) <= 2026;

  SELECT count(*) INTO v_cand FROM _al WHERE dopo IS DISTINCT FROM prima;
  SELECT count(*) INTO v_rett FROM _al WHERE dopo IS DISTINCT FROM prima AND balance_adjustment_days <> 0;
  RAISE NOTICE 'saldi 2026: di cui con una rettifica gia'' presente (non toccata): %', v_rett;
  -- il totale di TUTTI i saldi che non si toccano, fuori dall'impronta delle altre colonne
  SELECT md5(string_agg(balance_id || '=' || balance_total_days, ';' ORDER BY balance_id)) INTO v_t_pre
    FROM sys.sys_time_off_balances
   WHERE balance_tenant_id = c_rtl
     AND balance_id NOT IN (SELECT balance_id FROM _al WHERE dopo IS DISTINCT FROM prima);
  SELECT count(*) INTO v_saltate FROM _al
   WHERE dopo IS DISTINCT FROM prima
     AND (origine_dato <> 'IMPORT' OR balance_used_days > dopo + balance_carryover_days + balance_adjustment_days);
  RAISE NOTICE 'saldi 2026: candidati % (da allineare), saltati dalla guardia %', v_cand, v_saltate;
  IF v_saltate > 0 THEN
    RAISE NOTICE 'saltati: %', (SELECT string_agg(balance_id::text, ', ') FROM _al
      WHERE dopo IS DISTINCT FROM prima
        AND (origine_dato <> 'IMPORT' OR balance_used_days > dopo + balance_carryover_days + balance_adjustment_days));
  END IF;

  -- il giornale PRIMA della scrittura
  INSERT INTO staging.saldi_2026_allinea_undo (run_id, balance_id, totale_prima, totale_dopo)
  SELECT v_run, balance_id, prima, dopo FROM _al
   WHERE dopo IS DISTINCT FROM prima AND origine_dato = 'IMPORT'
     AND balance_used_days <= dopo + balance_carryover_days + balance_adjustment_days;
  GET DIAGNOSTICS v_fatte = ROW_COUNT;
  IF v_fatte <> v_cand - v_saltate THEN RAISE EXCEPTION 'il giornale non copre le righe: annullo'; END IF;

  UPDATE sys.sys_time_off_balances b
     SET balance_total_days = u.totale_dopo, updated_at = now(),
         balance_metadata = b.balance_metadata || jsonb_build_object('allineato_ccnl_run', v_run::text, 'totale_prima', u.totale_prima)
    FROM staging.saldi_2026_allinea_undo u
   WHERE u.run_id = v_run AND u.balance_id = b.balance_id;

  -- POST-CONDIZIONI
  SELECT count(*), md5(string_agg(concat_ws('|', balance_id, balance_natural_key, balance_subject_user_id,
           balance_leave_type, balance_year, balance_used_days, balance_pending_days, balance_carryover_days,
           balance_carryover_expires_at, balance_accrued_days, balance_adjustment_days, balance_adjustment_reason,
           origine_dato), ';' ORDER BY balance_id))
    INTO v_n_post, v_h_post
    FROM sys.sys_time_off_balances WHERE balance_tenant_id = c_rtl;
  IF v_n_post <> v_n_pre THEN RAISE EXCEPTION 'righe prima %, dopo %: annullo', v_n_pre, v_n_post; END IF;
  IF v_h_post <> v_h_pre THEN RAISE EXCEPTION 'e'' cambiato qualcosa oltre al totale: annullo'; END IF;
  IF (SELECT count(*) FROM sys.sys_time_off_balances b JOIN staging.saldi_2026_allinea_undo u
        ON u.balance_id = b.balance_id AND u.run_id = v_run WHERE b.balance_total_days <> u.totale_dopo) > 0 THEN
    RAISE EXCEPTION 'un totale non e'' quello dichiarato: annullo';
  END IF;
  SELECT md5(string_agg(balance_id || '=' || balance_total_days, ';' ORDER BY balance_id)) INTO v_t_post
    FROM sys.sys_time_off_balances
   WHERE balance_tenant_id = c_rtl
     AND balance_id NOT IN (SELECT balance_id FROM _al WHERE dopo IS DISTINCT FROM prima);
  IF v_t_post IS DISTINCT FROM v_t_pre THEN RAISE EXCEPTION 'il totale di un saldo non toccato e'' cambiato: annullo'; END IF;
  RAISE NOTICE 'saldi 2026 allineati: % (run_id %)', v_fatte, v_run;
END $$;

\if :prova
  \echo 'prova=1: ROLLBACK, nessuna scrittura resta'
  ROLLBACK;
\else
  COMMIT;
\endif
