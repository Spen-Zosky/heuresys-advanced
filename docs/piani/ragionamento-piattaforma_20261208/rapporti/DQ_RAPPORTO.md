# DQ — Qualità dei dati di heuresys_advanced (schema sys, tenant RTL Bank)

Misurato il 2026-12-08 in sola lettura (`default_transaction_read_only=on`), da `oracle-vm-default`, database `heuresys_advanced`. Le query stanno in `misure/DQ_*.sql`, gli output grezzi in `rapporti/dq_raw/`, il censimento per tabella in `rapporti/DQ_TABELLE.tsv` (589 righe: 358 tabelle e 100 viste di `sys`, 18 di `audit`, 3 di `reference_sync`, 110 oggetti di `staging`). Le classi già misurate da DB, RT e HR si citano per ID e non si rimisurano. «n.m.» vuol dire non misurato.

## 1. Il quadro in sei numeri

- **637.948 righe in sys, 358.683 di RTL** (DQ_10a/b). 212 tabelle portano il tenant, 36 lo ereditano dal genitore, 110 non ce l'hanno.
- **38 tabelle base vuote**, fra cui `attrition_forecasts`, `employment_exit_assessments`, `headcount_plans`, `agent_capabilities`, `cockpit_interventions`. **9 tabelle con tenant hanno 0 righe RTL**, fra cui `job_roles`: le sue 176 righe sono tutte globali.
- **Impronta legacy in 92 tabelle e 164.590 righe** (DQ_10, DQ_25), contro ADR-0038.
- **201 colonne «che contano» quasi vuote** (meno del 20% compilato) **in 98 tabelle**, e **44 colonne di testo in serie in 32 tabelle**.
- **254 campi categorici su 293 hanno un CHECK**: 39 no, sparsi in 28 tabelle (RD-08).
- **Solo cedolini, presenze e straordinari sono serie mensili per persona.** Tutto il resto è una fotografia, o una manciata di periodi.

## 2. Punteggi per dominio (0-5)

Le quattro dimensioni: C = coerenza, I = integrità referenziale e di stato, P = profondità storica, K = completezza rispetto a ciò che una banca retail italiana richiede. Fra parentesi, i numeri del censimento per dominio: tabelle/vuote/righe RTL/righe legacy.

