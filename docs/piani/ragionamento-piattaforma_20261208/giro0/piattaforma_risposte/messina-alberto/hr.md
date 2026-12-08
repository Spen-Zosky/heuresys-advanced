# Messina, Alberto: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina. Tutte le rotte di questa vista hanno risposto 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista mostra retribuzione, livello, fascia retributiva, confronto con i pari, proposta o costo. Gli unici elementi che toccano la domanda:
- da `/v1/performance-reviews?subjectUserId=…`: MID_YEAR 2026 complessivo 4,52 (potenziale MEDIUM); ANNUAL 2025 complessivo 4,03 (potenziale HIGH); ANNUAL 2024 complessivo 4,17 (potenziale HIGH); ANNUAL 2023 complessivo 4,5 (potenziale MEDIUM);
- da `/v1/insights/users/…/flight-risk`: il fattore «comp» ha valore grezzo 0,516, normalizzato 48,39, peso 0,1, contributo 4,84 sul punteggio 41,62 (MEDIUM);
- da `/v1/predictions?subjectUserId=…`: nella previsione GENERIC il «salary_percentile» ha importanza 0,14; la previsione TURNOVER elenca fra le azioni raccomandate «1on1», «compensation»;
- da `/v1/user-timeline/summary?userId=…`: un evento SALARY_CHANGE (su 13 eventi dal 2013-12-02 al 2026-04-15), senza importo né data.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: nessuna rotta di questa vista indica chi copre il posto di Alberto Messina né che cosa succede a catena.

Alberto Messina come candidato per altri posti:
- da `/v1/successor-candidates?userId=…`: nessun elemento (0);
- da `/v1/talent-review/succession?userId=…`: nessun elemento (0);
- da `/v1/talent-review/readiness?userId=…`: nessun elemento (0);
- da `/v1/talent-review/fit?userId=…`: Operatore Titoli, OVERALL 57,23 (copertura 77,15, padronanza 56,25, analisi «team_benchmark»; calcolo del 2026-05-13);
- da `/v1/talent-review/nine-box?userId=…`: potenziale 90, prestazione 83,4, fascia STAR (potenziale HIGH, prestazione HIGH);
- da `/v1/user-target-positions?userId=…`: posizione 0a419a30 (nome non presente nella vista), SHORT_TERM, PENDING_REVIEW, nota assente, revisore 6139cd0c;
- da `/v1/user-career-plans?userId=…`: nessun piano (0);
- da `/v1/learning-gaps?userId=…`: 2025-05-26, gravità HIGH, punteggio 57,23: Regulatory Knowledge da 2 a 4 (minor), Customer Insight da 1 a 5 (minor), Risk Management da 2 a 3 (minor), Stakeholder Communication da 2 a 4 (moderate); 2025-05-23, gravità MEDIUM, punteggio 80,5: Leadership gap 2, Project Management gap 1;
- da `/v1/matching/users/…/positions`: Analista Crediti (POS-UFF-CRED-PMI-ANCR-1) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-2) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-2-N05DC) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-3) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-4) 0,687; Analista Crediti (POS-UFF-CRED-RETAIL-ANCR-1) 0,687; Analista Crediti (POS-UFF-CRED-RETAIL-ANCR-2) 0,687; Analista Crediti (POS-UFF-CRED-RETAIL-ANCR-3) 0,687; Analista Rischio (POS-DIR-RISKM-ANRI-1) 0,684; Analista Rischio (POS-DIR-RISKM-ANRI-2) 0,684;
- da `/v1/matching/users/…/job-roles`: consulente finanziario corporate (MID) 0,731; consulente finanziario corporate (MID) 0,731; Consulente Investimenti (MID) 0,723; controllore finanziario (MID) 0,721; consulente economico/consulente economica (MID) 0,715; analista dei costi (MID) 0,713; pianificatore finanziario (MID) 0,706; consulente creditizio/consulente creditizia (MID) 0,705; consulente finanziario (MID) 0,7; Trader Cambi e Mercati Monetari (MID) 0,698.

Il potenziale HIGH di `/v1/talent-review/nine-box` e il potenziale MEDIUM della valutazione più recente di `/v1/performance-reviews` (MID_YEAR 2026): le due rotte non coincidono.

Verifiche di equità allegate dalle rotte di talento (equita-quattro-quinti@1.1.0, soglia 0,8), tutte con esito NON_SUPERATO e «raccomandabile» false:
- nine-box, 153 persone: genere SUPERATO (0,88, meno favorito FEMALE), età NON_SUPERATO (0,33, meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26, meno favorito DIVORCED, più favorito SINGLE);
- readiness, 88 persone: genere SUPERATO (0,95, meno favorito MALE), età NON_SUPERATO (0,41, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58, meno favorito SINGLE, più favorito DIVORCED);
- succession, 88 persone: genere NON_SUPERATO (0,78, meno favorito FEMALE), età NON_SUPERATO (0,26, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE, più favorito DIVORCED).

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Giulia Caruso, Pietro Sanna, Beatrice Russo, Emanuele Gentile, Matteo Pagano, Roberta Rossi, Benedetta Cattaneo, Gabriele Colombo, Alberto Colombo, Valentina Moretti (solo nome e punteggio di somiglianza). Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
