-- 000390 — B8: la sentinella dei contratti non esclude più righe per il formato del periodo.
--
-- PERCHE' ESISTE. `sys.v_payslip_contract_mismatch` (mig. 000296) filtrava la propria fonte
-- con `WHERE user_pay_slip_period ~ '^[0-9]{4}-[0-9]{2}$'`, per non inciampare sulle tre
-- buste di chiara.spenuso (mig. 000362) scritte come "November 2025" invece di "2025-11".
-- B8 (bundle 2026-09-09) ha normalizzato quelle tre righe DIRETTAMENTE (non qui: e' un dato,
-- non struttura) e ha installato una sentinella dedicata al formato,
-- sys.v_busta_paga_periodo_malformato (mig. 000387, B3). Con quel controllo separato, il
-- filtro qui non esclude più nulla — misurato: 5.644 righe su 5.644 hanno oggi la forma
-- YYYY-MM — e tenerlo significherebbe due sentinelle con la stessa responsabilità: una
-- guarda il FORMATO, l'altra deve guardare l'IMPORTO, non filtrare silenziosamente chi non
-- le piace.
--
-- Nessun cambiamento di comportamento atteso: 0 righe prima, 0 righe dopo (verificato).

\set ON_ERROR_STOP on

BEGIN;

-- (2027-01-02) Una busta non vale sempre una mensilita'. Il 1/1/2027, con la prima
-- busta di dicembre scritta dall'avanzamento notturno, questa vista segnalava 158
-- persone in regola e fermava la catena a ogni deploy (000362, b3). Prima del
-- confronto la busta si riporta alla mensilita' ordinaria, con le stesse regole di
-- chi la scrive (db/seeds/storia36/13_avanzamento.sql, sezione 3): a dicembre c'e'
-- la tredicesima (due mensilita'), a giugno il premio variabile dell'anno prima,
-- nel mese di assunzione si paga la quota dei giorni lavorati.
CREATE OR REPLACE VIEW sys.v_payslip_contract_mismatch AS
WITH ultima AS (
  SELECT DISTINCT ON (user_pay_slip_user_id)
         user_pay_slip_user_id     AS uid,
         user_pay_slip_gross_pay   AS lordo_mensile,
         user_pay_slip_period      AS periodo,
         user_pay_slip_period_start AS inizio_periodo,
         user_pay_slip_period_end  AS fine_periodo
    FROM sys.sys_user_pay_slips
   WHERE user_pay_slip_gross_pay IS NOT NULL
   ORDER BY user_pay_slip_user_id, user_pay_slip_period_end DESC
), ordinaria AS (
  SELECT x.*, q.quota,
         (x.lordo_mensile - q.premio) / q.mensilita / q.quota AS mensilita_ordinaria
    FROM ultima x
    CROSS JOIN LATERAL (
      SELECT CASE WHEN extract(month FROM x.inizio_periodo) = 12 THEN 2 ELSE 1 END AS mensilita,
             CASE WHEN extract(month FROM x.inizio_periodo) = 6 THEN
               coalesce((SELECT sum(v.variable_pay_calculation_amount_eur)
                           FROM sys.sys_variable_pay_calculations v
                          WHERE v.variable_pay_calculation_user_id = x.uid
                            AND extract(year FROM v.variable_pay_calculation_period_start)
                                = extract(year FROM x.inizio_periodo) - 1
                            -- un premio registrato dopo la chiusura della busta non poteva esserci dentro
                            AND v.created_at::date <= x.fine_periodo), 0)
             ELSE 0 END AS premio,
             coalesce((SELECT (x.fine_periodo + 1 - e.user_employment_hire_date)::numeric
                              / (x.fine_periodo + 1 - x.inizio_periodo)
                         FROM sys.sys_user_employment e
                        WHERE e.user_employment_user_id = x.uid
                          AND e.user_employment_hire_date > x.inizio_periodo
                          AND e.user_employment_hire_date <= x.fine_periodo), 1) AS quota
    ) q
)
SELECT u.user_email,
       x.periodo                              AS ultima_busta,
       x.lordo_mensile,
       round(x.mensilita_ordinaria * 13, 2)   AS annuo_dalle_buste,
       c.user_contract_gross_annual_salary    AS annuo_dal_contratto,
       round(x.mensilita_ordinaria * 13 - c.user_contract_gross_annual_salary, 2) AS scarto,
       c.updated_at::date                     AS contratto_aggiornato_il,
       x.fine_periodo                         AS busta_chiusa_il
  FROM ordinaria x
  JOIN sys.sys_user_contracts c ON c.user_contract_user_id = x.uid
  JOIN sys.sys_users u          ON u.user_id = x.uid
 WHERE c.user_contract_gross_annual_salary IS NOT NULL
   -- su un mese parziale l'arrotondamento al centesimo pesa di piu': la soglia segue la quota
   AND abs(x.mensilita_ordinaria * 13 - c.user_contract_gross_annual_salary) > 0.50 / x.quota
   AND c.updated_at::date <= x.fine_periodo;

COMMENT ON VIEW sys.v_payslip_contract_mismatch IS
  'SENTINELLA: persone la cui ultima busta, riportata alla mensilita'' ordinaria (x13), non vale la retribuzione contrattuale SENZA '
  'che il contratto sia piu'' recente della busta. Attesa: 0 righe. B8 (2026-09-09, mig. 000390) '
  'ha tolto il filtro sul FORMATO del periodo: lo guarda ora sys.v_busta_paga_periodo_malformato '
  '(mig. 000387). "ultima" si sceglie per data reale (period_end), non per ordinamento del '
  'testo del periodo — lo stesso difetto che B8 ha corretto nel grafico della dashboard HR.';

-- Autotest (2027-01-02): per ogni mese in cui la busta non vale una mensilita' (dicembre,
-- giugno, mese di assunzione) la busta giusta NON accende la sentinella e quella sbagliata
-- SI'. Tutto si costruisce nel 2098-2099 e si annulla sempre: niente dipende dai dati di oggi.
DO $$
DECLARE v_uid uuid; v_tenant uuid; v_email text; v_m numeric; v_id uuid; v_accesa boolean; k record;
BEGIN
  SELECT c.user_contract_user_id, u.user_tenant_id, u.user_email, c.user_contract_gross_annual_salary / 13
    INTO v_uid, v_tenant, v_email, v_m
    FROM sys.sys_user_contracts c
    JOIN sys.sys_users u ON u.user_id = c.user_contract_user_id
    JOIN sys.sys_user_employment e ON e.user_employment_user_id = u.user_id
   WHERE c.user_contract_gross_annual_salary > 0
     AND EXISTS (SELECT 1 FROM sys.sys_user_pay_slips p
                  WHERE p.user_pay_slip_user_id = c.user_contract_user_id)
   ORDER BY c.user_contract_user_id LIMIT 1;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION '000390 AUTOTEST impossibile: nessuna persona con busta, contratto e rapporto su cui provare';
  END IF;

  UPDATE sys.sys_user_employment SET user_employment_hire_date = DATE '2099-09-16'
   WHERE user_employment_user_id = v_uid;
  INSERT INTO sys.sys_variable_pay_calculations
         (variable_pay_calculation_tenant_id, variable_pay_calculation_user_id,
          variable_pay_calculation_period_start, variable_pay_calculation_period_end,
          variable_pay_calculation_amount_eur)
  VALUES (v_tenant, v_uid, DATE '2098-01-01', DATE '2098-12-31', 1000.00);
  INSERT INTO sys.sys_user_pay_slips
         (user_pay_slip_user_id, user_pay_slip_tenant_id, user_pay_slip_period,
          user_pay_slip_period_start, user_pay_slip_period_end,
          user_pay_slip_gross_pay, user_pay_slip_status)
  VALUES (v_uid, v_tenant, '2099-01', DATE '2099-01-01', DATE '2099-01-31', 1.00, 'draft')
  RETURNING user_pay_slip_id INTO v_id;

  FOR k IN
    SELECT * FROM (VALUES
      ('marzo, una mensilita''',               DATE '2099-03-01', v_m,             false),
      ('marzo, due mensilita''',               DATE '2099-03-01', v_m * 2,         true),
      ('giugno con il premio',                 DATE '2099-06-01', v_m + 1000,      false),
      ('giugno senza il premio',               DATE '2099-06-01', v_m,             true),
      ('mese di assunzione, meta'' mese',      DATE '2099-09-01', v_m * 15 / 30,   false),
      ('mese di assunzione, mese intero',      DATE '2099-09-01', v_m,             true),
      ('dicembre con la tredicesima',          DATE '2099-12-01', v_m * 2,         false),
      ('dicembre senza la tredicesima',        DATE '2099-12-01', v_m,             true),
      ('dicembre con dieci euro in meno',      DATE '2099-12-01', v_m * 2 - 10,    true)
    ) AS c(caso, mese, lordo, attesa)
  LOOP
    UPDATE sys.sys_user_pay_slips
       SET user_pay_slip_period       = to_char(k.mese, 'YYYY-MM'),
           user_pay_slip_period_start = k.mese,
           user_pay_slip_period_end   = (k.mese + interval '1 month - 1 day')::date,
           user_pay_slip_gross_pay    = round(k.lordo, 2)
     WHERE user_pay_slip_id = v_id;
    SELECT EXISTS (SELECT 1 FROM sys.v_payslip_contract_mismatch WHERE user_email = v_email) INTO v_accesa;
    IF v_accesa <> k.attesa THEN
      RAISE EXCEPTION '000390 AUTOTEST FALLITO su «%»: sentinella accesa=%, attesa=%', k.caso, v_accesa, k.attesa;
    END IF;
  END LOOP;
  RAISE NOTICE '[OK] 000390 AUTOTEST (nove buste costruite: quattro giuste in silenzio, cinque sbagliate rilevate)';
  RAISE EXCEPTION 'rollback-autotest-000390';
EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'rollback-autotest-000390' THEN RAISE; END IF;
END $$;

COMMIT;