| Dominio | C | I | P | K | Motivazione misurata |
|---|---|---|---|---|---|
| ORGANIZZAZIONE (10/0/317/34) | 2 | 3 | 1 | 2 | `v_organization_unit_integrity` 43, `v_ruoli_di_comando_attesi` 42; RT-01 tre alberi. Funzione di controllo valorizzata in 4 unità attive su 40; `branches.regulatory_zone` 0/12; `user_delegations` 1 riga |
| POSIZIONE_E_RUOLO (8/0/665/344) | 2 | 3 | 2 | 2 | `job_roles` ha 176 righe globali e 0 RTL; 9 posizioni attive vacanti; 24 posizioni con proprietario diverso dal titolare (voluto, I1); incarichi in media 2,1 per persona; RT-07 |
| PERSONA_ANAGRAFICA (13/1/1.651/973) | 3 | 4 | 2 | 2 | 158 attivi, 0 senza incarico o contratto; `nationality` IT per tutti; `users` con chiavi `legacy_*` su 160 righe; nessuna tabella per le lingue |
| CONTRATTO_E_CCNL (6/0/348/0) | 1 | 3 | 1 | 2 | 176 contratti tutti `permanent`; 40 h settimanali per 158 su 158 (il CCNL Credito ne prevede 37,5); 16 part-time nell'employment contro 0 nei contratti; 60 `contract_end_date` già passate su contratti permanenti; un contratto per persona |
| RETRIBUZIONE_E_FASCE (12/0/6.810/400) | 2 | 3 | 4 | 2 | Cedolini su 40 mesi (158 persone con almeno 24); 41 bande, 12 di RTL, alcune con nomi di sindacati o CCNL di altri settori; DB-04, RT-03; nessuna voce CRD (malus, clawback, differimento) |
| WELFARE_E_BENEFIT (2/0/1.116/0) | 4 | 4 | 2 | 2 | 103 iscrizioni di cessati, tutte in stato CESSATA (coerenti); 3,2 iscrizioni per persona; nessuno storico delle scelte |
| PRESTAZIONE_E_VALUTAZIONI (16/0/8.210/4.516) | 2 | 3 | 2 | 1 | 30 colonne quasi vuote, 13 delle quali in `performance_reviews` (`cycle_id`, `self_rating`, `calibrated_rating`, `development_plan`…); autovalutazioni NOT_STARTED 569 su 570; 3,6 periodi per persona; DB-02, DB-10, RT-04 |
| OBIETTIVI_E_KPI (24/1/20.856/5.695) | 1 | 2 | 2 | 1 | Pesi espressi in quattro unità diverse; `kpi_assessment_score` fino a 134,75; 620 obiettivi scaduti ancora aperti; 782 milestone PENDING su 1.000; KPI su 2 periodi; `kpi_measurement_source` LEGACY_IMPORT 248/248; DB-08, DB-09, HR-09 |
| COMPETENZE (10/0/5.813/2.142) | 2 | 3 | 3 | 2 | Evidenze su 29 mesi (5 per persona); 29 competenze RTL su 14.032; `v_positions_with_critical_skill_gap` 161; DB-05 |
| FORMAZIONE (9/0/10.185/5.685) | 2 | 3 | 4 | 3 | 38 mesi, 17,2 eventi per persona; 25 assegnazioni scadute; titolo dei moduli senza traduzione in 77 su 122; «ABA Bank Teller» per 22 persone; DB-11, HR-10 |
| CARRIERA_E_MOBILITA (16/0/4.685/3.756) | 2 | 2 | 1 | 1 | Timeline: 57 eventi su 2.682 prima dell'assunzione, 0 `source_id` su 2.682 risolvibili in sys; piani di carriera: una foto per 57 persone; aspirazioni vuote in 570 su 570; RT-09, DB-03 |
| SUCCESSIONE (10/0/770/202) | 2 | 3 | 1 | 2 | Successione per 22 persone, una sola foto; RT-05 |
| RISCHIO_USCITA_E_ENGAGEMENT (13/1/17.753/10.097) | 1 | 3 | 2 | 1 | Engagement fermo al 2025-01-24, flight risk una foto sola (2026-12-08); `employment_exit_assessments` 0 righe per 16 uscite; testi in inglese 88 + 168; RT-06, HR-05, HR-14 |
| SELEZIONE (9/1/760/0) | 2 | 3 | n.m. | 2 | Punteggi di colloquio su scala 3,5-9,4, non dichiarata; testi in serie in 3 colonne |
| TEMPO_E_PRESENZE (8/0/148.369/3.811) | 3 | 3 | 5 | 3 | Presenze su 41 mesi (156 persone con almeno 24); straordinari per 125 persone; 10 richieste PENDING scadute; `time_off_reason` «Flu»; lavoro agile assente |
| CARICO_E_ATTIVITA (6/0/1.669/0) | 3 | 4 | n.m. | 2 | Polimorfi delle approvazioni senza orfani (0/566, 0/115, 0/60); `resource` NULL in 53 voci di inbox su 107 |
| PROCESSI (15/0/1.415/0) | 3 | 3 | 1 | 2 | 9 colonne quasi vuote in `tenant_process_steps`; 1,1 processi per persona |
| PROGETTI (4/0/223/0) | 3 | 3 | 1 | 1 | 2 mesi di storia; 8 colonne quasi vuote su 4 tabelle |
| SICUREZZA_E_EMERGENZE (0 tabelle) | n.a. | n.a. | 0 | 0 | Nessuna tabella. Il dominio si intravede solo nelle certificazioni (primo soccorso 50, antincendio 36, preposti 226, sicurezza base 265) e nei contatti d'emergenza dell'anagrafica |
| ACCESSI_E_PERMESSI (37/5/35.307/0) | 4 | 4 | n.m. | 4 | `v_persona_senza_secondo_fattore` 2; `sys_mandate_act_audit` senza nessuna FK (orfani 0); `v_mandato_da_riconfermare` 6 |
| RISERVATEZZA_E_GDPR (23/0/1.739/0) | 4 | 4 | n.m. | 3 | Whistleblowing 2 righe; `person_evidence` con `resource_id` NULL in 237 su 237 |
| CONFORMITA_E_VIGILANZA (6/0/328/0) | 2 | 3 | 1 | 1 | Certificazioni: 364 scadute su 1.125 con scadenza; RUI sez. D 80, EFPA 68, OAM assente; mancano MRT, fit & proper, reclami, rilievi di audit, conflitti d'interesse; HR-11 |
| CATALOGHI_E_TASSONOMIE (108/12/71.583/126.463) | 2 | 3 | n.a. | 3 | `occupation_skill_requirements` ha 126.051 righe con marcatore legacy; 497 traduzioni mancanti su 44.719 attese; 46 colonne quasi vuote |

