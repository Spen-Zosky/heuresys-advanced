-- DQ_20: incoerenze di data generiche su tutte le tabelle base di sys (sola lettura)
with cols as (
  select c.oid, n.nspname s, c.relname t, a.attname col, ty.typname
  from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped
  join pg_type ty on ty.oid=a.atttypid where n.nspname='sys' and c.relkind='r'
), dcols as (select * from cols where typname in ('date','timestamptz','timestamp')),
pairs as (
  select a.s, a.t, a.col ca, b.col cb from dcols a join dcols b on a.oid=b.oid and a.col<>b.col
  where b.col in (replace(a.col,'start','end'), replace(a.col,'_from','_to'), replace(a.col,'issued_date','expires_date'), replace(a.col,'opened','closed'), replace(a.col,'starts_on','ends_on'), replace(a.col,'hire_date','termination_date'), replace(a.col,'start_date','termination_date'), replace(a.col,'issued_date','expires_date'))
), q1 as (
  select 'INVERSIONE' k, s, t, ca||'>'||cb c, format('select count(*) filter (where %I > %I) v, count(*) filter (where %I is not null and %I is not null) n from %I.%I', ca, cb, ca, cb, s, t) sql from pairs
), fut as (
  select 'FUTURO' k, s, t, col c, format('select count(*) filter (where %I > now() + interval ''1 day'') v, count(%I) n from %I.%I', col, col, s, t) sql
  from dcols where col ~ '(_at$|occurred|issued|hire_date|birth|completed|submitted|started|actual|recorded|measured|taken|decided|signed|_on$|_date$|period_start)'
   and col !~ '(expire|due|deadline|schedul|planned|next|target|_end|ends|valid|until|effective_to|_to$|remind|review_date|follow|probation|retention|start_date|effective_from|starts_on|deadline|renewal|closes|cutoff|window|reminder|horizon|forecast|payment_date|eligib)'
), subj as (
  select distinct on (oid) oid, s, t, col from cols where col ~ '_user_id$' and col !~ '(created|updated|approv|review|assessor|author|manager|facilitator|mentor|requested|performed|assigned|decided|owner|calibrat|finaliz|acting|delegat|evaluator|interview|reporter|actor|approver|by_)' and t not in ('sys_users') order by oid, length(col)
), prima as (
  select 'PRIMA_ASSUNZIONE' k, d.s, d.t, d.col c, format('select count(*) filter (where x.%I::date < e.user_employment_hire_date) v, count(x.%I) n from %I.%I x join sys.sys_user_employment e on e.user_employment_user_id=x.%I', d.col, d.col, d.s, d.t, su.col) sql
  from dcols d join subj su on su.oid=d.oid
  where d.t !~ '(professional_exp|education|demographics|family|identity|address|bank|auth|consent|preference|candidate|profile_emb)' and d.col !~ '(created_at|updated_at|deleted|expire|birth|valid|due|deadline|_to$|_end)'
), allq as (select * from q1 union all select * from fut union all select * from prima)
select k, t, c, (xpath('/row/v/text()',x))[1]::text v, (xpath('/row/n/text()',x))[1]::text n
from (select k, t, c, query_to_xml(sql, false, true, '') x from allq) z
where (xpath('/row/v/text()',x))[1]::text::bigint > 0
order by k, t, c;
