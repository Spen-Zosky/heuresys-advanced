-- DQ_22a: percentuali e punteggi fuori scala; stato vs date (generico)
with cols as (
  select c.oid, n.nspname s, c.relname t, a.attname col, ty.typname
  from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
  join pg_type ty on ty.oid=a.atttypid where n.nspname='sys' and c.relkind='r'
), pc as (
  select 'PCT' k, t, col, format('select count(*) filter (where %I<0 or %I>100) v, count(%I) n, min(%I)::text mn, max(%I)::text mx from %I.%I', col,col,col,col,col,s,t) sql
  from cols where typname in ('numeric','int4','int2','int8','float8','float4') and col ~ '(pct|percent|percentage|progress|_share|completion_rate|weight$)'
), sc as (
  select 'SCORE' k, t, col, format('select 0 v, count(%I) n, min(%I)::text mn, max(%I)::text mx from %I.%I', col,col,col,s,t) sql
  from cols where typname in ('numeric','int4','int2','int8','float8','float4') and col ~ '(score|rating|_level$|readiness|risk|probability|confidence|similarity|_value$)' and col !~ '(_id$)'
), st as (
  select 'STATO_SCADUTO' k, a.t, a.col||'@'||b.col col,
   format('select count(*) filter (where upper(%I) in (''ACTIVE'',''IN_PROGRESS'',''OPEN'',''PENDING'',''ON_TRACK'',''AT_RISK'',''SCHEDULED'',''ASSIGNED'',''NOT_STARTED'',''ONGOING'',''PLANNED'',''SUBMITTED'',''DRAFT'',''VALID'',''CURRENT'') and %I < current_date - 30) v, count(*) n, null mn, string_agg(distinct %I, '','') mx from %I.%I', a.col, b.col, a.col, a.s, a.t) sql
  from cols a join cols b on a.oid=b.oid
  where a.col ~ '_status$' and a.typname in ('varchar','text') and b.typname in ('date','timestamptz') and b.col ~ '(end_date|_end$|ends_on|due_date|deadline|expires|expiry|end_at|effective_to|valid_to|target_date|period_end)'
), allq as (select * from pc union all select * from sc union all select * from st)
select k, t, col, v, n, mn, left(mx,90) mx from (
 select k,t,col,(xpath('/row/v/text()',x))[1]::text::bigint v,(xpath('/row/n/text()',x))[1]::text::bigint n,(xpath('/row/mn/text()',x))[1]::text mn,(xpath('/row/mx/text()',x))[1]::text mx
 from (select k,t,col,query_to_xml(sql,false,true,'') x from allq) z) y
where n>0 and (k<>'STATO_SCADUTO' or v>0) and (k<>'PCT' or v>0 or true)
order by k, t, col;
