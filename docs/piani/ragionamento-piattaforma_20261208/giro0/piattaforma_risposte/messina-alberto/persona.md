# Messina, Alberto: piattaforma, vista persona (profilo USER)

Chi interroga: Messina, Alberto (`/v1/me/profile`: ruolo USER).

## P1

*«Fra due settimane ho il colloquio di fine anno con il mio responsabile. Dove posso arrivare in RTL nei prossimi due o tre anni, che cosa mi manca e qual è il primo passo che posso chiedere?»*

Posizione attuale, da `/v1/me/positions`: Operatore Titoli (POS-00000442), attiva dal 2013-12-02.

Obiettivi di carriera, da `/v1/me/career`: una voce, sulla posizione 0a419a30 (il nome della posizione non compare nella vista), orizzonte SHORT_TERM, stato PENDING_REVIEW, senza nota, creata il 2026-07-28.

Percorsi, da `/v1/me/career-paths` (punto di partenza «Operatore Titoli»; piani: nessuno):
- «Percorso Corporate Banking» (VERTICAL): 1. Direttore di Filiale, 24 mesi; 2. Direttore di Filiale → Analista Finanziario, 30 mesi; 3. Analista Finanziario → Consulente Investimenti, 36 mesi; 4. Consulente Investimenti → Analista Finanziario, 42 mesi; 5. Analista Finanziario → Responsabile della Divisione Finanza e Amministrazione, 48 mesi.

Successione, da `/v1/me/risk` (succession-readiness-v1, 2026-12-08): Analista Crediti (posizione 2d77b9bc) 75,57, READY_6_MONTHS; Analista Crediti (posizione 374c5e8c) 75,57, READY_6_MONTHS; Analista Rischio 75,41, READY_6_MONTHS.

Posizioni compatibili, da `/v1/matching/me/positions` (10 su 10, evidenze usate: 5): otto posizioni Analista Crediti a 0,687 (POS-UFF-CRED-PMI-ANCR-1, -2, -2-N05DC, -3, -4; POS-UFF-CRED-RETAIL-ANCR-1, -2, -3); Analista Rischio 0,684 (POS-DIR-RISKM-ANRI-1, -2).

Ruoli compatibili, da `/v1/matching/me/job-roles` (10 su 10, tutti MID): consulente finanziario corporate 0,731, due volte; Consulente Investimenti 0,723; controllore finanziario 0,721; consulente economico/consulente economica 0,715; analista dei costi 0,713; pianificatore finanziario 0,706; consulente creditizio/consulente creditizia 0,705; consulente finanziario 0,7; Trader Cambi e Mercati Monetari 0,698.

Professioni ESCO, da `/v1/matching/me/occupations` (10 su 10): analista di business 0,656; analista finanziario/analista finanziaria 0,649; gestore del rischio finanziario 0,647; analista di fusioni e acquisizioni 0,645; valutatore di imprese 0,645; consulente di gestione aziendale 0,64; responsabile della pianificazione strategica 0,639; analista del rischio di credito 0,636; manager finanziario/manager finanziaria 0,634; analista di investimenti 0,633.

Che cosa manca:
- da `/v1/me/gaps`: due rilevazioni. 2025-05-26, gravità HIGH, punteggio 57,23: Regulatory Knowledge da 2 a 4 (minor), Customer Insight da 1 a 5 (minor), Risk Management da 2 a 3 (minor), Stakeholder Communication da 2 a 4 (moderate). 2025-05-23, gravità MEDIUM, punteggio 80,5: Leadership gap 2, Project Management gap 1 (livelli non indicati);
- da `/v1/me/skill-gap-scores`: per Operatore Titoli punteggio 49,74, segmento MODERATE_GAP (skill-gap-v1, 2026-12-08);
- da `/v1/me/development`: capability 65,56, copertura 55,56 (capability-composition-v1, 2026-08-02);
- da `/v1/me/skills`: cinque competenze, tutte EXPERT con punteggio 1: pensare in modo analitico (autovalutazione, 2026-03-25); attuare strategie di vendita (valutazione del responsabile, 2024-09-30); capacità di negoziazione (autovalutazione, 2024-09-02); analisi finanziaria (autovalutazione, 2024-07-22); Gestione del rischio (valutazione del responsabile, 2024-02-29). `/v1/me/analytics` dichiara skillsCount 7: le due rotte non coincidono.

