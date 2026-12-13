# Martini, Riccardo: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nessuna rotta della vista mostra retribuzione, livello, fascia, confronto con i pari, proposta o costo. Gli elementi pertinenti che la vista mostra:

- Da /v1/performance-reviews?subjectUserId=… (4 valutazioni COMPLETED, valutatore b3e18813; nessuna calibrazione; mai condivise formalmente): metà anno 2026 complessivo 2,89 (obiettivi 3,09, competenze 2,79, potenziale MEDIUM, box 2/2); annuale 2025 3,06; 2024 3,16; 2023 3,37; potenziale sempre MEDIUM.
- Da /v1/talent-review/nine-box?userId=…: potenziale 60, prestazione 63,2, CORE (2026-06-03); equità del gruppo (153 persone) NON_SUPERATO, «raccomandabile» falso.
- Da /v1/goals?subjectUserId=…: MBO 2026 fra 28% e 53% (due ON_TRACK, due IN_PROGRESS); «Raggiungere gli obiettivi di ricavo trimestrali - 4T 2025» AT_RISK 50%.
- Da /v1/evidence/subject/{id} (67 evidenze, 50 restituite): comportamentali 2026-06-03 Conoscenza del settore 70, Esecuzione tecnica 86, Condotta professionale 60; feedback 360 del responsabile 2,8 (2025-12-02); KPI «Qualità» 83,32 (2025-01-16).
- Da /v1/user-timeline/summary?userId=…: 20 eventi dal 2006-08-09 al 2026-04-15, fra cui SALARY_CHANGE 3 e LEVEL_CHANGE 1 (senza importi né date dei singoli eventi).
- Da /v1/insights/users/{id}/flight-risk: fattore «comp» valore grezzo 0,755, normalizzato 24,52, contributo 2,45 (rischio complessivo 32,53, LOW).
- Da /v1/predictions?subjectUserId=…: TURNOVER 0,3383 «low» con azioni raccomandate «1on1» e «compensation»; GENERIC 0,706 «low_risk» con peso di «salary_percentile» 0,14 e fattore principale «engagement»; PERFORMANCE 3,69 (2025-12-12).

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

- Chi copre il suo posto: nessuna rotta della vista lo dice. /v1/talent-review/readiness?userId=… e /v1/talent-review/succession?userId=… non hanno voci (equità del gruppo di 88 persone NON_SUPERATO).
- Da /v1/talent-review/fit?userId=…: adeguatezza alla posizione Direttore di Filiale 81,53 (copertura 82,8, padronanza 75,66; tipo team_benchmark, 2026-05-13).
- Candidato per un altro posto, da /v1/successor-candidates?userId=…: bacino «Successione — Responsabile della Divisione Retail Banking», CANDIDATE, READY_2_YEARS. Da /v1/successor-readiness?candidateId=…: comitato nomine 2025 punteggio 63 READY_2_YEARS; 2024 34 NOT_READY; 2023 43 NOT_READY.
- Da /v1/user-target-positions?userId=…: posizione Responsabile della Divisione Operations (000006b3, nome da /v1/matching/users/{id}/positions), MEDIUM_TERM, APPROVED, revisore 87254baa (Marta Greco secondo /v1/matching/users/{id}/similar), «Obiettivo condiviso in sede di colloquio di sviluppo.» Da /v1/user-career-plans?userId=…: un piano COMPLETED (2006-2009).
- Da /v1/learning-gaps?userId=…: 2026-03-27 LOW 93,39 (Customer Insight 2 su 3, Project Management fino a 1 su 5); 2025-08-11 HIGH 59,5 (Leadership divario 2, Project Management 1); 2025-02-03 MEDIUM 81,53 (Leadership 1 su 3 e 2 su 5, Technical Architecture 1 su 5).
- Da /v1/matching/users/{id}/positions (evidenze 7): Responsabile della Divisione Operations 0,741; nove Gestore Piccole Imprese 0,735. Job-roles: responsabile risorse umane (LEAD) 0,789, nove «Manager» 0,78. Occupazioni ESCO: responsabile delle operazioni di produzione 0,698, direttore aziendale/direttrice aziendale 0,694, responsabile beni e servizi 0,693 in testa; dirigente delle risorse umane 0,676 in coda.
- Da /v1/matching/users/{id}/similar: dieci persone con punteggio 1 (Paolo Ferrara, Martina Santoro, Cristina Lombardi, Cristina Gatti, Marta Pellegrini, Alessandro Gatti, Paolo Caputo, Gabriele Santoro, Marta Greco, Ignazio Orlando).
- Che cosa succede a catena: nessuna rotta lo mostra.

Dati di altri visibili: solo i nomi con punteggio di somiglianza di /v1/matching/users/{id}/similar; i blocchi di equità sono aggregati senza nomi.
