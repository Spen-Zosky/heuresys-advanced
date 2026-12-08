-- Giro 0: fascicolo dei fatti per persona del campione, dal database di produzione in SOLA LETTURA.
-- Una riga per persona: user_id <TAB> json. Lo divide in file strumenti/fatti.py.
with recursive c(uid) as (select (value->>'uid')::uuid from json_array_elements(:'piano'::json)),
pa as (select distinct on (a.user_position_assignment_user_id) a.user_position_assignment_user_id uid, a.user_position_assignment_position_id pid,
         a.user_position_assignment_start_date dal, p.position_organization_unit_id ou
  from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id join c on c.uid=a.user_position_assignment_user_id
  where a.user_position_assignment_status='ACTIVE' and (a.user_position_assignment_end_date is null or a.user_position_assignment_end_date>=current_date)
  order by a.user_position_assignment_user_id, (a.user_position_assignment_kind='PRIMARY') desc, a.user_position_assignment_start_date desc),
catena as (
  select pa.uid, o.organization_unit_id ou, o.organization_unit_parent_id par, 0 d from pa join sys.sys_organization_units o on o.organization_unit_id=pa.ou
  union all
  select k.uid, o.organization_unit_id, o.organization_unit_parent_id, k.d+1 from catena k join sys.sys_organization_units o on o.organization_unit_id=k.par where k.d<12),
sotto as (
  select o.organization_unit_manager_user_id uid, o.organization_unit_id ou, 0 d from sys.sys_organization_units o join c on c.uid=o.organization_unit_manager_user_id where o.organization_unit_is_active
  union all
  select s.uid, o.organization_unit_id, s.d+1 from sotto s join sys.sys_organization_units o on o.organization_unit_parent_id=s.ou where o.organization_unit_is_active and s.d<12)
