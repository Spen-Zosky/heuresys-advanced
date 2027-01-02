# ATLAS — mappa cross-layer heuresys-advanced (GENERATO)

> Generato da `docs/kb/tools/build_atlas.py` @ commit `f0780a471` (2027-01-02T05:04:17+00:00). **Non editare a mano** — la sintesi curata vive in `ATLAS_CURATED.md`. Ruolo SoT: atlas = SoT interrogabile; graphify-out/ e wiki-graph = viste esplorative parallele, mai autoritative.

## Conteggi

| Layer | Valore |
|---|---|
| Moduli API | 140 |
| Route API | 824 |
| Pagine web | 190 |
| Schemi shared | 158 |
| Tabelle DB | 489 (vuote: 43) |
| Viste / matview | 102 / 0 |
| Endpoint API senza consumer web (server-side/CLI/ESS-fetch indiretto) | 381 |

## Moduli API

| Modulo | Prefix | Route | Permessi | Tabelle | Test |
|---|---|---|---|---|---|
| activity-classification-mappings | /v1/activity-classification-mappings | 4 | 3 | 2 | 1 |
| activity-classifications | /v1/activity-classifications | 5 | 4 | 1 | 1 |
| advisor | /v1/advisor | 3 | 1 | 1 | 1 |
| agent-access | /v1/agent-access | 1 | 1 | 3 | 1 |
| agent-capabilities | /v1/agent-capabilities | 7 | 0 | 5 | 1 |
| agent-conversations | /v1/agent-conversations | 11 | 0 | 4 | 1 |
| agent-requests | /v1/agent-requests | 5 | 0 | 3 | 1 |
| agent-signals | /v1/agent-signals | 3 | 2 | 13 | 1 |
| agent-tokens | /v1/auth/agent-tokens | 1 | 0 | 2 | 0 |
| agent-weekly-summary | /v1/agent-weekly-summary | 1 | 1 | 8 | 1 |
| analytics | /v1/analytics | 10 | 1 | 15 | 6 |
| approvals | /v1/approvals | 6 | 4 | 10 | 6 |
| assessment-methods | /v1/assessment-methods | 1 | 1 | 1 | 1 |
| assessment-results | /v1/assessment-results | 3 | 2 | 2 | 2 |
| assessments | /v1/assessments | 4 | 3 | 2 | 2 |
| assistant-knowledge | /v1/assistant-knowledge | 8 | 2 | 22 | 7 |
| auth | /v1/auth, /v1/auth/mfa | 35 | 3 | 16 | 9 |
| blueprint-activations | /v1/blueprint-activations | 5 | 3 | 4 | 1 |
| blueprint-families | /v1/blueprint-families | 5 | 4 | 4 | 1 |
| blueprint-overrides | /v1/blueprint-overrides | 4 | 3 | 3 | 1 |
| blueprint-processes | /v1/blueprint-processes | 6 | 4 | 6 | 1 |
| blueprint-variants | /v1/blueprint-variants | 5 | 4 | 3 | 1 |
| branches | /v1/branches | 2 | 2 | 2 | 2 |
| calibration-sessions | /v1/calibration-sessions | 3 | 1 | 4 | 1 |
| candidate-applications | /v1/candidate-applications | 4 | 2 | 5 | 1 |
| candidates | /v1/candidates | 4 | 2 | 6 | 3 |
| capability-composition | /v1/capability | 5 | 2 | 16 | 2 |
| capability-maturity | /v1/capability | 3 | 2 | 7 | 2 |
| career-path-steps | /v1/career-path-steps | 5 | 4 | 3 | 1 |
| career-paths | /v1/career-paths | 5 | 4 | 2 | 2 |
| cockpit | /v1/cockpit | 3 | 2 | 58 | 1 |
| compensation | /v1/compensation | 16 | 2 | 20 | 5 |
| content | /v1/content | 23 | 5 | 7 | 5 |
| content-blueprint-links | /v1/content-blueprint-links | 5 | 4 | 4 | 1 |
| contesti | /v1/contesti | 1 | 0 | 29 | 1 |
| dashboard | /v1/dashboard | 6 | 2 | 32 | 6 |
| data-classification | /v1/data-classification | 1 | 1 | 1 | 1 |
| delegations | /v1/delegations | 4 | 2 | 12 | 2 |
| engagement | /v1/engagement | 4 | 1 | 5 | 2 |
| engagement-feedback | /v1/engagement-feedback | 10 | 4 | 2 | 1 |
| enterprise-size-bands | /v1/enterprise-size-bands | 4 | 3 | 1 | 1 |
| enterprise-typing-profiles | /v1/enterprise-typing-profiles | 4 | 3 | 1 | 1 |
| evidence | /v1/evidence | 2 | 1 | 15 | 2 |
| faldone | /v1/faldone, /v1/me/faldone | 6 | 2 | 1 | 1 |
| gdpr | /v1/gdpr | 5 | 4 | 4 | 1 |
| generated-origins | /v1/generated-origins | 2 | 1 | 1 | 1 |
| ghost-units | /v1/ghost-units | 4 | 2 | 7 | 1 |
| goals | /v1/goals | 12 | 4 | 8 | 4 |
| hierarchy-levels | /v1/hierarchy-levels | 1 | 1 | 11 | 2 |
| insights | /v1/insights | 7 | 2 | 26 | 1 |
| interview-feedback | /v1/interview-feedback | 4 | 1 | 7 | 1 |
| interviews | /v1/interviews | 4 | 1 | 5 | 1 |
| job-families | /v1/job-families | 5 | 3 | 1 | 2 |
| job-offers | /v1/job-offers | 4 | 1 | 2 | 1 |
| job-postings | /v1/job-postings | 4 | 2 | 3 | 2 |
| job-requisitions | /v1/job-requisitions | 4 | 2 | 2 | 1 |
| job-roles | /v1/job-roles | 4 | 3 | 2 | 1 |
| kpi-definitions | /v1/kpi-definitions | 9 | 4 | 5 | 1 |
| kpi-measurements | — | 0 | 0 | 9 | 1 |
| leads | /v1/leads | 3 | 2 | 1 | 1 |
| learning-gaps | /v1/learning-gaps | 9 | 4 | 7 | 4 |
| learning-modules | /v1/learning-modules | 5 | 4 | 1 | 1 |
| learning-path-steps | /v1/learning-path-steps | 5 | 4 | 3 | 1 |
| learning-paths | /v1/learning-paths | 5 | 4 | 2 | 1 |
| lifecycle | /v1/lifecycle | 4 | 1 | 4 | 1 |
| mandate-acts | /v1/mandate-acts | 6 | 1 | 5 | 0 |
| mandatory-training | /v1/mandatory-training | 1 | 1 | 8 | 1 |
| me | /v1/me | 84 | 32 | 72 | 60 |
| me-requests | — | 0 | 0 | 5 | 1 |
| mentorship | /v1/mentorship | 17 | 4 | 5 | 3 |
| mfa-policy | /v1/mfa-policy | 4 | 2 | 4 | 1 |
| notifications | /v1/notifications | 2 | 2 | 2 | 0 |
| observability | /v1/observability | 3 | 1 | 5 | 2 |
| occupation-classifications | /v1/occupation-classifications | 5 | 4 | 1 | 1 |
| okrs | /v1/okrs | 7 | 4 | 3 | 3 |
| operating-models | /v1/operating-models | 4 | 3 | 1 | 1 |
| org-health | /v1/org-health | 1 | 1 | 10 | 1 |
| organigramma | — | 0 | 0 | 5 | 1 |
| organization-unit-history | /v1/organization-unit-history | 3 | 3 | 2 | 1 |
| organization-unit-kpi-templates | /v1/organization-unit-kpi-templates | 4 | 3 | 3 | 1 |
| organization-unit-processes | /v1/organization-unit-processes | 4 | 3 | 4 | 2 |
| organization-units | /v1/organization-units | 5 | 4 | 2 | 1 |
| performance-reviews | /v1/performance-reviews | 2 | 1 | 3 | 2 |
| platform-tenant-assignments | /v1/platform-tenant-assignments | 3 | 1 | 3 | 1 |
| position-career-paths | /v1/position-career-paths | 4 | 3 | 3 | 1 |
| position-succession-relevance | /v1/position-succession-relevance | 4 | 3 | 2 | 1 |
| positions | /v1/positions | 16 | 4 | 17 | 4 |
| predictions | /v1/predictions | 4 | 1 | 2 | 0 |
| process-kpi-templates | /v1/process-kpi-templates | 4 | 3 | 3 | 1 |
| processes | /v1/processes | 4 | 1 | 18 | 5 |
| projects | /v1/projects | 13 | 3 | 7 | 1 |
| provenance | /v1/provenance | 2 | 1 | 1 | 1 |
| public-job-postings | /v1/public | 2 | 0 | 2 | 1 |
| public-stats | /v1/public | 1 | 0 | 11 | 1 |
| quadro | — | 0 | 0 | 23 | 3 |
| reference-sync | /v1/reference-sync | 4 | 2 | 3 | 2 |
| research | — | 0 | 0 | 20 | 1 |
| review-cycles | /v1/review-cycles | 4 | 2 | 1 | 2 |
| rubrica | — | 0 | 0 | 4 | 2 |
| scenari | /v1/scenari | 5 | 2 | 15 | 5 |
| seed-acquisition-runs | /v1/seed-acquisition-runs | 6 | 3 | 1 | 1 |
| seed-approval-decisions | /v1/seed-approval-decisions | 3 | 2 | 2 | 1 |
| seed-candidate-records | /v1/seed-candidate-records | 5 | 2 | 3 | 1 |
| semantic-matching | /v1/matching | 10 | 2 | 10 | 5 |
| shifts | /v1/shifts | 1 | 1 | 5 | 1 |
| skill-aliases | /v1/skill-aliases | 5 | 1 | 2 | 2 |
| skill-categories | /v1/skill-categories | 5 | 3 | 3 | 1 |
| skill-families | /v1/skill-families | 5 | 3 | 2 | 1 |
| skill-proficiency-levels | /v1/skill-proficiency-levels | 1 | 0 | 1 | 1 |
| skill-taxonomy-edges | /v1/skill-taxonomy-edges | 4 | 2 | 2 | 1 |
| skills | /v1/skills | 5 | 3 | 3 | 2 |
| succession-pools | /v1/succession-pools | 5 | 4 | 4 | 2 |
| successione | /v1/successione | 2 | 1 | 7 | 2 |
| successor-candidates | /v1/successor-candidates | 6 | 4 | 3 | 2 |
| successor-readiness | /v1/successor-readiness | 3 | 2 | 2 | 2 |
| surveys | /v1/surveys | 12 | 4 | 3 | 4 |
| talent-review | /v1/talent-review | 6 | 1 | 10 | 2 |
| teams | /v1/teams | 6 | 3 | 5 | 2 |
| tenant-blueprints | /v1/tenant-blueprints | 20 | 2 | 15 | 1 |
| tenant-consolidation | /v1/consolidation-runs, /v1/consolidation-vocabulary, /v1/tenant-consolidations | 29 | 3 | 65 | 2 |
| tenant-import-runs | /v1/tenant-import-runs | 5 | 2 | 15 | 1 |
| tenant-materialization | /v1/tenant-materialization | 2 | 1 | 18 | 1 |
| tenant-processes | /v1/tenant-processes | 6 | 2 | 7 | 1 |
| tenants | /v1/tenants | 8 | 4 | 10 | 1 |
| time-off | /v1/time-off | 3 | 1 | 8 | 2 |
| training-initiatives | /v1/training-initiatives | 4 | 4 | 3 | 1 |
| ui-structure | /v1/ui-structure | 8 | 0 | 3 | 1 |
| user-career-plans | /v1/user-career-plans | 5 | 4 | 4 | 2 |
| user-position-assignments | /v1/user-position-assignments | 7 | 4 | 7 | 0 |
| user-target-positions | /v1/user-target-positions | 6 | 4 | 3 | 1 |
| user-timeline | /v1/user-timeline | 2 | 1 | 1 | 1 |
| users | /v1/users | 13 | 5 | 9 | 1 |
| visualization-edges | /v1/visualization-edges | 4 | 3 | 3 | 1 |
| visualization-exports | /v1/visualization-exports | 4 | 2 | 2 | 1 |
| visualization-graphs | /v1/visualization-graphs | 10 | 4 | 8 | 1 |
| visualization-layouts | /v1/visualization-layouts | 5 | 4 | 2 | 1 |
| visualization-node-layouts | /v1/visualization-node-layouts | 4 | 3 | 4 | 1 |
| visualization-nodes | /v1/visualization-nodes | 5 | 4 | 2 | 1 |
| visualization-styles | /v1/visualization-styles | 4 | 3 | 2 | 1 |
| whistleblowing | /v1/whistleblowing | 5 | 2 | 2 | 3 |

