-- UX: tenant RTL e persone di livelli diversi (ruoli)
select tenant_id, name from sys.sys_tenancies limit 5;
select table_name from information_schema.tables where table_schema='sys' and (table_name like '%user%' or table_name like '%role%' or table_name like '%dashboard%' or table_name like '%insight%' or table_name like '%signal%' or table_name like '%recommend%' or table_name like '%proposal%') order by 1;
