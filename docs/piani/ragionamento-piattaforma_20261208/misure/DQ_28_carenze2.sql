\set T '''86ba7a65-217f-48ba-8ce5-5c09b40a66b0'''
select 'obblighi blueprint' k, string_agg(blueprint_content_obligation_name, '; ') v from sys.sys_blueprint_content_obligations;
select 'certificazioni' k, string_agg(n||'('||c||', scad '||s||')', '; ' order by c desc) from (select user_certification_name n, count(*) c, count(user_certification_expires_date) s from sys.sys_user_certifications where user_certification_tenant_id=:T group by 1) x;
select 'cert scadute' k, count(*) from sys.sys_user_certifications where user_certification_tenant_id=:T and user_certification_expires_date < current_date;
select 'esperienze: industrie' k, string_agg(i||':'||c, ', ' order by c desc) from (select coalesce(user_prof_exp_industry,'NULL') i, count(*) c from sys.sys_user_professional_experiences where user_prof_exp_tenant_id=:T group by 1) x;
select 'istruzione: titoli' k, string_agg(i||':'||c, ', ' order by c desc) from (select coalesce(user_education_degree,'NULL') i, count(*) c from sys.sys_user_education_records where user_education_tenant_id=:T group by 1) x;
select 'eventi exit' k, count(*) from sys.sys_employment_exit_assessments;
select 'unita: control_function' k, string_agg(coalesce(organization_unit_control_function::text,'NULL')||':'||c, ',') from (select organization_unit_control_function, count(*) c from sys.sys_organization_units where organization_unit_tenant_id=:T and organization_unit_is_active group by 1) x;
select 'branches: regulatory_zone/opening' k, count(branch_regulatory_zone)||'/'||count(branch_opening_hours)||'/'||count(*) from sys.sys_branches where branch_tenant_id=:T;
select 'kpi definizioni RTL per categoria' k, left(string_agg(kpi_definition_name, '; '),600) from sys.sys_kpi_definitions where kpi_definition_tenant_id=:T and kpi_definition_name ~* '(raccolta|impieghi|ricav|margin|npl|clienti|reclam|cross|aum|deposit|prestit|mutu|crediti deteriorati|cost)';
