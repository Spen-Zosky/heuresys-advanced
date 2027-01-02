-- Giro 2, onda 2e: guardie di merito, sola lettura. Ogni riga è «nome|conteggio»; verde quando ogni conteggio è 0.
-- Prima dell'onda i piani di sviluppo e le aspirazioni sono vuoti, i commenti sono da stampo, i compensi senza perché.
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
WITH rev AS (SELECT r.* FROM sys.sys_performance_reviews r WHERE r.review_tenant_id = :'rtl' AND r.review_status = 'COMPLETED'),
fascia AS (SELECT pc.position_id, b.compensation_band_code AS codice, b.compensation_band_mid_eur AS mid
             FROM sys.sys_position_compensation_profiles pc JOIN sys.sys_compensation_bands b ON b.compensation_band_id = pc.compensation_band_id),
attuale AS (SELECT a.user_position_assignment_user_id AS utente, f.codice, f.mid
              FROM sys.sys_user_position_assignments a JOIN fascia f ON f.position_id = a.user_position_assignment_position_id
             WHERE a.user_position_assignment_status = 'ACTIVE'),
fam(p, n) AS (VALUES ('SP', 0), ('PR', 0), ('IT', 0), ('MG', 1), ('EX', 2)),
liv(l, n) AS (VALUES ('NOT_READY', 0), ('READY_2_YEARS', 1), ('READY_1_YEAR', 2), ('READY_6_MONTHS', 3), ('READY_NOW', 4)),
cand AS (SELECT c.*, fa.n AS fam_da, fp.n AS fam_a, lv.n AS liv
           FROM sys.sys_successor_candidates c JOIN sys.sys_succession_pools p ON p.succession_pool_id = c.successor_candidate_pool_id
           JOIN attuale a ON a.utente = c.successor_candidate_user_id JOIN fascia f ON f.position_id = p.succession_pool_position_id
           JOIN fam fa ON fa.p = left(a.codice, 2) JOIN fam fp ON fp.p = left(f.codice, 2)
           JOIN liv lv ON lv.l = c.successor_candidate_readiness_level
          WHERE c.successor_candidate_tenant_id = :'rtl')
SELECT 'X1 valutazioni chiuse senza piano di sviluppo o senza aspirazioni', count(*) FROM rev
 WHERE coalesce(btrim(rev.review_development_plan), '') = '' OR coalesce(btrim(rev.review_career_aspirations), '') = ''
UNION ALL
SELECT 'X2 valutazioni chiuse con un commento del capo uguale a più di 20 altre', count(*) FROM rev
 WHERE rev.review_manager_comments IN (SELECT r2.review_manager_comments FROM rev r2 GROUP BY 1 HAVING count(*) > 21)
UNION ALL
SELECT 'X3 raccomandazioni di compenso senza il perché', count(*) FROM sys.sys_compensation_recommendations c
 WHERE c.compensation_recommendation_tenant_id = :'rtl' AND coalesce(btrim(c.compensation_recommendation_narrative), '') = ''
UNION ALL
SELECT 'X4 obiettivi di carriera approvati o in attesa che non sono una crescita', count(*) FROM sys.sys_user_target_positions t
  JOIN attuale a ON a.utente = t.user_target_position_user_id JOIN fascia f ON f.position_id = t.user_target_position_position_id
 WHERE t.user_target_position_tenant_id = :'rtl' AND t.user_target_position_review_status IN ('APPROVED', 'PENDING_REVIEW')
   AND (f.mid < a.mid * 0.95 OR (f.mid <= a.mid * 1.05 AND left(a.codice, 2) IN ('MG', 'EX')))
UNION ALL
SELECT 'X5 candidati a due gradini di famiglia dati pronti prima di due anni', count(*) FROM cand WHERE cand.fam_a - cand.fam_da >= 2 AND cand.liv > 1
UNION ALL
SELECT 'X6 candidati la cui ultima valutazione di prontezza dice altro', count(*) FROM sys.sys_successor_candidates c
 WHERE c.successor_candidate_tenant_id = :'rtl'
   AND (SELECT r.successor_readiness_horizon FROM sys.sys_successor_readiness r WHERE r.successor_readiness_candidate_id = c.successor_candidate_id
         ORDER BY r.successor_readiness_assessed_at DESC LIMIT 1) IS DISTINCT FROM c.successor_candidate_readiness_level
UNION ALL
SELECT 'X7 persone uscite senza un giudizio sull''uscita', count(*) FROM sys.sys_users u
 WHERE u.user_tenant_id = :'rtl' AND u.user_status = 'DEACTIVATED'
   AND NOT EXISTS (SELECT 1 FROM sys.sys_employment_exit_assessments e WHERE e.exit_assessment_user_id = u.user_id);
