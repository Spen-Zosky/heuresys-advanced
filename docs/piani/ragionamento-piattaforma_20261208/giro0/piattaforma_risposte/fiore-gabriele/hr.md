# Fiore, Gabriele: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina, profilo HRMS_MANAGER, sulla persona Fiore, Gabriele. Dati raccolti il 2026-12-08. Tutte le 18 rotte della vista rispondono 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nelle rotte di questa vista non compaiono retribuzione, livello, fascia, confronto con i pari né costi. Compare ciò che segue.

Retribuzione, solo in forma indiretta:

- da /v1/insights/users/…/flight-risk: fra i fattori del rischio di uscita (flight-risk-v1, punteggio 19,41, banda LOW) il fattore «comp» ha valore grezzo 0,194, normalizzato 80,65, peso 0,1, contributo 8,06; il fattore «promotion» ha valore grezzo 126, normalizzato 0, contributo 0.
- da /v1/user-timeline/summary: fra gli eventi, SALARY_CHANGE 1 e LEVEL_CHANGE 1 (17 eventi dal 2013-04-11 al 2026-04-15).
- da /v1/predictions: la previsione GENERIC (0,971, «low_risk», 2025-12-12) indica fra i pesi delle variabili salary_percentile 0,05; la previsione TURNOVER (0,1991, «low», 2025-12-12, valida fino al 2026-01-11) indica come azioni raccomandate «1on1» e «compensation».

Prestazione:

- da /v1/performance-reviews (4 valutazioni, valutatore af324579): MID_YEAR 2026-01-01/2026-06-30, complessivo 2,78, obiettivi 2,68, competenze 2,88, potenziale LOW, box 2/1; punti di forza «Solida padronanza del ruolo e affidabilità costante»; da migliorare «Rafforzare la pianificazione delle attivita' di lungo periodo»; commento «Obiettivi sostanzialmente raggiunti nel periodo di riferimento.». ANNUAL 2025: 2,95 (obiettivi 3,15, competenze 2,85, potenziale LOW), commento «Percorso in linea con le attese; consolidare i risultati commerciali.». ANNUAL 2024: 3,04 (potenziale MEDIUM), commento «Performance positiva nell'anno. Continuare percorso di sviluppo con focus su competenze identificate.». ANNUAL 2023: 3,16 (potenziale HIGH), commento «Percorso in linea con le attese; consolidare i risultati commerciali.». Su tutte: valutazione calibrata e autovalutazione assenti, condivisione formale non registrata.
- da /v1/goals (13 obiettivi): MBO 2026 Crescita raccolta gestita del portafoglio AT_RISK 54% (peso 0,3); Contenimento del cost/income di area AT_RISK 22% (0,5); Completamento percorso formativo MiFID II COMPLETED (0,2).
- da /v1/evidence/subject/… (60 in totale, 50 restituite): risultato KPI «Accuratezza della reportistica» 100,72% (90,65 contro 90, 2026-01-08); feedback 360 PEER 2,92 (2025-11-21), MANAGER 3,04 (2025-10-10), SELF 2,9 (2025-10-13).
- da /v1/talent-review/nine-box: performance 60,8, potenziale 60, banda CORE.
- da /v1/predictions: previsione PERFORMANCE 2,37, con intervallo di confidenza 3,29–4,75 e suggerimenti «training», «mentorship», «stretch_projects».

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto:

- da /v1/successor-candidates?userId=…: nessun elemento (totale 0).

La persona come candidata per altri posti:

- da /v1/talent-review/succession: nessun elemento (totale 0). Verifica di equità restituita comunque (equita-quattro-quinti@1.1.0, 88 persone): NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (0,78), età NON_SUPERATO (0,26), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0).
- da /v1/talent-review/readiness: nessun elemento (totale 0). Equità (88 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,95), età NON_SUPERATO (0,41), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58).
- da /v1/talent-review/fit: per Analista Finanziario, dimensione OVERALL, punteggio 91,23.
- da /v1/talent-review/nine-box: potenziale 60, performance 60,8, banda CORE (potenziale MEDIUM, performance MEDIUM). Equità (153 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,88), età NON_SUPERATO (0,33), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26).
- da /v1/user-target-positions: un obiettivo di posizione sulla posizione 6470da53 (nome non presente nella vista), LONG_TERM, APPROVED, revisore bc92181f, nota «Obiettivo condiviso in sede di colloquio di sviluppo.».
- da /v1/user-career-plans: nessun piano (totale 0).
- da /v1/matching/users/…/positions (10 posizioni): Analista Bilancio e Segnalazioni (quattro posizioni) 0,705; Analista Finanziario (POS-DIR-TREAS-ANFI-91) 0,671; Analista Monitoraggio Crediti (tre posizioni) 0,671; Responsabile della Direzione Bilancio e Segnalazioni 0,665; Analista Crediti 0,661.
- da /v1/matching/users/…/job-roles: in testa controllore finanziario 0,708, Analista Bilancio e Segnalazioni 0,705, analista dei costi 0,701, analista financial reporting 0,694 (10 in totale).
- da /v1/learning-gaps: due analisi, senza posizione associata. 2026-01-27, severità LOW, punteggio 91,23 («team_benchmark»): Negotiation 3 su 4 (minor), Leadership 2 su 4 (minor), Project Management 1 su 5 (minor), Technical Architecture 2 su 3 (minor), Project Management 2 su 4 (significant). 2025-03-31, severità MEDIUM, punteggio 70,1 («individual»): Leadership scarto 2, Project Management scarto 1.

Dati di altri visibili: da /v1/matching/users/…/similar, nomi di dieci colleghi indicati come simili con punteggio 1 (Cristina Palmieri, Claudia Romano, Ilaria Marchetti, Jessica Pagano, Giulia Fontana, Laura Esposito, Antonio Parisi, Marco Bruno, Tommaso Conti, Marco Rinaldi); nessuna retribuzione, valutazione, rischio o dato di salute associato.