select c.uid, json_build_object(
 'user_id', u.user_id, 'nome', u.user_last_name||', '||u.user_first_name, 'stato', u.user_status, 'letto_il', now(),
 'impiego', (select json_build_object('assunzione', e.user_employment_hire_date, 'anzianita_dal', e.user_employment_seniority_date, 'livello_impiego', e.user_employment_pay_scale_level,
    'gruppo', e.user_employment_pay_scale_group, 'retribuzione_impiego', e.user_employment_salary, 'part_time_pct', e.user_employment_work_schedule_pct, 'stato', e.user_employment_status)
    from sys.sys_user_employment e where e.user_employment_user_id=c.uid order by e.updated_at desc limit 1),
 'contratti', (select json_agg(json_build_object('tipo', k.user_contract_type, 'dal', k.user_contract_start_date, 'al', k.user_contract_end_date, 'ccnl', k.user_contract_ccnl_type,
    'livello', k.user_contract_ccnl_level, 'ral', k.user_contract_gross_annual_salary, 'ore', k.user_contract_work_hours_weekly, 'mansione', k.user_contract_job_title, 'stato', k.user_contract_status) order by k.user_contract_start_date)
    from sys.sys_user_contracts k where k.user_contract_user_id=c.uid),
 'posizione', (select json_build_object('position_id', p.position_id, 'codice', p.position_code, 'titolo', p.position_title, 'ruolo', jr.job_role_name, 'seniority_ruolo', jr.job_role_seniority_level,
    'criticita', p.position_criticality, 'peso_economico', p.position_economic_weight, 'esco', p.position_esco_occupation_uri, 'dal', pa.dal,
    'anni_in_posizione', round(((current_date-pa.dal)/365.25)::numeric,1),
    'unita', o.organization_unit_name, 'tipo_unita', o.organization_unit_type, 'funzione_controllo', o.organization_unit_control_function,
    'riporta_a_posizione', rp.position_title, 'titolare_riporto', (select ru.user_last_name||', '||ru.user_first_name from sys.sys_user_position_assignments ra join sys.sys_users ru on ru.user_id=ra.user_position_assignment_user_id
        where ra.user_position_assignment_position_id=rp.position_id and ra.user_position_assignment_status='ACTIVE' limit 1),
    'fascia', (select json_build_object('codice', b.compensation_band_code, 'nome', b.compensation_band_name, 'min', b.compensation_band_min_eur, 'punto_medio', b.compensation_band_mid_eur, 'max', b.compensation_band_max_eur, 'peso_profilo', pcp.economic_weight)
        from sys.sys_position_compensation_profiles pcp join sys.sys_compensation_bands b on b.compensation_band_id=pcp.compensation_band_id where pcp.position_id=p.position_id limit 1),
    'rilevanza_successione', (select json_build_object('critica', r.is_critical, 'orizzonte', r.readiness_horizon) from sys.sys_position_succession_relevance r where r.position_id=p.position_id limit 1))
    from pa join sys.sys_positions p on p.position_id=pa.pid left join sys.sys_job_roles jr on jr.job_role_id=p.position_job_role_id
    left join sys.sys_organization_units o on o.organization_unit_id=p.position_organization_unit_id left join sys.sys_positions rp on rp.position_id=p.position_reports_to_position_id where pa.uid=c.uid),
 'catena_unita', (select json_agg(json_build_object('livello', k.d, 'unita', o.organization_unit_name, 'tipo', o.organization_unit_type, 'responsabile', mu.user_last_name||', '||mu.user_first_name) order by k.d)
    from catena k join sys.sys_organization_units o on o.organization_unit_id=k.ou left join sys.sys_users mu on mu.user_id=o.organization_unit_manager_user_id where k.uid=c.uid),
 'incarichi', (select json_agg(json_build_object('posizione', p.position_title, 'unita', o.organization_unit_name, 'tipo', a.user_position_assignment_kind, 'dal', a.user_position_assignment_start_date,
    'al', a.user_position_assignment_end_date, 'stato', a.user_position_assignment_status, 'origine', a.origine_dato) order by a.user_position_assignment_start_date)
    from sys.sys_user_position_assignments a join sys.sys_positions p on p.position_id=a.user_position_assignment_position_id left join sys.sys_organization_units o on o.organization_unit_id=p.position_organization_unit_id
    where a.user_position_assignment_user_id=c.uid),
 'valutazioni', (select json_agg(json_build_object('ciclo', rc.review_cycle_name, 'dal', r.review_period_start, 'al', r.review_period_end, 'tipo', r.review_type, 'stato', r.review_status,
    'complessivo', r.review_overall_rating, 'potenziale', r.review_potential_rating, 'obiettivi', r.review_goal_achievement_rating, 'competenze', r.review_competency_rating,
    'autovalutazione', r.review_self_rating, 'calibrato', r.review_calibrated_rating, 'box_performance', r.review_performance_box, 'box_potenziale', r.review_potential_box,
    'valutatore', vu.user_last_name||', '||vu.user_first_name, 'punti_di_forza', r.review_strengths, 'da_migliorare', r.review_areas_for_improvement, 'commento_capo', r.review_manager_comments,
    'commento_persona', r.review_employee_comments, 'piano_sviluppo', r.review_development_plan, 'aspirazioni', r.review_career_aspirations, 'azioni', r.review_recommended_actions) order by r.review_period_end)
    from sys.sys_performance_reviews r left join sys.sys_review_cycles rc on rc.review_cycle_id=r.review_cycle_id left join sys.sys_users vu on vu.user_id=r.review_reviewer_user_id where r.review_subject_user_id=c.uid),
 'obiettivi', (select json_agg(json_build_object('titolo', g.goal_title, 'tipo', g.goal_type, 'categoria', g.goal_category, 'priorita', g.goal_priority, 'stato', g.goal_status, 'avanzamento', g.goal_progress_percent,
    'peso', g.goal_weight, 'inizio', g.goal_start_date, 'scadenza', g.goal_due_date, 'completato_il', g.goal_completed_at, 'scaduto_aperto', (g.goal_due_date<current_date and g.goal_status not in ('COMPLETED','CANCELLED'))) order by g.goal_due_date)
    from sys.sys_goals g where g.goal_subject_user_id=c.uid),
 'kpi_misure', (select json_agg(json_build_object('kpi', d.kpi_definition_name, 'unita_misura', coalesce(m.kpi_measurement_unit, d.kpi_definition_unit), 'polarita', d.kpi_definition_polarity, 'dal', m.kpi_measurement_period_start,
    'al', m.kpi_measurement_period_end, 'valore', m.kpi_measurement_value, 'fonte', m.kpi_measurement_source,
    'obiettivo', (select t.kpi_target_target_value from sys.sys_kpi_targets t where t.kpi_target_kpi_id=m.kpi_measurement_kpi_id and (t.kpi_target_user_id=c.uid or t.kpi_target_position_id=m.kpi_measurement_position_id)
        and t.kpi_target_period_start<=m.kpi_measurement_period_end and t.kpi_target_period_end>=m.kpi_measurement_period_start order by (t.kpi_target_user_id=c.uid) desc limit 1)) order by d.kpi_definition_name, m.kpi_measurement_period_start)
    from sys.sys_kpi_measurements m join sys.sys_kpi_definitions d on d.kpi_definition_id=m.kpi_measurement_kpi_id where m.kpi_measurement_user_id=c.uid),
 'kpi_evidenze', (select json_agg(json_build_object('kpi', d.kpi_definition_name, 'dal', e.user_kpi_evidence_period_start, 'al', e.user_kpi_evidence_period_end, 'misurato', e.user_kpi_evidence_measured_value, 'obiettivo', e.user_kpi_evidence_target_value) order by e.user_kpi_evidence_period_start)
    from sys.sys_user_kpi_evidence e join sys.sys_kpi_definitions d on d.kpi_definition_id=e.user_kpi_evidence_kpi_id where e.user_kpi_evidence_user_id=c.uid),
 'kpi_valutati', (select json_agg(json_build_object('kpi', d.kpi_definition_name, 'dal', x.kpi_assessment_result_period_start, 'al', x.kpi_assessment_result_period_end, 'punteggio', x.kpi_assessment_result_score) order by x.kpi_assessment_result_period_start)
    from sys.sys_kpi_assessment_results x join sys.sys_kpi_definitions d on d.kpi_definition_id=x.kpi_assessment_result_kpi_id where x.kpi_assessment_result_user_id=c.uid),
 'competenze', (select json_agg(json_build_object('competenza', s.skill_name, 'tipo', s.skill_kind, 'livello', us.user_skill_proficiency, 'anni', us.user_skill_years_experience, 'primaria', us.user_skill_is_primary,
    'verificata', us.user_skill_is_verified, 'fonte', us.user_skill_source, 'confidenza', us.user_skill_confidence, 'ultimo_uso', us.user_skill_last_used_on,
    'richiesta_dalla_posizione', (select json_build_object('livello', q.required_proficiency, 'peso', q.weight, 'criticita', q.criticality) from pa join sys.sys_position_skill_requirements q on q.position_id=pa.pid and q.skill_id=us.user_skill_skill_id where pa.uid=c.uid limit 1)) order by s.skill_name)
    from sys.sys_user_skills us join sys.sys_skills s on s.skill_id=us.user_skill_skill_id where us.user_skill_user_id=c.uid),
 'requisiti_posizione', (select json_agg(json_build_object('competenza', s.skill_name, 'livello_richiesto', q.required_proficiency, 'peso', q.weight, 'criticita', q.criticality,
    'livello_persona', (select us.user_skill_proficiency from sys.sys_user_skills us where us.user_skill_user_id=c.uid and us.user_skill_skill_id=q.skill_id limit 1)) order by q.weight desc nulls last, s.skill_name)
    from pa join sys.sys_position_skill_requirements q on q.position_id=pa.pid join sys.sys_skills s on s.skill_id=q.skill_id where pa.uid=c.uid),
 'lacune_registrate', (select json_agg(json_build_object('competenza', s.skill_name, 'richiesto', g.learning_gap_required_proficiency, 'attuale', g.learning_gap_current_proficiency, 'gravita', g.learning_gap_severity, 'rilevata_il', g.learning_gap_detected_at))
    from sys.sys_learning_gaps g left join sys.sys_skills s on s.skill_id=g.learning_gap_skill_id where g.learning_gap_user_id=c.uid),
 'formazione_assegnata', (select json_agg(json_build_object('modulo', coalesce(m.learning_module_title, m2.learning_module_title), 'percorso', lp.learning_path_name, 'obbligatoria', a.user_learning_assignment_is_mandatory,
    'scadenza', a.user_learning_assignment_deadline, 'stato', a.user_learning_assignment_status, 'scaduta_aperta', (a.user_learning_assignment_deadline<current_date and a.user_learning_assignment_status<>'COMPLETED')) order by a.user_learning_assignment_deadline)
    from sys.sys_user_learning_assignments a left join sys.sys_learning_modules m on m.learning_module_id=a.user_learning_assignment_module_id
    left join sys.sys_training_initiatives ti on ti.training_initiative_id=a.user_learning_assignment_initiative_id left join sys.sys_learning_modules m2 on m2.learning_module_id=ti.training_initiative_module_id
    left join sys.sys_learning_paths lp on lp.learning_path_id=a.user_learning_assignment_path_id where a.user_learning_assignment_user_id=c.uid),
 'formazione_fatta', (select json_agg(json_build_object('modulo', m.learning_module_title, 'completata_il', e.user_learning_evidence_completed_at, 'punteggio', e.user_learning_evidence_score) order by e.user_learning_evidence_completed_at)
    from sys.sys_user_learning_evidence e left join sys.sys_learning_modules m on m.learning_module_id=e.user_learning_evidence_module_id where e.user_learning_evidence_user_id=c.uid),
 'formazione_richiesta_dalla_posizione', (select json_agg(json_build_object('percorso', lp.learning_path_name, 'obbligatoria', r.is_mandatory, 'regola_scadenza', r.deadline_rule))
    from pa join sys.sys_position_learning_requirements r on r.position_id=pa.pid left join sys.sys_learning_paths lp on lp.learning_path_id=r.learning_path_id where pa.uid=c.uid),
 'certificazioni', (select json_agg(json_build_object('nome', x.user_certification_name, 'ente', x.user_certification_issuer, 'rilasciata', x.user_certification_issued_date, 'scade', x.user_certification_expires_date,
    'scaduta', x.user_certification_expires_date<current_date) order by x.user_certification_expires_date) from sys.sys_user_certifications x where x.user_certification_user_id=c.uid),
 'candidature_successione', (select json_agg(json_build_object('posizione', p.position_title, 'unita', o.organization_unit_name, 'bacino', sp.succession_pool_name, 'stato', sc.successor_candidate_status, 'prontezza', sc.successor_candidate_readiness_level,
    'titolare_attuale', (select tu.user_last_name||', '||tu.user_first_name from sys.sys_user_position_assignments ta join sys.sys_users tu on tu.user_id=ta.user_position_assignment_user_id where ta.user_position_assignment_position_id=p.position_id and ta.user_position_assignment_status='ACTIVE' limit 1)))
    from sys.sys_successor_candidates sc join sys.sys_succession_pools sp on sp.succession_pool_id=sc.successor_candidate_pool_id join sys.sys_positions p on p.position_id=sp.succession_pool_position_id
    left join sys.sys_organization_units o on o.organization_unit_id=p.position_organization_unit_id where sc.successor_candidate_user_id=c.uid),
 'successori_della_sua_posizione', (select json_agg(json_build_object('candidato', su.user_last_name||', '||su.user_first_name, 'stato', sc.successor_candidate_status, 'prontezza', sc.successor_candidate_readiness_level))
    from pa join sys.sys_succession_pools sp on sp.succession_pool_position_id=pa.pid join sys.sys_successor_candidates sc on sc.successor_candidate_pool_id=sp.succession_pool_id join sys.sys_users su on su.user_id=sc.successor_candidate_user_id where pa.uid=c.uid),
 'obiettivo_di_carriera', (select json_agg(json_build_object('posizione', p.position_title, 'orizzonte', t.user_target_position_horizon, 'stato_revisione', t.user_target_position_review_status, 'note', t.user_target_position_review_notes))
    from sys.sys_user_target_positions t join sys.sys_positions p on p.position_id=t.user_target_position_position_id where t.user_target_position_user_id=c.uid),
 'piani_di_carriera', (select json_agg(json_build_object('percorso', cp.career_path_name, 'posizione_obiettivo', p.position_title, 'mesi', k.user_career_plan_horizon_months, 'stato', k.user_career_plan_status))
    from sys.sys_user_career_plans k left join sys.sys_career_paths cp on cp.career_path_id=k.user_career_plan_path_id left join sys.sys_positions p on p.position_id=k.user_career_plan_target_position_id where k.user_career_plan_user_id=c.uid),
 'presenze_12_mesi', (select json_build_object('giorni', count(*), 'ore_ordinarie', sum(a.attendance_hours_regular), 'ore_straordinario', sum(a.attendance_hours_overtime), 'ore_totali', sum(a.attendance_hours_total),
    'per_stato', (select json_object_agg(s, n) from (select attendance_status s, count(*) n from sys.sys_attendance where attendance_subject_user_id=c.uid and attendance_date>=current_date-365 group by 1) z), 'primo', min(a.attendance_date), 'ultimo', max(a.attendance_date))
    from sys.sys_attendance a where a.attendance_subject_user_id=c.uid and a.attendance_date>=current_date-365),
 'straordinari_12_mesi', (select json_build_object('richieste', count(*), 'ore', sum(o.overtime_hours), 'approvate', count(*) filter (where o.overtime_status='APPROVED'), 'importo', sum(o.overtime_total_compensation))
    from sys.sys_overtime o where o.overtime_subject_user_id=c.uid and o.overtime_date>=current_date-365),
 'buste_paga_12_mesi', (select json_build_object('n', count(*), 'lordo', sum(b.user_pay_slip_gross_pay), 'ultima', max(b.user_pay_slip_period_end)) from sys.sys_user_pay_slips b where b.user_pay_slip_user_id=c.uid and b.user_pay_slip_period_end>=current_date-365),
 'guida', (select json_build_object('unita_guidate', (select json_agg(o.organization_unit_name) from sys.sys_organization_units o where o.organization_unit_manager_user_id=c.uid and o.organization_unit_is_active),
    'persone_dirette', (select count(distinct a.user_position_assignment_user_id) from sys.sys_organization_units o join sys.sys_positions p on p.position_organization_unit_id=o.organization_unit_id
        join sys.sys_user_position_assignments a on a.user_position_assignment_position_id=p.position_id and a.user_position_assignment_status='ACTIVE' where o.organization_unit_manager_user_id=c.uid and o.organization_unit_is_active and a.user_position_assignment_user_id<>c.uid),
    'persone_in_catena', (select count(distinct a.user_position_assignment_user_id) from sotto s join sys.sys_positions p on p.position_organization_unit_id=s.ou
        join sys.sys_user_position_assignments a on a.user_position_assignment_position_id=p.position_id and a.user_position_assignment_status='ACTIVE' where s.uid=c.uid and a.user_position_assignment_user_id<>c.uid))
    where exists (select 1 from sys.sys_organization_units o where o.organization_unit_manager_user_id=c.uid and o.organization_unit_is_active)),
 'derivati_salvati', json_build_object(
    'talento', (select json_build_object('performance', t.talent_score_performance, 'potenziale', t.talent_score_potential, 'fascia', t.talent_score_band, 'calcolato_il', t.talent_score_computed_at) from sys.sys_talent_scores t where t.talent_score_user_id=c.uid order by t.talent_score_computed_at desc limit 1),
    'rischio_uscita', (select json_build_object('valore', f.flight_risk_score_value, 'fascia', f.flight_risk_score_band, 'modello', f.flight_risk_score_model_version, 'calcolato_il', f.flight_risk_score_computed_at) from sys.sys_flight_risk_scores f where f.flight_risk_score_user_id=c.uid order by f.flight_risk_score_computed_at desc limit 1),
    'prontezze_calcolate', (select json_agg(json_build_object('position_id', r.succession_readiness_score_position_id, 'posizione', p.position_title, 'valore', r.succession_readiness_score_value, 'orizzonte', r.succession_readiness_score_horizon, 'calcolato_il', r.succession_readiness_score_computed_at))
        from sys.sys_succession_readiness_scores r left join sys.sys_positions p on p.position_id=r.succession_readiness_score_position_id where r.succession_readiness_score_user_id=c.uid))
) from c join sys.sys_users u on u.user_id=c.uid;
