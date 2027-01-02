-- perimetro-tipo-azienda-ritorno.sql — riporta gli elenchi dei tenant com'erano prima della 000568.
--
-- Toglie le righe di perimetro composte da advanced (origine 'COMPOSTO') e il settore dichiarato su
-- indicatori, corsi e famiglie di competenze: le funzioni sys.fn_perimetro_* restano e tornano da sole allo stato transitorio, cioè
-- al catalogo intero. Nessuna voce di catalogo e nessun dato di tenant si tocca.
--
-- ⚠ La 000568 si riapplica a ogni rilascio: un ritorno duraturo vuole anche la sua emenda (ADR-0035).
-- Uso: psql -v ON_ERROR_STOP=1 -1 -f db/scripts/perimetro-tipo-azienda-ritorno.sql
DELETE FROM sys.sys_blueprint_content_perimeters WHERE origine_dato = 'COMPOSTO';
UPDATE sys.sys_kpi_definitions SET kpi_definition_metadata = kpi_definition_metadata - 'settori'
 WHERE kpi_definition_tenant_id IS NULL AND kpi_definition_code IN ('OEE', 'DEFECT-RATE', 'UPTIME');
UPDATE sys.sys_learning_modules SET learning_module_metadata = learning_module_metadata - 'settori'
 WHERE learning_module_tenant_id IS NULL AND learning_module_code IN ('LEAD-PROD-001', 'PROD-SUP-001', 'SENS-001');
UPDATE sys.sys_skill_families SET skill_family_metadata = skill_family_metadata - 'settori'
 WHERE skill_family_code IN (
       'OLDDB::esco_skill_groups::925d2120-1457-4ada-b363-f1738a397ee4',  -- Costruzione
       'OLDDB::esco_skill_groups::228c32f7-5a65-459a-8408-8ff9ea934ef1',  -- Lavorare con macchinari e attrezzature specializzate
       'OLDDB::esco_skill_groups::3b44d362-3990-4f69-b25c-336e5b8b7257');  -- Movimentazione e spostamento
