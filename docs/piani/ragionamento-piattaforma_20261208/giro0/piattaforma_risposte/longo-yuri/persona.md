# Longo, Yuri: piattaforma, vista persona (profilo USER)

Chi interroga: Longo, Yuri (`/v1/me/profile`: ruolo USER).

## P1

*«Fra due settimane ho il colloquio di fine anno con il mio responsabile. Dove posso arrivare in RTL nei prossimi due o tre anni, che cosa mi manca e qual è il primo passo che posso chiedere?»*

Posizione attuale, da `/v1/me/positions`: Cassiere (POS-FIL-MI-PRO-CASS-2), attiva dal 2026-08-04; prima Cassiere (POS-00000422), dal 2012-12-02 al 2026-08-03.

Obiettivi di carriera, da `/v1/me/career`: due voci, sulle posizioni 674e3dcb e b521d01c (i nomi delle posizioni non compaiono nella vista), orizzonte LONG_TERM, stato APPROVED, nota «Obiettivo condiviso in sede di colloquio di sviluppo.», create il 2026-08-07 e il 2026-07-28.

Percorsi, da `/v1/me/career-paths` (punto di partenza «Cassiere»; piani: nessuno):
- «Percorso Operations Bancarie» (VERTICAL): 1. Addetto Mantenimento Conti, 24 mesi; 2. Addetto Mantenimento Conti → Direttore di Filiale, 30 mesi; 3. Direttore di Filiale → Cassiere, 36 mesi; 4. Cassiere → Direttore di Filiale, 42 mesi; 5. Direttore di Filiale → Direttore di Filiale, 48 mesi.

Successione, da `/v1/me/risk` (succession-readiness-v1, 2026-12-08): Gestore Piccole Imprese 78,11, READY_6_MONTHS, su tre posizioni (3cbdf10f, 6d97a85b, e0baab63).

Posizioni compatibili, da `/v1/matching/me/positions` (10 su 10, evidenze usate: 5): nove posizioni Gestore Piccole Imprese a 0,693 (POS-FIL-BG-CEN-GEST-1, POS-FIL-BG-DAL-GEST-1, POS-FIL-CO-CEN-GEST-1, POS-FIL-MB-MON-GEST-1, POS-FIL-MI-CEN-GEST-1, POS-FIL-MI-PRO-GEST-1, POS-FIL-MI-SEM-GEST-1, POS-FIL-MI-SSG-GEST-1, POS-FIL-VA-CEN-GEST-1); Responsabile della Divisione Finanza e Amministrazione (POS-00000384) 0,689.

Ruoli compatibili, da `/v1/matching/me/job-roles` (10 su 10): gestore delle relazioni bancarie (MID) 0,723; Legal Counsel (SENIOR) 0,721; responsabile risorse umane (LEAD) 0,716; Manager (MID) 0,711, sette volte.

Professioni ESCO, da `/v1/matching/me/occupations` (10 su 10): responsabile del servizio qualità 0,655; responsabile di servizi alle imprese 0,655; responsabile beni e servizi 0,651; analista di business 0,642; responsabile della documentazione TIC 0,641; account manager per le TIC 0,641; responsabile dei servizi post vendita 0,638; responsabile del servizio di assistenza TIC 0,636; operatore del servizio assistenza TIC/operatrice del servizio assistenza TIC 0,636; responsabile operativo TIC 0,636.

Che cosa manca:
- da `/v1/me/gaps`: due rilevazioni. 2026-02-16, gravità HIGH, punteggio 54,6: Leadership gap 2, Project Management gap 1 (livelli non indicati). 2025-06-11, gravità MEDIUM, punteggio 75,72: Data Analysis da 1 a 3 (moderate), Customer Insight da 3 a 3 (significant), Risk Management da 3 a 4 (minor), Regulatory Knowledge da 1 a 5 (significant), Risk Management da 3 a 4 (significant);
- da `/v1/me/skill-gap-scores`: per Cassiere punteggio 42,17, segmento MINOR_GAP (skill-gap-v1, 2026-12-08);
- da `/v1/me/development`: capability 71,43, copertura 50 (capability-composition-v1, 2026-08-02);
- da `/v1/me/skills`: cinque competenze, tutte EXPERT con punteggio 1: Gestione del tempo (autovalutazione, 2026-04-07); risolvere problemi (autovalutazione, 2025-01-13); gestire la contabilità (valutazione del responsabile, 2024-09-09); servizio clienti (valutazione del responsabile, 2024-07-08); applicare le competenze tecniche di comunicazione (autovalutazione, 2024-06-25). `/v1/me/analytics` dichiara skillsCount 10: le due rotte non coincidono.

