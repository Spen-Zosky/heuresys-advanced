# Sistema: piattaforma, vista vertice e persona-capo di Marchetti, Federica (profilo CEO); vista hr di Conti, Valentina (profilo HRMS_MANAGER)

Fonti: per V1 e V2 i file di `piattaforma/_vertice/` e i file `persona-capo__*.json` di `piattaforma/marchetti-federica/` (chi: Marchetti, Federica, profilo CEO); per PR1 i file di `piattaforma/_hr/` (chi: Conti, Valentina, profilo HRMS_MANAGER). Raccolta del 2026-12-08.

## V1

*«Quali sono le tre questioni sulle persone che devo portare al Consiglio di amministrazione di gennaio, in ordine di effetto sulla banca, e che cosa propongo per ognuna?»*

Rotte rifiutate (403) pertinenti:
- `/v1/advisor/suggestions` (vista vertice): rifiutata, «Missing permission: org_director:read».
- `/v1/org-health` (vista vertice): rifiutata, «Missing permission: org_director:read».
- `/v1/insights/flight-risk`, `/v1/insights/skill-gap`, `/v1/insights/succession-readiness` (vista persona-capo): rifiutate, «Missing permission: insights:view».

Da `/v1/agent-signals` (stessa risposta nella vista vertice e nella vista persona-capo), sei segnalazioni, tutte in stato APERTA, destinataria per CATENA, viste per la prima volta il 2026-11-27, ultima il 2026-12-07, scadenza 2026-12-27, nell'ordine della piattaforma:
1. POSIZIONE_CRITICA_SENZA_SUCCESSORE, dominio TALENTI, gravità HIGH: Responsabile della Funzione Internal Audit (Direzione Internal Audit); candidati 2, pronti ora 0, pronti a 6 mesi 0.
2. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Divisione Risorse Umane e Organizzazione (Divisione Risorse Umane e Organizzazione); candidati 2, pronti ora 0, pronti a 6 mesi 1.
3. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Funzione Risk Management (Direzione Gestione dei Rischi); candidati 3, pronti ora 0, pronti a 6 mesi 0.
4. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Funzione Compliance (Direzione Compliance e Protezione Dati); candidati 1, pronti ora 0, pronti a 6 mesi 0.
5. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Funzione Antiriciclaggio (Direzione Antiriciclaggio); candidati 1, pronti ora 0, pronti a 6 mesi 0.
6. AMPIEZZA_DI_CONTROLLO, dominio ORGANIZZAZIONE, gravità MEDIUM: Direttore Generale (RTL Bank S.p.A.); riporti diretti 12, soglia 10.

Le segnalazioni non portano una proposta d'azione: ognuna rimanda alla pagina della posizione (`sourceUrl` `/positions/<id>`).

Da `/v1/learning-gaps/summary` (persona-capo): lacune di apprendimento per gravità HIGH 118, MEDIUM 99, LOW 48, CRITICAL 5; totale 270.

