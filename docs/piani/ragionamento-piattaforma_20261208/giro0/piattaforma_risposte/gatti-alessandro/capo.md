# Gatti, Alessandro: piattaforma, vista capo (profilo MANAGER)

Chi entra: Martini, Riccardo, profilo MANAGER, e interroga le rotte su Gatti, Alessandro. Fonte: i file `capo__*.json` raccolti il 2026-12-08. Tutte le rotte della vista rispondono 200.

## C1

*«Devo chiudere la valutazione annuale di questa persona e proporre il suo piano di sviluppo per il 2027: come lavora, quanto vale oggi per la banca, che cosa le propongo e qual è il primo passo?»*

Valutazioni (da /v1/performance-reviews, 4 voci, tutte COMPLETED, valutatore a6494c95, autovalutazione NOT_STARTED, `developmentPlan`, `careerAspirations`, `calibratedRating` e `calibrationNotes` vuoti in tutte):
- MID_YEAR 2026 (2026-01-01 / 2026-06-30): complessiva 4,9, obiettivi 4,7, competenze 4,8, potenziale MEDIUM, box prestazione 3 e potenziale 2; forza «Solida padronanza del ruolo e affidabilità costante»; da migliorare «Rafforzare la pianificazione delle attività di lungo periodo»; commento «Periodo con margini di crescita; piano di sviluppo condiviso.»; presa visione 2026-07-24.
- ANNUAL 2025: complessiva 4,9, obiettivi 4,7, competenze 4,7, potenziale MEDIUM, box 3 e 2; forza «Proattività nel proporre miglioramenti di processo»; da migliorare «Rafforzare la pianificazione delle attività di lungo periodo»; commento «Obiettivi sostanzialmente raggiunti nel periodo di riferimento.»
- ANNUAL 2024: complessiva 5, obiettivi 5, competenze 5, potenziale HIGH, box 3 e 2; forza «Buone competenze tecniche nel ruolo. Affidabilità e costanza nelle performance. Collaborazione efficace con il team.»; da migliorare «Sviluppare competenze di leadership. Migliorare gestione del tempo. Approfondire conoscenze tecniche specifiche del settore.»; commento «Performance positiva nell'anno. Continuare percorso di sviluppo con focus su competenze identificate.»
- ANNUAL 2023: complessiva 4,9, obiettivi 5, competenze 4,7, potenziale LOW, box 3 e 1; forza «Buona autonomia operativa e gestione delle priorità»; da migliorare «Sviluppare la visione cross-funzionale oltre il proprio presidio»; commento «Risultati oltre le attese su più obiettivi assegnati.»

Su ognuna la rotta riporta la `condivisioneEccezione` «Valutazione completata e già presa in visione dalla persona, ma mai condivisa formalmente: il passo di condivisione del flusso di valutazione non è mai stato realizzato (istruttoria del 9 settembre 2026, punto C2). Non è un dato da correggere: è una funzionalità che manca.» Nessuna valutazione ANNUAL 2026 compare.

Matrice nove riquadri (da /v1/talent-review/nine-box): STAR, prestazione 100 (HIGH), potenziale 90 (HIGH), calcolato il 2026-06-03. Controllo di equità allegato: NON_SUPERATO, `raccomandabile: false`, metodo equita-quattro-quinti@1.1.0, soglia 0,8, 73 persone; genere NON_SUPERATO (0,65, meno favorito FEMALE), età SUPERATO (0,97), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,41, meno favorito DIVORCED).

Aderenza al ruolo (da /v1/talent-review/fit): Direttore di Filiale (posizione 21a6006c), OVERALL 67,95, calcolata il 2026-05-13.

Prontezza e successione (da /v1/talent-review/readiness e /v1/talent-review/succession): per Direttore di Filiale (21a6006c), prontezza READY_1_YEAR valore 66; successione valore 100, READY_1_YEAR, rango 1. Controllo di equità: NON_SUPERATO, `raccomandabile: false`, 42 persone.