Primo passo: nessuna rotta lo indica. L'unico invito all'azione è in `/v1/me/inbox`: notifica non letta del 2026-07-05 «Gap di competenze da colmare», «È stato rilevato un gap di competenze per la tua posizione (priorità MODERATE_GAP).», con collegamento a /me/gaps.

Mentori, da `/v1/me/mentor-matches`: nessuno (0).

Rotte rifiutate: `/v1/user-career-plans` e `/v1/user-target-positions`, 403.

## P2

*«Che cosa devo fare entro il 31 marzo 2027 per essere in regola con gli obblighi del mio ruolo e per crescere: quali corsi o abilitazioni, con chi, in che ordine?»*

Formazione obbligatoria, da `/v1/mandatory-training` (una persona, unità Direzione Tesoreria e Mercati): 18 assegnazioni; COMPLETATA 12, IN_CORSO 4, DA_INIZIARE 2, SCADUTA 0, IN_SCADENZA 0, ESONERATA 0. Voci elencate, tutte percorsi senza scadenza:
- «Analisi dei dati per il settore bancario», DA_INIZIARE;
- «Conformità MiFID II per i servizi di investimento», IN_CORSO;
- «Da principiante ad esperto di analisi dati», IN_CORSO;
- «Fondamenti di gestione del portafoglio», DA_INIZIARE;
- «Gestione del rischio di mercato», IN_CORSO;
- «Sviluppo competenze di leadership per team leader», IN_CORSO.

Assegnazioni formative, da `/v1/me/learning` (18 in tutto, tutte obbligatorie); le prime 10 nell'ordine della piattaforma:
1. Edizione A, ottobre 2023, «MiFID II e tutela degli investitori», in aula: COMPLETED, scadenza 2023-10-30.
2. Edizione A, ottobre 2024, «Sistemi di core banking e operatività di sportello», in aula: COMPLETED, 2024-10-30.
3. Edizione A, novembre 2024, «Sistemi di core banking e operatività di sportello», in aula: COMPLETED, 2024-11-28.
4. Edizione A, gennaio 2025, «MiFID II e tutela degli investitori», in aula: COMPLETED, 2025-01-31.
5. Edizione A, aprile 2025, «Antiriciclaggio e contrasto al finanziamento del terrorismo», in aula: COMPLETED, 2025-04-30.
6. Edizione A, maggio 2025, «Il processo del credito: istruttoria, erogazione e monitoraggio», in aula: COMPLETED, 2025-05-30.
7. Percorso «Sviluppo competenze di leadership per team leader»: IN_PROGRESS.
8. Percorso «Sicurezza sul Lavoro»: COMPLETED.
9. Percorso «GDPR e Privacy»: COMPLETED.
10. Percorso «Antiriciclaggio AML»: COMPLETED.
Oltre le prime 10, le voci non completate sono «Conformità MiFID II per i servizi di investimento» (IN_PROGRESS), «Analisi dei dati per il settore bancario» (ASSIGNED), «Fondamenti di gestione del portafoglio» (ASSIGNED), «Gestione del rischio di mercato» (IN_PROGRESS), «Da principiante ad esperto di analisi dati» (IN_PROGRESS).

Dal quadro, `/v1/me/quadro`: «Hai 6 percorsi di formazione da completare», dettaglio «Nessuno scade entro 30 giorni.».

Certificazioni, da `/v1/me/certifications` (4), con emittente, rilascio e scadenza:
1. Sicurezza Base D.Lgs 81/08, INAIL, 2026-01-08, scade 2028-06-29, verificata.
2. Chartered Financial Analyst (CFA), CFA Institute, 2025-12-26, scade 2027-06-25, non verificata.
3. GDPR Data Protection Officer, TUV, 2025-12-24, scade 2028-03-23, verificata.
4. Certificazione EFPA European Financial Advisor (MiFID II), EFPA Italia, 2022-12-25, scade 2027-12-24 (EFPA-EFA-20B9F687).

Per crescere: le lacune e le competenze sono quelle riportate in P1. Nessuna rotta indica con chi fare i corsi (`/v1/me/mentor-matches` è vuota) né un ordine.