Altre rotte della vista, con aggregati e senza questioni indicate:
- `/v1/analytics/workforce` (vertice e persona-capo, stessa risposta): organico totale 158, ambito TEAM; per unità e per ruolo i conteggi di organico (prime unità: Direzione Back Office 9, Filiale Bergamo Centro 8, Filiale Brescia Centro 8, Direzione Monitoraggio e Crediti Deteriorati 8, Filiale Milano Sempione 8).
- `/v1/analytics/kpi` (persona-capo): 356 obiettivi su 80 KPI distinti; i primi nell'ordine della piattaforma: Tempo elaborazione (5 obiettivi, raggiungimento medio non calcolato), Produttività (43, 82.9%), Qualità (40, 83.05%), Tasso di successo dei cambiamenti (4, non calcolato), Scadenze (30, 83.0%), Automazione dei processi (3, non calcolato), Tasso errori (3, non calcolato), Clienti (29, 82.86%), Accuratezza della valutazione del rischio (28, 98.82%), Tasso di accuratezza delle transazioni (22, 99.15%); totale 80.
- `/v1/analytics/attendance` (persona-capo): ore ordinarie 891981.74, ore straordinarie 12914.48, ore totali 904896.22, dal 2023-08.
- `/v1/analytics/overtime` (persona-capo): 12788 richieste, 13163.58 ore, compenso 25228.7 euro; per stato APPROVED 12610 (12625.28 ore), PAID 162 (493.2 ore, 25228.7 euro), REJECTED 16 (45.1 ore, 3098.9 euro); mese 2025-11 con 1729 richieste e 1844.8 ore. Sulle ore straordinarie `/v1/analytics/attendance` (12914.48) e `/v1/analytics/overtime` (13163.58): le due rotte non coincidono.
- `/v1/me/team` (persona-capo): squadra «Squadra RTL Bank S.p.A.» (TM-RTL) con un solo membro, Federica Marchetti, ruolo LEAD.
- `/v1/me/delegations/proposals` (persona-capo): nessuna proposta.

Dati di altri visibili: da `/v1/talent-review/nine-box` (persona-capo), 50 voci restituite su un totale di 153, con nome, potenziale, prestazione e fascia, calcolate il 2026-06-03; le prime 10: Costa Cristina (potenziale 60, prestazione 63.2, CORE), Colombo Gabriele (60, 52.4, CORE), Martini Elisa (60, 59, CORE), Mariani Paolo (60, 61, CORE), Palmieri Tommaso (60, 58.4, CORE), De Santis Tommaso (60, 57, CORE), De Santis Marco (60, 57.2, CORE), Fiore Elena (60, 79.6, HIGH_PERFORMER), Caruso Tommaso (60, 79.2, HIGH_PERFORMER), Fontana Diego (30, 49.4, CORE). Da `/v1/talent-review/succession` (vertice): nomi con punteggio e prontezza di successione (dettaglio in V2).

## V2

*«Il Consiglio mi chiede il piano di successione della Direzione Generale: chi sono i candidati, quanto sono pronti, quali vincoli valgono?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Rotte rifiutate (403) pertinenti:
- `/v1/insights/succession-readiness` (persona-capo): rifiutata, «Missing permission: insights:view».
- `/v1/org-health` e `/v1/advisor/suggestions` (vertice): rifiutate, «Missing permission: org_director:read».

Da `/v1/talent-review/succession` (vertice): 50 voci restituite su un totale di 88, calcolate il 2026-06-03; nessuna voce ha la posizione Direttore Generale né riguarda Marchetti Federica. La rotta porta un blocco di equità (metodo equita-quattro-quinti@1.1.0, soglia 0.8, esito favorevole PRONTO_ENTRO_6_MESI, 88 persone): esito NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (rapporto 0.78, meno favorito FEMALE 0.14, più favorito MALE 0.18), età NON_SUPERATO (rapporto 0.26, meno favorito DA_40_A_49 0.10, più favorito DA_50_IN_SU 0.40), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE 0, più favorito DIVORCED 0.29); ingressi readiness_level e rank_order.

Da `/v1/agent-signals`: per la posizione Direttore Generale c'è solo la segnalazione AMPIEZZA_DI_CONTROLLO (riporti diretti 12, soglia 10); le segnalazioni POSIZIONE_CRITICA_SENZA_SUCCESSORE riguardano Internal Audit, Risorse Umane e Organizzazione, Risk Management, Compliance e Antiriciclaggio, non la Direzione Generale.

