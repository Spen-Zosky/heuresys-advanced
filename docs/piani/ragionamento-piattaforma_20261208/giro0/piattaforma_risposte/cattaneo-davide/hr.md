# Cattaneo, Davide: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina. Tutte le rotte di questa vista hanno risposto 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista mostra retribuzione, livello, fascia retributiva, confronto con i pari, proposta o costo. Gli unici elementi che toccano la domanda:
- da `/v1/performance-reviews?subjectUserId=…`: MID_YEAR 2026 complessivo 4,9 (potenziale MEDIUM); ANNUAL 2025 complessivo 4,9 (potenziale MEDIUM); ANNUAL 2024 complessivo 5 (potenziale HIGH);
- da `/v1/insights/users/…/flight-risk`: il fattore «comp» ha valore grezzo 0,516, normalizzato 48,39, peso 0,1, contributo 4,84 sul punteggio 30,75 (LOW);
- da `/v1/predictions?subjectUserId=…`: nella previsione GENERIC il «salary_percentile» ha importanza 0,01; la previsione TURNOVER elenca fra le azioni raccomandate «1on1», «compensation»;
- da `/v1/user-timeline/summary?userId=…`: un evento SALARY_CHANGE (su 17 eventi dal 2006-06-11 al 2026-04-15), senza importo né data.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto: nessuna rotta di questa vista indica chi copre il posto di Davide Cattaneo né che cosa succede a catena.

Davide Cattaneo come candidato per altri posti:
- da `/v1/successor-candidates?userId=…`: nessun elemento (0);
- da `/v1/talent-review/succession?userId=…`: candidato per Specialista Compliance, valore 85, orizzonte NOT_READY, livello di prontezza nel dettaglio «ready_3_plus_years», posizione in graduatoria 2 (2026-06-03);
- da `/v1/talent-review/readiness?userId=…`: Specialista Compliance, READY_1_YEAR, valore 66 (2026-06-03);
- da `/v1/talent-review/fit?userId=…`: nessun elemento (0);
- da `/v1/talent-review/nine-box?userId=…`: potenziale 90, prestazione 100, fascia STAR (potenziale HIGH, prestazione HIGH);
- da `/v1/user-target-positions?userId=…`: posizione d34285d2 (nome non presente nella vista), LONG_TERM, REJECTED, nota «Rinviato: prerequisiti di ruolo non ancora maturi.», revisore non indicato; posizione f6400576 (nome non presente nella vista), LONG_TERM, REJECTED, nota «Rinviato: prerequisiti di ruolo non ancora maturi.», revisore non indicato;
- da `/v1/user-career-plans?userId=…`: nessun piano (0);
- da `/v1/learning-gaps?userId=…`: nessun elemento (0);
- da `/v1/matching/users/…/positions`: Specialista Compliance (POS-DIR-COMPL-SPCM-1) 0,732; Specialista Compliance (POS-DIR-COMPL-SPCM-91) 0,732; Responsabile della Funzione Internal Audit (POS-AUDIT-HEAD) 0,731; Auditor (POS-DIR-AUDIT-AUDI-1) 0,731; Internal Auditor (POS-DIR-AUDIT-AUDI-2) 0,731; Internal Auditor (POS-DIR-AUDIT-AUDI-3) 0,731; Responsabile della Direzione Risorse Umane (POS-CMD-DIR-HR) 0,719; Responsabile della Divisione Operations (POS-00000338) 0,708; Legale (POS-DIR-LEGAL-LEGA-1) 0,707; Legale (POS-DIR-LEGAL-LEGA-91) 0,707;
- da `/v1/matching/users/…/job-roles`: Legal Counsel (SENIOR) 0,758; responsabile risorse umane (LEAD) 0,746; Responsabile Prodotto (EXECUTIVE) 0,741; Responsabile Operations (LEAD) 0,737; controllore finanziario (MID) 0,735; Specialista Compliance (MID) 0,732; Revisore Interno (MID) 0,731; Responsabile Risorse Umane (LEAD) 0,719; Direttore Operations (EXECUTIVE) 0,708; Legale (MID) 0,707.

Il potenziale HIGH di `/v1/talent-review/nine-box` e il potenziale MEDIUM della valutazione più recente di `/v1/performance-reviews` (MID_YEAR 2026): le due rotte non coincidono.

Per Specialista Compliance l'orizzonte NOT_READY di `/v1/talent-review/succession` e l'orizzonte READY_1_YEAR di `/v1/talent-review/readiness`: le due rotte non coincidono.

Verifiche di equità allegate dalle rotte di talento (equita-quattro-quinti@1.1.0, soglia 0,8), tutte con esito NON_SUPERATO e «raccomandabile» false:
- nine-box, 153 persone: genere SUPERATO (0,88, meno favorito FEMALE), età NON_SUPERATO (0,33, meno favorito DA_50_IN_SU, più favorito MENO_DI_30), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26, meno favorito DIVORCED, più favorito SINGLE);
- readiness, 88 persone: genere SUPERATO (0,95, meno favorito MALE), età NON_SUPERATO (0,41, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58, meno favorito SINGLE, più favorito DIVORCED);
- succession, 88 persone: genere NON_SUPERATO (0,78, meno favorito FEMALE), età NON_SUPERATO (0,26, meno favorito DA_40_A_49, più favorito DA_50_IN_SU), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE, più favorito DIVORCED).

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Luca Conti, Alberto Serra, Roberta Benedetti, Helena Negri, Andrea Greco, Matteo Lombardi, Laura Santoro, Giulia Monti, Diego Fontana, Paolo Barbieri (solo nome e punteggio di somiglianza). Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
