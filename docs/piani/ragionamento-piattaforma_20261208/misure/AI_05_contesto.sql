\set t '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
select 'K valore decisioni' m, valore_evento_tipo, valore_evento_decisione_codice, valore_evento_superficie_tipo, count(*) from audit.valore_eventi where valore_evento_tenant_id=:'t' and valore_evento_tipo<>'USO' group by 2,3,4 order by 5 desc limit 15;
select 'L strade' m, question_route_route, count(*) from sys.sys_assistant_question_routes group by 2;
select 'L2 proposte biblioteca' m, count(*) from sys.sys_assistant_knowledge_proposals;
select 'M conversazioni' m, agent_conversation_agent_code, count(*), count(distinct agent_conversation_user_id) persone from sys.sys_agent_conversations where agent_conversation_tenant_id=:'t' group by 2;
select 'N evidenze fonte' m, user_skill_evidence_source, count(*), count(user_skill_evidence_declared_proficiency) con_livello from sys.sys_user_skill_evidence where user_skill_evidence_tenant_id=:'t' group by 2 order by 3 desc;
select 'N2 evidenze livello' m, user_skill_evidence_declared_proficiency, count(*) from sys.sys_user_skill_evidence where user_skill_evidence_tenant_id=:'t' group by 2 order by 2;
select 'O tabelle requisiti' m, table_name from information_schema.tables where table_schema='sys' and (table_name ilike '%requirement%' or table_name ilike '%position_skill%' or table_name ilike '%job_role_skill%');
select 'P obiettivi carriera' m, count(*) from sys.sys_user_target_positions;
select 'P2 piani carriera' m, count(*) from sys.sys_user_career_plans;
select 'Q segnali soggetto persona' m, agent_signal_subject_type, agent_signal_recipient_basis, count(*) from sys.sys_agent_signals where agent_signal_tenant_id=:'t' group by 2,3;
