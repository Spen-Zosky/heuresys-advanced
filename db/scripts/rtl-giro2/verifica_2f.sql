-- Giro 2, onda 2f: guardie. Ogni riga deve valere 0 dopo l'onda.
-- F1 è la custodia storia36 C13a (verify-storia36.sql, staging.storia36_check_c13a) contata invece che sollevata.
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
SELECT 'F1 assunti della finestra senza la selezione da cui sono entrati (custodia C13a)', count(*)
  FROM sys.sys_users u
  JOIN (SELECT user_employment_user_id AS uid, min(user_employment_hire_date) AS hire
          FROM sys.sys_user_employment GROUP BY 1) e ON e.uid = u.user_id
 WHERE u.user_tenant_id = :'rtl' AND u.user_type = 'STANDARD'
   AND u.user_email NOT LIKE '%.invalid'
   AND e.hire BETWEEN DATE '2023-08-01' AND staging.storia36_c4_frontier()
   AND EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a0
                WHERE a0.user_position_assignment_user_id = u.user_id
                  AND a0.user_position_assignment_kind = 'PRIMARY'
                  AND a0.user_position_assignment_start_date BETWEEN e.hire - 31 AND e.hire + 183)
   AND NOT EXISTS (
     SELECT 1
       FROM sys.sys_candidates c
       JOIN sys.sys_candidate_applications ap ON ap.application_candidate_id = c.candidate_id
       JOIN sys.sys_job_offers o ON o.offer_application_id = ap.application_id
       JOIN sys.sys_job_postings jp ON jp.posting_id = ap.application_posting_id
       JOIN sys.sys_job_requisitions rq ON rq.requisition_id = jp.posting_requisition_id
      WHERE c.candidate_hired_user_id = u.user_id AND c.candidate_status = 'HIRED'
        AND ap.application_stage = 'HIRED'
        AND o.offer_status = 'ACCEPTED' AND o.offer_start_date = e.hire
        AND rq.requisition_status = 'FILLED'
        AND EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                     WHERE a.user_position_assignment_user_id = u.user_id
                       AND a.user_position_assignment_position_id = rq.requisition_position_id));
