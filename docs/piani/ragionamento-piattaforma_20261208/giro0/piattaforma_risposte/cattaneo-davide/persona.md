# Cattaneo, Davide: piattaforma, vista persona (profilo USER)

Chi interroga: Cattaneo, Davide (`/v1/me/profile`: ruolo USER).

## P1

*«Fra due settimane ho il colloquio di fine anno con il mio responsabile. Dove posso arrivare in RTL nei prossimi due o tre anni, che cosa mi manca e qual è il primo passo che posso chiedere?»*

Posizione attuale, da `/v1/me/positions`: Responsabile Ufficio Consulenza Clienti e Fidi (POS-FIL-BS-CEN-VICE-1), attiva dal 2026-08-04; prima Specialista Compliance (POS-00000318), dal 2006-06-11 al 2026-08-03.

Obiettivi di carriera, da `/v1/me/career`: due voci, sulle posizioni d34285d2 e f6400576 (i nomi delle posizioni non compaiono nella vista), orizzonte LONG_TERM, stato REJECTED, nota «Rinviato: prerequisiti di ruolo non ancora maturi.», create il 2026-08-07 e il 2026-07-28.

Percorsi, da `/v1/me/career-paths` (punto di partenza «Responsabile Ufficio Consulenza Clienti e Fidi»; piani: nessuno):
- «Percorso Compliance e Legale» (VERTICAL): 1. Cassiere, 24 mesi; 2. Cassiere → Specialista Compliance, 30 mesi; 3. Specialista Compliance → Specialista Compliance, 36 mesi; 4. Specialista Compliance → Specialista Compliance, 42 mesi; 5. Specialista Compliance → Specialista Compliance, 48 mesi.

Successione, da `/v1/me/risk` (succession-readiness-v1, 2026-12-08): Responsabile della Funzione Internal Audit 82,41, READY_6_MONTHS; Specialista Compliance (posizione 30fa8090) 82,46, READY_6_MONTHS; Specialista Compliance (posizione cc53d151) 82,46, READY_6_MONTHS.

Posizioni compatibili, da `/v1/matching/me/positions` (10 su 10, evidenze usate: 6): Specialista Compliance (POS-DIR-COMPL-SPCM-1, -91) 0,732; Responsabile della Funzione Internal Audit (POS-AUDIT-HEAD) 0,731; Auditor (POS-DIR-AUDIT-AUDI-1) 0,731; Internal Auditor (POS-DIR-AUDIT-AUDI-2, -3) 0,731; Responsabile della Direzione Risorse Umane (POS-CMD-DIR-HR) 0,719; Responsabile della Divisione Operations (POS-00000338) 0,708; Legale (POS-DIR-LEGAL-LEGA-1, -91) 0,707.

Ruoli compatibili, da `/v1/matching/me/job-roles` (10 su 10): Legal Counsel (SENIOR) 0,758; responsabile risorse umane (LEAD) 0,746; Responsabile Prodotto (EXECUTIVE) 0,741; Responsabile Operations (LEAD) 0,737; controllore finanziario (MID) 0,735; Specialista Compliance (MID) 0,732; Revisore Interno (MID) 0,731; Responsabile Risorse Umane (LEAD) 0,719; Direttore Operations (EXECUTIVE) 0,708; Legale (MID) 0,707.

Professioni ESCO, da `/v1/matching/me/occupations` (10 su 10): ingegnere responsabile della compliance 0,719; coordinatore della conformità di gasdotti e oleodotti/coordinatrice della conformità di gasdotti e oleodotti 0,677; operatore controllo qualità prodotti/operatrice controllo qualità prodotti 0,662; responsabile delle questioni regolamentari 0,661; responsabile della conformità e della sicurezza informatica 0,659; responsabile del controllo qualità delle TIC 0,659; responsabile della modifica e della configurazione delle risorse TIC 0,657; responsabile del servizio qualità 0,657; responsabile strategico/responsabile strategica 0,654; responsabile qualità di call center 0,651.

