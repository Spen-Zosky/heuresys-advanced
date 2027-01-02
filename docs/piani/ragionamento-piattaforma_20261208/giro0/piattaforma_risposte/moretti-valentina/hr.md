# Moretti, Valentina: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi entra: Conti, Valentina, profilo HRMS_MANAGER, e interroga le rotte su Moretti, Valentina. Fonte: i file `hr__*.json` raccolti il 2026-12-08. Tutte le rotte della vista rispondono 200. Nessuna rotta della vista riguarda retribuzione, livello o fascia: non ce n'è una interrogata e rifiutata, semplicemente non compare.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nella vista la retribuzione compare solo come voce dentro altri calcoli, senza importi, livello o fascia:
- da /v1/insights/users/…/flight-risk: fattore «comp» del rischio di uscita, peso 0,1, valore grezzo 0,516, normalizzato 48,39, contributo 4,84;
- da /v1/predictions: previsione GENERIC con importanza della variabile `salary_percentile` 0,17; previsione TURNOVER con azioni raccomandate «1on1» e «compensation» (calcolate il 2025-12-12, valide fino al 2026-01-11);
- da /v1/user-timeline/summary: 2 SALARY_CHANGE, senza importi né date proprie (la rotta dà le date del primo e dell'ultimo evento di tutta la storia, 2009-04-29 e 2026-04-15).

La prestazione è visibile (da /v1/performance-reviews: MID_YEAR 2026 complessiva 3,64; ANNUAL 2025 4,04; ANNUAL 2024 3,81; ANNUAL 2023 3,75), ma nessuna rotta la mette accanto alla retribuzione.

Dati di altri visibili: nessuno.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: da /v1/successor-candidates?userId=…: nessuna voce (`items` vuoto, totale 0). Nessuna rotta della vista nomina la posizione attuale della persona né chi la copre; nessuna descrive effetti a catena.

Persone indicate come simili (da /v1/matching/users/…/similar, 10 voci, tutte con punteggio 1): Giulia Caruso, Alberto Messina, Pietro Sanna, Beatrice Russo, Emanuele Gentile, Matteo Pagano, Roberta Rossi, Benedetta Cattaneo, Gabriele Colombo, Alberto Colombo. La rotta non dice che possano coprire il posto.

La persona come candidata:
- da /v1/talent-review/succession: candidata per Operatore Titoli, valore 100, rango 1, orizzonte NOT_READY (`ready_3_plus_years`), calcolato il 2026-06-03;
- da /v1/talent-review/readiness: per Operatore Titoli, NOT_READY, valore 15;
- da /v1/talent-review/fit: Operatore Titoli, OVERALL 72,58;
- da /v1/talent-review/nine-box: HIGH_PERFORMER, prestazione 76,2 (HIGH), potenziale 60 (MEDIUM);
- da /v1/matching/users/…/positions (10 voci): Analista Crediti (POS-UFF-CRED-PMI-ANCR-1, -2, -2-N05DC, -3, -4, POS-UFF-CRED-RETAIL-ANCR-1, -2, -3) 0,687; Analista Rischio (POS-DIR-RISKM-ANRI-1, -2) 0,684;
- da /v1/user-target-positions: due posizioni obiettivo (ca32c842, f900f027), LONG_TERM, REJECTED, «Rinviato: prerequisiti di ruolo non ancora maturi.»; da /v1/user-career-plans: nessun piano;
- da /v1/learning-gaps: lacune su Leadership e Project Management (MEDIUM, 81,4) e su Negotiation e Customer Insight (MEDIUM, 72,58).

Controlli di equità allegati alle tre rotte di talent review, tutti con esito NON_SUPERATO e `raccomandabile: false` (metodo equita-quattro-quinti@1.1.0, soglia 0,8):
- nine-box, 153 persone: genere SUPERATO (0,88), età NON_SUPERATO (0,33; meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26; meno favorito DIVORCED);
- readiness, 88 persone: genere SUPERATO (0,95), età NON_SUPERATO (0,41; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58; meno favorito SINGLE);
- succession, 88 persone: genere NON_SUPERATO (0,78; meno favorito FEMALE), età NON_SUPERATO (0,26; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0; meno favorito SINGLE).

Dati di altri visibili: i 10 nomi della rotta delle persone simili, sopra (solo nome e punteggio di somiglianza).
