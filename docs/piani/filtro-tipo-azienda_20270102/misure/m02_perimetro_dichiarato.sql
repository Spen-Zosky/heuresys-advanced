\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
-- quale versione porta il perimetro dichiarato, e di quale variante
select 'pacchetto', f.blueprint_family_code, v.blueprint_variant_code, vv.blueprint_variant_version_status, p.blueprint_content_package_perimeter_status, (vv.blueprint_variant_version_id = (select blueprint_activation_variant_version_id from sys.sys_blueprint_activations where blueprint_activation_tenant_id = :rtl and blueprint_activation_status='ACTIVE' limit 1)) as e_la_versione_di_rtl
  from sys.sys_blueprint_content_packages p
  join sys.sys_blueprint_variant_versions vv on vv.blueprint_variant_version_id = p.blueprint_content_package_version_id
  join sys.sys_blueprint_variants v on v.blueprint_variant_id = vv.blueprint_variant_version_variant_id
  join sys.sys_blueprint_families f on f.blueprint_family_id = v.blueprint_variant_family_id;
select 'versioni della variante RTL', vv.blueprint_variant_version_status, count(*) from sys.sys_blueprint_variant_versions vv join sys.sys_blueprint_activations a on a.blueprint_activation_variant_id = vv.blueprint_variant_version_variant_id where a.blueprint_activation_tenant_id = :rtl group by 2;
-- copertura: le competenze che RTL usa stanno nel perimetro dichiarato?
with usate as (select distinct s.skill_esco_uri u, s.skill_tenant_id t from sys.sys_skills s where s.skill_id in (select user_skill_skill_id from sys.sys_user_skills where user_skill_tenant_id = :rtl union select skill_id from sys.sys_position_skill_requirements where position_skill_requirement_tenant_id = :rtl))
select 'competenze usate da RTL', count(*), count(*) filter (where t is not null) as proprie, count(*) filter (where t is null and u in (select blueprint_content_perimeter_uri from sys.sys_blueprint_content_perimeters where blueprint_content_perimeter_scheme='ESCO_COMPETENZA')) as nel_perimetro, count(*) filter (where t is null and u is null) as senza_uri from usate;
select 'perimetro ESCO_COMPETENZA usate_dal_modello', blueprint_content_perimeter_used_by_model, count(*) from sys.sys_blueprint_content_perimeters where blueprint_content_perimeter_scheme='ESCO_COMPETENZA' group by 2;
-- flag is_global contro tenant nullo
select 'learning_paths', learning_path_is_global, learning_path_tenant_id is null, count(*) from sys.sys_learning_paths group by 2,3;
select 'career_paths', career_path_is_global, career_path_tenant_id is null, count(*) from sys.sys_career_paths group by 2,3;
select 'learning_modules', learning_module_is_global, learning_module_tenant_id is null, count(*) from sys.sys_learning_modules group by 2,3;
select 'skills', skill_is_global, skill_tenant_id is null, count(*) from sys.sys_skills group by 2,3;
-- ruoli professionali: profilo RTL (blueprint job roles) contro usati
select 'ruoli nel profilo RTL', count(distinct ct.blueprint_content_job_role_code) from sys.sys_blueprint_content_job_roles ct join sys.sys_blueprint_activations a on a.blueprint_activation_variant_version_id = ct.blueprint_content_job_role_version_id where a.blueprint_activation_tenant_id = :rtl and a.blueprint_activation_status='ACTIVE';
-- famiglie dei ruoli di catalogo
select 'famiglie ruoli', jf.job_family_code, count(*) from sys.sys_job_roles jr left join sys.sys_job_families jf on jf.job_family_id = jr.job_role_family_id group by 2 order by 3 desc;
