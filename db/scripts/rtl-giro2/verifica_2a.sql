-- Giro 2, onda 2a: guardie di merito, sola lettura. Ogni riga è «nome|conteggio»; verde quando ogni conteggio è 0.
-- Si lancia dopo 2a0_nessuno_scende.sql e 2a_carriera_fasce.sql, sulla copia di prova e poi sulla produzione.
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
WITH liv(l) AS (SELECT ARRAY['3A1L','3A2L','3A3L','3A4L','QD1','QD2','QD3','QD4','Dirigente']),
tit AS (
  SELECT u.user_id, c.user_contract_ccnl_level AS livello, c.user_contract_gross_annual_salary AS ral,
         coalesce(c.user_contract_metadata -> 'giro2' -> 'eccezioni', '[]'::jsonb) AS ecc,
         p.position_metadata -> 'giro2' AS g, b.compensation_band_min_eur AS bmin, b.compensation_band_max_eur AS bmax
    FROM sys.sys_users u
    JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_user_id = u.user_id AND a.user_position_assignment_status = 'ACTIVE'
    JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
    JOIN sys.sys_position_compensation_profiles pc ON pc.position_id = p.position_id
    JOIN sys.sys_compensation_bands b ON b.compensation_band_id = pc.compensation_band_id
    JOIN (SELECT DISTINCT ON (user_contract_user_id) * FROM sys.sys_user_contracts
           ORDER BY user_contract_user_id, user_contract_start_date DESC NULLS LAST, user_contract_id) c ON c.user_contract_user_id = u.user_id
   WHERE u.user_tenant_id = :'rtl')
SELECT 'V1 posizioni senza fascia', count(*) FROM sys.sys_positions p
  LEFT JOIN sys.sys_position_compensation_profiles pc ON pc.position_id = p.position_id
 WHERE p.position_tenant_id = :'rtl' AND pc.compensation_band_id IS NULL
UNION ALL
SELECT 'V2 fascia diversa dalla regola del modello', count(*) FROM sys.sys_positions p
  JOIN sys.sys_position_compensation_profiles pc ON pc.position_id = p.position_id
  JOIN sys.sys_compensation_bands b ON b.compensation_band_id = pc.compensation_band_id
 WHERE p.position_tenant_id = :'rtl' AND b.compensation_band_code IS DISTINCT FROM p.position_metadata -> 'giro2' ->> 'fascia'
UNION ALL
SELECT 'V3 retribuzione fuori fascia senza eccezione dichiarata', count(*) FROM tit
 WHERE (ral < bmin OR ral > bmax) AND NOT ecc @> '[{"codice":"RETRIBUZIONE_SOTTO_FASCIA"}]' AND NOT ecc @> '[{"codice":"RETRIBUZIONE_SOPRA_FASCIA"}]'
UNION ALL
SELECT 'V4 livello fuori dall''intervallo della posizione senza eccezione', count(*) FROM tit, liv
 WHERE (array_position(liv.l, livello) < array_position(liv.l, g ->> 'livello_min') AND NOT ecc @> '[{"codice":"INQUADRAMENTO_INFERIORE_AL_RUOLO"}]')
    OR (array_position(liv.l, livello) > array_position(liv.l, g ->> 'livello_max') AND NOT ecc @> '[{"codice":"INQUADRAMENTO_SUPERIORE_AL_RUOLO"}]')
UNION ALL
SELECT 'V5 incarichi che cominciano prima dell''assunzione', count(*) FROM sys.sys_user_position_assignments a
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = a.user_position_assignment_user_id
 WHERE a.user_position_assignment_tenant_id = :'rtl' AND a.user_position_assignment_start_date < e.user_employment_hire_date
UNION ALL
SELECT 'V6 evento HIRE con data diversa dall''assunzione', count(*) FROM sys.sys_user_timeline_events t
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = t.user_timeline_event_user_id
 WHERE t.user_timeline_event_tenant_id = :'rtl' AND t.user_timeline_event_type = 'HIRE'
   AND (t.user_timeline_event_occurred_at AT TIME ZONE 'Europe/Rome')::date <> e.user_employment_hire_date
UNION ALL
SELECT 'V7 passaggi di incarico senza evento di carriera', count(*) FROM sys.sys_user_position_assignments a
 WHERE a.user_position_assignment_tenant_id = :'rtl'
   AND EXISTS (SELECT 1 FROM sys.sys_user_position_assignments b WHERE b.user_position_assignment_user_id = a.user_position_assignment_user_id
                 AND b.user_position_assignment_start_date < a.user_position_assignment_start_date)
   AND NOT EXISTS (SELECT 1 FROM sys.sys_user_timeline_events t WHERE t.user_timeline_event_external_code = 'STORIA36::G2A::MOV::' || a.user_position_assignment_id)
UNION ALL
SELECT 'V8 persone sotto il livello che avevano prima dell''allineamento A1', count(*)
  FROM staging.rtl_allinea_livelli_undo j JOIN sys.sys_user_contracts c ON c.user_contract_user_id = j.user_id CROSS JOIN liv
 WHERE true
   AND array_position(liv.l, c.user_contract_ccnl_level) < array_position(liv.l, j.contratto_livello_prima)
UNION ALL
SELECT 'V9 buste di novembre 2026 più basse di ottobre oltre il 2%', count(*)
  FROM sys.sys_user_pay_slips n JOIN sys.sys_user_pay_slips o ON o.user_pay_slip_user_id = n.user_pay_slip_user_id AND o.user_pay_slip_period = '2026-10'
 WHERE n.user_pay_slip_tenant_id = :'rtl' AND n.user_pay_slip_period = '2026-11' AND n.user_pay_slip_gross_pay < o.user_pay_slip_gross_pay * 0.98
UNION ALL
SELECT 'V10 sentinella busta-contratto (non deve crescere rispetto a prima)', count(*) FROM sys.v_payslip_contract_mismatch;
