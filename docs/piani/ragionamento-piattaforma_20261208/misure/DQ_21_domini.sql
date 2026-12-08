-- DQ_21: domini dei campi categorici (con e senza CHECK): varianti di maiuscole, valori distinti
with cols as (
  select c.oid, n.nspname s, c.relname t, a.attname col, ty.typname, format_type(a.atttypid,a.atttypmod) typ,
   exists(select 1 from pg_constraint k where k.conrelid=c.oid and k.contype='c' and a.attnum=any(k.conkey)) has_chk
  from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
  join pg_type ty on ty.oid=a.atttypid where n.nspname='sys' and c.relkind='r' and ty.typname in ('varchar','text','bpchar')
    and a.attname ~ '(status|_type|kind|_level|category|_mode|_state|_band|severity|priority|outcome|_source|_scope|channel|frequency|direction|_method|_tier|_phase|_stage|_trend|_class|_gender|nationality|criticality|_role$|_relationship|_currency|_reason$|_sentiment|_visibility|recommendation|_rating_label|_label$|_flag$)'
    and (format_type(a.atttypid,a.atttypmod) !~ '\(\d+\)' or substring(format_type(a.atttypid,a.atttypmod) from '\((\d+)\)')::int <= 64)
), q as (
  select s,t,col,has_chk, format('select count(distinct %I) d, count(distinct lower(trim(%I))) dl, count(%I) n, string_agg(distinct %I, %L order by %I) vals from %I.%I', col,col,col,col,';',col,s,t) sql from cols
)
select t, col, case when has_chk then 'C' else '-' end chk, d, dl, n, left(vals, 160) vals from (
 select t,col,has_chk,(xpath('/row/d/text()',x))[1]::text::int d,(xpath('/row/dl/text()',x))[1]::text::int dl,(xpath('/row/n/text()',x))[1]::text::int n,(xpath('/row/vals/text()',x))[1]::text vals
 from (select t,col,has_chk,query_to_xml(sql,false,true,'') x from q) z) y
where n>0 and (d<>dl or not has_chk)
order by (d<>dl) desc, t, col;
