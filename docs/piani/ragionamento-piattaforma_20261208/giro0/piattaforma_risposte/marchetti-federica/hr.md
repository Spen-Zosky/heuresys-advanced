# Marchetti, Federica: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nessuna rotta della vista mostra retribuzione, livello, fascia, confronto con i pari, proposta o costo. Gli elementi pertinenti che la vista mostra:

- Da /v1/performance-reviews?subjectUserId=…: tre valutazioni annuali COMPLETED, tutte con valutatore 8f4d0161, autovalutazione NOT_STARTED, nessuna calibrazione, presa visione ma mai condivise (eccezione registrata: «il passo di condivisione del flusso di valutazione non è mai stato realizzato … è una funzionalità che manca», decisa il 2026-09-09):
  - 2025: complessivo 3,22, obiettivi 3,02, competenze 3,02, potenziale MEDIUM, box 2/2; punti di forza «Buona autonomia operativa e gestione delle priorità»; da migliorare «Sviluppare la visione cross-funzionale oltre il proprio presidio»; commento «Contributo costante al team; sviluppare la visione trasversale.»
  - 2024: 3,26, obiettivi 3,26, competenze 3,36, potenziale HIGH, box 2/3; «Ottima relazione con la clientela e spirito di squadra»; «Ampliare la delega e la responsabilizzazione dei collaboratori».
  - 2023: 3,37, obiettivi 3,37, competenze 3,17, potenziale MEDIUM, box 2/2.
- Da /v1/goals?subjectUserId=…: i tre obiettivi MBO 2026 AT_RISK (NPS di filiale 59%, raccolta gestita 46%, cost/income 57%); quattro obiettivi 2025 ancora aperti (20%-63%); sei obiettivi 2023-2024 COMPLETED.
- Da /v1/user-timeline/summary?userId=…: 13 eventi dal 2006-08-06 al 2026-04-15, fra cui SALARY_CHANGE 3 e LEVEL_CHANGE 1 (senza importi né date dei singoli eventi).
- Da /v1/insights/users/{id}/flight-risk: fattore «comp» con valore grezzo 1, normalizzato 0, contributo 0 al rischio di uscita (punteggio 42,03, MEDIUM).
- Da /v1/predictions?subjectUserId=…: previsione TURNOVER 0,9398 «medium» (2025-12-12, valida fino al 2026-01-11) con azioni raccomandate «1on1» e «compensation»; previsione GENERIC 0,318 «low_risk» con peso del fattore «salary_percentile» 0,06; previsione PERFORMANCE 3,65 (intervallo 1,81-4,75, suggerimenti «training», «mentorship», «stretch_projects»).

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

- Da /v1/successor-candidates?userId=…: nessuna voce (totale 0).
- Da /v1/talent-review/succession?userId=…, /v1/talent-review/readiness?userId=… e /v1/talent-review/nine-box?userId=…: nessuna voce per la persona. Ognuna porta il controllo di equità del gruppo (metodo equita-quattro-quinti@1.1.0, soglia 0,8): esito NON_SUPERATO, «raccomandabile» falso; succession su 88 persone (genere 0,78 a sfavore delle donne, età 0,26, stato civile 0), readiness su 88 persone (età 0,41, stato civile 0,58), nine-box su 153 persone (età 0,33, stato civile 0,26); nazionalità DATI_INSUFFICIENTI.
- Da /v1/talent-review/fit?userId=…: adeguatezza alla posizione Direttore Generale, dimensione OVERALL, 58,68 (copertura 92,97, padronanza 53,47; fonte skill_gap_analyses, tipo succession_readiness, 2026-05-13).
- Da /v1/learning-gaps?userId=…: le stesse tre analisi di divario della vista persona; quella di tipo succession_readiness (2026-01-05) ha gravità HIGH e punteggio 58,68: Stakeholder Communication 1 su 4 (significant), Negotiation 3 su 3 e Strategic Planning 3 su 3 (significant), Leadership 3 su 3 (minor).
- Da /v1/user-career-plans?userId=… e /v1/user-target-positions?userId=…: nessuna voce.
- Candidata per altri posti, da /v1/matching/users/{id}/positions (10 voci, evidenze 8): Responsabile della Divisione Operations 0,712; Responsabile dell'Ufficio Sviluppo e Formazione 0,710; Specialista Formazione e Sviluppo 0,710; Responsabile della Direzione Risorse Umane 0,708; sei posizioni Gestore Piccole Imprese 0,701.
- Da /v1/matching/users/{id}/job-roles: «responsabile risorse umane» (LEAD) 0,765; nove ruoli «Manager» (MID) 0,748. Da /v1/matching/users/{id}/occupations: in testa «responsabile della modifica e della configurazione delle risorse TIC» 0,669 e «responsabile della pianificazione strategica» 0,666; «direttore aziendale/direttrice aziendale» 0,651.
- Da /v1/matching/users/{id}/similar (10 voci): Valentina Conti, Luca Bianchi, Quintino Bellini, Sergio Caputo con punteggio 1; Paolo Ferrara, Martina Santoro, Cristina Lombardi, Cristina Gatti, Marta Pellegrini, Alessandro Gatti con 0,979.
- Che cosa succede a catena: nessuna rotta lo mostra.

Dati di altri visibili: nessun dato personale di altre persone oltre ai nomi con punteggio di somiglianza di /v1/matching/users/{id}/similar; i blocchi di equità di talent-review sono aggregati senza nomi.
