\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
select 'attivazioni', a.blueprint_activation_status, v.blueprint_variant_code, a.blueprint_activation_variant_version_id is not null as versione_fissata, (select string_agg(distinct p.blueprint_content_package_perimeter_status, ',') from sys.sys_blueprint_content_packages p where p.blueprint_content_package_version_id = a.blueprint_activation_variant_version_id) from sys.sys_blueprint_activations a join sys.sys_blueprint_variants v on v.blueprint_variant_id=a.blueprint_activation_variant_id where a.blueprint_activation_tenant_id = :rtl;
select 'perimetri per schema', blueprint_content_perimeter_scheme, count(*) from sys.sys_blueprint_content_perimeters group by 2 order by 2;
select 'pacchetti perimetro', blueprint_content_package_perimeter_status, count(*) from sys.sys_blueprint_content_packages group by 2;
select 'skills', count(*) filter (where skill_tenant_id is null), count(*) filter (where skill_tenant_id = :rtl), count(*) from sys.sys_skills;
select 'skills usate RTL (persone)', count(distinct user_skill_skill_id) from sys.sys_user_skills where user_skill_tenant_id = :rtl;
select 'skills richieste posizioni RTL', count(distinct skill_id) from sys.sys_position_skill_requirements where position_skill_requirement_tenant_id = :rtl;
select 'skills usate RTL unione', count(*) from (select user_skill_skill_id s from sys.sys_user_skills where user_skill_tenant_id = :rtl union select skill_id from sys.sys_position_skill_requirements where position_skill_requirement_tenant_id = :rtl) x;
select 'job_roles', count(*) filter (where job_role_tenant_id is null), count(*) filter (where job_role_tenant_id = :rtl), count(*) from sys.sys_job_roles;
select 'job_roles usati posizioni RTL', count(distinct position_job_role_id) from sys.sys_positions where position_tenant_id = :rtl and position_is_active;
select 'learning_modules', count(*) filter (where learning_module_tenant_id is null), count(*) filter (where learning_module_tenant_id = :rtl) from sys.sys_learning_modules;
select 'learning_paths', count(*) filter (where learning_path_tenant_id is null), count(*) filter (where learning_path_tenant_id = :rtl) from sys.sys_learning_paths;
select 'career_paths', count(*) filter (where career_path_tenant_id is null), count(*) filter (where career_path_tenant_id = :rtl) from sys.sys_career_paths;
select 'kpi_definitions', count(*) filter (where kpi_definition_tenant_id is null), count(*) filter (where kpi_definition_tenant_id = :rtl) from sys.sys_kpi_definitions;
select 'esco occupazioni con vettore', count(*) from sys.sys_esco_occupation_embeddings;
select 'occupation_classifications', count(*) from sys.sys_occupation_classifications;
select 'posizioni RTL attive', count(*), count(position_esco_occupation_uri) from sys.sys_positions where position_tenant_id = :rtl and position_is_active;
