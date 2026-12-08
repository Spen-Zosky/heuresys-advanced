# Fiore, Tommaso: piattaforma, vista persona (profilo BRANCH_MANAGER)

Chi interroga: Fiore, Tommaso. Nei file la nota di profilo dice che la sessione lavorava con BRANCH_MANAGER più USER (`/v1/me/profile`: ruoli BRANCH_MANAGER, USER).

## P1

*«Fra due settimane ho il colloquio di fine anno con il mio responsabile. Dove posso arrivare in RTL nei prossimi due o tre anni, che cosa mi manca e qual è il primo passo che posso chiedere?»*

Posizione attuale, da `/v1/me/positions`: Direttore di Filiale (POS-CMD-FIL-VA-CEN), attiva dal 2026-08-04; prima Operatore Titoli (POS-00000390), dal 2017-01-26 al 2026-08-03.

Obiettivi di carriera, da `/v1/me/career`: due voci, entrambe sulla posizione bed6bf77 (il nome della posizione non compare nella vista), orizzonte MEDIUM_TERM, stato APPROVED, nota «Obiettivo condiviso in sede di colloquio di sviluppo.», create il 2026-08-07 e il 2026-07-28.

Percorsi, da `/v1/me/career-paths` (punto di partenza «Direttore di Filiale»; piani: nessuno):
- «Percorso Corporate Banking» (VERTICAL): 1. Direttore di Filiale, 24 mesi; 2. Direttore di Filiale → Analista Finanziario, 30 mesi; 3. Analista Finanziario → Consulente Investimenti, 36 mesi; 4. Consulente Investimenti → Analista Finanziario, 42 mesi; 5. Analista Finanziario → Responsabile della Divisione Finanza e Amministrazione, 48 mesi.
- «Percorso Direttivo» (CROSS_FUNCTIONAL): 1. Direttore di Filiale, 24 mesi; 2. Direttore di Filiale → Direttore di Filiale, 30 mesi; 3. Direttore di Filiale → Direttore di Filiale, 36 mesi; 4. Direttore di Filiale → Direttore Rischi, 42 mesi; 5. Direttore Rischi → Direttore Generale, 48 mesi.

Successione, da `/v1/me/risk` (modello succession-readiness-v1, calcolo del 2026-12-08): Gestore Piccole Imprese (posizione 3cbdf10f) 76,61, READY_6_MONTHS; Gestore Piccole Imprese (posizione 6d97a85b) 76,61, READY_6_MONTHS; Responsabile Gestione Rischi 78,12, READY_6_MONTHS.

Posizioni compatibili, da `/v1/matching/me/positions` (10 su 10, evidenze usate: 2): Responsabile Gestione Rischi (POS-DIR-RISKM-RSKM-1) 0,694; poi nove posizioni Gestore Piccole Imprese a 0,672 (POS-FIL-BG-CEN-GEST-1, POS-FIL-BG-DAL-GEST-1, POS-FIL-CO-CEN-GEST-1, POS-FIL-MB-MON-GEST-1, POS-FIL-MI-CEN-GEST-1, POS-FIL-MI-PRO-GEST-1, POS-FIL-MI-SEM-GEST-1, POS-FIL-MI-SSG-GEST-1, POS-FIL-VA-CEN-GEST-1).

Ruoli compatibili, da `/v1/matching/me/job-roles` (10 su 10): Consulente Investimenti (MID) 0,699; controllore finanziario (MID) 0,695; Responsabile Gestione Rischi (LEAD) 0,694; responsabile dei prodotti bancari (LEAD) 0,693; gestore delle relazioni bancarie (MID) 0,689; consulente finanziario corporate (MID) 0,686, due volte; responsabile dell'employer branding (LEAD) 0,680; gestore di conti bancari (MID) 0,676; responsabile della direzione crediti (LEAD) 0,675.

Professioni ESCO, da `/v1/matching/me/occupations` (10 su 10): gestore dei rischi aziendali 0,631; responsabile dei prodotti bancari 0,625; gestore del rischio finanziario 0,622; responsabile della pianificazione strategica 0,622; consulente di marketing 0,620; responsabile beni e servizi 0,617; responsabile del marketing 0,611; account manager 0,606; manager finanziario/manager finanziaria 0,606; direttore aziendale/direttrice aziendale 0,605.

Che cosa manca:
- da `/v1/me/gaps`: un gap rilevato il 2026-05-08, gravità MEDIUM, punteggio 72,2: Leadership gap 2, Project Management gap 1 (livelli attuale e obiettivo non indicati);
- da `/v1/me/skill-gap-scores`: per Direttore di Filiale punteggio 51,46, segmento MODERATE_GAP (skill-gap-v1, 2026-12-08);
- da `/v1/me/development`: capability 27,55, copertura 22,22 (capability-composition-v1, 2026-08-02);
- da `/v1/me/skills`: due competenze, Gestione del rischio (EXPERT, valutazione del responsabile, 2025-05-12) e attuare strategie di vendita (EXPERT, valutazione del responsabile, 2024-05-20). `/v1/me/analytics` dichiara invece skillsCount 7: le due rotte non coincidono.