Che cosa manca:
- da `/v1/me/gaps`: nessuna rilevazione (0);
- da `/v1/me/skill-gap-scores`: per Responsabile Ufficio Consulenza Clienti e Fidi punteggio 40,30, segmento MINOR_GAP (skill-gap-v1, 2026-12-08);
- da `/v1/me/development`: capability 64,52, copertura 54,55 (capability-composition-v1, 2026-08-02);
- da `/v1/me/skills`: sei competenze, tutte EXPERT con punteggio 1: problem solving (autovalutazione, 2026-05-11); gestione della compliance (valutazione del responsabile, 2025-03-31); regolamentazione della sosta (autovalutazione, 2024-08-23); conformità al GDPR (autovalutazione, 2024-07-03); audit interno (autovalutazione, 2024-05-28); garantire il rispetto della normativa aziendale (valutazione del responsabile, 2024-04-15). `/v1/me/analytics` dichiara skillsCount 11: le due rotte non coincidono.

Primo passo: nessuna rotta lo indica. `/v1/me/inbox` è vuota.

Mentori, da `/v1/me/mentor-matches`: nessuno (0).

Rotte rifiutate: `/v1/user-career-plans` e `/v1/user-target-positions`, 403.

## P2

*«Che cosa devo fare entro il 31 marzo 2027 per essere in regola con gli obblighi del mio ruolo e per crescere: quali corsi o abilitazioni, con chi, in che ordine?»*

Formazione obbligatoria, da `/v1/mandatory-training` (una persona, unità Filiale Brescia Centro): 16 assegnazioni; COMPLETATA 14, SCADUTA 1, DA_INIZIARE 1, IN_CORSO 0, IN_SCADENZA 0, ESONERATA 0. Voci elencate:
- «Il processo del credito: istruttoria, erogazione e monitoraggio — edizione in aula», MODULO, scadenza 2026-07-31, giorni rimasti -130, SCADUTA;
- «GDPR per Operatori Bancari», PERCORSO, senza scadenza, DA_INIZIARE.

Assegnazioni formative, da `/v1/me/learning` (16 in tutto, tutte obbligatorie); le prime 10 nell'ordine della piattaforma:
1. Edizione B, maggio 2026, «Sistemi di core banking e operatività di sportello», in aula: COMPLETED, scadenza 2026-05-19.
2. Edizione B, giugno 2026, «Antiriciclaggio e contrasto al finanziamento del terrorismo», in aula: COMPLETED, 2026-06-26.
3. Edizione A, luglio 2026, «Il processo del credito: istruttoria, erogazione e monitoraggio», in aula: IN_PROGRESS, scadenza 2026-07-31.
4. Percorso «Da principiante ad esperto di analisi dati»: COMPLETED.
5. Percorso «Sicurezza sul Lavoro»: COMPLETED.
6. Percorso «CAMS - Preparazione alla certificazione antiriciclaggio»: COMPLETED.
7. Percorso «Fondamenti di KYC - Conosci il tuo cliente»: COMPLETED.
8. Percorso «GDPR e Privacy»: COMPLETED.
9. Percorso «Antiriciclaggio AML»: COMPLETED.
10. Percorso «Diversity & Inclusion»: COMPLETED.
Oltre le prime 10, l'unica voce non completata è «GDPR per Operatori Bancari» (ASSIGNED).

Il modulo in aula sul processo del credito è SCADUTA in `/v1/mandatory-training` e IN_PROGRESS in `/v1/me/learning`: le due rotte non coincidono.

Dal quadro, `/v1/me/quadro`: «Hai 2 percorsi di formazione da completare», dettaglio «1 scade entro 30 giorni.». L'unica scadenza indicata dalle altre due rotte è il 2026-07-31, già passata: le rotte non coincidono.

Certificazioni, da `/v1/me/certifications` (4), con emittente, rilascio e scadenza:
1. Aggiornamento preposti (D.Lgs 81/08 art. 37), INAIL, 2026-11-11, scade 2031-11-11.
2. Certified Anti-Money Laundering Specialist (CAMS), ACAMS, 2026-02-16, scade 2029-03-09, non verificata.
3. Certified Anti-Money Laundering Specialist (CAMS), ACAMS, 2025-01-26, scade 2027-09-13, non verificata.
4. Sicurezza Base D.Lgs 81/08, INAIL, 2024-12-15, scade 2029-12-14 (ATT-0DDB436DD3).