Media sui 23 domini, escluse le caselle n.m. e n.a.: C 2,4 (22 domini), I 3,1 (22), P 1,9 (18), K 1,9 (23). **La debolezza vera è la profondità, insieme alla completezza regolamentare, più che l'integrità referenziale.**

## 3. Classi di difetto DQ-NN

**DQ-01 — Impronta legacy viva nonostante ADR-0038.** Nei metadati compaiono marcatori `legacy` in 92 tabelle per 164.590 righe (90 tabelle e 164.364 righe col tenant). Esempi: `occupation_skill_requirements` 126.051, `survey_responses` 7.904, `attendance` 3.045, `learning_assignments` 1.990, `flight_risk` 161 (`"legacy": null`), `performance_reviews` 157, `users` 160 con `legacy_auth_user_id`, `legacy_role`, `legacy_username`. La timeline porta in `source_table` i nomi delle tabelle legacy (employees, salary_history…), e nessuno dei suoi 2.682 `source_id` si risolve in sys. `kpi_measurement_source` vale LEGACY_IMPORT in 248 righe su 248, e `source_lineage` conta 6.382 `legacy_mirror`. Fonti: DQ_10a/b, DQ_25, DQ_25b. Classi collegate: RT-02.

**DQ-02 — Unità e scale incoerenti nello stesso concetto.** I pesi degli obiettivi stanno fra 0,10 e 1,00 in `goal_weight`, fra 10 e 100 nel blueprint, fra 1 e 50 nei template e fra 30 e 90 nell'allineamento; quelli delle milestone fra 0,3 e 0,6. `work_schedule_pct` mescola frazioni (0,56-1,00, 56 righe) e percentuali (80/100, 102 righe). `kpi_assessment_score` arriva a 134,75; le scale dei colloqui vanno da 3,5 a 9,4 e quelle delle previsioni da 0,004 a 5. L'orario è di 40 h per tutti i 158, contro le 37,5 del CCNL Credito. Fonti: DQ_22, DQ_24.

**DQ-03 — Stati non chiusi dopo la scadenza** (scaduti da oltre 30 giorni):
- 620 obiettivi; 782 milestone PENDING su 1.000; 569 autovalutazioni NOT_STARTED su 570;
- 13 OKR ACTIVE su 15; 18 mentorship; 35 azioni di chiusura dei gap; 5 piani d'azione engagement su 8;
- 10 richieste di ferie PENDING; 25 assegnazioni formative;
- cicli di valutazione in DRAFT oltre la scadenza;
- 60 rapporti ACTIVE con `contract_end_date` passata.

Fonte: DQ_22. Un agente che legge lo stato senza la data dichiara «in corso» ciò che è morto.

**DQ-04 — Contratto ed employment si contraddicono.** Nell'employment ci sono 16 part-time, nei contratti 0. Tutti i 176 contratti sono `permanent`, eppure 60 rapporti hanno una data di fine contratto. `ccnl_type` contiene «CCNL Commercio», assente fra i contratti attivi (tutti Credito 2024), e il livello «Quadro» compare senza grado. `pay_scale_type` vale «01» oppure «CCNL». Fonti: DQ_21, DQ_23, DQ_24. Classi collegate: DB-04.

