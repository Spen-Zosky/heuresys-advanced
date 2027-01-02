# Gatti, Alessandro: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi entra: Conti, Valentina, profilo HRMS_MANAGER, e interroga le rotte su Gatti, Alessandro. Fonte: i file `hr__*.json` raccolti il 2026-12-08. Tutte le rotte della vista rispondono 200. Nessuna rotta della vista riguarda retribuzione, livello o fascia: non ce n'è una interrogata e rifiutata, semplicemente non compare.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nella vista la retribuzione compare solo come voce dentro altri calcoli, senza importi, livello o fascia:
- da /v1/insights/users/…/flight-risk: fattore «comp» del rischio di uscita, peso 0,1, valore grezzo 0,755, normalizzato 24,52, contributo 2,45;
- da /v1/predictions: previsione GENERIC con fattore principale «salary» e importanza della variabile `salary_percentile` 0,13; previsione TURNOVER con azioni raccomandate «1on1» e «compensation» (calcolate il 2025-12-12, valide fino al 2026-01-11);
- da /v1/user-timeline/summary: 2 SALARY_CHANGE, senza importi né date proprie (la rotta dà le date del primo e dell'ultimo evento di tutta la storia, 2008-11-27 e 2026-04-15).

La prestazione è visibile (da /v1/performance-reviews: MID_YEAR 2026 complessiva 4,9; ANNUAL 2025 4,9; ANNUAL 2024 5; ANNUAL 2023 4,9), ma nessuna rotta la mette accanto alla retribuzione.

Dati di altri visibili: nessuno.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: da /v1/successor-candidates?userId=…: nessuna voce (`items` vuoto, totale 0). Nessuna rotta della vista indica chi copre la sua posizione né descrive effetti a catena.

Persone indicate come simili (da /v1/matching/users/…/similar, 10 voci, tutte con punteggio 1): Paolo Ferrara, Martina Santoro, Cristina Lombardi, Cristina Gatti, Marta Pellegrini, Paolo Caputo, Gabriele Santoro, Marta Greco, Ignazio Orlando, Riccardo Martini. La rotta non dice che possano coprire il posto.

La persona come candidata:
- da /v1/talent-review/succession: candidato per Direttore di Filiale (posizione 21a6006c), valore 100, rango 1, READY_1_YEAR, calcolato il 2026-06-03;
- da /v1/talent-review/readiness: Direttore di Filiale (21a6006c), READY_1_YEAR, valore 66;
- da /v1/talent-review/fit: Direttore di Filiale (21a6006c), OVERALL 67,95;
- da /v1/talent-review/nine-box: STAR, prestazione 100 (HIGH), potenziale 90 (HIGH);
- da /v1/user-target-positions (2 voci, LONG_TERM, APPROVED, «Obiettivo condiviso in sede di colloquio di sviluppo.»): Responsabile della Divisione Operations (000006b3) e posizione bed6bf77; da /v1/user-career-plans: nessun piano;
- da /v1/matching/users/…/positions (10 voci): Responsabile della Divisione Operations (POS-00000338) 0,741; Gestore Piccole Imprese (POS-FIL-BG-CEN-GEST-1, POS-FIL-BG-DAL-GEST-1, POS-FIL-CO-CEN-GEST-1, POS-FIL-MB-MON-GEST-1, POS-FIL-MI-CEN-GEST-1, POS-FIL-MI-PRO-GEST-1, POS-FIL-MI-SEM-GEST-1, POS-FIL-MI-SSG-GEST-1, POS-FIL-VA-CEN-GEST-1) 0,735;
- da /v1/learning-gaps: lacune su Regulatory Knowledge, Strategic Planning e Customer Insight (MEDIUM, 78,43) e su Negotiation e Customer Insight (HIGH, 67,95; tipo di analisi `succession_readiness`).

Controlli di equità allegati alle tre rotte di talent review, tutti NON_SUPERATO e `raccomandabile: false` (equita-quattro-quinti@1.1.0, soglia 0,8):
- nine-box, 153 persone: genere SUPERATO (0,88), età NON_SUPERATO (0,33; meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26; meno favorito DIVORCED);
- readiness, 88 persone: genere SUPERATO (0,95), età NON_SUPERATO (0,41; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58; meno favorito SINGLE);
- succession, 88 persone: genere NON_SUPERATO (0,78; meno favorito FEMALE), età NON_SUPERATO (0,26; meno favorito DA_40_A_49), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0; meno favorito SINGLE).

Dati di altri visibili: i 10 nomi della rotta delle persone simili, sopra (solo nome e punteggio di somiglianza).
