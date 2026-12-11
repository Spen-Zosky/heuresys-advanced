select id, name from sys.sys_tenancies;
select current_setting('default_transaction_read_only'), now();
select count(*) from (select (xpath('/row/c/text()', query_to_xml('select count(*) c from sys.sys_users', false, true, '')))[1]::text) x;
select (xpath('/row/c/text()', query_to_xml('select count(*) c from sys.sys_users', false, true, '')))[1]::text;
