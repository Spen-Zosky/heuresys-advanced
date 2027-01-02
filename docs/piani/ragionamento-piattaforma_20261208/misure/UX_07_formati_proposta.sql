-- UX-07: cinque forme di «cosa fare» e quanto sono complete; a chi arrivano i segnali
\set rtl '(select tenant_id from sys.sys_tenancies where tenant_code=$$RTL_BANK$$)'
select 'segnali agenti' forma, count(*) totale, count(*) filter (where agent_signal_status='OPEN') aperti, count(agent_signal_feedback) con_giudizio, count(distinct agent_signal_recipient_user_id) destinatari, count(distinct agent_signal_signaler_code) segnalatori from sys.sys_agent_signals where agent_signal_tenant_id=:rtl
union all select 'interventi cockpit', count(*), count(*) filter (where cockpit_intervention_status in ('QUEUED','PROPOSED','PENDING')), count(cockpit_intervention_outcome_note), count(distinct cockpit_intervention_decided_by), count(distinct cockpit_intervention_agent_code) from sys.sys_cockpit_interventions where cockpit_intervention_tenant_id=:rtl
union all select 'proposte assistente', count(*), count(*) filter (where agent_proposal_status='PENDING'), count(agent_proposal_reject_reason), null, count(distinct agent_proposal_tool) from sys.sys_agent_proposals;
select s.agent_signal_recipient_basis base, s.agent_signal_domain dominio, count(*) segnali, count(distinct s.agent_signal_recipient_user_id) persone
from sys.sys_agent_signals s where s.agent_signal_tenant_id=:rtl group by 1,2 order by 3 desc limit 12;
-- segnali ricevuti dalle quattro persone campione
select u.user_last_name||', '||u.user_first_name persona, count(s.*) segnali_ricevuti
from sys.sys_users u left join sys.sys_agent_signals s on s.agent_signal_recipient_user_id=u.user_id
where u.user_tenant_id=:rtl and (u.user_last_name, u.user_first_name) in (('Marchetti','Federica'),('Conti','Valentina'),('Costa','Cristina'),('Amato','Gabriele')) group by 1 order by 1;