**DQ-05 — Eventi prima dell'assunzione.** Timeline 57 su 2.682, incarichi 48 su 346, reward gate 35, engagement 11, evidenze di assessment 10, KPI 8 in ciascuna di 4 tabelle, evidenze di competenza 7, cedolini 5, competenze verificate 4, variabile 1. Non ci sono invece review con periodo prima dell'assunzione, né obiettivi o formazione dopo la cessazione. Fonti: DQ_20, DQ_23.

**DQ-06 — Chiavi polimorfe e riferimenti senza bersaglio.** Ci sono 28 colonne `*_id` senza FK in 21 tabelle, e 31 tabelle senza nessuna FK. In `person_evidence` sono NULL sia `resource_id` sia il tipo, in 237 righe su 237. Su 90 `advisor_suggestions`, 13 si risolvono in unità e 77 non si risolvono (il tipo del soggetto non è verificato). Tutti i 40 `agent_signals` puntano a posizioni (DB-12). In inbox `resource` è NULL in 53 su 107. Le approvazioni sono pulite. Fonti: DQ_10, DQ_29.

**DQ-07 — Campi categorici senza CHECK (RD-08).** Sono 39 su 293, in 28 tabelle: `user_contracts` 6 su 7, `kpi_measurement_source`, `talent_score_band`, `user_skill_source`, i tipi delle survey. Tipo e categoria degli obiettivi formano 21 combinazioni, con categorie in parte NULL. Non ci sono varianti di maiuscole. Fonti: DQ_10, DQ_21.

**DQ-08 — Colonne che contano, vuote.** Sono 201 colonne in 98 tabelle, compilate sotto il 20%. Le più pesanti: `performance_reviews` 13, `tenant_process_steps` 9. Alcuni esempi: `career_aspirations` 570/570 vuote, `assessments.period_start` NULL in 611 su 611. Fonte: DQ_10. Classi collegate: DB-07.

**DQ-09 — Testi in serie e lingua sbagliata.** Sono 44 colonne in 32 tabelle. `goal_description` ha 72 testi distinti su 2.189; il feedback continuo 19 su 473; `engagement_feedback` 27 su 400; `check_in_notes` 21 su 1.000; `goal_comments` 15 su 500; le milestone 3 su 1.000; il 360 20 su 776; `review_strengths` 12 su 568. Testi in inglese: `engagement_feedback` 88, `pulse_comment` 168, ferie 3, commenti dei capi 67 (DB-07). La tabella delle traduzioni contiene solo righe en (44.222). Fonti: DQ_10, DQ_25b, DQ_25c. Classi collegate: RT-08.

**DQ-10 — Le guardie sorvegliano la tecnica, non la qualità.** Delle 97 viste `v_*`, 77 restituiscono 0. Le 20 diverse da zero sono in buona parte cruscotti (`v_source_lineage_normalizzata` 70.959, `v_reconciliation_status` 357, `v_valore_decisioni_tracciabili` 352). Nessuna vista misura DQ-02, DQ-03, DQ-04, DQ-05 o DQ-09: i 620 obiettivi scaduti e le 60 date di fine su contratti permanenti non accendono niente. Fonte: DQ_10v.

**DQ-11 — Profondità a fotografia.** Solo cedolini (40 mesi), presenze (41) e straordinari formano serie mensili per persona. Il talento è una foto sola (2026-06-03), e così il flight risk (2026-12-08) e i piani di carriera. I KPI coprono 2 periodi, i target 3. L'engagement ha 6 mesi ed è fermo al 2025-01-24; i pulse 18 mesi, fermi al 2026-03-19. La mentorship esiste solo nel 2025, i progetti coprono 2 mesi. Le raccomandazioni retributive si fermano al 2025-04. Nessuna assunzione nel 2023. Fonte: DQ_26. Classi collegate: RT-02, HR-05.

**DQ-12 — Catalogo globale senza perimetro di tenant (I21, ADR-0043).** `job_roles` ha 176 righe globali e 0 RTL; `organization_unit_kpi_templates` ha 100 righe, tutte di un altro tenant. Delle 41 bande retributive, alcune portano nomi di sindacati (CGIL, CISL, FABI…) o CCNL di altri settori. Le competenze RTL sono 29 su 14.032. Fonte: DQ_10, DQ_23.

