# Fiore, Tommaso: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina. Tutte le rotte di questa vista hanno risposto 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista mostra retribuzione, livello, fascia retributiva, confronto con i pari, proposta o costo. Gli unici elementi che toccano la domanda:
- da `/v1/performance-reviews?subjectUserId=…`: complessivo 3,87 nel MID_YEAR 2026, 4,41 nell'ANNUAL 2025, 4,15 nel 2024, 4,22 nel 2023 (potenziale HIGH, HIGH, HIGH, MEDIUM);
- da `/v1/insights/users/…/flight-risk`: il fattore «comp» ha valore grezzo 0,755, normalizzato 24,52, peso 0,1333, contributo 3,27 sul punteggio 31,11 (LOW);
- da `/v1/predictions?subjectUserId=…`: nella previsione GENERIC il «salary_percentile» ha importanza 0,05; la previsione TURNOVER elenca fra le azioni raccomandate «compensation»;
- da `/v1/user-timeline/summary?userId=…`: un evento SALARY_CHANGE (su 13 eventi dal 2017-01-26 al 2026-04-15), senza importo né data.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: nessuna rotta di questa vista indica chi copre il posto di Tommaso Fiore né che cosa succede a catena.

Tommaso Fiore come candidato per altri posti:
- da `/v1/successor-candidates?userId=…`: nessun elemento (0);
- da `/v1/talent-review/succession?userId=…`: candidato per Operatore Titoli, valore 85, orizzonte READY_1_YEAR, posizione in graduatoria 2 (2026-06-03);
- da `/v1/talent-review/readiness?userId=…`: Operatore Titoli, READY_1_YEAR, valore 66 (2026-06-03);
- da `/v1/talent-review/fit?userId=…`: Operatore Titoli, OVERALL 72,2 (copertura 89,2, padronanza 71,7; calcolo del 2025-12-12);
- da `/v1/talent-review/nine-box?userId=…`: potenziale 90, prestazione 83, fascia STAR;
- da `/v1/user-target-positions?userId=…`: due obiettivi di carriera sulla posizione bed6bf77 (nome non presente nella vista), MEDIUM_TERM, APPROVED, «Obiettivo condiviso in sede di colloquio di sviluppo.», approvati da a6494c95 e da 7469f887;
- da `/v1/user-career-plans?userId=…`: nessun piano (0);
- da `/v1/learning-gaps?userId=…`: Leadership gap 2, Project Management gap 1, gravità MEDIUM, punteggio 72,2;
- da `/v1/matching/users/…/positions`: Responsabile Gestione Rischi (POS-DIR-RISKM-RSKM-1) 0,694; nove posizioni Gestore Piccole Imprese 0,672 (codici POS-FIL-BG-CEN, BG-DAL, CO-CEN, MB-MON, MI-CEN, MI-PRO, MI-SEM, MI-SSG, VA-CEN, tutti -GEST-1);
- da `/v1/matching/users/…/job-roles`: Consulente Investimenti 0,699, controllore finanziario 0,695, Responsabile Gestione Rischi 0,694, responsabile dei prodotti bancari 0,693, gestore delle relazioni bancarie 0,689, consulente finanziario corporate 0,686 (due volte), responsabile dell'employer branding 0,680, gestore di conti bancari 0,676, responsabile della direzione crediti 0,675.

Verifiche di equità allegate dalle rotte di talento (equita-quattro-quinti@1.1.0, soglia 0,8), tutte con esito NON_SUPERATO e «raccomandabile» false:
- nine-box, 153 persone: genere SUPERATO (0,88, meno favorito FEMALE), età NON_SUPERATO (0,33, meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26, meno favorito DIVORCED, più favorito SINGLE);
- readiness, 88 persone: genere SUPERATO (0,95, meno favorito MALE), età NON_SUPERATO (0,41, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58, meno favorito SINGLE, più favorito DIVORCED);
- succession, 88 persone: genere NON_SUPERATO (0,78, meno favorito FEMALE), età NON_SUPERATO (0,26, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE, più favorito DIVORCED).

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili con punteggio 0,928 (Noemi Bruno, Sara Gallo, Noemi Marchetti, Zelda Martini, Tommaso De Santis, Antonio Bernardi, Daniele Mariani, Elisa Mariani, Paolo Castaldi, Lorenzo Rinaldi), solo nome e punteggio. Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