## Pagine web per zona

- **admin** (131): /admin/agent-capabilities · /admin/agent-requests · /admin/agent-weekly-summary · /admin/catalogo-kpi · /admin/dati-di-riferimento · /admin/gdpr · /admin/mfa-policy · /admin/roles · /admin/tassonomie · /agents/cockpit · /agents/conversations · /agents/signals · /agents/tokens · /analytics/attendance · /analytics/compensation · /analytics/kpi · /analytics/org-network · /analytics/overtime · /analytics/predictions · /analytics/skills · /analytics/skills-by-category · /analytics/skills-graph · /analytics/skills-group-share · /analytics/workforce · /analytics/workforce-planning · /approvals · /approvals/[id] · /assessments · /assistente/biblioteca/[id] · /blueprints · /blueprints/[variantId] · /career-paths · /career-succession · /compensation-intelligence · /compensation/benefits · /compensation/merit-cycles · /consolidation · /content · /content/[id] · /dashboard · /dashboard/[famiglia] · /dashboard/branch · /dashboard/directions · /dashboard/divisions · /dashboard/headquarters · /dashboard/projects · /dashboard/staff · /dev/agent · /engagement · /engagement/[surveyId] · /gaps · /generated-origins · /goals · /insights · /insights/skill-gap · /insights/succession-readiness · /job-catalog · /kpis · /leads · /learning · /learning/mandatory · /learning/paths · /learning/training-initiatives · /lifecycle/changes · /lifecycle/offboarding · /lifecycle/onboarding · /okrs · /org-director · /org-director/advisor · /org-director/health · /org-director/vrio · /organization · /organization/backstage · /organization/branches · /organization/hierarchy-levels · /organization/operating-models · /organization/org-chart · /organization/teams · /performance · /performance/calibration · /performance/cycles · /positions · /positions/[positionId] · /positions/[positionId]/kpis · /positions/[positionId]/learning · /positions/[positionId]/skills · /process-owner · /processes · /project-approvals · /project-catalog · /projects · /projects/[id] · /projects/ispeziona · /provenance · /recruiting · /recruiting/applications/[id] · /recruiting/candidates · /recruiting/internal-candidates · /recruiting/internal-mobility · /recruiting/interviews · /recruiting/matching · /recruiting/offers · /recruiting/postings · /recruiting/requisitions · /scenarios · /seed-acquisition/runs · /shifts · /skill-taxonomy · /skills · /succession/pools · /system-health · /talent-review · /tassonomie · /tenant-blueprints · /tenant-blueprints/[id] · /tenant-blueprints/[id]/versions/[n]/build · /tenant-blueprints/[id]/versions/[n]/diff · /tenant-processes · /tenant-processes/[id] · /tenant-processes/ispeziona · /tenant-projects · /tenants · /tenants/[tenantId] · /tenants/[tenantId]/enterprise-typing · /time-off · /users · /users/[userId] · /users/[userId]/faldone · /visualizations · /visualizations/[graphId] · /whistleblowing-console
- **me** (31): /me · /me/analytics · /me/approvals · /me/career · /me/career/target · /me/certifications · /me/delegations · /me/documents · /me/faldone · /me/gaps · /me/handbook · /me/handbook/[id] · /me/inbox · /me/kpis · /me/learning · /me/learning/catalogue · /me/matching · /me/notifications · /me/org-chart · /me/performance · /me/positions · /me/profile · /me/requests · /me/security · /me/skills · /me/skills/self-assessment · /me/surveys · /me/surveys/[surveyId] · /me/team · /me/time-off · /mentorship
- **public** (10): / · /accessibilita · /app · /demo · /investors · /jobs · /login · /privacy · /scegli-profilo · /whistleblowing
- **showcase** (18): /showcase · /showcase/charts · /showcase/dashboard-cards · /showcase/footer · /showcase/forms · /showcase/header · /showcase/icons · /showcase/landing-page · /showcase/login-page · /showcase/logo · /showcase/page-types · /showcase/palettes · /showcase/primary-initial-page · /showcase/shell · /showcase/sidebar · /showcase/system-health · /showcase/tables · /showcase/typography