**DQ-13 — Il dato regolamentare e il dato di business non esistono.** I dettagli sono nella sezione 4. Classi collegate: DB-08, HR-11, HR-14.

## 4. Carenze per una banca retail italiana

Ogni riga dice se la tabella c'è, se è popolata e quale ragionamento sbloccherebbe. Priorità: P1 è vigilanza o ragionamento che oggi è falso; P2 è ragionamento impossibile; P3 è un arricchimento.

| Carenza | Presente? | Popolata? | Ragionamento sbloccato | Priorità |
|---|---|---|---|---|
| Personale più rilevante (MRT) e remunerazione variabile CRD (malus, clawback, differimento) | no | — | Chi è MRT, quanta variabile è differita, rispetto delle politiche di remunerazione Banca d'Italia | P1 |
| Fit & proper ed esponenti aziendali | no | — | Requisiti di idoneità di chi ricopre ruoli apicali e di controllo | P1 |
| Abilitazioni regolamentari come tipo (IVASS/RUI, OAM, MiFID/ESMA) con scadenza e aggiornamento | solo come nome libero di certificazione | RUI 80, EFPA 68, OAM 0; 364 scadute | Chi può vendere che cosa, oggi; quali filiali scoprono un'abilitazione | P1 |
| Funzioni di controllo e rotazione | flag sull'unità | 4 su 40 | Indipendenza delle funzioni di controllo, rotazione del personale sensibile | P1 |
| Uscite: exit assessment e previsione di attrition | sì | 0 righe | Perché si esce; validazione del flight risk (HR-14) | P1 |
| Misure dei KPI di business (raccolta, impieghi, ricavi, clienti) | solo le definizioni | no (DB-08) | Collegare la prestazione al risultato della filiale | P2 |
| Costo del personale per unità o centro di costo e budget dell'organico | `headcount_plans` | 0 righe | Scenari what-if di ADR-0063 sui costi | P2 |
| Sicurezza ed emergenze (squadre, addetti, RLS, medico competente) | no | — | Copertura degli addetti per sede, obblighi del D.lgs. 81/08 | P2 |
| Reclami, rilievi di audit, provvedimenti disciplinari | no | — | Rischio di condotta per persona e unità | P2 |
| Conflitti d'interesse, operazioni personali | no | — | Vigilanza MiFID sul personale | P2 |
| Lavoro agile | no | — | Organizzazione del tempo, sedi | P3 |
| Lingue | no | — | Mobilità e clienti esteri | P3 |
| Aspirazioni di carriera | colonna | vuota 570/570 | Matching fra carriera e successione (RT-09) | P3 |
| Volumi commerciali per filiale | no | — | Carico di lavoro e dimensionamento | P3 |
| Ruoli obbligatori del blueprint (Medico Competente, Presidente OdV, RLS, DPO) | 20 obblighi | i 4 ruoli mancano | Copertura degli obblighi | P2 |

Fonti: DQ_27, DQ_28.

## 5. Ondate

Io non ho scritto niente sul database, e ogni ondata che segue è una proposta. Ognuna porta la stessa guardia in quattro passi:

1. **Backup verificato** da meno di 24 ore: `bash ~/.claude/tools/backup-verificato.sh`.
2. **Prova su una copia fresca della produzione**: `bash db/scripts/ci-rehearsal.sh --from-prod` sulla VM, che serve anche per i cambi di popolazione (regola del 2026-11-28).
3. **Conteggi prima e dopo** con la query DQ indicata, più una post-condizione su ciò che non deve cambiare.
4. **Rollback dichiarato**, nel giornale `staging.*_undo`.

Le correzioni si fanno emendando il file che crea il dato (ADR-0035): seed, storia36 con la skill `storia36-custodia`, oppure una migrazione. Ondate con migrazioni vanno da sole, una alla volta.

**Bonifica**

