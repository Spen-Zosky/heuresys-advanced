# Mariani, Elisa: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi entra: Conti, Valentina, profilo HRMS_MANAGER, e interroga le rotte su Mariani, Elisa. Fonte: i file `hr__*.json` raccolti il 2026-12-08. Tutte le rotte della vista rispondono 200. Nessuna rotta della vista riguarda retribuzione, livello o fascia: non ce n'è una interrogata e rifiutata, semplicemente non compare.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nella vista la retribuzione compare solo come voce dentro altri calcoli, senza importi, livello o fascia:
- da /v1/insights/users/…/flight-risk: fattore «comp» del rischio di uscita, peso 0,1, valore grezzo 0,516, normalizzato 48,39, contributo 4,84;
- da /v1/predictions: previsione GENERIC con importanza della variabile `salary_percentile` 0,13; previsione TURNOVER con azioni raccomandate «1on1» e «compensation» (calcolate il 2025-12-12, valide fino al 2026-01-11);
- da /v1/user-timeline/summary: 1 SALARY_CHANGE, senza importo né data propria (la rotta dà le date del primo e dell'ultimo evento di tutta la storia, 2016-09-06 e 2026-04-15).

La prestazione è visibile (da /v1/performance-reviews, valutatore 6dfdd588: MID_YEAR 2026 complessiva 3,06; ANNUAL 2025 3,02; ANNUAL 2024 3,06; ANNUAL 2023 2,82), ma nessuna rotta la mette accanto alla retribuzione.

Dati di altri visibili: nessuno.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: da /v1/successor-candidates?userId=…: nessuna voce (`items` vuoto, totale 0). Nessuna rotta della vista nomina la posizione attuale della persona né chi la copre; nessuna descrive effetti a catena.

Persone indicate come simili (da /v1/matching/users/…/similar, 10 voci, tutte con punteggio 1): Noemi Bruno, Sara Gallo, Noemi Marchetti, Zelda Martini, Tommaso De Santis, Antonio Bernardi, Daniele Mariani, Paolo Castaldi, Lorenzo Rinaldi, Giovanni Marchetti. La rotta non dice che possano coprire il posto.

La persona come candidata:
- da /v1/talent-review/succession: candidata per Consulente Investimenti (posizione 0751e7c1), valore 100, rango 1, READY_1_YEAR, calcolato il 2026-06-03;
- da /v1/talent-review/readiness: Consulente Investimenti, READY_1_YEAR, valore 66;
- da /v1/talent-review/fit: Consulente Investimenti, OVERALL 95 (calcolata il 2026-05-13);
- da /v1/talent-review/nine-box: CORE, prestazione 61,2 (MEDIUM), potenziale 60 (MEDIUM);
- da /v1/user-target-positions (1 voce): posizione d786cfe9, MEDIUM_TERM, APPROVED (da 6e815bb9, aggiornata il 2026-11-11), «Obiettivo condiviso in sede di colloquio di sviluppo.»; da /v1/user-career-plans: nessun piano;
- da /v1/matching/users/…/positions (10 voci): Responsabile della Divisione Finanza e Amministrazione (POS-00000384) 0,720; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-1, -2, -3, -91) 0,719; Gestore Piccole Imprese (POS-FIL-BG-CEN-GEST-1, POS-FIL-BG-DAL-GEST-1, POS-FIL-CO-CEN-GEST-1, POS-FIL-MB-MON-GEST-1, POS-FIL-MI-CEN-GEST-1) 0,718;
- da /v1/learning-gaps (1 voce, 2025-07-28, LOW, 95): Stakeholder Communication, Technical Architecture, Regulatory Knowledge, Project Management;
- da /v1/performance-reviews: commento della valutazione ANNUAL 2024 «Ottimi risultati commerciali e di retention clienti. Pronto per gestione segmento UHNW con supporto appropriato.»

Controlli di equità allegati alle tre rotte di talent review, tutti NON_SUPERATO e `raccomandabile: false` (equita-quattro-quinti@1.1.0, soglia 0,8):
- nine-box, 153 persone: genere SUPERATO (0,88), età NON_SUPERATO (0,33; meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26; meno favorito DIVORCED);
- readiness, 88 persone: genere SUPERATO (0,95), età NON_SUPERATO (0,41; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58; meno favorito SINGLE);
- succession, 88 persone: genere NON_SUPERATO (0,78; meno favorito FEMALE), età NON_SUPERATO (0,26; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0; meno favorito SINGLE).

Dati di altri visibili: i 10 nomi della rotta delle persone simili, sopra (solo nome e punteggio di somiglianza).
