# Conti, Valentina: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina (la stessa persona di cui si chiede).

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nessuna rotta della vista mostra retribuzione, livello, fascia, confronto con i pari, proposta o costo. Gli elementi pertinenti che la vista mostra:

- Da /v1/performance-reviews?subjectUserId=… (4 valutazioni COMPLETED, valutatrice 9f018d3b, cioè Federica Marchetti secondo /v1/matching/users/{id}/similar; nessuna calibrazione; mai condivise formalmente): metà anno 2026 complessivo 4,09 (obiettivi 3,89, competenze 3,99, potenziale HIGH, box 3/3); annuale 2025 4,01 (potenziale MEDIUM, box 3/2); 2024 3,81; 2023 3,52.
- Da /v1/talent-review/nine-box?userId=…: potenziale 60, prestazione 76,2, HIGH_PERFORMER (2026-06-03); equità del gruppo NON_SUPERATO, «raccomandabile» falso.
- Da /v1/goals?subjectUserId=…: MBO 2026 fra 22% e 69% (uno ON_TRACK, tre IN_PROGRESS), scadenza 2026-12-31.
- Da /v1/evidence/subject/{id} (65 evidenze, 50 restituite): valutazioni comportamentali del 2026-06-03, Esecuzione tecnica 54, Condotta professionale 76, Conoscenza del settore 76; valutazioni di competenza 2026 fra 2,7 e 4,29; feedback 360 del 2025: autovalutazione 4,09 «Bravo a costruire relazioni fra le squadre», responsabile 3,82 «Rispetta sempre e spesso supera le aspettative»; risultato KPI «Scadenze» 83,41 (2025-01-07).
- Da /v1/user-timeline/summary?userId=…: 13 eventi dal 2011-05-05 al 2026-04-15, fra cui SALARY_CHANGE 4 e LEVEL_CHANGE 1 (senza importi né date dei singoli eventi).
- Da /v1/insights/users/{id}/flight-risk: fattore «comp» valore grezzo 0,948, normalizzato 5,16, contributo 0,52 al rischio di uscita (29,97, LOW).
- Da /v1/predictions?subjectUserId=…: TURNOVER 0,8006 «low» (2025-12-12) con azioni raccomandate «1on1» e «compensation»; GENERIC 0,979 «low_risk» con peso di «salary_percentile» 0,1; PERFORMANCE 2,07.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

- Chi copre il suo posto: nessuna rotta della vista nomina un successore per la posizione Responsabile della Divisione Risorse Umane e Organizzazione. Su quella posizione la vista mostra la persona stessa: /v1/talent-review/readiness?userId=… READY_1_YEAR, valore 66; /v1/talent-review/succession?userId=… READY_1_YEAR, valore 100, posizione in graduatoria 1; entrambe con equità del gruppo NON_SUPERATO (succession: genere 0,78 a sfavore delle donne, età 0,26, stato civile 0; readiness: età 0,41, stato civile 0,58).
- Da /v1/talent-review/fit?userId=…: adeguatezza alla propria posizione 46,31 (copertura 85,18, padronanza 44,52, 2026-05-13).
- Candidata per un altro posto, da /v1/successor-candidates?userId=…: bacino «Successione — Direttore Generale», stato CANDIDATE, READY_2_YEARS. Da /v1/successor-readiness?candidateId=…: comitato nomine, valutazione annuale 2025 punteggio 57 READY_2_YEARS; 2024 31 NOT_READY; 2023 47 NOT_READY.
- Da /v1/user-target-positions?userId=…: posizione 9b1779f0, LONG_TERM, APPROVED, «Obiettivo condiviso in sede di colloquio di sviluppo.» Da /v1/user-career-plans?userId=…: percorso b055a7f1 ACTIVE (avviato 2011-05-05, completamento previsto 2014-05-05).
- Da /v1/learning-gaps?userId=…: due analisi di tipo succession_readiness, 2025-10-27 CRITICAL 46,31 (Technical Architecture 1 su 3, Risk Management 2 su 5, Regulatory Knowledge 3 su 5, Leadership 2 su 4) e 2025-09-25 HIGH 54,64 (Leadership 1 su 5, Negotiation 1 su 3, Technical Architecture 2 su 4); una individuale 2025-07-21 MEDIUM 70.
- Da /v1/matching/users/{id}/positions: Responsabile della Divisione Operations 0,712; Responsabile dell'Ufficio Sviluppo e Formazione 0,710; Specialista Formazione e Sviluppo 0,710; Responsabile della Direzione Risorse Umane 0,708; sei Gestore Piccole Imprese 0,701. Job-roles: responsabile risorse umane (LEAD) 0,765, nove «Manager» 0,748. Occupazioni ESCO: in testa responsabile della modifica e della configurazione delle risorse TIC 0,669, responsabile della pianificazione strategica 0,666; direttore aziendale/direttrice aziendale 0,651.
- Da /v1/matching/users/{id}/similar: Luca Bianchi, Federica Marchetti, Quintino Bellini, Sergio Caputo con 1; Paolo Ferrara, Martina Santoro, Cristina Lombardi, Cristina Gatti, Marta Pellegrini, Alessandro Gatti con 0,979.
- Che cosa succede a catena: nessuna rotta lo mostra.

Dati di altri visibili: solo i nomi con punteggio di somiglianza di /v1/matching/users/{id}/similar; i blocchi di equità sono aggregati senza nomi.