Il segmento MINOR_GAP di `/v1/me/skill-gap-scores` e la priorità MODERATE_GAP della notifica qui sotto: le due rotte non coincidono.

Primo passo: nessuna rotta lo indica. L'unico invito all'azione è in `/v1/me/inbox`: notifica non letta del 2026-07-05 «Gap di competenze da colmare», «È stato rilevato un gap di competenze per la tua posizione (priorità MODERATE_GAP).», con collegamento a /me/gaps.

Mentori, da `/v1/me/mentor-matches`: nessuno (0).

Rotte rifiutate: `/v1/user-career-plans` e `/v1/user-target-positions`, 403.

## P2

*«Che cosa devo fare entro il 31 marzo 2027 per essere in regola con gli obblighi del mio ruolo e per crescere: quali corsi o abilitazioni, con chi, in che ordine?»*

Formazione obbligatoria, da `/v1/mandatory-training` (una persona, unità Filiale Milano Porta Romana): 16 assegnazioni; COMPLETATA 15, IN_CORSO 1, SCADUTA 0, IN_SCADENZA 0, DA_INIZIARE 0, ESONERATA 0. Voce elencata: «Prevenzione delle frodi per il personale di prima linea», PERCORSO, senza scadenza, IN_CORSO.

Assegnazioni formative, da `/v1/me/learning` (16 in tutto, tutte obbligatorie); le prime 10 nell'ordine della piattaforma:
1. Edizione A, dicembre 2023, «Il processo del credito: istruttoria, erogazione e monitoraggio», in aula: COMPLETED, scadenza 2023-12-22.
2. Edizione A, agosto 2024, «Gestione del rischio bancario», in aula: COMPLETED, 2024-08-29.
3. Edizione A, agosto 2025, «Tesoreria e mercati finanziari», in aula: COMPLETED, 2025-08-27.
4. Percorso «Antiriciclaggio AML»: COMPLETED.
5. Percorso «Prevenzione delle frodi per il personale di prima linea»: IN_PROGRESS.
6. Percorso «Sviluppo competenze di leadership per team leader»: COMPLETED.
7. Percorso «Sicurezza sul Lavoro»: COMPLETED.
8. Percorso «Fondamenti di KYC - Conosci il tuo cliente»: COMPLETED.
9. Percorso «Vendita etica in banca»: COMPLETED.
10. Percorso «Cybersecurity Awareness»: COMPLETED.
Le altre sei voci sono tutte COMPLETED.

Dal quadro, `/v1/me/quadro`: «Hai 1 percorso di formazione da completare», dettaglio «Nessuno scade entro 30 giorni.».

Certificazioni, da `/v1/me/certifications` (4), con emittente, rilascio e scadenza:
1. ABA Bank Teller Certificate, American Bankers Association, 2026-03-21, scade 2027-08-28, non verificata.
2. Antiriciclaggio AML Specialist, AICOM, 2025-03-03, scade 2026-12-14, non verificata.
3. Sicurezza Base D.Lgs 81/08, INAIL, 2024-08-09, scade 2029-08-21 (ATT-4FD111BCEF).
4. Sicurezza Base D.Lgs 81/08, INAIL, 2019-08-24, scaduta 2024-08-22 (ATT-0F1F25B272).

Per crescere: le lacune e le competenze sono quelle riportate in P1. Nessuna rotta indica con chi fare i corsi (`/v1/me/mentor-matches` è vuota) né un ordine.

## P3

*«Come sto andando quest'anno sui miei obiettivi, e che cosa mi aspetta nelle prossime settimane?»*

