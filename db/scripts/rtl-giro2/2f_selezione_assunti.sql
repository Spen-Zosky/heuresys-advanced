-- Giro 2, onda 2f: la selezione da cui sono entrati gli assunti che l'onda 2a rende coerenti.
--
-- Perché. L'onda 2a riporta all'assunzione il primo incarico di chi ne aveva uno di anni prima
-- (per esempio un incarico del 2006 per una persona assunta nel 2024). Quelle persone stavano nella
-- vista staging.storia36_c13_assunti_incoerenti e la custodia C13a non le copriva; dopo 2a sono
-- assunzioni della finestra come le altre, e C13a pretende la selezione da cui sono entrate
-- (prova su copia della VM del 13/12: 3 persone). La selezione non si inventa qui: la scrive il
-- seed della storia, db/seeds/storia36/14_selezione.sql, con le sue regole e le sue post-condizioni
-- (C13a..C13d), che è anche ciò che farebbe `storia36.sh custodia --repair-missing` (ma solo lui,
-- non tutti i seed). È idempotente (uuid v5 su chiavi naturali, ON CONFLICT DO NOTHING).
--
-- Giornale: staging.rtl_giro2_undo (onda '2f'): campo 'ins' per ogni riga nuova delle sette tabelle
-- della selezione (e, per difesa, dei posti nuovi e dei loro requisiti, che in produzione esistono già), campo 'consenso_stato' per un candidato che c'era già e che il seed aggiorna (una
-- persona già candidata in una selezione interna: il consenso va alla candidatura più vecchia, lo stato
-- a HIRED); il ritorno (2f_ritorno.sql) toglie le prime e rimette le seconde. Resta la riga di
-- staging.storia36_runs che il seed scrive per ogni corsa: è il registro delle corse della storia.
-- Tutto in una transazione sola: il seed si include con «\ir_senza_transazione», che solo
-- prova-su-copia.sh sa espandere (toglie il BEGIN e il COMMIT del seed); lanciato con psql -f a mano
-- il file si ferma su quella riga invece di scrivere il seed senza giornale. Il giornale prende solo
-- righe della storia (metadato storia36 = C13), mai righe scritte da altri nel frattempo.
\set ON_ERROR_STOP on
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'

BEGIN;

DO $g$ BEGIN
  IF to_regclass('staging.rtl_giro2_undo') IS NULL THEN
    RAISE EXCEPTION 'giro 2, onda 2f: manca il giornale staging.rtl_giro2_undo (prima le onde 2a0 e 2a)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM staging.rtl_giro2_undo WHERE onda = '2a') THEN
    RAISE EXCEPTION 'giro 2, onda 2f: l''onda 2a non risulta applicata (giornale vuoto): la selezione dipende dai suoi incarichi';
  END IF;
END $g$;

CREATE TEMP TABLE g2f_prima ON COMMIT DROP AS
SELECT 'sys_job_requisitions'::text AS t, requisition_id AS id FROM sys.sys_job_requisitions WHERE requisition_tenant_id = :'rtl'
UNION ALL SELECT 'sys_job_postings', posting_id FROM sys.sys_job_postings WHERE posting_tenant_id = :'rtl'
UNION ALL SELECT 'sys_candidates', candidate_id FROM sys.sys_candidates WHERE candidate_tenant_id = :'rtl'
UNION ALL SELECT 'sys_candidate_applications', application_id FROM sys.sys_candidate_applications WHERE application_tenant_id = :'rtl'
UNION ALL SELECT 'sys_interviews', interview_id FROM sys.sys_interviews WHERE interview_tenant_id = :'rtl'
UNION ALL SELECT 'sys_interview_feedback', feedback_id FROM sys.sys_interview_feedback WHERE feedback_tenant_id = :'rtl'
UNION ALL SELECT 'sys_job_offers', offer_id FROM sys.sys_job_offers WHERE offer_tenant_id = :'rtl'
UNION ALL SELECT 'sys_positions', position_id FROM sys.sys_positions WHERE position_tenant_id = :'rtl'
UNION ALL SELECT 'sys_position_skill_requirements', r.position_skill_requirement_id FROM sys.sys_position_skill_requirements r
            JOIN sys.sys_positions x ON x.position_id = r.position_id WHERE x.position_tenant_id = :'rtl'
UNION ALL SELECT 'sys_position_kpi_requirements', r.position_kpi_requirement_id FROM sys.sys_position_kpi_requirements r
            JOIN sys.sys_positions x ON x.position_id = r.position_id WHERE x.position_tenant_id = :'rtl'
UNION ALL SELECT 'sys_position_learning_requirements', r.position_learning_requirement_id FROM sys.sys_position_learning_requirements r
            JOIN sys.sys_positions x ON x.position_id = r.position_id WHERE x.position_tenant_id = :'rtl';

CREATE TEMP TABLE g2f_cand ON COMMIT DROP AS
SELECT candidate_id AS id,
       jsonb_build_object('consenso', candidate_consent_given_on, 'stato', candidate_status, 'assunto', candidate_hired_user_id) AS prima
  FROM sys.sys_candidates WHERE candidate_tenant_id = :'rtl';