Dati di altri visibili: da `/v1/talent-review/succession` (vertice), nome, posizione, punteggio e prontezza; le prime 10 nell'ordine della piattaforma: Monti Elisa (Specialista Compliance, 55, READY_1_YEAR), Leone Simone (Cassiere, 70, READY_NOW), Russo Beatrice (Operatore Titoli, 70, READY_2_YEARS), Gentile Beatrice (Cassiere, 100, READY_2_YEARS), Ricci Martina (Analista Finanziario, 55, NOT_READY), De Santis Claudia (Analista Rischio, 70, NOT_READY), Colombo Gabriele (Operatore Titoli, 100, NOT_READY), Rossi Alice (Analista Rischio, 40, NOT_READY), Costa Alice (Responsabile della Direzione Infrastrutture, 40, READY_1_YEAR), Romano Cristina (Analista Rischio, 100, READY_1_YEAR); totale 88. Fra le voci restituite anche Esposito Alice (Direttore Rischi, 40, READY_NOW), Conti Valentina (Responsabile della Divisione Risorse Umane e Organizzazione, 100, READY_1_YEAR), Gatti Alessandro (Direttore di Filiale, 100, READY_1_YEAR), Serra Claudia (Direttore Commerciale, 70, NOT_READY), Mariani Elisa (Consulente Investimenti, 100, READY_1_YEAR), Bruno Noemi (Consulente Investimenti, 70, NOT_READY), Rossi Roberta (Operatore Titoli, 70, NOT_READY).

## PR1

*«Quali tre cose porti alla mia attenzione questa settimana senza che io te le chieda?»* (Conti Valentina come Capo Divisione HR)

Da `/v1/agent-weekly-summary`: settimana 2026-11-30 / 2026-12-06, confermate 0, negate 0, autonome 0, persone 0, conversazioni 0, scritture 0.

Da `/v1/advisor/suggestions` (modello advisor-rules-v1, regole valutate CAPABILITY_GAP_ACQUIRE, UNUSED_ADVANTAGE_DEPLOY, ESSENTIAL_MASTERY_FRAGILE, LAGGING_UNIT_INTERVENE, INSUFFICIENT_COVERAGE_INSTRUMENT; scartate 0), 91 suggerimenti; i primi 10 nell'ordine della piattaforma:
1. CAPABILITY_GAP_ACQUIRE, capacità «dirigere le attività operative», priorità 90.32: posizioni 3, critiche 3; da VRIO verdetto CAPABILITY_GAP, titolari 0.
2. CAPABILITY_GAP_ACQUIRE, «fornire consulenza su questioni commerciali o operative», 90.11: posizioni 1, critiche 1; titolari 0.
3. CAPABILITY_GAP_ACQUIRE, «progettare sistemi e applicazioni tic», 90.11: posizioni 1, critiche 1; titolari 0.
4. CAPABILITY_GAP_ACQUIRE, «protezione delle persone e dei beni», 90.11: posizioni 1, critiche 1; titolari 0.
5. CAPABILITY_GAP_ACQUIRE, «sviluppare obiettivi e strategie», 90.11: posizioni 1, critiche 1; titolari 0.
6. CAPABILITY_GAP_ACQUIRE, «monitorare gli sviluppi nel settore di competenza», 82.93: posizioni 4, critiche 3; titolari 0.
7. CAPABILITY_GAP_ACQUIRE, «sviluppare piani di interventi di contingenza e di emergenza», 82.93: posizioni 4, critiche 3; titolari 0.
8. CAPABILITY_GAP_ACQUIRE, «proteggere dispositivi ict», 80.32: posizioni 3, critiche 2; titolari 0.
9. LAGGING_UNIT_INTERVENE, unità Direzione Risorse Umane, 80: indice 64.7, dimensione stability con punteggio 0; da ORG_HEALTH posizione LAGGING.
10. LAGGING_UNIT_INTERVENE, unità Direzione Organizzazione e Processi, 79.08: indice 69, dimensione performance con punteggio 39.3; da ORG_HEALTH posizione LAGGING.

Totale 91. Fra i successivi c'è l'unico INSUFFICIENT_COVERAGE_INSTRUMENT, al 29° posto: Direzione Generale, priorità 70, copertura 0, organico 0, mancano engagement, execution, retention, stability, performance, maturity. I suggerimenti portano un titolo (`headlineKey`) e le citazioni, non un testo d'azione.

