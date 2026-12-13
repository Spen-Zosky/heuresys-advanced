# Barbieri, Riccardo: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina, profilo HRMS_MANAGER, sulla persona Barbieri, Riccardo. Dati raccolti il 2026-12-08. Tutte le 18 rotte della vista rispondono 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nelle rotte di questa vista non compaiono retribuzione, livello, fascia, confronto con i pari né costi. Compare ciò che segue.

Retribuzione, solo in forma indiretta:

- da /v1/insights/users/…/flight-risk: fra i fattori del rischio di uscita (flight-risk-v1, punteggio 24,07, banda LOW) il fattore «comp» ha valore grezzo 0,516, normalizzato 48,39, peso 0,1, contributo 4,84; il fattore «promotion» ha valore grezzo 126, normalizzato 0, contributo 0.
- da /v1/user-timeline/summary: fra gli eventi, SALARY_CHANGE 2 e LEVEL_CHANGE 1 (18 eventi dal 2020-03-25 al 2026-04-15).
- da /v1/predictions: la previsione GENERIC (0,004, «medium_risk», 2025-12-12) indica fra i pesi delle variabili salary_percentile 0,1; la previsione TURNOVER (0,8345, «medium», 2025-12-12, valida fino al 2026-01-11) indica come azioni raccomandate «1on1» e «compensation».

Prestazione:

- da /v1/performance-reviews (3 valutazioni, nessuna del 2026, valutatore 374a3f53): ANNUAL 2025, complessivo 2,26, obiettivi 2,06, competenze 2,36, potenziale LOW, box 1/1; punti di forza «Ottima relazione con la clientela e spirito di squadra»; da migliorare «Rafforzare la pianificazione delle attivita' di lungo periodo»; commento «Percorso in linea con le attese; consolidare i risultati commerciali.». ANNUAL 2024: 2,41 (obiettivi 2,54, competenze 2,62, potenziale LOW), punti di forza «Profonda conoscenza normativa bancaria (Basel, MiFID II, AML). Proattivo nel identificare gap di compliance. Efficace nella formazione del personale su temi regolamentari.», commento «Performance solida in un anno impegnativo per regolamentazione. Candidato ideale per ruolo di Team Lead Compliance.». ANNUAL 2023: 2,23 (potenziale LOW), commento «Risultati oltre le attese su più obiettivi assegnati.». Su tutte: valutazione calibrata e autovalutazione assenti, condivisione formale non registrata.
- da /v1/goals (13 obiettivi): MBO 2026 Adozione strumenti di consulenza digitale IN_PROGRESS 52% (peso 0,3); Rinnovo certificazione IVASS nei termini IN_PROGRESS 21% (0,2), in scadenza il 2026-12-31; Riduzione dei tempi di istruttoria credito COMPLETED (0,5).
- da /v1/evidence/subject/… (71 in totale, 50 restituite): risultato KPI «Tasso di risoluzione alert AML» 98,77% (96,79 contro 98, 2026-01-07); feedback 360 MANAGER 2,61 (2025-11-05), SELF 2,68 (2025-10-16).
- da /v1/talent-review/nine-box: performance 48,2, potenziale 30, banda CORE.
- da /v1/predictions: previsione PERFORMANCE 3,62, con intervallo di confidenza 2,29–3,69 e suggerimenti «training», «mentorship», «stretch_projects».

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto:

- da /v1/successor-candidates?userId=…: nessun elemento (totale 0).

La persona come candidata per altri posti:

- da /v1/user-target-positions: un obiettivo di posizione sulla posizione f6400576 (nome non presente nella vista), MEDIUM_TERM, PENDING_REVIEW, revisore 5bba6e68, note assenti.
- da /v1/user-career-plans: due piani, senza posizione obiettivo né orizzonte: percorso 740e4352, ACTIVE, nota «Assigned based on role assessment», avvio 2020-03-25, completamento previsto 2023-03-25; percorso 0d0bdb44, COMPLETED, stessa nota e stesse date (i nomi dei percorsi non compaiono nella vista).
- da /v1/talent-review/succession: nessun elemento (totale 0). Verifica di equità restituita comunque (equita-quattro-quinti@1.1.0, 88 persone): NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (0,78), età NON_SUPERATO (0,26), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0).
- da /v1/talent-review/readiness: nessun elemento (totale 0). Equità (88 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,95), età NON_SUPERATO (0,41), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58).
- da /v1/talent-review/fit: per Specialista Compliance, dimensione OVERALL, punteggio 90,18.
- da /v1/talent-review/nine-box: potenziale 30, performance 48,2, banda CORE (potenziale LOW, performance LOW). Equità (153 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,88), età NON_SUPERATO (0,33), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26).
- da /v1/matching/users/…/positions (10 posizioni): Specialista Compliance (due posizioni) 0,732; Responsabile della Funzione Internal Audit (POS-AUDIT-HEAD) 0,731; Auditor e Internal Auditor (tre posizioni, fra cui POS-DIR-AUDIT-AUDI-2) 0,731; Responsabile della Direzione Risorse Umane 0,719; Responsabile della Divisione Operations 0,708; Legale (due posizioni) 0,707.
- da /v1/matching/users/…/job-roles: in testa Legal Counsel 0,758, responsabile risorse umane 0,746, Responsabile Prodotto 0,741, Responsabile Operations 0,737 (10 in totale).
- da /v1/learning-gaps: un'analisi del 2025-06-16, senza posizione associata, severità LOW, punteggio 90,18 («individual_role»): Risk Management 2 su 5 (significant), Strategic Planning 1 su 4 (minor), Project Management 1 su 5 (significant), Technical Architecture 3 su 3 (significant).
- da /v1/performance-reviews, valutazione 2024: «Candidato ideale per ruolo di Team Lead Compliance.».

Dati di altri visibili: da /v1/matching/users/…/similar, nomi di dieci colleghi indicati come simili con punteggio 1 (Luca Conti, Alberto Serra, Roberta Benedetti, Helena Negri, Andrea Greco, Matteo Lombardi, Laura Santoro, Giulia Monti, Diego Fontana, Paolo Barbieri); nessuna retribuzione, valutazione, rischio o dato di salute associato.
