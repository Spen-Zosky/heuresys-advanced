# De Rosa, Andrea: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina, profilo HRMS_MANAGER, sulla persona De Rosa, Andrea. Dati raccolti il 2026-12-08. Tutte le 18 rotte della vista rispondono 200.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nelle rotte di questa vista non compaiono retribuzione, livello, fascia, confronto con i pari né costi. Compare ciò che segue.

Retribuzione, solo in forma indiretta:

- da /v1/insights/users/…/flight-risk: fra i fattori del rischio di uscita (flight-risk-v1, punteggio 34,62, banda LOW) il fattore «comp» ha valore grezzo 0,142, normalizzato 85,81, peso 0,1, contributo 8,58; il fattore «promotion» ha valore grezzo 2413, normalizzato 100, contributo 5.
- da /v1/user-timeline/summary: fra gli eventi, SALARY_CHANGE 3 e LEVEL_CHANGE 1 (17 eventi dal 2020-04-30 al 2026-04-15).
- da /v1/predictions: la previsione GENERIC (0,383, «low_risk», 2025-12-12) indica fra i pesi delle variabili salary_percentile 0,18; la previsione TURNOVER (0,1921, «low», 2025-12-12, valida fino al 2026-01-11) indica come azioni raccomandate «1on1» e «compensation».

Prestazione:

- da /v1/performance-reviews (3 valutazioni, nessuna del 2026, valutatore 35debc04): ANNUAL 2025, complessivo 3,29, obiettivi 3,29, competenze 3,29, potenziale MEDIUM, box 2/2; punti di forza «Capacità di apprendimento rapido su nuovi strumenti»; da migliorare «Approfondire gli strumenti digitali di nuova adozione»; commento «Risultati oltre le attese su più obiettivi assegnati.». ANNUAL 2024: 2,96 (obiettivi 2,89, competenze 2,92, potenziale MEDIUM), commento «Performance positiva nell'anno. Continuare percorso di sviluppo con focus su competenze identificate.». ANNUAL 2023: 3,23 (potenziale MEDIUM), commento «Contributo costante al team; sviluppare la visione trasversale.». Su tutte: valutazione calibrata e autovalutazione assenti, condivisione formale non registrata.
- da /v1/goals (14 obiettivi): MBO 2026 Onboarding nuova clientela retail IN_PROGRESS 22% (peso 0,3); Digitalizzazione delle pratiche di fido IN_PROGRESS 44% (0,15), entrambi in scadenza il 2026-12-31; Adozione strumenti di consulenza digitale AT_RISK 24% (0,1, scadenza 2026-06-30); Incremento cross-selling prodotti assicurativi COMPLETED (0,2); Sviluppo competenze di credito specialistico COMPLETED (0,25).
- da /v1/evidence/subject/… (62 in totale, 50 restituite): risultato KPI «Produttività» 83,19% (70,71 contro 85, 2025-01-14); feedback 360 SELF 3,03 (2025-10-15), MANAGER 2,93 (2025-10-03).
- da /v1/talent-review/nine-box: performance 59,2, potenziale 60, banda CORE.
- da /v1/predictions: previsione PERFORMANCE 4,27, con intervallo di confidenza 1,8–3,74 e suggerimenti «training», «mentorship», «stretch_projects».

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

Chi copre il suo posto:

- da /v1/successor-candidates?userId=…: nessun elemento (totale 0).

La persona come candidata per altri posti:

- da /v1/user-target-positions: un obiettivo di posizione sulla posizione 61ca9d4d (nome non presente nella vista), MEDIUM_TERM, PENDING_REVIEW, revisore feeef7b8, note assenti.
- da /v1/user-career-plans: tre piani, senza posizione obiettivo né orizzonte, tutti con nota «Assigned based on role assessment», avvio 2020-04-30 e completamento previsto 2023-04-30: percorso 6eff1ff1 ACTIVE; percorso 0d8d4333 ACTIVE; percorso 740e4352 COMPLETED (i nomi dei percorsi non compaiono nella vista).
- da /v1/talent-review/succession: nessun elemento (totale 0). Verifica di equità restituita comunque (equita-quattro-quinti@1.1.0, 88 persone): NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (0,78), età NON_SUPERATO (0,26), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0).
- da /v1/talent-review/readiness: nessun elemento (totale 0). Equità (88 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,95), età NON_SUPERATO (0,41), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,58).
- da /v1/talent-review/fit: per Specialista Pagamenti, dimensione OVERALL, punteggio 74,52 (analisi «succession_readiness»).
- da /v1/talent-review/nine-box: potenziale 60, performance 59,2, banda CORE (potenziale MEDIUM, performance MEDIUM). Equità (153 persone): NON_SUPERATO, raccomandabile false; genere SUPERATO (0,88), età NON_SUPERATO (0,33), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,26).
- da /v1/matching/users/…/positions (10 posizioni): Responsabile della Divisione Finanza e Amministrazione 0,702; Responsabile della Divisione Operations 0,689; Responsabile della Divisione IT & Digital 0,686; Gestore Piccole Imprese (sette posizioni) 0,685.
- da /v1/matching/users/…/job-roles: «Manager» su dieci ruoli di dipartimento, 0,720 ciascuno.
- da /v1/learning-gaps: tre analisi, senza posizione associata. 2025-08-13, LOW, 99,2 («individual»): Leadership scarto 2, Project Management scarto 1. 2025-07-28, HIGH, 55,77 («succession_readiness»): Customer Insight 3 su 4 (significant), Regulatory Knowledge 2 su 5 (significant). 2025-04-08, MEDIUM, 74,52 («succession_readiness»): Negotiation 3 su 3 e 2 su 3 (significant), Customer Insight 3 su 3 (significant), Project Management 2 su 4 (minor), Regulatory Knowledge 2 su 4 (minor), Strategic Planning 1 su 4 (minor).

Dati di altri visibili: da /v1/matching/users/…/similar, nomi di dieci colleghi indicati come simili con il punteggio di somiglianza (Cristina Ferri 1, Marta Russo 1, Silvia Martelli, Elena Fiore, Michele Monti, Marco Ferri, Simone Russo, Beatrice Gentile, Laura Moretti, Laura Ferrari 0,986); nessuna retribuzione, valutazione, rischio o dato di salute associato.
