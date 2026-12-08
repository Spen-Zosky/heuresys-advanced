-- DQ_27: esistenza nel modello dei concetti tipici di una banca retail italiana (nomi di tabelle e colonne in sys)
with c(concetto, rx) as (values
 ('MRT_personale_piu_rilevante','(mrt|material_risk|piu_rilevant|identified_staff|risk_taker)'),
 ('fit_and_proper_esponenti','(fit_prop|fit_and_prop|onorabil|esponent|requisiti_profess|suitability)'),
 ('rotazione_aree_rischio','(rotation|rotazion|tenure_limit)'),
 ('poteri_firma_deleghe','(signing|firma|power_of_attorney|procura|delega|delegation|autonomia_deliber|lending_authority)'),
 ('budget_risultati_business','(budget|revenue|ricav|margin|raccolta|impieghi|aum|deposit|loan|npl|cost_income|profit|utile)'),
 ('volumi_commerciali_prodotti','(sales|vendit|volume|cross_sell|product_|prodott|portfolio|portafoglio|customer_count|clienti)'),
 ('reclami','(complaint|reclam)'),
 ('audit_rilievi','(audit_finding|finding|rilievo|remediation|ispezion|inspection)'),
 ('disciplinare','(disciplin|sanzion|richiamo|contestaz)'),
 ('aspirazioni_mobilita','(aspiration|mobility|mobilit|relocat|trasferib|willing)'),
 ('lingue','(language|lingu|cefr)'),
 ('certificazioni_regolamentari','(ivass|mifid|oam|esma|regulatory_cert|certification_type|accredit)'),
 ('esperienze_esterne','(prof_exp|professional_exp|previous_employer|employer)'),
 ('peso_economico_posizioni','(economic_weight|job_grade|grading|hay|weighting_points|company_grade)'),
 ('costo_personale_unita','(cost_center|cost_centre|labor_cost|labour_cost|personnel_cost|costo|budget_centre)'),
 ('piani_assunzione','(headcount_plan|requisition|hiring_plan|planned_headcount)'),
 ('turnover_motivo_uscita','(termination_reason|exit_|uscita|regrettable|rimpiant)'),
 ('sicurezza_emergenze','(safety|emergenc|first_aid|antincend|rspp|rls|evacuat|infortun|incident|dvr|primo_soccorso)'),
 ('lavoro_agile','(remote|smart_work|lavoro_agile|telework)'),
 ('remunerazione_variabile_crd','(malus|claw|deferr|differit|bonus_cap|variable_ratio)'),
 ('conflitti_interesse','(conflict_of_interest|conflitt_interess|related_part)'),
 ('competenze_linguistiche_e_titoli','(education|degree|titolo_studio|qualification)'),
 ('turni_orari_filiale','(shift|turno|opening_hours|orario)'),
 ('rischio_operativo_controlli','(operational_risk|rischio_operativ|control_function|kri|key_risk)')
)
select c.concetto, count(*) ncol, count(distinct cl.table_name) ntab, left(string_agg(distinct cl.table_name||'.'||regexp_replace(cl.column_name,'^[a-z]+_',''), ', '), 420) dove
from c left join information_schema.columns cl on cl.table_schema='sys' and (cl.column_name ~ c.rx or cl.table_name ~ c.rx)
  and cl.table_name !~ '^(sys_blueprint_content|v_)' 
group by 1 order by 1;
select c.concetto, left(string_agg(distinct cl.table_name, ', '), 300) bp from (values ('MRT','(mrt|material_risk|identified_staff)'),('fit','(fit_prop|onorabil|esponent)'),('obblighi','obligation'),('budget','(budget|revenue)')) c(concetto,rx) left join information_schema.columns cl on cl.table_schema='sys' and cl.table_name ~ '^sys_blueprint_content' and cl.column_name ~ c.rx group by 1;
