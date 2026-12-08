\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
\set perim '(select blueprint_content_perimeter_uri from sys.sys_blueprint_content_perimeters where blueprint_content_perimeter_scheme=$$ESCO_COMPETENZA$$)'
-- competenze del catalogo comune con parole di altri settori: quante, e quante nel perimetro banca del datastore
select 'competenze altri settori', count(*), count(*) filter (where skill_esco_uri in :perim) from sys.sys_skills where skill_tenant_id is null and skill_name ~* '(edil|costruzion|cantier|agricol|raccolt|ortofrutt|coltiv|zootecn|allevament|pasticc|cucin|saldatur|carpent|muratur|idraulic|minerar|forestal|pesca|vendemm|macell)';
select 'esempi', skill_name from sys.sys_skills where skill_tenant_id is null and skill_name ~* '(edil|cantier|agricol|ortofrutt|pasticc|muratur|zootecn)' order by random() limit 12;
-- ricerca libera simulata: tre parole che un HR di banca cercherebbe
select 'ricerca', w, count(*) , count(*) filter (where skill_esco_uri in :perim) from sys.sys_skills, unnest(array['vendit','gestion','analisi','client','rischi']) w where skill_tenant_id is null and skill_name ilike '%'||w||'%' group by w order by w;
select 'esempi vendit fuori perimetro', skill_name from sys.sys_skills where skill_tenant_id is null and skill_name ilike '%vendit%' and (skill_esco_uri is null or skill_esco_uri not in :perim) order by random() limit 10;
-- ruoli fuori dal profilo RTL
select 'ruoli fuori profilo', jr.job_role_name from sys.sys_job_roles jr where jr.job_role_tenant_id is null and jr.job_role_code not in (select ct.blueprint_content_job_role_code from sys.sys_blueprint_content_job_roles ct join sys.sys_blueprint_activations a on a.blueprint_activation_variant_version_id = ct.blueprint_content_job_role_version_id where a.blueprint_activation_tenant_id = :rtl and a.blueprint_activation_status='ACTIVE') order by 2 limit 40;
-- moduli formativi e KPI di piattaforma: esempi
select 'moduli comuni', learning_module_title from sys.sys_learning_modules where learning_module_tenant_id is null order by random() limit 10;
select 'kpi comuni', kpi_definition_name from sys.sys_kpi_definitions where kpi_definition_tenant_id is null order by random() limit 12;
-- occupazioni ESCO: catalogo con vettore contro perimetro banca
select 'occupazioni ESCO', (select count(*) from sys.sys_esco_occupation_embeddings), (select count(*) from sys.sys_blueprint_content_perimeters where blueprint_content_perimeter_scheme='ESCO_OCCUPAZIONE');
select table_name, string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='sys' and table_name in ('sys_esco_occupation_embeddings','sys_compensation_bands','sys_position_compensation_profiles','sys_user_contracts','sys_succession_pools','sys_successor_candidates','sys_user_career_plans','sys_position_career_paths') group by 1;
