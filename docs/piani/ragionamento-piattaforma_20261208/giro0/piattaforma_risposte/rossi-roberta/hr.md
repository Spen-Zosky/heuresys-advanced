# Rossi, Roberta: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi entra: Conti, Valentina, profilo HRMS_MANAGER, e interroga le rotte su Rossi, Roberta. Fonte: i file `hr__*.json` raccolti il 2026-12-08. Tutte le rotte della vista rispondono 200. Nessuna rotta della vista riguarda retribuzione, livello o fascia: non ce n'è una interrogata e rifiutata, semplicemente non compare.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nella vista la retribuzione compare solo come voce dentro altri calcoli, senza importi, livello o fascia:
- da /v1/insights/users/…/flight-risk: fattore «comp» del rischio di uscita, peso 0,1, valore grezzo 0,516, normalizzato 48,39, contributo 4,84;
- da /v1/predictions: previsione GENERIC con importanza della variabile `salary_percentile` 0,2; previsione TURNOVER con azioni raccomandate «1on1» e «compensation» (calcolate il 2025-12-12, valide fino al 2026-01-11);
- da /v1/user-timeline/summary: 3 eventi SALARY_CHANGE e 1 LEVEL_CHANGE, senza importi né date proprie (la rotta riporta 16 eventi in tutto, dal 2006-03-21 al 2026-04-15).

La prestazione è visibile (da /v1/performance-reviews, valutatrice Benedetta Cattaneo: MID_YEAR 2026 complessiva 4,9, potenziale LOW; ANNUAL 2025 4,85, MEDIUM; ANNUAL 2024 5, HIGH; ANNUAL 2023 4,71, HIGH), ma nessuna rotta la mette accanto alla retribuzione. Tutte e quattro le valutazioni portano una nota di eccezione sulla condivisione: «Valutazione completata e già presa in visione dalla persona, ma mai condivisa formalmente: il passo di condivisione del flusso di valutazione non è mai stato realizzato (istruttoria del 9 settembre 2026, punto C2). Non è un dato da correggere: è una funzionalità che manca.»

Dati di altri visibili: nessuno.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: da /v1/successor-candidates?userId=…: nessuna voce (`items` vuoto, totale 0). Nessuna rotta della vista nomina chi copre la posizione attuale della persona; nessuna descrive effetti a catena.

Persone indicate come simili (da /v1/matching/users/…/similar, 10 voci, tutte con punteggio 1): Giulia Caruso, Alberto Messina, Pietro Sanna, Beatrice Russo, Emanuele Gentile, Matteo Pagano, Benedetta Cattaneo, Gabriele Colombo, Alberto Colombo, Valentina Moretti. La rotta non dice che possano coprire il posto.

La persona come candidata:
- da /v1/talent-review/succession: candidata per Operatore Titoli, valore 70, rango 3, orizzonte NOT_READY (`ready_3_5_years`), calcolato il 2026-06-03;
- da /v1/talent-review/readiness: per Operatore Titoli, READY_NOW, valore 100 (`ready_now`), calcolato il 2026-06-03. Sulla stessa posizione le due rotte non coincidono: NOT_READY nella succession, READY_NOW nella readiness;
- da /v1/talent-review/fit: Operatore Titoli, OVERALL 62,84, calcolato il 2026-05-13;
- da /v1/talent-review/nine-box: STAR, prestazione 100 (HIGH), potenziale 90 (HIGH), calcolato il 2026-06-03. Sul potenziale le due rotte non coincidono: HIGH nella nine-box, LOW nella valutazione MID_YEAR 2026 di /v1/performance-reviews;
- da /v1/matching/users/…/positions (10 voci, 5 evidenze): Analista Crediti (POS-UFF-CRED-PMI-ANCR-1, -2, -2-N05DC, -3, -4, POS-UFF-CRED-RETAIL-ANCR-1, -2, -3) 0,687; Analista Rischio (POS-DIR-RISKM-ANRI-1, -2) 0,684;
- da /v1/user-target-positions (1 voce): posizione obiettivo 0a419a30 (la vista non ne dà il nome), MEDIUM_TERM, APPROVED da Benedetta Cattaneo, «Obiettivo condiviso in sede di colloquio di sviluppo.»;
- da /v1/user-career-plans (3 voci): tre piani ACTIVE senza posizione obiettivo né orizzonte, con nota «Assigned based on role assessment», avviati il 2006-03-21 con completamento previsto il 2009-03-21; percorsi 0d0bdb44, b055a7f1 e 740e4352 (la vista non ne dà il nome);
- da /v1/learning-gaps: lacune su Customer Insight, Data Analysis, Negotiation, Strategic Planning, Leadership e Risk Management (HIGH, 62,84, rilevata il 2026-03-02) e su Leadership e Project Management (HIGH, 55,9, rilevata il 2025-10-03).

Controlli di equità allegati alle tre rotte di talent review, tutti con esito NON_SUPERATO e `raccomandabile: false` (metodo equita-quattro-quinti@1.1.0, soglia 0,8):
- nine-box, 153 persone: genere SUPERATO (0,88), età NON_SUPERATO (0,33; meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26; meno favorito DIVORCED);
- readiness, 88 persone: genere SUPERATO (0,95), età NON_SUPERATO (0,41; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58; meno favorito SINGLE);
- succession, 88 persone: genere NON_SUPERATO (0,78; meno favorito FEMALE), età NON_SUPERATO (0,26; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0; meno favorito SINGLE).

Dati di altri visibili: i 10 nomi della rotta delle persone simili, sopra (solo nome e punteggio di somiglianza).