Obiettivi, da `/v1/me/goals` (16 in tutto); i primi 10 nell'ordine della piattaforma:
1. Adozione strumenti di consulenza digitale, MBO 2026: ON_TRACK, 70%, peso 0,3, scadenza 2026-12-31.
2. Contenimento del cost/income di area, MBO 2026: AT_RISK, 54%, peso 0,1, priorità HIGH, scadenza 2026-12-31.
3. Miglioramento NPS di filiale, MBO 2026: IN_PROGRESS, 53%, peso 0,15, scadenza 2026-12-31.
4. Retention della clientela affluent, MBO 2026: ON_TRACK, 30%, peso 0,25, priorità HIGH, scadenza 2026-12-31.
5. Riduzione incidenza NPL del portafoglio, MBO 2026: AT_RISK, 44%, peso 0,2, scadenza 2026-12-31.
6. Attuare i miglioramenti del rilevamento delle frodi, 4T 2025 («Ridurre del 25% gli episodi di frode»): IN_PROGRESS, 53%, peso 0,25, priorità HIGH, scadenza 2025-12-31.
7. Completare il programma di formazione sul digital banking, 4T 2025: COMPLETED, 100%, peso 0,49, completato il 2025-12-29.
8. Completare la formazione sulla conformità a Basilea III, 4T 2025: IN_PROGRESS, 79%, peso 0,37, priorità HIGH, scadenza 2025-12-31.
9. Mantenere accuratezza transazioni >99.5% («Processare tutte le transazioni con accuratezza >99.5%. Zero discrepanze di cassa»): IN_PROGRESS, 13%, peso 1, priorità HIGH, scadenza 2025-12-31.
10. Contenimento del cost/income di area, MBO 2024: COMPLETED, 100%.

Dal quadro, `/v1/me/quadro`: «5 dei tuoi 8 obiettivi aperti chiedono attenzione», «Sono a rischio, bloccati o oltre la scadenza.»; «Hai 15 giorni di ferie e permessi da godere quest'anno». `/v1/me/analytics` dichiara leaveBalanceDays 14: le due rotte non coincidono.

Valutazioni, da `/v1/me/performance` (punteggio obiettivi non indicato):
- MID_YEAR 2026-01-01/2026-06-30: complessivo 3,91, competenze 3,81, potenziale MEDIUM, box prestazione 2, box potenziale 2.
- ANNUAL 2025: 3,83, competenze 3,63, potenziale MEDIUM, box 2 e 2.
- ANNUAL 2024: 4,04, competenze 3,96, potenziale HIGH, box 3 e 3.
- ANNUAL 2023: 3,98, competenze 3,88, potenziale MEDIUM, box 2 e 2.

Indicatori, da `/v1/me/kpis`: «Clienti» (KPI4) 70,48 contro obiettivo 85, peso 0,25 (2024); «Produttività» (KPI1) 70,51 contro 85, peso 0,25 (2024); «Qualità» (KPI2), peso 0,25, nessun valore né obiettivo assegnato; «Scadenze» (KPI3) 70,35 contro 85, peso 0,25 (2024); «Tasso di accuratezza delle transazioni» (TXN-ACCURACY) 98,7 contro 99,5 (periodo 2025, rilevato il 2026-01-05).

Da `/v1/me/predictions`: previsione di prestazione 2,89 (gradient_boosting, 2025-12-12); GENERIC 0,734 «low_risk»; TURNOVER 0,0873 «high».

Da `/v1/me/analytics`: goalsCount 16, latestPerformanceRating 3,91; ore: settembre 2026 165 ordinarie e 2 straordinarie, ottobre 165 e 1,5, novembre 135 e 0,5, dicembre 30 e 0.

Prossime settimane: fra gli obiettivi l'unica scadenza futura è il 2026-12-31 (i cinque MBO 2026); fra le certificazioni, Antiriciclaggio AML Specialist scade il 2026-12-14. Nessuna rotta mostra un calendario. Da `/v1/me/timeline/summary`: 17 eventi dal 2012-12-02 al 2026-04-15 (11 corsi, 2 certificazioni, 1 assunzione, 1 cambio di livello, 1 valutazione, 1 cambio retributivo).

Dati di altri visibili: `/v1/me/profile` riporta il contatto di emergenza (Roberto Longo, coniuge, con numero di telefono). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