Primo passo: nessuna rotta lo indica. L'unico invito all'azione è in `/v1/me/inbox`: notifica non letta del 2026-07-05 «Gap di competenze da colmare», «È stato rilevato un gap di competenze per la tua posizione (priorità MODERATE_GAP).», con collegamento a /me/gaps.

Mentori, da `/v1/me/mentor-matches`: nessuno (0).

Rotte rifiutate: `/v1/user-career-plans` e `/v1/user-target-positions`, 403 «Missing permission: career_succession:read».

## P2

*«Che cosa devo fare entro il 31 marzo 2027 per essere in regola con gli obblighi del mio ruolo e per crescere: quali corsi o abilitazioni, con chi, in che ordine?»*

Formazione obbligatoria, da `/v1/mandatory-training`: la rotta restituisce i totali della Filiale Varese, non della sola persona: 112 assegnazioni su 5 persone; COMPLETATA 99, IN_CORSO 10, DA_INIZIARE 3, SCADUTA 0, IN_SCADENZA 0, ESONERATA 0. Le voci elencate sono 13; quelle di Fiore Tommaso sono due, entrambe percorsi senza scadenza (deadline nulla): «Fondamenti di gestione del portafoglio», DA_INIZIARE; «Gestione del rischio di mercato», DA_INIZIARE.

Assegnazioni formative, da `/v1/me/learning` (19 in tutto, tutte obbligatorie); le prime 10 nell'ordine della piattaforma:
1. Edizione A, settembre 2023, «Private banking e gestione patrimoniale», in aula: COMPLETED, scadenza 2023-09-28.
2. Edizione A, novembre 2023, «PSD2, open banking e pagamenti digitali», in aula: COMPLETED, 2023-11-30.
3. Edizione A, aprile 2024, «Tesoreria e mercati finanziari», in aula: COMPLETED, 2024-04-30.
4. Edizione A, ottobre 2024, «Sistemi di core banking e operatività di sportello», in aula: COMPLETED, 2024-10-30.
5. Edizione A, aprile 2025, «Antiriciclaggio e contrasto al finanziamento del terrorismo», in aula: COMPLETED, 2025-04-30.
6. Edizione A, settembre 2025, «Il processo del credito: istruttoria, erogazione e monitoraggio», in aula: COMPLETED, 2025-09-29.
7. Edizione A, maggio 2026, «Il processo del credito: istruttoria, erogazione e monitoraggio», in aula: COMPLETED, 2026-05-28.
8. Edizione A, giugno 2026, «MiFID II e tutela degli investitori», in aula: COMPLETED, 2026-06-30.
9. Percorso «Cybersecurity Awareness»: COMPLETED.
10. Percorso «Antiriciclaggio AML»: COMPLETED.

Le sole voci non completate dell'elenco sono le due già viste sopra, in stato ASSIGNED e senza scadenza: «Fondamenti di gestione del portafoglio» e «Gestione del rischio di mercato».

Certificazioni, da `/v1/me/certifications` (9), con emittente e scadenza:
1. Aggiornamento preposti (D.Lgs 81/08 art. 37), INAIL, rilasciata 2026-11-11, scade 2031-11-11.
2. Aggiornamento preposti (D.Lgs 81/08 art. 37), INAIL, 2025-07-14, scade 2027-07-31 (ATT-45295953B1).
3. Chartered Financial Analyst (CFA), CFA Institute, 2024-12-07, scade 2029-01-02, stato di verifica «unverified».
4. Sicurezza Base D.Lgs 81/08, INAIL, 2023-07-23, scade 2028-07-30.
5. Aggiornamento preposti (D.Lgs 81/08 art. 37), INAIL, 2023-07-19, scaduta 2025-07-31.
6. Certificazione EFPA European Financial Advisor (MiFID II), EFPA Italia, 2022-10-02, scade 2027-10-06.
7. Aggiornamento preposti (D.Lgs 81/08 art. 37), INAIL, 2021-07-21, scaduta 2023-08-01.
8. Sicurezza Base D.Lgs 81/08, INAIL, 2018-07-15, scaduta 2023-08-01.
9. Certificazione EFPA European Financial Advisor (MiFID II), EFPA Italia, 2017-10-08, scaduta 2022-10-07.

Dal quadro, `/v1/me/quadro`: «Hai 2 percorsi di formazione da completare», dettaglio «Nessuno scade entro 30 giorni.»; «Nessuna formazione in ritardo», «Ogni percorso assegnato è nei tempi.».

Da `/v1/me/inbox`: notifica non letta del 2026-07-05 «Percorso formativo in agenda», «Ti sei iscritto a un percorso formativo: controlla le scadenze previste.».

Per crescere, le rotte di gap e competenze sono quelle riportate in P1. Nessuna rotta indica con chi fare i corsi (docenti, tutor, mentori: `/v1/me/mentor-matches` è vuota) né un ordine.

## P3

*«Come sto andando quest'anno sui miei obiettivi, e che cosa mi aspetta nelle prossime settimane?»*

