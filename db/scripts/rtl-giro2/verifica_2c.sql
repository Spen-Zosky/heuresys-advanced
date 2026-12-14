-- Giro 2, onda 2c: guardie di merito, sola lettura. Ogni riga è «nome|conteggio»; verde quando ogni conteggio è 0.
-- Prima dell'onda i requisiti non hanno ruolo: Y6 e Y7 li contano tutti, come li vedono oggi i motori.
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
WITH pos AS (SELECT p.* FROM sys.sys_positions p WHERE p.position_tenant_id = :'rtl' AND p.position_is_active),
req AS (SELECT r.*, (r.position_skill_requirement_metadata #>> '{giro2,ruolo}') AS ruolo FROM sys.sys_position_skill_requirements r JOIN pos ON pos.position_id = r.position_id),
liv(l, n) AS (VALUES ('NOVICE', 1), ('BASIC', 2), ('COMPETENT', 3), ('PROFICIENT', 4), ('EXPERT', 5), ('MASTER', 5)),
inc AS (SELECT a.user_position_assignment_user_id AS utente, a.user_position_assignment_position_id AS posizione
          FROM sys.sys_user_position_assignments a JOIN pos ON pos.position_id = a.user_position_assignment_position_id
         WHERE a.user_position_assignment_status = 'ACTIVE'),
cop AS (SELECT i.utente, count(*) AS ess,
               count(*) FILTER (WHERE lu.n >= lr.n) AS al_livello, count(s.user_skill_id) AS nel_profilo
          FROM inc i JOIN req r ON r.position_id = i.posizione AND coalesce(r.ruolo, 'essenziale') = 'essenziale'
          JOIN liv lr ON lr.l = r.required_proficiency
          LEFT JOIN sys.sys_user_skills s ON s.user_skill_user_id = i.utente AND s.user_skill_skill_id = r.skill_id
          LEFT JOIN liv lu ON lu.l = s.user_skill_proficiency
         GROUP BY 1)
SELECT 'Y1 posizioni attive senza da 5 a 8 requisiti essenziali', count(*) FROM pos
 WHERE (SELECT count(*) FROM req WHERE req.position_id = pos.position_id AND req.ruolo = 'essenziale') NOT BETWEEN 5 AND 8
UNION ALL
SELECT 'Y2 posizioni attive con più di 12 requisiti', count(*) FROM pos WHERE (SELECT count(*) FROM req WHERE req.position_id = pos.position_id) > 12
UNION ALL
SELECT 'Y3 posizioni di responsabilità su una mansione operativa', count(*) FROM pos JOIN sys.sys_job_roles j ON j.job_role_id = pos.position_job_role_id
 WHERE (pos.position_title ~* '^(Responsabile|Direttore|Coordinatore)') AND j.job_role_seniority_level IN ('ENTRY', 'MID')
UNION ALL
SELECT 'Y4 titoli con requisiti essenziali diversi fra le loro posizioni', count(*) FROM (
  SELECT pos.position_title FROM pos
   GROUP BY 1 HAVING count(DISTINCT (SELECT string_agg(r.skill_id::text || r.required_proficiency, ',' ORDER BY r.skill_id)
                                       FROM req r WHERE r.position_id = pos.position_id AND r.ruolo = 'essenziale')) > 1) x
UNION ALL
SELECT 'Y5 requisiti di posizioni attive senza la provenienza del modello (derivati dai pari o senza giro2)', count(*) FROM req
 WHERE ruolo IS NULL OR position_skill_requirement_metadata ? 'derived_by'
UNION ALL
SELECT 'Y6 titolari senza un requisito essenziale nel profilo', count(*) FROM cop WHERE nel_profilo < ess
UNION ALL
SELECT 'Y7 titolari sotto la metà dei requisiti essenziali al livello', count(*) FROM cop WHERE al_livello * 2 < ess
UNION ALL
SELECT 'Y8 competenze verificate senza chi o senza quando', count(*) FROM sys.sys_user_skills
 WHERE user_skill_tenant_id = :'rtl' AND user_skill_is_verified AND (user_skill_verified_by_user_id IS NULL OR user_skill_verified_at IS NULL)
UNION ALL
SELECT 'Y9 verificate da sé stessi', count(*) FROM sys.sys_user_skills
 WHERE user_skill_tenant_id = :'rtl' AND user_skill_verified_by_user_id = user_skill_user_id
UNION ALL
SELECT 'Y10 mansioni di RTL con nome o descrizione in italiano ma non in inglese', count(*) FROM sys.sys_job_roles j
 CROSS JOIN (VALUES ('name'), ('description')) f(campo)
 WHERE j.job_role_tenant_id = :'rtl'
   AND nullif(btrim(CASE f.campo WHEN 'name' THEN j.job_role_name ELSE j.job_role_description END), '') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.sys_reference_translations t
                    WHERE t.entity_table = 'sys_job_roles' AND t.entity_id = j.job_role_id AND t.field = f.campo AND t.locale = 'en');
