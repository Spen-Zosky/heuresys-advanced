-- Giro 2, onda 2a, blocco 0 (13/12/2026): nessuno scende di livello né di retribuzione.
-- IL DIFETTO. L'allineamento RTL dell'11/11/2026 (rtl-allinea/A1_livelli.sql) ha dato a ognuno il livello del posto del modello e ha fatto
-- seguire la retribuzione anche verso il basso: 48 persone sono scese di livello, 46 anche di paga (fino al 48%, Russo Beatrice da 69.858 a
-- 36.421 euro), e la busta di novembre 2026, emessa dall'avanzamento il 1/12, porta il taglio. In Italia la retribuzione non si riduce
-- (art. 2103 c.c.); un livello più basso con lo stesso incarico non è una storia possibile.
-- LA REGOLA. Chi A1 ha fatto scendere di livello torna al livello e alla retribuzione di prima (giornale di A1, staging.rtl_allinea_livelli_undo);
-- se A1 gli aveva dato una retribuzione più alta, tiene la più alta. Chi A1 ha fatto salire resta com'è. La busta di novembre 2026 di chi
-- cambia retribuzione si rifà uguale a quella di ottobre, che A1 non ha toccato e che vale proprio la retribuzione di prima diviso 13.
-- Giornale: staging.rtl_giro2_undo (onda '2a0'); ritorno in 2a_ritorno.sql. Idempotente: la seconda corsa non trova nessuno da riportare.
-- Guardie prima: il giornale di A1 c'è; la busta di ottobre di ogni persona da riportare vale la retribuzione di prima (scarto sotto 2 euro l'anno).
-- Guardie dopo: buste di tutti gli altri mesi intatte; la sentinella sys.v_payslip_contract_mismatch non cresce.
\set ON_ERROR_STOP on
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
BEGIN;

CREATE TABLE IF NOT EXISTS staging.rtl_giro2_undo (
  salvato_il timestamptz NOT NULL DEFAULT now(),
  onda       text NOT NULL,
  tabella    text NOT NULL,
  chiave     uuid NOT NULL,
  campo      text NOT NULL,
  prima      jsonb,
  dopo       jsonb,
  PRIMARY KEY (onda, tabella, chiave, campo)
);

DO $g$ BEGIN
  IF to_regclass('staging.rtl_allinea_livelli_undo') IS NULL THEN
    RAISE EXCEPTION '2a0: manca il giornale di A1 (staging.rtl_allinea_livelli_undo): niente da riportare indietro su questo database';
  END IF;
END $g$;

CREATE TEMP TABLE g2a0_scala(livello text PRIMARY KEY, rango int NOT NULL) ON COMMIT DROP;
INSERT INTO g2a0_scala VALUES ('3A1L',1),('3A2L',2),('3A3L',3),('3A4L',4),('QD1',5),('QD2',6),('QD3',7),('QD4',8),('Dirigente',9);