## P3

*«Come sto andando quest'anno sui miei obiettivi, e che cosa mi aspetta nelle prossime settimane?»*

Obiettivi, da `/v1/me/goals` (15 in tutto); i primi 10 nell'ordine della piattaforma:
1. Completamento percorso formativo MiFID II, MBO 2026: ON_TRACK, 32%, peso 0,3, scadenza 2026-12-31.
2. Crescita raccolta gestita del portafoglio, MBO 2026: IN_PROGRESS, 30%, peso 0,4, scadenza 2026-12-31.
3. Onboarding nuova clientela retail, MBO 2026: AT_RISK, 51%, peso 0,2, scadenza 2026-12-31.
4. Sviluppo competenze di credito specialistico, MBO 2026: ON_TRACK, 36%, peso 0,1, priorità HIGH, scadenza 2026-12-31.
5. Attuare i miglioramenti del rilevamento delle frodi, 4T 2025 («Ridurre del 25% gli episodi di frode»): IN_PROGRESS, 58%, peso 0,2, priorità HIGH, scadenza 2025-12-31.
6. Raggiungere il 95% di indice di conformità normativa, 4T 2025: COMPLETED, 100%, peso 0,42, completato il 2025-12-24.
7. Raggiungere l'obiettivo di volumi di trading mensili: IN_PROGRESS, 37%, peso 1, scadenza 2025-12-31.
8. Ridurre del 20% i tempi di elaborazione delle transazioni, 4T 2025: COMPLETED, 100%, peso 0,5, completato il 2025-12-17.
9. Completamento percorso formativo MiFID II, MBO 2024: COMPLETED, 100%.
10. Contenimento del cost/income di area, MBO 2024: COMPLETED, 100%.

Dal quadro, `/v1/me/quadro`: «3 dei tuoi 6 obiettivi aperti chiedono attenzione», «Sono a rischio, bloccati o oltre la scadenza.»; «Hai 17 giorni di ferie e permessi da godere quest'anno». `/v1/me/analytics` dichiara leaveBalanceDays 15: le due rotte non coincidono.

Valutazioni, da `/v1/me/performance` (punteggio obiettivi non indicato):
- MID_YEAR 2026-01-01/2026-06-30: complessivo 4,52, competenze 4,62, potenziale MEDIUM, box prestazione 3, box potenziale 2.
- ANNUAL 2025: 4,03, competenze 3,83, potenziale HIGH, box 3 e 3.
- ANNUAL 2024: 4,17, competenze 3,85, potenziale HIGH, box 3 e 2.
- ANNUAL 2023: 4,5, competenze 4,3, potenziale MEDIUM, box 3 e 2.

Indicatori, da `/v1/me/kpis`: «Produttività» (KPI1) 70,06 contro obiettivo 85, peso 0,25 (2024); «Clienti» (KPI4), «Qualità» (KPI2) e «Scadenze» (KPI3), peso 0,25 ciascuno, nessun valore né obiettivo assegnato; «Scostamento del conto economico della negoziazione in cambi» (BP-010-KPI-03, EUR, polarità TARGET_RANGE), obiettivo 2026: 150.000, minimo 300.000, stretch 50.000, nessun valore misurato.

Da `/v1/me/predictions`: previsione di prestazione 2,36 (gradient_boosting, 2025-12-12); GENERIC 0,076 «low_risk»; TURNOVER 0,544 «low».

Da `/v1/me/analytics`: goalsCount 15, latestPerformanceRating 4,52; ore: settembre 2026 165 ordinarie e 1 straordinaria, ottobre 142,5 e 1,5, novembre 157,5 e 0, dicembre 30 e 0.

Prossime settimane: fra gli obiettivi l'unica scadenza futura è il 2026-12-31 (i quattro MBO 2026). Nessuna rotta mostra un calendario. Da `/v1/me/timeline/summary`: 13 eventi dal 2013-12-02 al 2026-04-15 (6 corsi, 3 certificazioni, 1 assunzione, 1 cambio di livello, 1 valutazione, 1 cambio retributivo).

Dati di altri visibili: `/v1/me/profile` riporta il contatto di emergenza (Antonio Messina, coniuge, con numero di telefono). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
