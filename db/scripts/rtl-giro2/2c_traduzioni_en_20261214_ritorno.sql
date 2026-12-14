-- db/scripts/rtl-giro2/2c_traduzioni_en_20261214_ritorno.sql
-- Ritorno di 2c_traduzioni_en_20261214.sql: cancella le sole traduzioni inglesi (nome e descrizione, source LLM)
-- dei 10 ruoli RTL-ROLE-RESP-* elencati, individuate per id del ruolo (entity_id). Elenco esplicito, nessun jolly.
-- Vale per la sola produzione del 14/12/2026: dove la 2c nuova ha scritto da sé le traduzioni (copie di prova),
-- toglierebbe anche le sue; lì si usa 2c_ritorno.sql.
-- Senza legarsi alle mansioni (14/12, revisione): funziona prima o dopo 2c_ritorno.sql, che toglie comunque le
-- traduzioni delle mansioni che cancella.
-- Dopo il ritorno la catena torna a fermarsi alla 000255: si usa solo per annullare la correzione.
\set ON_ERROR_STOP on
BEGIN;

DELETE FROM sys.sys_reference_translations r
 WHERE r.entity_table = 'sys_job_roles' AND r.locale = 'en' AND r.source = 'LLM'
   AND r.field IN ('name', 'description')
   AND r.entity_id IN ('a9cea4c8-4af8-5787-913f-5c603ed30376', '5b55e789-e042-50ea-9a8e-f77ea971215a',
     'e37cac80-7074-5073-87f9-e5b032ff29ba', 'b35df947-334f-51db-b364-19ed89755e0c',
     'a882def3-84d4-5f42-a0e0-e1af4ce9b44b', '659d1eea-4c62-5c8f-a94c-2ca235cd6627',
     '28b6230b-c41e-5310-9edf-88ca3747dffc', '621049c5-c064-5f2f-a87c-1c41ce622d19',
     '0e8dbf0c-b8b6-5eab-898e-bf249c087366', 'b81c0cd7-0261-508c-82c1-da5e648b74cc');

COMMIT;