-- Chi A1 ha fatto scendere di livello, e dove torna.
CREATE TEMP TABLE g2a0_chi ON COMMIT DROP AS
SELECT c.user_contract_id, c.user_contract_user_id AS user_id,
       c.user_contract_ccnl_level AS livello_ora, c.user_contract_gross_annual_salary AS ral_ora,
       j.contratto_livello_prima AS livello_dopo, greatest(j.contratto_salario_prima, c.user_contract_gross_annual_salary) AS ral_dopo,
       e.user_employment_id, e.user_employment_pay_scale_level AS imp_livello_ora, e.user_employment_salary AS imp_ral_ora,
       coalesce(j.impiego_livello_prima, j.contratto_livello_prima) AS imp_livello_dopo,
       greatest(coalesce(j.impiego_salario_prima, j.contratto_salario_prima), coalesce(e.user_employment_salary, 0)) AS imp_ral_dopo
  FROM staging.rtl_allinea_livelli_undo j
  -- solo il contratto in vigore, come A1 (giro 3, G3-6, rilievo 11 della revisione di #820)
  JOIN sys.sys_user_contracts c ON c.user_contract_user_id = j.user_id AND c.user_contract_tenant_id = :'rtl' AND c.user_contract_status = 'ACTIVE'
  JOIN g2a0_scala sp ON sp.livello = j.contratto_livello_prima
  JOIN g2a0_scala so ON so.livello = c.user_contract_ccnl_level
  LEFT JOIN sys.sys_user_employment e ON e.user_employment_user_id = j.user_id
 WHERE so.rango < sp.rango;

-- Buste di novembre da rifare: solo dove la retribuzione cambia; il modello è la busta di ottobre.
CREATE TEMP TABLE g2a0_buste ON COMMIT DROP AS
SELECT n.user_pay_slip_id AS id, n.user_pay_slip_gross_pay AS lordo_ora, n.user_pay_slip_net_pay AS netto_ora, n.user_pay_slip_deductions AS trattenute_ora,
       o.user_pay_slip_gross_pay AS lordo_dopo, o.user_pay_slip_net_pay AS netto_dopo, o.user_pay_slip_deductions AS trattenute_dopo, h.ral_dopo
  FROM g2a0_chi h
  JOIN sys.sys_user_pay_slips n ON n.user_pay_slip_user_id = h.user_id AND n.user_pay_slip_period = '2026-11'
  JOIN sys.sys_user_pay_slips o ON o.user_pay_slip_user_id = h.user_id AND o.user_pay_slip_period = '2026-10'
 WHERE h.ral_dopo <> h.ral_ora;

DO $g$ DECLARE n int; m int; BEGIN
  -- Una riga per persona: con due contratti in vigore o due impieghi l'UPDATE ... FROM non sarebbe determinato (G3-6, rilievo 11).
  SELECT count(*) INTO m FROM (SELECT user_id FROM g2a0_chi GROUP BY user_id HAVING count(*) > 1) d;
  IF m > 0 THEN RAISE EXCEPTION '2a0: % persone con più di un contratto in vigore o più di un impiego: la regola non sa quale riportare', m; END IF;
  -- La busta rifatta è solo quella di novembre 2026: se chi cambia retribuzione ha già buste dei mesi dopo, quelle porterebbero
  -- ancora il taglio e la guardia «altri mesi intatti» le proteggerebbe (G3-6, rilievo 12). Si rifà la misura invece di scrivere.
  SELECT count(*) INTO m FROM g2a0_chi h JOIN sys.sys_user_pay_slips s ON s.user_pay_slip_user_id = h.user_id
   WHERE h.ral_dopo <> h.ral_ora AND s.user_pay_slip_period > '2026-11';
  IF m > 0 THEN RAISE EXCEPTION '2a0: % buste dopo novembre 2026 di persone da riportare: la regola rifà solo novembre, rifare la misura', m; END IF;
  SELECT count(*) INTO n FROM g2a0_chi;
  IF n > 48 THEN RAISE EXCEPTION '2a0: % persone da riportare, la misura del 13/12 ne contava 48: rifare la misura', n; END IF;
  SELECT count(*) INTO m FROM g2a0_buste WHERE abs(lordo_dopo * 13 - ral_dopo) >= 2;
  IF m > 0 THEN RAISE EXCEPTION '2a0: % buste di ottobre non valgono la retribuzione di prima: la regola non regge', m; END IF;
  SELECT count(*) INTO m FROM g2a0_chi h WHERE h.ral_dopo <> h.ral_ora AND NOT EXISTS (SELECT 1 FROM g2a0_buste b JOIN sys.sys_user_pay_slips s ON s.user_pay_slip_id = b.id WHERE s.user_pay_slip_user_id = h.user_id);
  IF m > 0 AND EXISTS (SELECT 1 FROM sys.sys_user_pay_slips WHERE user_pay_slip_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0' AND user_pay_slip_period = '2026-11') THEN
    RAISE EXCEPTION '2a0: % persone senza la coppia di buste ottobre-novembre', m;
  END IF;
END $g$;

CREATE TEMP TABLE g2a0_intatto ON COMMIT DROP AS
SELECT count(*) AS buste, sum(user_pay_slip_gross_pay) AS lordo
  FROM sys.sys_user_pay_slips WHERE user_pay_slip_tenant_id = :'rtl' AND user_pay_slip_period <> '2026-11';
CREATE TEMP TABLE g2a0_sentinella ON COMMIT DROP AS SELECT count(*) AS n FROM sys.v_payslip_contract_mismatch;

INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a0', 'sys_user_contracts', user_contract_id, 'livello_e_ral',
       jsonb_build_object('livello', livello_ora, 'ral', ral_ora), jsonb_build_object('livello', livello_dopo, 'ral', ral_dopo) FROM g2a0_chi
ON CONFLICT DO NOTHING;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a0', 'sys_user_employment', user_employment_id, 'livello_e_ral',
       jsonb_build_object('livello', imp_livello_ora, 'ral', imp_ral_ora), jsonb_build_object('livello', imp_livello_dopo, 'ral', imp_ral_dopo)
  FROM g2a0_chi WHERE user_employment_id IS NOT NULL
ON CONFLICT DO NOTHING;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a0', 'sys_user_pay_slips', id, 'lordo_netto_trattenute',
       jsonb_build_object('lordo', lordo_ora, 'netto', netto_ora, 'trattenute', trattenute_ora),
       jsonb_build_object('lordo', lordo_dopo, 'netto', netto_dopo, 'trattenute', trattenute_dopo) FROM g2a0_buste
ON CONFLICT DO NOTHING;

UPDATE sys.sys_user_contracts c SET user_contract_ccnl_level = h.livello_dopo, user_contract_gross_annual_salary = h.ral_dopo
  FROM g2a0_chi h WHERE c.user_contract_id = h.user_contract_id;
UPDATE sys.sys_user_employment e SET user_employment_pay_scale_level = h.imp_livello_dopo, user_employment_salary = h.imp_ral_dopo
  FROM g2a0_chi h WHERE e.user_employment_id = h.user_employment_id;
UPDATE sys.sys_user_pay_slips s SET user_pay_slip_gross_pay = b.lordo_dopo, user_pay_slip_net_pay = b.netto_dopo, user_pay_slip_deductions = b.trattenute_dopo
  FROM g2a0_buste b WHERE s.user_pay_slip_id = b.id;

DO $g$ DECLARE d record; BEGIN
  SELECT i.buste = x.buste AND i.lordo = x.lordo AS buste_ok,
         (SELECT count(*) FROM sys.v_payslip_contract_mismatch) <= (SELECT n FROM g2a0_sentinella) AS sentinella_ok
    INTO d FROM g2a0_intatto i,
         (SELECT count(*) AS buste, sum(user_pay_slip_gross_pay) AS lordo FROM sys.sys_user_pay_slips
           WHERE user_pay_slip_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0' AND user_pay_slip_period <> '2026-11') x;
  IF NOT d.buste_ok THEN RAISE EXCEPTION '2a0: sono cambiate buste di mesi diversi da novembre 2026'; END IF;
  IF NOT d.sentinella_ok THEN RAISE EXCEPTION '2a0: la sentinella busta-contratto è cresciuta'; END IF;
END $g$;

SELECT ' ok 2a0: persone riportate ' || (SELECT count(*) FROM g2a0_chi) || ', buste di novembre rifatte ' || (SELECT count(*) FROM g2a0_buste)
       || ', giornale ' || (SELECT count(*) FROM staging.rtl_giro2_undo WHERE onda = '2a0') AS esito;
COMMIT;
