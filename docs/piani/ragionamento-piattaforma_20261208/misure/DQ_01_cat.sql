select table_schema, count(*) from information_schema.tables where table_schema in ('sys','audit','staging','reference_sync') group by 1,2 order by 1;
select table_schema, table_type, count(*) from information_schema.tables where table_schema in ('sys','audit','staging','reference_sync') group by 1,2 order by 1,2;
select column_name, count(*) from information_schema.columns c join information_schema.tables t using (table_schema,table_name) where t.table_type='BASE TABLE' and c.table_schema='sys' and column_name ~ 'tenan' group by 1 order by 2 desc;
select column_name,data_type from information_schema.columns where table_schema='sys' and table_name='sys_tenancies';