## Tabelle DB vuote (feature senza dati — candidate brainstorming)

- `audit.chiavi_idempotenza`
- `audit.user_self_service_actions`
- `staging.attivita_processi_dubbi`
- `staging.mig349_esco_consolidamento_undo`
- `staging.process_participants_regole_esclusi`
- `staging.registro_critiche_undo`
- `staging.tenant_import_people`
- `sys.sys_agent_capabilities`
- `sys.sys_agent_capability_activations`
- `sys.sys_agent_capability_operations`
- `sys.sys_agent_requests`
- `sys.sys_alignment_decisions`
- `sys.sys_assistant_knowledge_proposals`
- `sys.sys_attrition_forecasts`
- `sys.sys_auth_mfa_otp_challenges`
- `sys.sys_auth_mfa_webauthn_credentials`
- `sys.sys_auth_password_reset_tokens`
- `sys.sys_auth_sessions`
- `sys.sys_blueprint_content_agent_links`
- `sys.sys_blueprint_content_agents`
- `sys.sys_blueprint_content_capabilities`
- `sys.sys_blueprint_content_capability_links`
- `sys.sys_blueprint_content_decision_rights`
- `sys.sys_blueprint_content_decisions`
- `sys.sys_blueprint_content_design_principles`
- `sys.sys_blueprint_content_job_role_links`
- `sys.sys_blueprint_content_legal_entities`
- `sys.sys_blueprint_content_strategies`
- `sys.sys_blueprint_content_strategy_items`
- `sys.sys_blueprint_content_training_skills`
- `sys.sys_cockpit_alert_acks`
- `sys.sys_cockpit_indicator_snapshots`
- `sys.sys_cockpit_interventions`
- `sys.sys_conflitti_ibridi`
- `sys.sys_content_blueprint_links`
- `sys.sys_generated_record_origins`
- `sys.sys_headcount_plans`
- `sys.sys_notification_preferences`
- `sys.sys_occupation_classification_mappings`
- `sys.sys_platform_user_tenant_assignments`
- `sys.sys_platform_vocabulary_equivalences`
- `sys.sys_ui_structure_nodes`
- `sys.sys_ui_structure_versions`

## Tabelle DB non leggibili dal ruolo di lettura (non contate)

- `staging.catalogo_processi_dubbi`
- `staging.catalogo_processi_undo`
- `staging.rtl_direzione_organizzazione_undo`
- `staging.rtl_giro2_requisiti`
- `staging.rtl_giro2_undo`
- `staging.rtl_nomenclatura_titoli_undo`

## Key counts live

- tenants_active: **2**
- users: **192**
- positions: **324**
- org_units: **47**
- roles: **24**
- permissions: **259**
- role_permission_mappings: **1363**
- ui_interfaces_active: **140**
- skills: **14032**

## Anomalie shared exports

- schemi senza subpath export: _pagination, _query-boolean

## Dettaglio completo

Il dettaglio machine-readable (route con permessi/orgGate/CSRF, tabelle per modulo, endpoint per pagina, rowcount per tabella, cross-join) e' in `atlas.yaml` (stessa dir). Query rapide: `python -c "import yaml"` oppure grep sul file.
