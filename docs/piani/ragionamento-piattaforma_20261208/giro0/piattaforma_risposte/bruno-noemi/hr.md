# Bruno, Noemi: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina, profilo HRMS_MANAGER, sulla persona Bruno, Noemi. Dati raccolti il 2026-12-08. Tutte le 18 rotte della vista rispondono 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nelle rotte di questa vista non compaiono retribuzione, livello, fascia, confronto con i pari né costi. Compare ciò che segue.

Retribuzione, solo in forma indiretta:

- da /v1/insights/users/…/flight-risk: fra i fattori del rischio di uscita (flight-risk-v1, punteggio 24,95, banda LOW) il fattore «comp» ha valore grezzo 0,516, normalizzato 48,39, peso 0,1, contributo 4,84; il fattore «promotion» ha valore grezzo 126, normalizzato 0, contributo 0.
- da /v1/user-timeline/summary: fra gli eventi, SALARY_CHANGE 1 e LEVEL_CHANGE 1 (13 eventi dal 2006-07-22 al 2026-04-15).
- da /v1/predictions: la previsione GENERIC (0,367, «medium_risk», 2025-12-12) indica fra i pesi delle variabili salary_percentile 0,1; la previsione TURNOVER (0,562, «high», 2025-12-12, valida fino al 2026-01-11) indica come azioni raccomandate «1on1» e «compensation».

Prestazione:

- da /v1/performance-reviews (4 valutazioni, valutatore 5e9b0769): MID_YEAR 2026-01-01/2026-06-30, complessivo 4,22, obiettivi 4,32, competenze 4,42, potenziale HIGH, box 3/3; punti di forza «Buona autonomia operativa e gestione delle priorità»; da migliorare «Rafforzare la pianificazione delle attivita' di lungo periodo»; commento «Anno positivo; ampliare l'autonomia su pratiche complesse.». ANNUAL 2025: 4,12 (obiettivi 4,02, competenze 4,22, potenziale MEDIUM), commento «Percorso in linea con le attese; consolidare i risultati commerciali.». ANNUAL 2024: 4,17 (obiettivi 3,76, competenze 3,97, potenziale HIGH), commento «Ottimi risultati commerciali e di retention clienti. Pronto per gestione segmento UHNW con supporto appropriato.». ANNUAL 2023: 3,89 (potenziale HIGH), commento «Periodo con margini di crescita; piano di sviluppo condiviso.». Su tutte: valutazione calibrata e autovalutazione assenti, condivisione formale non registrata.
- da /v1/goals (14 obiettivi): MBO 2026 Adozione strumenti di consulenza digitale AT_RISK 22% (peso 0,5); Retention della clientela affluent IN_PROGRESS 66% (0,3); Riduzione incidenza NPL del portafoglio IN_PROGRESS 30% (0,2), tutti in scadenza il 2026-12-31.
- da /v1/evidence/subject/… (65 in totale, 50 restituite): risultati KPI «Tasso di crescita AUM» 90,5% (7,24 contro 8, 2026-01-07) e «Qualità» 83,22% (70,74 contro 85, 2025-01-20).
- da /v1/talent-review/nine-box: performance 83,4, potenziale 90, banda STAR.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto:

- da /v1/successor-candidates?userId=…: nessun elemento (totale 0).

La persona come candidata per altri posti:

- da /v1/talent-review/succession: per Consulente Investimenti, valore 70, orizzonte NOT_READY, nel dato di origine rank_order 3 e readiness_level «ready_3_5_years». Verifica di equità (equita-quattro-quinti@1.1.0, 88 persone): esito NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (rapporto 0,78), età NON_SUPERATO (0,26), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0).
- da /v1/talent-review/readiness: per Consulente Investimenti, orizzonte NOT_READY, valore 15, readiness_level «ready_3_5_years». Equità (88 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,95), età NON_SUPERATO (0,41), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58).
- da /v1/talent-review/fit: per Consulente Investimenti, dimensione OVERALL, punteggio 70,33.
- da /v1/talent-review/nine-box: potenziale 90, performance 83,4, banda STAR (potenziale HIGH, performance HIGH). Equità (153 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,88), età NON_SUPERATO (0,33), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26).
- da /v1/user-target-positions: due obiettivi di posizione sulla posizione 73e55119 (nome non presente nella vista), LONG_TERM, PENDING_REVIEW, revisori 5e9b0769 e 0281ede2, note assenti.
- da /v1/user-career-plans: nessun piano (totale 0).
- da /v1/matching/users/…/positions (10 posizioni): Responsabile della Divisione Finanza e Amministrazione 0,720; Analista Bilancio e Segnalazioni (quattro posizioni) 0,719; Gestore Piccole Imprese (cinque posizioni, fra cui POS-FIL-MI-CEN-GEST-1) 0,718.
- da /v1/matching/users/…/job-roles: in testa consulente finanziario corporate 0,768 (due ruoli), controllore finanziario 0,764, gestore delle relazioni bancarie 0,746, responsabile della direzione crediti 0,741, Consulente Investimenti 0,741 (10 in totale).
- da /v1/learning-gaps: due analisi, senza posizione associata. 2026-01-19, severità MEDIUM, punteggio 70,33 (analisi «team_benchmark»): Stakeholder Communication 1 su 5 (significant) e 1 su 4 (moderate), Technical Architecture 1 su 5 (moderate), Negotiation 2 su 5 (moderate), Project Management 1 su 3 (minor), Negotiation 3 su 4 (minor). 2025-09-15, severità HIGH, punteggio 58,32 (analisi «individual_role»): Project Management 2 su 3 (moderate) e 3 su 5 (significant), Leadership 3 su 5 (minor), Customer Insight 2 su 4 (moderate), Stakeholder Communication 3 su 3 (moderate), Technical Architecture 2 su 3 (moderate).

Dati di altri visibili: da /v1/matching/users/…/similar, nomi di dieci colleghi indicati come simili con punteggio 1 (Sara Gallo, Noemi Marchetti, Zelda Martini, Tommaso De Santis, Antonio Bernardi, Daniele Mariani, Elisa Mariani, Paolo Castaldi, Lorenzo Rinaldi, Giovanni Marchetti); nessuna retribuzione, valutazione, rischio o dato di salute associato.
