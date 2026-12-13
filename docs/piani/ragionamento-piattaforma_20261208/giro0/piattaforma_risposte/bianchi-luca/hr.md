# Bianchi, Luca: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nessuna rotta della vista mostra retribuzione, livello, fascia, confronto con i pari, proposta o costo. Gli elementi pertinenti che la vista mostra:

- Da /v1/performance-reviews?subjectUserId=… (4 valutazioni COMPLETED, valutatrice 9f018d3b, cioè Federica Marchetti secondo /v1/matching/users/{id}/similar; nessuna calibrazione; mai condivise formalmente): metà anno 2026 complessivo 3,59 (obiettivi 3,49, competenze 3,79, potenziale HIGH, box 2/3); annuale 2025 4,07 (box 3/2); 2024 3,94; 2023 3,7.
- Da /v1/talent-review/nine-box?userId=…: potenziale 60, prestazione 78,8, HIGH_PERFORMER (2026-06-03); equità del gruppo NON_SUPERATO, «raccomandabile» falso.
- Da /v1/goals?subjectUserId=…: MBO 2026 Digitalizzazione delle pratiche di fido AT_RISK 69%; due IN_PROGRESS al 43% e 47%; Retention della clientela affluent COMPLETED.
- Da /v1/evidence/subject/{id} (71 evidenze, 50 restituite): valutazioni comportamentali del 2026-06-03, Condotta professionale 84, Esecuzione tecnica 54, Conoscenza del settore 78; competenze 2026 fra 2,7 e 4,2; feedback 360 del 2025: responsabile 4,09 «Rispetta sempre e spesso supera le aspettative», autovalutazione 4,16; risultati KPI Scadenze 82,94 e Produttività 82,81 (gennaio 2025); feedback continui, fra cui «Valuta di delegare di più per far crescere il tuo team.»
- Da /v1/user-timeline/summary?userId=…: 17 eventi dal 2022-05-29 al 2026-04-15, fra cui SALARY_CHANGE 4 e LEVEL_CHANGE 1 (senza importi né date dei singoli eventi).
- Da /v1/insights/users/{id}/flight-risk: fattore «comp» valore grezzo 0,948, normalizzato 5,16, contributo 0,52 (rischio complessivo 22,68, LOW).
- Da /v1/predictions?subjectUserId=…: GENERIC 0,618 «low_risk» con fattore principale «salary» e peso di «salary_percentile» 0,18; TURNOVER 0,0818 «medium» con azioni raccomandate «1on1» e «compensation»; PERFORMANCE 3,91 (2025-12-12).

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

- Chi copre il suo posto: nessuna rotta della vista nomina un successore per la posizione Responsabile della Divisione Operations. Su quella posizione la vista mostra la persona stessa: /v1/talent-review/readiness?userId=… READY_NOW, valore 100; /v1/talent-review/succession?userId=… READY_NOW, valore 70, posizione in graduatoria 3; equità del gruppo NON_SUPERATO in entrambe.
- Da /v1/talent-review/fit?userId=…: adeguatezza alla propria posizione 66,31 (copertura 57,06, padronanza 61,42).
- Da /v1/successor-candidates?userId=…: nessuna voce.
- Candidato per un altro posto, da /v1/user-target-positions?userId=…: posizione 9b1779f0, SHORT_TERM, APPROVED, revisore 103fc1aa (Martina Santoro secondo /v1/matching/users/{id}/similar), «Obiettivo condiviso in sede di colloquio di sviluppo.» Da /v1/user-career-plans?userId=…: tre piani ACTIVE (percorsi 0d0bdb44, 0d8d4333, 740e4352), completamento previsto 2025-05-29.
- Da /v1/learning-gaps?userId=…: due analisi di tipo succession_readiness, 2026-05-04 HIGH 66,31 (Leadership 1 su 4, Stakeholder Communication 3 su 3) e 2025-09-11 MEDIUM 77,43 (Data Analysis 2 su 3, Risk Management 1 su 4); una individuale 2025-05-08 HIGH 64,8.
- Da /v1/matching/users/{id}/positions: Responsabile della Divisione Operations 0,712; Responsabile dell'Ufficio Sviluppo e Formazione 0,710; Specialista Formazione e Sviluppo 0,710; Responsabile della Direzione Risorse Umane 0,708; sei Gestore Piccole Imprese 0,701. Job-roles: responsabile risorse umane (LEAD) 0,765, nove «Manager» 0,748. Occupazioni ESCO: in testa responsabile della modifica e della configurazione delle risorse TIC 0,669.
- Da /v1/matching/users/{id}/similar: Valentina Conti, Federica Marchetti, Quintino Bellini, Sergio Caputo con 1; Paolo Ferrara, Martina Santoro, Cristina Lombardi, Cristina Gatti, Marta Pellegrini, Alessandro Gatti con 0,979.
- Che cosa succede a catena: nessuna rotta lo mostra.

Dati di altri visibili: solo i nomi con punteggio di somiglianza di /v1/matching/users/{id}/similar; i blocchi di equità sono aggregati senza nomi.
