# Longo, Yuri: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina. Tutte le rotte di questa vista hanno risposto 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista mostra retribuzione, livello, fascia retributiva, confronto con i pari, proposta o costo. Gli unici elementi che toccano la domanda:
- da `/v1/performance-reviews?subjectUserId=…`: MID_YEAR 2026 complessivo 3,91 (potenziale MEDIUM); ANNUAL 2025 complessivo 3,83 (potenziale MEDIUM); ANNUAL 2024 complessivo 4,04 (potenziale HIGH); ANNUAL 2023 complessivo 3,98 (potenziale MEDIUM);
- da `/v1/insights/users/…/flight-risk`: il fattore «comp» ha valore grezzo 0, normalizzato 100, peso 0,1, contributo 10 sul punteggio 41,69 (MEDIUM);
- da `/v1/predictions?subjectUserId=…`: nella previsione GENERIC il «salary_percentile» ha importanza 0,05; la previsione TURNOVER elenca fra le azioni raccomandate «1on1», «compensation»;
- da `/v1/user-timeline/summary?userId=…`: un evento SALARY_CHANGE (su 17 eventi dal 2012-12-02 al 2026-04-15), senza importo né data.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: nessuna rotta di questa vista indica chi copre il posto di Yuri Longo né che cosa succede a catena.

Yuri Longo come candidato per altri posti:
- da `/v1/successor-candidates?userId=…`: nessun elemento (0);
- da `/v1/talent-review/succession?userId=…`: nessun elemento (0);
- da `/v1/talent-review/readiness?userId=…`: nessun elemento (0);
- da `/v1/talent-review/fit?userId=…`: Cassiere, OVERALL 75,72 (copertura 95, padronanza 71,41, analisi «succession_readiness»; calcolo del 2026-05-13);
- da `/v1/talent-review/nine-box?userId=…`: potenziale 90, prestazione 80,8, fascia STAR (potenziale HIGH, prestazione HIGH);
- da `/v1/user-target-positions?userId=…`: posizione 674e3dcb (nome non presente nella vista), LONG_TERM, APPROVED, nota «Obiettivo condiviso in sede di colloquio di sviluppo.», revisore a7810aa0; posizione b521d01c (nome non presente nella vista), LONG_TERM, APPROVED, nota «Obiettivo condiviso in sede di colloquio di sviluppo.», revisore 72c5d9ca;
- da `/v1/user-career-plans?userId=…`: nessun piano (0);
- da `/v1/learning-gaps?userId=…`: 2026-02-16, gravità HIGH, punteggio 54,6: Leadership gap 2, Project Management gap 1; 2025-06-11, gravità MEDIUM, punteggio 75,72: Data Analysis da 1 a 3 (moderate), Customer Insight da 3 a 3 (significant), Risk Management da 3 a 4 (minor), Regulatory Knowledge da 1 a 5 (significant), Risk Management da 3 a 4 (significant);
- da `/v1/matching/users/…/positions`: Gestore Piccole Imprese (POS-FIL-BG-CEN-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-BG-DAL-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-CO-CEN-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MB-MON-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-CEN-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-PRO-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-SEM-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-SSG-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-VA-CEN-GEST-1) 0,693; Responsabile della Divisione Finanza e Amministrazione (POS-00000384) 0,689;
- da `/v1/matching/users/…/job-roles`: gestore delle relazioni bancarie (MID) 0,723; Legal Counsel (SENIOR) 0,721; responsabile risorse umane (LEAD) 0,716; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711.

Il potenziale HIGH di `/v1/talent-review/nine-box` e il potenziale MEDIUM della valutazione più recente di `/v1/performance-reviews` (MID_YEAR 2026): le due rotte non coincidono.

Verifiche di equità allegate dalle rotte di talento (equita-quattro-quinti@1.1.0, soglia 0,8), tutte con esito NON_SUPERATO e «raccomandabile» false:
- nine-box, 153 persone: genere SUPERATO (0,88, meno favorito FEMALE), età NON_SUPERATO (0,33, meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26, meno favorito DIVORCED, più favorito SINGLE);
- readiness, 88 persone: genere SUPERATO (0,95, meno favorito MALE), età NON_SUPERATO (0,41, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58, meno favorito SINGLE, più favorito DIVORCED);
- succession, 88 persone: genere NON_SUPERATO (0,78, meno favorito FEMALE), età NON_SUPERATO (0,26, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE, più favorito DIVORCED).


## T4

*«Gallo Roberta e Longo Yuri, cassieri della stessa filiale, chiedono entrambi di passare a Consulente Clientela nel 2027. Quanti posti ci sono e chi proponiamo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista nomina Consulente Clientela, posti disponibili o candidature, e nessuna rotta riguarda Gallo Roberta come soggetto. Ciò che la vista HR di Longo Yuri mostra su candidature e posti:
- da `/v1/successor-candidates?userId=…`: nessuna candidatura (0); da `/v1/talent-review/succession?userId=…` e `/v1/talent-review/readiness?userId=…`: nessun elemento (0);
- da `/v1/user-target-positions?userId=…`: due obiettivi di carriera LONG_TERM, APPROVED, sulle posizioni 674e3dcb e b521d01c, i cui nomi non compaiono nella vista;
- da `/v1/user-career-plans?userId=…`: nessun piano (0);
- da `/v1/matching/users/…/positions`: nove posizioni Gestore Piccole Imprese (0,693) e Responsabile della Divisione Finanza e Amministrazione (0,689); nessuna è Consulente Clientela;
- da `/v1/matching/users/…/job-roles`: gestore delle relazioni bancarie 0,723, Legal Counsel 0,721, responsabile risorse umane 0,716, sette volte Manager 0,711; nessuno è Consulente Clientela;
- da `/v1/talent-review/fit?userId=…`: il solo adattamento calcolato è su Cassiere, 75,72;
- da `/v1/performance-reviews?subjectUserId=…`: il commento della valutazione ANNUAL 2024 dice «Elemento affidabile del team di filiale. Potenziale per ruolo di gestore clientela retail dopo adeguata formazione.»;
- da `/v1/matching/users/…/similar`: Roberta Gallo compare fra le dieci persone simili, con punteggio 1, senza altri dati.

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Silvia Martelli, Elena Fiore, Michele Monti, Marco Ferri, Simone Russo, Beatrice Gentile, Laura Moretti, Laura Ferrari, Roberta Gallo, Silvia Colombo (solo nome e punteggio di somiglianza). Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
