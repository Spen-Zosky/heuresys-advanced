-- ============================================================================
-- 000537 — La sentinella dei titoli dei responsabili fuori forma.
--
-- DECISIONE. Enzo, 2026-11-28 (thread «Distinguere capo divisione e capo direzione», sezione 9 della
-- proposta): il titolo di chi guida un'unità segue la forma del suo tipo (000532), e un titolo fuori forma
-- si deve vedere. La correzione di RTL è stata fatta fuori catena il 2026-11-29
-- (db/scripts/rtl-organizzazione/nomenclatura-titoli.sql, run 0a287943).
--
-- COSA FA: la vista sys.v_titoli_responsabili_fuori_forma, una riga per unità attiva il cui responsabile
-- ha la posizione principale dentro l'unità con un titolo diverso da sys.fn_titolo_responsabile(unità).
-- Un nome d'unità cambiato dall'interfaccia senza aggiornare il titolo compare qui.
-- NON FA: non corregge nessun titolo e non ferma il deploy: una vista che conta stato non può
-- far cadere la catena per un dato cambiato dall'interfaccia.
-- STATO ALLA NASCITA (misurato il 2026-11-29 in produzione): RTL Bank 0 righe; Heuresys System 2
-- (HS-PROD «Responsabile Prodotti», HS-MGMT «COO»), fuori dalla decisione del 28/11, che riguarda RTL.
-- Finché Enzo non decide sul tenant di piattaforma la vista è informativa in docs/kb/tools/db_health.py.
-- IDEMPOTENTE: CREATE OR REPLACE VIEW.
-- Authored: 2026-11-29.
-- ============================================================================
BEGIN;

CREATE OR REPLACE VIEW sys.v_titoli_responsabili_fuori_forma AS
SELECT u.organization_unit_tenant_id AS tenant_id,
       u.organization_unit_id,
       u.organization_unit_code,
       u.organization_unit_name,
       p.position_id,
       p.position_code,
       p.position_title AS titolo,
       sys.fn_titolo_responsabile(u.organization_unit_id, 'it') AS titolo_atteso
  FROM sys.sys_organization_units u
  JOIN sys.sys_user_position_assignments a
    ON a.user_position_assignment_user_id = u.organization_unit_manager_user_id
   AND a.user_position_assignment_status = 'ACTIVE'
   AND a.user_position_assignment_kind = 'PRIMARY'
  JOIN sys.sys_positions p
    ON p.position_id = a.user_position_assignment_position_id
   AND p.position_organization_unit_id = u.organization_unit_id
 WHERE u.organization_unit_is_active
   AND sys.fn_titolo_responsabile(u.organization_unit_id, 'it') IS NOT NULL
   AND p.position_title IS DISTINCT FROM sys.fn_titolo_responsabile(u.organization_unit_id, 'it');

COMMENT ON VIEW sys.v_titoli_responsabili_fuori_forma IS
  'Unità attive il cui responsabile ha un titolo diverso dalla forma del tipo (sys.fn_titolo_responsabile, 000532). Decisione di Enzo del 2026-11-28 (000537).';

COMMIT;
