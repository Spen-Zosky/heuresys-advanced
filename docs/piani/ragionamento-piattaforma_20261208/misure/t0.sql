-- prova
select table_schema, count(*) from information_schema.tables where table_schema in ('sys','audit','staging','reference_sync') group by 1 order by 1;
select current_setting('transaction_read_only');