| Ondata | Contenuto | Conteggio prima, con la query | Atteso dopo | Non deve cambiare |
|---|---|---|---|---|
| B1 | Contratto ed employment (DQ-02, DQ-04): `work_schedule_pct` tutto in percentuale; part-time allineato nei contratti; `contract_end_date` NULL sui permanenti; ore settimanali secondo il CCNL | 56 frazioni, 16 contro 0, 60, 158 a 40 h (DQ_23, DQ_24) | 0, 16 contro 16, 0, ore coerenti col CCNL | 158 attivi, cedolini |
| B2 | Unità dei pesi e delle scale (DQ-02): una scala per concetto, dichiarata | 4 unità di peso, massimo del punteggio 134,75 (DQ_22) | 1 unità, valori dentro il dominio | Numero di obiettivi e di KPI |
| B3 | Stati scaduti (DQ-03): chiudere, annullare o riallineare le date nella storia36 | 620, 782, 569, 13, 18, 35, 25, 10 (DQ_22) | 0 oltre i 30 giorni | Righe totali |
| B4 | Eventi prima dell'assunzione (DQ-05) | 57, 48, 35, 11, 10, 32, 7, 5, 4, 1 (DQ_20) | 0 | Righe per persona |
| B5 | CHECK sui 39 campi categorici, aggiunti `NOT VALID` e poi `VALIDATE` (DQ-07), più una tassonomia chiusa di tipo e categoria degli obiettivi | 39 senza CHECK, 21 combinazioni (DQ_10, DQ_21) | 0, combinazioni dichiarate | Valori esistenti |
| B6 | Impronta legacy (DQ-01): tolti i marcatori nei metadati e le chiavi `legacy_*`; timeline ricondotta a tabelle sys; `kpi_measurement_source` reale | 164.590 righe, 0/2.682 risolvibili, 248/248 (DQ_25) | 0 marcatori, timeline risolvibile | Contenuto di business; `python docs/kb/tools/check_no_legacy_ingest.py` verde |
| B7 | Polimorfi (DQ-06): tipo del soggetto obbligatorio; `person_evidence` con la sua risorsa | 237/237, 77/90 (DQ_29) | 0 | Righe |
| B8 | Perimetro dei cataloghi (DQ-12): `job_roles` e bande assegnati al tenant, bande con nomi di sindacato rinominate | 0 RTL, 41 bande (DQ_23) | Ruoli RTL maggiori di 0 | Le bande usate dai contratti |

**Arricchimento**

| Ondata | Contenuto | Misura che lo chiude |
|---|---|---|
| A1 | Vigilanza: tabelle MRT e CRD, fit & proper, abilitazioni tipizzate con scadenza, funzioni di controllo sulle 40 unità | Righe maggiori di 0 e una vista di guardia che conta le scoperture |
| A2 | Uscite: `employment_exit_assessments` per le 16 cessazioni, `attrition_forecasts` | 16 su 16 |
| A3 | Serie storiche: fotografie trimestrali di talento, flight risk e successione; engagement e pulse fino al 2026; KPI su almeno 8 trimestri | DQ_26: periodi per persona maggiori o uguali a 8 |
| A4 | Business: misure dei KPI di filiale, costo del personale per unità, `headcount_plans` | DB-08 chiusa, righe maggiori di 0 |
| A5 | Sicurezza ed emergenze, e i 4 ruoli obbligatori del blueprint | Dominio con tabelle e copertura per sede |
| A6 | Testi: rigenerare le 44 colonne in serie in italiano e coprire le traduzioni it | Distinti sopra l'80%; 0 testi in inglese; 497 traduzioni mancanti scese a 0 |
| A7 | Guardie di qualità (DQ-10): una vista `v_dq_*` per ogni classe da DQ-02 a DQ-05, collegata alla custodia | Vista rossa vista fallire su una copia, poi verde |

## 6. Limiti della misura

- La regola sui testi in serie (distinti sotto il 20% dei compilati, con almeno 20 compilati) sottostima i testi corti.
- La soglia di «colonna che conta» esclude le colonne di audit e i metadati.
- Il tipo dei 77 `advisor_suggestions` non risolti non è stato verificato.
- La profondità di SELEZIONE, CARICO_E_ATTIVITA, ACCESSI e RISERVATEZZA non è stata misurata.
- Il dominio di una tabella è assegnato per espressione regolare sul nome, con poche eccezioni manuali (`costruisci_tsv.py`).
