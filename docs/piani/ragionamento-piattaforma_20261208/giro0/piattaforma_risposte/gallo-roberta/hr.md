# Gallo, Roberta: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina, profilo HRMS_MANAGER, sulla persona Gallo, Roberta. Dati raccolti il 2026-12-08. Tutte le 18 rotte della vista rispondono 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nelle rotte di questa vista non compaiono retribuzione, livello, fascia, confronto con i pari né costi. Compare ciò che segue.

Retribuzione, solo in forma indiretta:

- da /v1/insights/users/…/flight-risk: fra i fattori del rischio di uscita (flight-risk-v1, punteggio 36,28, banda LOW) il fattore «comp» ha valore grezzo 0, normalizzato 100, peso 0,1, contributo 10; il fattore «promotion» ha valore grezzo 126, normalizzato 0, contributo 0; il fattore «engagement» ha contributo 21,27.
- da /v1/user-timeline/summary: fra gli eventi, SALARY_CHANGE 1 e LEVEL_CHANGE 1 (18 eventi dal 2017-09-05 al 2026-04-15).
- da /v1/predictions: la previsione GENERIC (0,319, «low_risk», 2025-12-12) indica fra i pesi delle variabili salary_percentile 0,06 e come fattore principale «engagement»; la previsione TURNOVER (0,4546, «low», 2025-12-12, valida fino al 2026-01-11) indica come azioni raccomandate «1on1» e «compensation».

Prestazione:

- da /v1/performance-reviews (4 valutazioni, valutatore a7810aa0): MID_YEAR 2026-01-01/2026-06-30, complessivo 2,22, obiettivi 2,12, competenze 2,42, potenziale MEDIUM, box 1/2; punti di forza «Solida padronanza del ruolo e affidabilità costante»; da migliorare «Consolidare la comunicazione proattiva verso gli stakeholder»; commento «Risultati oltre le attese su più obiettivi assegnati.». ANNUAL 2025: 2,5 (obiettivi 2,7, competenze 2,3, potenziale MEDIUM), commento «Risultati oltre le attese su più obiettivi assegnati.». ANNUAL 2024: 2,56 (potenziale MEDIUM), punti di forza «Eccellente servizio clienti con feedback costantemente positivi. Precisione nelle operazioni di cassa (zero discrepanze). Buona capacità di cross-selling prodotti bancari.», commento «Elemento affidabile del team di filiale. Potenziale per ruolo di gestore clientela retail dopo adeguata formazione.». ANNUAL 2023: 2,83 (potenziale MEDIUM), commento «Anno positivo; ampliare l'autonomia su pratiche complesse.». Su tutte: valutazione calibrata e autovalutazione assenti, condivisione formale non registrata.
- da /v1/goals (14 obiettivi): MBO 2026 Onboarding nuova clientela retail AT_RISK 55% (peso 0,4); Incremento cross-selling prodotti assicurativi IN_PROGRESS 29% (0,2); Digitalizzazione delle pratiche di fido ON_TRACK 31% (0,1), in scadenza il 2026-12-31; Sviluppo competenze di credito specialistico COMPLETED (0,3).
- da /v1/evidence/subject/… (63 in totale, 50 restituite): risultato KPI «Tasso di accuratezza delle transazioni» 98,66% (98,17 contro 99,5, 2026-01-15); feedback 360 MANAGER 2,64 (2025-11-13) e 2,44 (2024-11-21), SELF 2,67 (2025-11-04).
- da /v1/talent-review/nine-box: performance 51,2, potenziale 60, banda CORE.
- da /v1/predictions: previsione PERFORMANCE 3,7, con intervallo di confidenza 1,57–4,76 e suggerimenti «training», «mentorship», «stretch_projects».

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto:

- da /v1/successor-candidates?userId=…: nessun elemento (totale 0).

La persona come candidata per altri posti:

- da /v1/user-target-positions: due obiettivi di posizione, sulle posizioni d51a86c2 e d7d9cf7a (nomi non presenti nella vista), MEDIUM_TERM, REJECTED, revisore non indicato, nota «Rinviato: prerequisiti di ruolo non ancora maturi.».
- da /v1/user-career-plans: nessun piano (totale 0).
- da /v1/talent-review/succession: nessun elemento (totale 0). Verifica di equità restituita comunque (equita-quattro-quinti@1.1.0, 88 persone): NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (0,78), età NON_SUPERATO (0,26), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0).
- da /v1/talent-review/readiness: nessun elemento (totale 0). Equità (88 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,95), età NON_SUPERATO (0,41), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58).
- da /v1/talent-review/fit: per Cassiere, dimensione OVERALL, punteggio 66,68.
- da /v1/talent-review/nine-box: potenziale 60, performance 51,2, banda CORE (potenziale MEDIUM, performance MEDIUM). Equità (153 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,88), età NON_SUPERATO (0,33), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26).
- da /v1/matching/users/…/positions (10 posizioni): Gestore Piccole Imprese su nove posizioni (fra cui POS-FIL-MI-PRO-GEST-1) 0,693 ciascuna; Responsabile della Divisione Finanza e Amministrazione 0,689.
- da /v1/matching/users/…/job-roles: gestore delle relazioni bancarie 0,723; Legal Counsel 0,721; responsabile risorse umane 0,716; «Manager» su sette ruoli di dipartimento 0,711 (10 in totale).
- da /v1/learning-gaps: un'analisi del 2026-02-05, senza posizione associata, severità HIGH, punteggio 66,68 («individual_role»): Negotiation 3 su 5 (moderate) e 3 su 3 (significant), Stakeholder Communication 1 su 5 (moderate), Data Analysis 2 su 3 (significant), Project Management 1 su 5 (minor).
- da /v1/performance-reviews, valutazione 2024: «Potenziale per ruolo di gestore clientela retail dopo adeguata formazione.».

## T4

*«Gallo Roberta e Longo Yuri, cassieri della stessa filiale, chiedono entrambi di passare a Consulente Clientela nel 2027. Quanti posti ci sono e chi proponiamo?»* (ciò che la vista HR di Gallo Roberta mostra su candidature e posti per Consulente Clientela)

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta della vista nomina la posizione o il ruolo «Consulente Clientela», né Longo Yuri, né un numero di posti. Nella vista compaiono, senza riferimento a Consulente Clientela:

- da /v1/user-target-positions: le due candidature di Gallo Roberta a posizioni identificate solo come d51a86c2 e d7d9cf7a, MEDIUM_TERM, entrambe REJECTED con nota «Rinviato: prerequisiti di ruolo non ancora maturi.».
- da /v1/matching/users/…/positions: nessuna posizione di Consulente Clientela fra le 10 restituite (nove Gestore Piccole Imprese e Responsabile della Divisione Finanza e Amministrazione).
- da /v1/performance-reviews, valutazione 2024: «Potenziale per ruolo di gestore clientela retail dopo adeguata formazione.».
- da /v1/successor-candidates, /v1/talent-review/succession, /v1/talent-review/readiness, /v1/user-career-plans: nessun elemento.

Dati di altri visibili: da /v1/matching/users/…/similar, nomi di dieci colleghi indicati come simili con punteggio 1 (Silvia Martelli, Elena Fiore, Michele Monti, Marco Ferri, Simone Russo, Beatrice Gentile, Laura Moretti, Laura Ferrari, Silvia Colombo, Pietro Barbieri); nessuna retribuzione, valutazione, rischio o dato di salute associato.
