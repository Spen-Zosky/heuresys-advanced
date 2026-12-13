-- DB_00: catalogo delle tabelle sys con righe stimate e colonne chiave (tenant, user, position, unit)
select t.relname as tab, t.n_live_tup as righe,
  bool_or(c.column_name='tenant_id') as ten,
  string_agg(distinct c.column_name, ',') filter (where c.column_name in ('user_id','employee_id','person_id','position_id','unit_id','organization_unit_id','org_unit_id','candidate_user_id','assignee_user_id','owner_user_id','subject_user_id','evaluated_user_id','mentee_user_id','mentor_user_id')) as chiavi
from pg_stat_user_tables t
join information_schema.columns c on c.table_schema=t.schemaname and c.table_name=t.relname
where t.schemaname='sys'
group by 1,2 order by 1;