-- Misura prima dell'effetto (giro 3, G3-6, rilievo 16 della revisione di #820): quante persone assunte nella finestra non
-- hanno ancora la selezione da cui sono entrate, cioè quanti rossi conta la custodia C13a. Il seed ne può chiudere al più
-- altrettante: se scrive più selezioni concluse di così, sta riscrivendo la storia e non coprendo le assunzioni.
CREATE TEMP TABLE g2f_attese(n int NOT NULL) ON COMMIT DROP;
DO $g$ DECLARE n int := 0; BEGIN
  IF to_regprocedure('staging.storia36_check_c13a()') IS NULL THEN
    RAISE EXCEPTION 'giro 2, onda 2f: manca la custodia C13a (staging.storia36_check_c13a): lanciare prima db/scripts/storia36.sh custodia';
  END IF;
  BEGIN
    PERFORM staging.storia36_check_c13a();
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'C13a:%' THEN n := substring(SQLERRM FROM 'C13a: ([0-9]+)')::int; ELSE RAISE; END IF;
  END;
  INSERT INTO g2f_attese VALUES (n);
END $g$;

\ir_senza_transazione ../../seeds/storia36/14_selezione.sql

INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2f', n.t, n.id, 'ins', NULL, NULL
  FROM (SELECT 'sys_job_requisitions'::text AS t, requisition_id AS id FROM sys.sys_job_requisitions
         WHERE requisition_tenant_id = :'rtl' AND requisition_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_job_postings', posting_id FROM sys.sys_job_postings
         WHERE posting_tenant_id = :'rtl' AND posting_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_candidates', candidate_id FROM sys.sys_candidates
         WHERE candidate_tenant_id = :'rtl' AND candidate_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_candidate_applications', application_id FROM sys.sys_candidate_applications
         WHERE application_tenant_id = :'rtl' AND application_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_interviews', interview_id FROM sys.sys_interviews
         WHERE interview_tenant_id = :'rtl' AND interview_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_interview_feedback', feedback_id FROM sys.sys_interview_feedback
         WHERE feedback_tenant_id = :'rtl' AND feedback_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_job_offers', offer_id FROM sys.sys_job_offers
         WHERE offer_tenant_id = :'rtl' AND offer_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_positions', position_id FROM sys.sys_positions
         WHERE position_tenant_id = :'rtl' AND position_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_position_skill_requirements', r.position_skill_requirement_id FROM sys.sys_position_skill_requirements r
                    JOIN sys.sys_positions x ON x.position_id = r.position_id WHERE x.position_tenant_id = :'rtl' AND x.position_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_position_kpi_requirements', r.position_kpi_requirement_id FROM sys.sys_position_kpi_requirements r
                    JOIN sys.sys_positions x ON x.position_id = r.position_id WHERE x.position_tenant_id = :'rtl' AND x.position_metadata ->> 'storia36' = 'C13'
        UNION ALL SELECT 'sys_position_learning_requirements', r.position_learning_requirement_id FROM sys.sys_position_learning_requirements r
                    JOIN sys.sys_positions x ON x.position_id = r.position_id WHERE x.position_tenant_id = :'rtl' AND x.position_metadata ->> 'storia36' = 'C13') n
 WHERE NOT EXISTS (SELECT 1 FROM g2f_prima p WHERE p.t = n.t AND p.id = n.id)
ON CONFLICT DO NOTHING;
-- Candidati che c'erano già e che il seed ha aggiornato (consenso alla candidatura più vecchia, stato HIRED).
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2f', 'sys_candidates', c.candidate_id, 'consenso_stato', p.prima,
       jsonb_build_object('consenso', c.candidate_consent_given_on, 'stato', c.candidate_status, 'assunto', c.candidate_hired_user_id)
  FROM sys.sys_candidates c JOIN g2f_cand p ON p.id = c.candidate_id
 WHERE c.candidate_metadata ->> 'storia36' = 'C13' AND p.prima IS DISTINCT FROM jsonb_build_object('consenso', c.candidate_consent_given_on, 'stato', c.candidate_status, 'assunto', c.candidate_hired_user_id)
ON CONFLICT DO NOTHING;
-- Dopo il seed: nessuna selezione conclusa nuova fuori dal perimetro del seed (C13), e la custodia C13a verde.
-- Il numero delle selezioni del seed è quello che il seed dichiara (5 il 13/12/2026), non quello che C13a
-- contava prima (3): due delle cinque coprono assunti che C13a non segnalava, e la prova su copia del 14/12
-- si era fermata su una guardia che confrontava i due numeri.
DO $g$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM sys.sys_job_requisitions r
   WHERE r.requisition_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0' AND r.requisition_status = 'FILLED'
     AND coalesce(r.requisition_metadata ->> 'storia36', '') <> 'C13'
     AND NOT EXISTS (SELECT 1 FROM g2f_prima p WHERE p.t = 'sys_job_requisitions' AND p.id = r.requisition_id);
  IF n > 0 THEN
    RAISE EXCEPTION 'giro 2, onda 2f: % selezioni concluse nuove fuori dal seed della selezione: ci si ferma', n;
  END IF;
  BEGIN
    PERFORM staging.storia36_check_c13a();
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'giro 2, onda 2f: dopo il seed la custodia C13a è ancora rossa (%): ci si ferma', SQLERRM;
  END;
END $g$;
SELECT ' ok 2f: giornale ' || count(*) || ' righe nuove della selezione; C13a prima del seed '
       || (SELECT n FROM g2f_attese) || ', dopo 0' AS esito
  FROM staging.rtl_giro2_undo WHERE onda = '2f';
COMMIT;