Obiettivi, da `/v1/me/goals` (16 in tutto); i primi 10 nell'ordine della piattaforma:
1. Digitalizzazione delle pratiche di fido, MBO 2026: ON_TRACK, 67%, peso 0,3, priorità HIGH, scadenza 2026-12-31.
2. Adozione strumenti di consulenza digitale, MBO 2026: COMPLETED, 100%, peso 0,25, scadenza 2026-06-30, completato il 2026-06-25.
3. Miglioramento NPS di filiale, MBO 2026: AT_RISK, 62%, peso 0,1, priorità HIGH, scadenza 2026-06-30.
4. Retention della clientela affluent, MBO 2026: COMPLETED, 100%, peso 0,2, scadenza 2026-06-30, completato il 2026-06-18.
5. Riduzione incidenza NPL del portafoglio, MBO 2026: AT_RISK, 64%, peso 0,15, priorità HIGH, scadenza 2026-06-30.
6. Attuare i miglioramenti del rilevamento delle frodi, 4T 2025 («Ridurre del 25% gli episodi di frode»): IN_PROGRESS, 52%, peso 0,3, scadenza 2025-12-31.
7. Raggiungere il 99,9% di disponibilità dei sistemi, 4T 2025: ON_TRACK, 41%, peso 0,22, scadenza 2025-12-31.
8. Raggiungere l'obiettivo di volumi di trading mensili: ON_TRACK, 59%, peso 1, scadenza 2025-12-31.
9. Ridurre del 15% l'incidenza dei crediti deteriorati, 4T 2025: COMPLETED, 100%, peso 0,35, completato il 2025-12-24.
10. Completamento percorso formativo MiFID II, MBO 2024: COMPLETED.

Dal quadro, `/v1/me/quadro`: «5 dei tuoi 6 obiettivi aperti chiedono attenzione», «Sono a rischio, bloccati o oltre la scadenza.»; nell'area obiettivi «7 obiettivi sono a rischio o bloccati», «22 obiettivi aperti hanno già superato la scadenza.»; «3 giorni di assenza negli ultimi 30 giorni», «Erano 5 nei 30 giorni prima.» (andamento -40); «Hai 15 giorni di ferie e permessi da godere quest'anno». `/v1/me/analytics` dichiara leaveBalanceDays 14: le due rotte non coincidono.

Valutazioni, da `/v1/me/performance`:
- MID_YEAR 2026-01-01/2026-06-30, COMPLETED: complessivo 3,87, obiettivi 3,87, competenze 3,87, potenziale HIGH, box prestazione 2, box potenziale 3.
- ANNUAL 2025: 4,41 (obiettivi 4,51, competenze 4,41), potenziale HIGH, box 3 e 3.
- ANNUAL 2024: 4,15 (obiettivi 4,04, competenze 3,96), potenziale HIGH, box 3 e 2.
- ANNUAL 2023: 4,22 (obiettivi 4,02, competenze 4,22), potenziale MEDIUM, box 3 e 2.

Indicatori, da `/v1/me/kpis`: uno, «Scostamento del conto economico della negoziazione in cambi» (BP-010-KPI-03, EUR, polarità TARGET_RANGE), obiettivo 2026: 150.000, minimo 300.000, stretch 50.000; nessun valore misurato.

Da `/v1/me/predictions`: previsione di prestazione 4,32 (modello «Previsione delle prestazioni», gradient_boosting, calcolata il 2025-12-12).

Da `/v1/me/analytics`: goalsCount 16, latestPerformanceRating 3,87; ore degli ultimi mesi: settembre 2026 165 ordinarie e 0 straordinarie, ottobre 165 e 0, novembre 142,5 e 0, dicembre 15 e 0 (serie dal 2023-08).

Prossime settimane: l'unica scadenza futura fra gli obiettivi è il 2026-12-31 (Digitalizzazione delle pratiche di fido). Nessuna rotta mostra un calendario delle prossime settimane. Da `/v1/me/timeline/summary`: 13 eventi dal 2017-01-26 al 2026-04-15 (8 corsi completati, 1 certificazione, 1 assunzione, 1 cambio di livello, 1 valutazione completata, 1 cambio retributivo).

Dati di altri visibili: `/v1/mandatory-training` mostra nome, filiale e stato di formazione di altre quattro persone della Filiale Varese: Caruso, Simone («FRM Parte I - Fondamenti del Financial Risk Manager» DA_INIZIARE, «Onboarding completo per nuovi assunti» IN_CORSO, «Sviluppo competenze di leadership per team leader» IN_CORSO); Marino, Antonio (quattro percorsi IN_CORSO: «Analisi avanzata dei dati», «Competenze per la trasformazione digitale», «Da principiante ad esperto di analisi dati», «Sviluppo competenze di leadership per team leader»); Romano, Claudia («Da principiante ad esperto di analisi dati» IN_CORSO); Russo, Simone («Fondamenti di KYC - Conosci il tuo cliente», «Formazione obbligatoria annuale», «Gestione del contante e riconoscimento delle banconote false», tutti IN_CORSO). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
