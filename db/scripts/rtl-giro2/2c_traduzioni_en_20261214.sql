-- db/scripts/rtl-giro2/2c_traduzioni_en_20261214.sql
-- Le traduzioni inglesi (nome e descrizione) dei 10 ruoli di responsabilità RTL-ROLE-RESP-* che il giro 2 (2c)
-- ha creato in produzione il 13/12/2026 alle 22:11:43Z senza traduzione.
-- Perché: la 000255 pretende copertura EN a zero su sys_job_roles; con 20 testi mancanti la catena si ferma
-- («Copertura EN: restano 20 traduzioni mancanti», misurato con ci-rehearsal --from-prod il 14/12 alle 01:47Z),
-- e il prossimo deploy che la riapplica cadrebbe a metà.
-- Idempotente: scrive solo le righe che mancano (NOT EXISTS), una seconda corsa scrive 0 righe.
-- Ritorno: 2c_traduzioni_en_20261214_ritorno.sql (cancella per id le sole righe source LLM di questi 10 ruoli).
-- La correzione della fonte (2c che scrive da sé le traduzioni dei ruoli che crea) è a parte.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO sys.sys_reference_translations (entity_table, entity_id, field, locale, text, source)
SELECT 'sys_job_roles', jr.job_role_id, x.campo, 'en', x.testo, 'LLM'
  FROM sys.sys_job_roles jr
  JOIN sys.sys_tenancies tn ON tn.tenant_id = jr.job_role_tenant_id AND tn.tenant_code = 'RTL_BANK'
  JOIN (
    SELECT codice, 'name' AS campo, nome AS testo FROM (VALUES
      ('RTL-ROLE-RESP-CASSA-PAGAMENTI',     'Head of Cash and Payments Management'),
      ('RTL-ROLE-RESP-COMPLIANCE',          'Head of Compliance Function'),
      ('RTL-ROLE-RESP-CONSULENZA-FIDI',     'Head of Customer Advisory and Lending Office'),
      ('RTL-ROLE-RESP-INFRASTRUTTURE',      'Head of Infrastructure Directorate'),
      ('RTL-ROLE-RESP-INTERNAL-AUDIT',      'Head of Internal Audit Function'),
      ('RTL-ROLE-RESP-MARKETING',           'Head of Marketing and Communication Directorate'),
      ('RTL-ROLE-RESP-SPORTELLO-CASSA',     'Head of Counter and Cash Office'),
      ('RTL-ROLE-RESP-SVILUPPO-FORMAZIONE', 'Head of Development and Training Office'),
      ('RTL-ROLE-RESP-SVILUPPO-SOFTWARE',   'Head of Software Development and Digital Channels Directorate'),
      ('RTL-ROLE-RESP-TESORERIA',           'Head of Treasury and Markets Directorate')
    ) AS n(codice, nome)
    UNION ALL
    SELECT codice, 'description', 'RTL Bank management role: leads the unit, does not perform its operational work.'
      FROM (VALUES ('RTL-ROLE-RESP-CASSA-PAGAMENTI'), ('RTL-ROLE-RESP-COMPLIANCE'), ('RTL-ROLE-RESP-CONSULENZA-FIDI'),
                   ('RTL-ROLE-RESP-INFRASTRUTTURE'), ('RTL-ROLE-RESP-INTERNAL-AUDIT'), ('RTL-ROLE-RESP-MARKETING'),
                   ('RTL-ROLE-RESP-SPORTELLO-CASSA'), ('RTL-ROLE-RESP-SVILUPPO-FORMAZIONE'),
                   ('RTL-ROLE-RESP-SVILUPPO-SOFTWARE'), ('RTL-ROLE-RESP-TESORERIA')) AS d(codice)
  ) AS x ON x.codice = jr.job_role_code
 WHERE NOT EXISTS (SELECT 1 FROM sys.sys_reference_translations r
                    WHERE r.entity_table = 'sys_job_roles' AND r.entity_id = jr.job_role_id
                      AND r.field = x.campo AND r.locale = 'en');

-- Post-condizione: i 10 ruoli hanno ora nome e descrizione in inglese (20 righe), né più né meno.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM sys.sys_reference_translations r
    JOIN sys.sys_job_roles jr ON jr.job_role_id = r.entity_id
    JOIN sys.sys_tenancies tn ON tn.tenant_id = jr.job_role_tenant_id AND tn.tenant_code = 'RTL_BANK'
   WHERE r.entity_table = 'sys_job_roles' AND r.locale = 'en' AND r.field IN ('name', 'description')
     AND jr.job_role_code IN ('RTL-ROLE-RESP-CASSA-PAGAMENTI', 'RTL-ROLE-RESP-COMPLIANCE', 'RTL-ROLE-RESP-CONSULENZA-FIDI',
       'RTL-ROLE-RESP-INFRASTRUTTURE', 'RTL-ROLE-RESP-INTERNAL-AUDIT', 'RTL-ROLE-RESP-MARKETING',
       'RTL-ROLE-RESP-SPORTELLO-CASSA', 'RTL-ROLE-RESP-SVILUPPO-FORMAZIONE', 'RTL-ROLE-RESP-SVILUPPO-SOFTWARE',
       'RTL-ROLE-RESP-TESORERIA');
  IF n <> 20 THEN RAISE EXCEPTION 'traduzioni EN dei 10 ruoli: attese 20, trovate %', n; END IF;
END $$;

COMMIT;
