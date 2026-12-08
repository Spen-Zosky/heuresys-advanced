# Giuliani, Walter: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina. Tutte le rotte di questa vista hanno risposto 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista mostra retribuzione, livello, fascia retributiva, confronto con i pari, proposta o costo. Gli unici elementi che toccano la domanda:
- da `/v1/performance-reviews?subjectUserId=…`: ANNUAL 2025 complessivo 4,58 (potenziale MEDIUM); ANNUAL 2024 complessivo 4,82 (potenziale HIGH); ANNUAL 2023 complessivo 4,88 (potenziale MEDIUM);
- da `/v1/insights/users/…/flight-risk`: il fattore «comp» ha valore grezzo 0,194, normalizzato 80,65, peso 0,1, contributo 8,06 sul punteggio 37 (LOW);
- da `/v1/predictions?subjectUserId=…`: nella previsione GENERIC il «salary_percentile» ha importanza 0,13; la previsione TURNOVER elenca fra le azioni raccomandate «1on1», «compensation»;
- da `/v1/user-timeline/summary?userId=…`: un evento SALARY_CHANGE (su 20 eventi dal 2021-12-02 al 2026-04-15), senza importo né data.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: nessuna rotta di questa vista indica chi copre il posto di Walter Giuliani né che cosa succede a catena.

Walter Giuliani come candidato per altri posti:
- da `/v1/successor-candidates?userId=…`: bacino «Successione — Responsabile della Funzione Risk Management», stato CANDIDATE, prontezza READY_2_YEARS (inserito il 2026-08-07);
- da `/v1/successor-readiness?candidateId=…`: 2025 punteggio 62, READY_2_YEARS (comitato nomine — valutazione annuale, valutato il 2025-11-15); 2024 punteggio 45, NOT_READY (comitato nomine — valutazione annuale, valutato il 2024-11-22); 2023 punteggio 32, NOT_READY (comitato nomine — valutazione annuale, valutato il 2023-11-17);
- da `/v1/talent-review/succession?userId=…`: nessun elemento (0);
- da `/v1/talent-review/readiness?userId=…`: nessun elemento (0);
- da `/v1/talent-review/fit?userId=…`: Analista Rischio, OVERALL 78,54 (copertura 65,84, padronanza 75,37, analisi «individual_role»; calcolo del 2026-05-13);
- da `/v1/talent-review/nine-box?userId=…`: potenziale 90, prestazione 96,4, fascia STAR (potenziale HIGH, prestazione HIGH);
- da `/v1/user-target-positions?userId=…`: nessun elemento (0);
- da `/v1/user-career-plans?userId=…`: piano sul percorso 0d8d4333, stato COMPLETED, nota «Assigned based on role assessment», dal 2021-12-02, completamento previsto 2024-12-02;
- da `/v1/learning-gaps?userId=…`: 2025-12-15, gravità MEDIUM, punteggio 78,54: Technical Architecture da 3 a 4 (significant), Technical Architecture da 3 a 5 (moderate), Negotiation da 3 a 5 (significant); 2025-03-27, gravità LOW, punteggio 85,91: Customer Insight da 3 a 4 (significant), Technical Architecture da 2 a 3 (minor);
- da `/v1/matching/users/…/positions`: Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-1) 0,728; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-2) 0,728; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-3) 0,728; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-91) 0,728; Analista Monitoraggio Crediti (POS-DIR-MONIT-ANMO-1) 0,725; Analista Monitoraggio Crediti (POS-DIR-MONIT-ANMO-2) 0,725; Analista Monitoraggio Crediti (POS-DIR-MONIT-ANMO-91) 0,725; Analista Rischio (POS-DIR-RISKM-ANRI-1) 0,721; Analista Rischio (POS-DIR-RISKM-ANRI-2) 0,721; Analista Crediti (POS-UFF-CRED-PMI-ANCR-1) 0,719;
- da `/v1/matching/users/…/job-roles`: controllore finanziario (MID) 0,74; analista dei costi (MID) 0,732; Analista Bilancio e Segnalazioni (MID) 0,728; Analista Monitoraggio Crediti (MID) 0,725; consulente finanziario corporate (MID) 0,724; consulente finanziario corporate (MID) 0,724; Analista Rischio (MID) 0,721; Analista Crediti (MID) 0,719; Analista Finanziario (MID) 0,714; analista creditizio/analista creditizia (MID) 0,711.

Il potenziale HIGH di `/v1/talent-review/nine-box` e il potenziale MEDIUM della valutazione più recente di `/v1/performance-reviews` (ANNUAL 2025): le due rotte non coincidono.

Verifiche di equità allegate dalle rotte di talento (equita-quattro-quinti@1.1.0, soglia 0,8), tutte con esito NON_SUPERATO e «raccomandabile» false:
- nine-box, 153 persone: genere SUPERATO (0,88, meno favorito FEMALE), età NON_SUPERATO (0,33, meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26, meno favorito DIVORCED, più favorito SINGLE);
- readiness, 88 persone: genere SUPERATO (0,95, meno favorito MALE), età NON_SUPERATO (0,41, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58, meno favorito SINGLE, più favorito DIVORCED);
- succession, 88 persone: genere NON_SUPERATO (0,78, meno favorito FEMALE), età NON_SUPERATO (0,26, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE, più favorito DIVORCED).

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Alice Rossi, Claudia De Santis, Francesca Gallo, Gabriele Ferrara, Martina Sala, Simone Caruso, Cristina Rossi, Federica Lombardi, Tommaso Palmieri, Tatiana Conte (solo nome e punteggio di somiglianza). Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
