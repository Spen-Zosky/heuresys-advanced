-- Inversa di piano-squadra-crediti-retail.sql: toglie le sole righe scritte da quella corsa (giornale
-- staging.rtl_piano_progetti_undo). Le dipendenze cadono con le loro fasi; si tolgono comunque per prime.
-- Elenco esplicito: solo le chiavi del giornale. Si lancia con psql -v ON_ERROR_STOP=1 -f.
\set ON_ERROR_STOP on
BEGIN;
DELETE FROM sys.sys_project_dependencies WHERE project_dependency_id IN (SELECT chiave FROM staging.rtl_piano_progetti_undo WHERE tabella = 'sys_project_dependencies');
DELETE FROM sys.sys_project_phases WHERE project_phase_id IN (SELECT chiave FROM staging.rtl_piano_progetti_undo WHERE tabella = 'sys_project_phases');
DELETE FROM staging.rtl_piano_progetti_undo WHERE tabella IN ('sys_project_phases', 'sys_project_dependencies');
COMMIT;