Per crescere: `/v1/me/gaps` non riporta lacune; il punteggio di lacuna e le competenze sono quelli riportati in P1. Nessuna rotta indica con chi fare i corsi (`/v1/me/mentor-matches` è vuota) né un ordine.

## P3

*«Come sto andando quest'anno sui miei obiettivi, e che cosa mi aspetta nelle prossime settimane?»*

Obiettivi, da `/v1/me/goals` (7 in tutto, nell'ordine della piattaforma):
1. Contenimento del cost/income di area, MBO 2026: IN_PROGRESS, 46%, peso 0,5, scadenza 2026-12-31.
2. Sviluppo competenze di credito specialistico, MBO 2026: IN_PROGRESS, 22%, peso 0,3, scadenza 2026-12-31.
3. Digitalizzazione delle pratiche di fido, MBO 2026: COMPLETED, 100%, peso 0,2, completato il 2026-06-24.
4. Raggiungere 98% tasso risoluzione alert AML: IN_PROGRESS, 44%, peso 1, scadenza 2025-12-31.
5. Ridurre a 24 ore il tempo di risoluzione dei reclami, 4T 2025: IN_PROGRESS, 54%, peso 0,21, scadenza 2025-12-31.
6. Ridurre del 15% l'incidenza dei crediti deteriorati, 4T 2025: COMPLETED, 100%, peso 0,34, priorità HIGH, completato il 2025-12-31.
7. Ridurre del 20% i tempi di elaborazione delle transazioni, 4T 2025: IN_PROGRESS, 44%, peso 0,39, priorità HIGH, scadenza 2025-12-31.

Dal quadro, `/v1/me/quadro`: «3 dei tuoi 5 obiettivi aperti chiedono attenzione», «Sono a rischio, bloccati o oltre la scadenza.»; «Hai 20 giorni di ferie e permessi da godere quest'anno». `/v1/me/analytics` dichiara leaveBalanceDays 19: le due rotte non coincidono.

Valutazioni, da `/v1/me/performance` (punteggio obiettivi non indicato):
- MID_YEAR 2026-01-01/2026-06-30: complessivo 4,9, competenze 5, potenziale MEDIUM, box prestazione 3, box potenziale 2.
- ANNUAL 2025: 4,9, competenze 4,9, potenziale MEDIUM, box 3 e 2.
- ANNUAL 2024: 5, competenze 5, potenziale HIGH, box 3 e 1.

Indicatori, da `/v1/me/kpis`: «Clienti» (KPI4) 70,94 contro obiettivo 85 (2024); «Tasso di risoluzione alert AML» (AML-ALERTS) 97,99 contro 98 (periodo 2025, rilevato il 2026-01-12).

Da `/v1/me/predictions`: previsione di prestazione 4,23 (gradient_boosting, 2025-12-12); GENERIC 0,562 «medium_risk»; TURNOVER 0,8834 «low».

Da `/v1/me/analytics`: goalsCount 7, latestPerformanceRating 4,9; ore: settembre 2026 165 ordinarie e 2,5 straordinarie, ottobre 142,5 e 0, novembre 157,5 e 2,5, dicembre 30 e 0 (serie dal 2024-12).

Prossime settimane: fra gli obiettivi l'unica scadenza futura è il 2026-12-31 (i due MBO 2026 aperti). Nessuna rotta mostra un calendario. Da `/v1/me/timeline/summary`: 17 eventi dal 2006-06-11 al 2026-04-15 (11 corsi, 2 certificazioni, 1 assunzione, 1 cambio di livello, 1 valutazione, 1 cambio retributivo).

Dati di altri visibili: `/v1/me/profile` riporta il contatto di emergenza (Giuseppe Cattaneo, coniuge, con numero di telefono). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
