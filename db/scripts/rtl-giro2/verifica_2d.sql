-- Giro 2, onda 2d: guardie di merito, sola lettura. Ogni riga è «nome|conteggio»; verde quando ogni conteggio è 0.
-- Prima dell'onda tutte le 3061 assegnazioni sono obbligatorie e nessuna posizione dice la sua vigilanza: Z2, Z4 e Z6 le contano.
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
WITH pos AS (SELECT p.* FROM sys.sys_positions p WHERE p.position_tenant_id = :'rtl' AND p.position_is_active),
obb AS (SELECT p.learning_path_id, p.learning_path_metadata #>> '{giro2,obbligo}' AS codice,
               (p.learning_path_metadata #>> '{giro2,validita_mesi}')::int AS validita
          FROM sys.sys_learning_paths p WHERE p.learning_path_tenant_id = :'rtl' AND p.learning_path_metadata #>> '{giro2,onda}' = '2d'),
inc AS (SELECT a.user_position_assignment_user_id AS utente, a.user_position_assignment_position_id AS posizione
          FROM sys.sys_user_position_assignments a JOIN pos ON pos.position_id = a.user_position_assignment_position_id
         WHERE a.user_position_assignment_status = 'ACTIVE'),
dovuti AS (SELECT i.utente, r.learning_path_id FROM inc i
             JOIN sys.sys_position_learning_requirements r ON r.position_id = i.posizione AND r.is_mandatory),
ass AS (SELECT a.* FROM sys.sys_user_learning_assignments a WHERE a.user_learning_assignment_tenant_id = :'rtl' AND a.user_learning_assignment_is_mandatory)
SELECT 'Z1 obblighi del ruolo senza assegnazione alla persona', count(*) FROM dovuti d
 WHERE NOT EXISTS (SELECT 1 FROM ass a WHERE a.user_learning_assignment_user_id = d.utente AND a.user_learning_assignment_path_id = d.learning_path_id)
UNION ALL
SELECT 'Z2 assegnazioni obbligatorie che nessun obbligo del ruolo chiede', count(*) FROM ass a
 WHERE NOT EXISTS (SELECT 1 FROM dovuti d WHERE d.utente = a.user_learning_assignment_user_id AND d.learning_path_id = a.user_learning_assignment_path_id)
UNION ALL
SELECT 'Z3 obblighi completati senza un completamento valido', count(*) FROM ass a JOIN obb o ON o.learning_path_id = a.user_learning_assignment_path_id
 WHERE a.user_learning_assignment_status = 'COMPLETED'
   AND NOT EXISTS (SELECT 1 FROM sys.sys_user_learning_evidence e JOIN sys.sys_learning_modules m ON m.learning_module_id = e.user_learning_evidence_module_id
                    JOIN sys.sys_learning_paths p ON p.learning_path_id = o.learning_path_id
                   WHERE e.user_learning_evidence_user_id = a.user_learning_assignment_user_id
                     AND e.user_learning_evidence_completed_at > (DATE '2026-12-13' - make_interval(months => o.validita))
                     AND e.user_learning_evidence_completed_at <= TIMESTAMPTZ '2026-12-14 00:00 Europe/Rome'
                     AND (m.learning_module_id IN (SELECT s.learning_path_step_module_id FROM sys.sys_learning_path_steps s WHERE s.learning_path_step_path_id = o.learning_path_id)
                          OR p.learning_path_metadata #> '{giro2,moduli_equivalenti}' ? m.learning_module_code))
UNION ALL
SELECT 'Z4 posizioni attive senza attributi di vigilanza', count(*) FROM pos WHERE NOT (pos.position_metadata ? 'giro2_regolamentare')
UNION ALL
SELECT 'Z5 posizioni in una funzione di controllo che non lo dicono', count(*) FROM pos
  JOIN LATERAL (WITH RECURSIVE su AS (SELECT u.* FROM sys.sys_organization_units u WHERE u.organization_unit_id = pos.position_organization_unit_id
                                       UNION ALL SELECT u.* FROM sys.sys_organization_units u JOIN su ON u.organization_unit_id = su.organization_unit_parent_id)
                SELECT max(su.organization_unit_control_function) AS cf FROM su) c ON true
 WHERE c.cf IS NOT NULL AND coalesce(pos.position_metadata #>> '{giro2_regolamentare,funzione_controllo}', '') <> c.cf
UNION ALL
SELECT 'Z6 requisiti formativi obbligatori fuori dagli obblighi', count(*) FROM sys.sys_position_learning_requirements r JOIN pos ON pos.position_id = r.position_id
 WHERE r.is_mandatory AND r.learning_path_id NOT IN (SELECT learning_path_id FROM obb);