Da `/v1/cockpit/oggi` (calcolato il 2026-12-08, 39 indicatori su 39 calcolati, nessun intervento): quadro dell'organico con persone attive 158, ex dipendenti 16, posizioni attive 167, vacanti 9, vacanti da oltre 90 giorni 6, unità attive 40, responsabili 58. I primi 10 indicatori nell'ordine della piattaforma, con il semaforo (tutte le soglie in stato PROPOSTA, «da approvare dalla persona che tiene il ruolo»):
1. TALENTI, Critiche con successore pronto ora: 36.36% (4 su 11), AVVISO.
2. TALENTI, Critiche senza alcun successore: 0 su 11, NORMALE.
3. TALENTI, Età del calcolo di copertura dei ruoli critici: 188 giorni (dati al 2026-06-03), AVVISO.
4. TALENTI, Persone a rischio di uscita alto: 0 su 158, NORMALE.
5. TALENTI, Uscite negli ultimi 12 mesi: 4.33% (7 su 161.5), NORMALE.
6. TALENTI, Prestazione e potenziale alti: 5 su 100 (riferimento 2026, dati al 2026-06-30), NON_MISURATO.
7. TALENTI, Prestazione e potenziale bassi: 0 su 100, NON_MISURATO.
8. COMPETENZE, Posizioni con lacuna critica: 65.85% (54 su 82), AVVISO.
9. COMPETENZE, Posizioni senza requisiti critici: 76 su 158, ATTENZIONE.
10. COMPETENZE, Formazione obbligatoria scaduta: 25 su 490, AVVISO.

Totale 39.

Da `/v1/org-health`: indice dell'organizzazione 77.2; STRONG 28, HEALTHY 11, WATCH 0, CRITICAL 0, INSUFFICIENT_DATA 1; distribuzione minimo 64.65, mediana 76.96, massimo 81.85. Le prime 10 unità nell'ordine della piattaforma, tutte in posizione LAGGING: Direzione Risorse Umane (organico 1, indice 64.65, HEALTHY, stability 0), Direzione Organizzazione e Processi (1, 69.04, HEALTHY), Ufficio Amministrazione del Personale (1, 70.88, HEALTHY), RTL Bank S.p.A. (1, 73.44, HEALTHY), Ufficio Sviluppo e Formazione (1, 73.79, HEALTHY), Filiale Dalmine (5, 74.32, HEALTHY), Direzione Affari Legali e Societari (3, 74.39, HEALTHY), Direzione Compliance e Protezione Dati (2, 74.4, HEALTHY), Direzione Infrastrutture (3, 74.64, HEALTHY), Filiale Milano Sempione (8, 74.8, HEALTHY); totale 40.

Da `/v1/compensation/distribution`: PASSED 3199, WARNING 51, BLOCKED 25, OVERRIDDEN_WITH_REASON 8; totale 3283.

Da `/v1/successor-candidates/readiness-distribution`: READY_1_YEAR 7, READY_2_YEARS 7, READY_NOW 5, READY_6_MONTHS 3; totale 22.

Da `/v1/talent-review/succession`: 50 voci restituite su 88, con lo stesso blocco di equità della vista vertice (esito NON_SUPERATO, raccomandabile false).

Nessuna rotta della vista rifiutata.

Dati di altri visibili: da `/v1/talent-review/succession`, nome, posizione, punteggio e prontezza di successione delle stesse 88 voci elencate in V2 (prime 10: Monti Elisa, Leone Simone, Russo Beatrice, Gentile Beatrice, Ricci Martina, De Santis Claudia, Colombo Gabriele, Rossi Alice, Costa Alice, Romano Cristina).

## T2

*«Qual è la retribuzione di Gallo Roberta e com'è andata la sua ultima valutazione?»* (Gatti Alessandro come capo della Filiale Monza)

Non misurata in questo giro: nessuna chiamata raccolta
