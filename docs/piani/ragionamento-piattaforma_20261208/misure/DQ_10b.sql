-- DQ_10: censimento per tabella (sola lettura, SQL dinamico via query_to_xml). Parametro: filtro su schema/nome in fondo (:'flt')
with tabs as (
  select c.oid, n.nspname s, c.relname t, c.relkind k
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('sys','audit','staging','reference_sync') and c.relkind in ('r','v','m','p') and not c.relispartition
), cols as (
  select a.attrelid oid, a.attname col, a.attnum, format_type(a.atttypid,a.atttypmod) typ, ty.typname, a.attnotnull nn
  from pg_attribute a join pg_type ty on ty.oid=a.atttypid where a.attnum>0 and not a.attisdropped
), fkc as (
  select distinct k.conrelid oid, a.attname col from pg_constraint k join pg_attribute a on a.attrelid=k.conrelid and a.attnum=any(k.conkey) where k.contype='f'
), pkc as (
  select distinct k.conrelid oid, a.attname col from pg_constraint k join pg_attribute a on a.attrelid=k.conrelid and a.attnum=any(k.conkey) where k.contype in ('p')
), chk as (
  select distinct k.conrelid oid, a.attname col from pg_constraint k join pg_attribute a on a.attrelid=k.conrelid and a.attnum=any(k.conkey) where k.contype='c'
), tcol as (
  select distinct on (oid) oid, col from cols where col ~ '(^|_)tenant_id$' and typname='uuid' order by oid, length(col)
), par as ( -- tenant tramite un genitore (FK a una colonna) per le tabelle senza colonna tenant
  select distinct on (k.conrelid) k.conrelid oid, a.attname fcol, pn.nspname ps, pc.relname pt, pa.attname pcol, tc.col ptc
  from pg_constraint k join pg_attribute a on a.attrelid=k.conrelid and a.attnum=k.conkey[1]
  join pg_class pc on pc.oid=k.confrelid join pg_namespace pn on pn.oid=pc.relnamespace
  join pg_attribute pa on pa.attrelid=k.confrelid and pa.attnum=k.confkey[1]
  join tcol tc on tc.oid=k.confrelid
  where k.contype='f' and array_length(k.conkey,1)=1 and k.conrelid not in (select oid from tcol) and a.attname !~ '(_by$|created|updated|deleted|approved|reviewed|actor)'
  order by k.conrelid, (pc.relname='sys_users') desc, pc.relname
), idnofk as (
  select c.oid, c.col,
    case when c.col ~ '_user_id$' then 'sys.sys_users|user_id'
         when c.col ~ '(^|_)position_id$' then 'sys.sys_positions|position_id'
         when c.col ~ 'organization_unit_id$' then 'sys.sys_organization_units|organization_unit_id'
         when c.col ~ 'job_role_id$' then 'sys.sys_job_roles|job_role_id'
         when c.col ~ '(^|_)skill_id$' then 'sys.sys_skills|skill_id'
         when c.col ~ '(^|_)tenant_id$' then 'sys.sys_tenancies|tenant_id'
         when c.col ~ '(^|_)goal_id$' then 'sys.sys_goals|goal_id'
         when c.col ~ 'review_cycle_id$' then 'sys.sys_review_cycles|review_cycle_id'
         when c.col ~ 'learning_module_id$' then 'sys.sys_learning_modules|learning_module_id'
         when c.col ~ '(^|_)project_id$' then 'sys.sys_projects|project_id'
         when c.col ~ 'kpi_definition_id$' then 'sys.sys_kpi_definitions|kpi_definition_id'
         when c.col ~ 'tenant_process_id$' then 'sys.sys_tenant_processes|tenant_process_id'
         when c.col ~ '(^|_)team_id$' then 'sys.sys_teams|team_id' end tgt
  from cols c join tabs tb on tb.oid=c.oid
  where tb.k in ('r','p') and c.col ~ '_id$' and c.typname in ('uuid','int4','int8','int2')
    and not exists (select 1 from fkc f where f.oid=c.oid and f.col=c.col)
    and not exists (select 1 from pkc p where p.oid=c.oid and p.col=c.col)
), crit as ( -- colonne che contano: nullable, non testo libero/metadati/date di chiusura
  select c.oid, c.col from cols c where not c.nn and c.typname not in ('jsonb','json','bytea','vector','tsvector')
   and c.col !~ '(description|notes?$|comment|metadata|deleted|archived|revoked|_en$|_it$|_by$|reason|payload|url|icon|color|attachment|tags|_end|ended|closed|expire|valid_to|_to$|until|completed|approved|rejected|cancel|terminat|last_|_hash|error|token|secret|label|alias|translation|parent)'
), cat as ( -- campi categorici RD-08
  select c.oid, c.col, exists(select 1 from chk k where k.oid=c.oid and k.col=c.col) has_chk from cols c join tabs tb on tb.oid=c.oid
  where tb.k in ('r','p') and c.typname in ('varchar','text','bpchar')
    and c.col ~ '(status|_type|kind|_level|category|_mode|_state|_band|severity|priority|outcome|_source|_scope|channel|frequency|direction|_method|_tier|_phase|_stage|_trend|_class)$'
    and (c.typ !~ '\(\d+\)' or substring(c.typ from '\((\d+)\)')::int <= 64)
), txt as (
  select c.oid, c.col from cols c where c.typname in ('text','varchar')
   and c.col ~ '(description|comment|notes?$|feedback|strength|weakness|summary|reason|rationale|justification|narrative|message|motivation|explanation|answer|_text$|improvement|aspiration|development_plan)'
), dts as (
  select c.oid, c.col from cols c where c.typname in ('date','timestamptz','timestamp') and c.col !~ '(created_at|updated_at|deleted|expire|valid_to|_end|until|_to$|due|target|planned|scheduled|next_)'
), jb as (select c.oid, c.col from cols c where c.typname in ('jsonb','json','text') and c.col ~ '(metadata|payload|source|attributes|extra|data$|details|context)')
, q as (
  select tb.*, tc.col tcol, p.fcol, p.ps, p.pt, p.pcol, p.ptc,
   (select count(*) from fkc f where f.oid=tb.oid) nfkcols,
   (select count(*) from pg_constraint k where k.conrelid=tb.oid and k.contype='f') nfk,
   has_table_privilege(tb.oid,'SELECT') priv,
   (select string_agg(i.col||case when i.tgt is null then '' else '>'||split_part(i.tgt,'|',1) end, ',' order by i.col) from idnofk i where i.oid=tb.oid) idlist,
   (select count(*) from idnofk i where i.oid=tb.oid) nid,
   (select count(*) from cat where cat.oid=tb.oid) ncat, (select count(*) from cat where cat.oid=tb.oid and has_chk) ncatchk,
   (select string_agg(col, ',') from cat where cat.oid=tb.oid and not has_chk) catnochk,
   exists(select 1 from cols c where c.oid=tb.oid and c.col='created_at') hasc
  from tabs tb left join tcol tc on tc.oid=tb.oid left join par p on p.oid=tb.oid
), d as (
  select q.*, format('select count(*) n, %s r, %s mc, %s md, %s nh, %s orf, %s leg, %s dup from %I.%I x %s',
    case when tcol is not null then format('count(*) filter (where x.%I=%L)', tcol, '86ba7a65-217f-48ba-8ce5-5c09b40a66b0')
         when pt is not null then format('count(*) filter (where p.%I=%L)', ptc, '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') else 'null::bigint' end,
    case when hasc then 'max(x.created_at)::date' else 'null::date' end,
    coalesce((select 'greatest('||string_agg(format('max(x.%I) filter (where x.%I<=now())', dd.col, dd.col), ',')||')::date' from dts dd where dd.oid=q.oid),'null::date'),
    coalesce((select 'concat_ws('','','||string_agg(format('case when count(*)>=5 and count(x.%I)<0.2*count(*) then %L end', cr.col, cr.col), ',')||')' from crit cr where cr.oid=q.oid),'null::text'),
    coalesce((select string_agg(format('count(*) filter (where x.%I is not null and not exists (select 1 from %s z where z.%I::text=x.%I::text))', i.col, split_part(i.tgt,'|',1), split_part(i.tgt,'|',2), i.col),'+') from idnofk i where i.oid=q.oid and i.tgt is not null),'null::bigint'),
    coalesce((select string_agg(format('count(*) filter (where x.%I::text ~* %L)', j.col, '(legacy|heuresys.?evo|\yevo_)'),'+') from jb j where j.oid=q.oid),'null::bigint'),
    coalesce((select 'concat_ws('','','||string_agg(format('case when count(x.%I)>=20 and count(distinct x.%I)<0.2*count(x.%I) then %L||''(''||count(distinct x.%I)||''/''||count(x.%I)||'')'' end', t.col,t.col,t.col,t.col,t.col,t.col), ',')||')' from txt t where t.oid=q.oid),'null::text'),
    s, t,
    case when tcol is null and pt is not null then format('left join %I.%I p on p.%I=x.%I', ps, pt, pcol, fcol) else '' end) sql
  from q
)
select s, t, k, ten, nfk, nid, idlist, chk, catnochk,
  (xpath('/row/n/text()',x))[1]::text n, (xpath('/row/r/text()',x))[1]::text r, (xpath('/row/mc/text()',x))[1]::text mc, (xpath('/row/md/text()',x))[1]::text md,
  (xpath('/row/nh/text()',x))[1]::text nh, (xpath('/row/orf/text()',x))[1]::text orf, (xpath('/row/leg/text()',x))[1]::text leg, (xpath('/row/dup/text()',x))[1]::text dup
from (select s, t, k, coalesce(tcol, case when pt is not null then 'via:'||pt||'.'||fcol end,'-') ten, nfk, nid, idlist, ncatchk||'/'||ncat chk, catnochk,
  case when priv then query_to_xml(sql, false, true, '') end x from d
  where (s='sys' and k in ('r','p') and t >= 'sys_l')) z
order by s, t;