Obiettivi (da /v1/goals, totale 13; primi 10 nell'ordine della rotta): Crescita raccolta gestita del portafoglio — MBO 2026, ON_TRACK 37%, peso 0,2, scadenza 2026-12-31; Contenimento del cost/income di area — MBO 2024, COMPLETED; Contenimento del cost/income di area — MBO 2026, AT_RISK 59%, peso 0,3, scadenza 2026-12-31; Retention della clientela affluent — MBO 2024, COMPLETED; Retention della clientela affluent — MBO 2023, COMPLETED; Riduzione incidenza NPL del portafoglio — MBO 2024, COMPLETED; Riduzione incidenza NPL del portafoglio — MBO 2023, COMPLETED; Miglioramento NPS di filiale — MBO 2026, IN_PROGRESS 60%, peso 0,5, scadenza 2026-12-31; Miglioramento NPS di filiale — MBO 2024, COMPLETED; Migliorare NPS filiale di 10 punti, IN_PROGRESS 11%, scadenza 2025-12-31.

Evidenze (da /v1/evidence/subject, totale 68, restituite 50; primi 10 nell'ordine della rotta): corso «Private banking e gestione patrimoniale» (2026-07-31) 83; valutazioni di competenza del 2026-07-27 — Esecuzione tecnica 4,7, Conoscenza del settore 4,8, Condotta professionale 5, Esecuzione tecnica 4,9, Esecuzione tecnica 4,9, Condotta professionale 5, Conoscenza del settore 5, Conoscenza del settore 4,5, Condotta professionale 4,7. Fra le evidenze successive, quelle con un testo o un confronto:
- valutazioni comportamentali del 2026-06-03: Conoscenza del settore 80 (autovalutazione 2,3, responsabile 4), Esecuzione tecnica 74 (2,3 e 3,7), Condotta professionale 84 (3,3 e 4,2);
- autovalutazioni del 2026-04-23 e del 2026-01-05: SKILL 5, BEHAVIOR 5, KNOWLEDGE 5, ATTITUDE 5, ABILITY 4;
- valutazioni di competenza del 2026-02-28: Condotta professionale 4,2 «Comportamento costantemente professionale»; Esecuzione tecnica 3,7 «Buona qualità del lavoro tecnico»; Conoscenza del settore 4 «Solida comprensione dimostrata»;
- feedback continuo: 2025-11-16 COACHING «Il nuovo processo che hai proposto ci ha fatto risparmiare molto tempo.»; 2025-10-17 CONSTRUCTIVE «Prova il nuovo cruscotto per produrre i rapporti più in fretta.»;
- feedback 360 del 2025-11-07: MANAGER 4,92 «Prende iniziativa e porta risultati»; SELF 5 «Impegnato nella crescita professionale e nell'apprendimento».

Lacune (da /v1/learning-gaps, 2 voci): 2026-05-27, MEDIUM, 78,43: Regulatory Knowledge (1 su 3, «minor»), Strategic Planning (1 su 3, «moderate»), Customer Insight (3 su 5, «significant»); 2025-12-01, HIGH, 67,95: Negotiation (3 su 3, «minor»), Customer Insight (2 su 3, «moderate»).

Previsione di prestazione (da /v1/predictions, PERFORMANCE, calcolata il 2025-12-12, periodo «Q1 2025»): valore 4,73, intervallo indicato 2,94–3,9, `is_high_potential: false`, fattori tenure, past_performance, skills; suggerimenti: training, mentorship, stretch_projects.

Sviluppo e carriera: piani di carriera (da /v1/user-career-plans): nessuno. Posizioni obiettivo (da /v1/user-target-positions, 2 voci, LONG_TERM, APPROVED, «Obiettivo condiviso in sede di colloquio di sviluppo.»): posizione bed6bf77 (approvata da a6494c95, aggiornata il 2026-11-11); Responsabile della Divisione Operations (000006b3, nome da /v1/matching/users/…/positions; approvata da 72c5d9ca).

Compatibilità (da /v1/matching/users/…/positions, job-roles, occupations, 10 voci ciascuna): in testa Responsabile della Divisione Operations 0,741 e Gestore Piccole Imprese 0,735; ruolo responsabile risorse umane (LEAD) 0,789 e ruoli «Manager» 0,780; professione responsabile delle operazioni di produzione 0,698.

Storia (da /v1/user-timeline/summary): 18 eventi dal 2008-11-27 al 2026-04-15 — COURSE_COMPLETED 11, CERTIFICATION_EARNED 2, SALARY_CHANGE 2, HIRE 1, LEVEL_CHANGE 1, REVIEW_COMPLETED 1.

Quanto vale per la banca e primo passo: nessuna rotta dà un valore economico né indica un primo passo; i soli suggerimenti mostrati sono quelli della previsione di prestazione (training, mentorship, stretch_projects).

Dati di altri visibili: da /v1/matching/users/…/similar, 10 persone indicate come simili, tutte con punteggio 1: Paolo Ferrara, Martina Santoro, Cristina Lombardi, Cristina Gatti, Marta Pellegrini, Paolo Caputo, Gabriele Santoro, Marta Greco, Ignazio Orlando, Riccardo Martini (solo nome e punteggio di somiglianza).

## C2

*«Rischio di perdere questa persona nei prossimi dodici mesi? Perché, e che cosa faccio?»*

Rischio di uscita (da /v1/insights/users/…/flight-risk, flight-risk-v1, calcolato il 2026-12-08): punteggio 24,62, fascia LOW. Fattori (peso, grezzo, normalizzato, contributo): tenure 0,15, 18,03, 50, 7,5; attendance 0,2, 0, 0, 0; kpi 0,25, 0,828, 34,47, 8,62; engagement 0,25, 4,03, 24,21, 6,05; comp 0,1, 0,755, 24,52, 2,45; promotion 0,05, 126, 0, 0.

Previsioni (da /v1/predictions, calcolate il 2025-12-12, valide fino al 2026-01-11):
- TURNOVER, «Modello di rischio di uscita»: valore 0,5817, etichetta «low», confidenza 0,5817; fattori di rischio tenure ed engagement; azioni raccomandate «1on1» e «compensation».
- GENERIC: valore 0,303, etichetta «low_risk», confidenza 0,85; fattore principale salary, secondari workload e manager_relationship; importanza tenure_months 0, salary_percentile 0,13, performance_rating 0,18.

Che cosa fare: le sole azioni mostrate sono quelle raccomandate dalla previsione TURNOVER, «1on1» e «compensation».

Dati di altri visibili: nessuno.
