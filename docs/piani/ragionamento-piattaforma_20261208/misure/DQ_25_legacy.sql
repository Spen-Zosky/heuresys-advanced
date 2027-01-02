-- DQ_25: che cosa sono i marcatori legacy nei metadati (ADR-0038), un esempio per tabella
with cols as (
  select n.nspname s, c.relname t, a.attname col
  from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
  join pg_type ty on ty.oid=a.atttypid where n.nspname='sys' and c.relkind='r' and ty.typname in ('jsonb','json','text') and a.attname ~ '(metadata|payload|source|attributes|extra|data$|details|context)'
), q as (select t, col, format('select count(*) filter (where %I::text ~* %L) n, (select (regexp_match(%I::text, %L))[1] from %I.%I where %I::text ~* %L limit 1) ex from %I.%I', col, '(legacy|heuresys.?evo|\yevo_)', col, '("[^"]{0,40}"\s*:\s*"?[^",}]{0,30}(legacy|evo_)[^",}]{0,30}|"[^"]*(legacy|evo_)[^"]*"\s*:\s*[^,}]{0,30})', s, t, col, '(legacy|heuresys.?evo|\yevo_)', s, t) sql from cols)
select t, col, n, left(ex,110) ex from (select t, col, (xpath('/row/n/text()',x))[1]::text::int n, (xpath('/row/ex/text()',x))[1]::text ex from (select t,col,query_to_xml(sql,false,true,'') x from q) z) y where n>0 order by n desc;
select field_table, string_agg(distinct field, ',') from (select * from sys.v_reference_translation_coverage limit 0) x, lateral (select null::text field_table, null::text field) y group by 1;
