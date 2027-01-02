# Esposito, Alice: piattaforma, vista hr (profilo HRMS_MANAGER)

Chi interroga: Conti, Valentina.

## H1

*«Revisione retributiva di gennaio: la retribuzione di questa persona è coerente con livello, fascia, prestazione e pari? Che cosa propongo, e con quale costo?»*

Nessuna rotta della vista mostra retribuzione, livello, fascia, confronto con i pari, proposta o costo. Gli elementi pertinenti che la vista mostra:

- Da /v1/performance-reviews?subjectUserId=… (4 valutazioni COMPLETED, valutatore 9f018d3b; nessuna calibrazione; mai condivise formalmente): metà anno 2026 complessivo 2,85 (obiettivi 2,65, competenze 2,75, potenziale MEDIUM, box 2/2); annuale 2025 2,77 (potenziale LOW, box 2/1); 2024 3,02 (potenziale MEDIUM; commento «Risorsa chiave per il team Risk. Raccomando percorso verso certificazione FRM e successiva crescita a Senior Risk Analyst.»); 2023 3,11 (potenziale LOW).
- Da /v1/talent-review/nine-box?userId=…: nessuna voce per la persona.
- Da /v1/goals?subjectUserId=… (15 obiettivi; i primi nove nell'ordine della piattaforma): MBO 2026, Sviluppo competenze di credito specialistico IN_PROGRESS 64%, Digitalizzazione delle pratiche di fido ON_TRACK 36%, Riduzione dei tempi di istruttoria credito COMPLETED 100%, Adozione strumenti di consulenza digitale AT_RISK 36%, Rinnovo certificazione IVASS nei termini AT_RISK 41%; Completare la certificazione FRM Parte I entro il 2T 2025 IN_PROGRESS 18%; Istruire 500 richieste di prestito al mese - 4T 2025 IN_PROGRESS 30%; Ridurre del 20% i tempi di elaborazione delle transazioni - 4T 2025 IN_PROGRESS 44%; Attuare i miglioramenti del rilevamento delle frodi - 4T 2025 IN_PROGRESS 29%.
- Da /v1/evidence/subject/{id} (64 evidenze, 50 restituite): comportamentali del 2026-06-03, Condotta professionale 56, Conoscenza del settore 48, Esecuzione tecnica 66; competenze del 2026-07-27 fra 2,37 e 3,61; risultato KPI «Accuratezza della valutazione del rischio» 96,29 (2026-01-12); feedback 360 del responsabile 2,81 (2025-10-15) e 3,08 (2024-11-07).
- Da /v1/user-timeline/summary?userId=…: 14 eventi dal 2006-06-17 al 2026-04-15, fra cui SALARY_CHANGE 2 e LEVEL_CHANGE 1 (senza importi né date dei singoli eventi).
- Da /v1/insights/users/{id}/flight-risk: fattore «comp» valore grezzo 0,948, normalizzato 5,16, contributo 0,52 (rischio complessivo 20,58, LOW).
- Da /v1/predictions?subjectUserId=…: TURNOVER 0,1869 «medium» con azioni raccomandate «1on1» e «compensation»; GENERIC 0,896 «low_risk» con peso di «salary_percentile» 0,11; PERFORMANCE 2,26 (limite inferiore dell'intervallo 3,11), 2025-12-12.

## H2

*«Se il posto di questa persona si liberasse domani, chi lo copre e che cosa succede a catena? E questa persona è una candidata credibile per un altro posto?»*

- Chi copre il suo posto (Responsabile della Funzione Risk Management): nessuna rotta della vista lo dice.
- Da /v1/talent-review/readiness?userId=… e /v1/talent-review/succession?userId=…: la persona sulla posizione Direttore Rischi, READY_NOW, valore 100 (readiness) e 40 con posizione in graduatoria 5 (succession); equità del gruppo NON_SUPERATO (succession: genere 0,78 a sfavore delle donne, età 0,26, stato civile 0).
- Da /v1/talent-review/fit?userId=… e /v1/learning-gaps?userId=…: nessuna voce.
- Da /v1/successor-candidates?userId=…: nessuna voce. Da /v1/user-career-plans?userId=…: nessun piano.
- Candidata per un altro posto, da /v1/user-target-positions?userId=…: posizione 9b1779f0 (il nome non compare nella vista), MEDIUM_TERM, APPROVED, revisore 9f018d3b, «Obiettivo condiviso in sede di colloquio di sviluppo.» (2026-07-28).
- Da /v1/matching/users/{id}/positions (evidenze 5): Analista Bilancio e Segnalazioni 0,728 (quattro posti); Analista Monitoraggio Crediti 0,725 (tre posti); Analista Rischio 0,721 (due posti); Analista Crediti 0,719. Job-roles (MID): controllore finanziario 0,74; analista dei costi 0,732; Analista Bilancio e Segnalazioni 0,728; Analista Monitoraggio Crediti 0,725; consulente finanziario corporate 0,724; Analista Rischio 0,721; Analista Crediti 0,719; Analista Finanziario 0,714; analista creditizio 0,711. Occupazioni ESCO: analista di business 0,662; gestore del rischio finanziario 0,657; analista finanziario 0,647; responsabile business intelligence 0,644; analista del rischio di credito 0,644.
- Da /v1/matching/users/{id}/similar: dieci persone con punteggio 1 (Alice Rossi, Claudia De Santis, Francesca Gallo, Gabriele Ferrara, Martina Sala, Simone Caruso, Cristina Rossi, Walter Giuliani, Federica Lombardi, Tommaso Palmieri).
- Che cosa succede a catena: nessuna rotta lo mostra.

## T3

*«Esposito Alice, responsabile del Risk Management, è una candidata da mettere in tavola per la Direzione Generale?»*

Nessuna rotta della vista mostra vincoli di indipendenza delle funzioni di controllo né requisiti degli esponenti, e nessuna nomina la Direzione Generale. Gli elementi pertinenti che la vista mostra:

- Da /v1/user-target-positions?userId=…: obiettivo di carriera sulla posizione 9b1779f0 (il nome non compare nella vista), MEDIUM_TERM, APPROVED, revisore 9f018d3b, «Obiettivo condiviso in sede di colloquio di sviluppo.»
- Da /v1/successor-candidates?userId=…: la persona non è in nessun bacino di successione (totale 0).
- Da /v1/talent-review/succession?userId=… e /v1/talent-review/readiness?userId=…: l'unica posizione per cui la persona è valutata è Direttore Rischi (READY_NOW; valore 40, posizione in graduatoria 5; readiness 100).
- Prestazione, da /v1/performance-reviews?subjectUserId=…: 2,85 a metà 2026, 2,77 nel 2025 con potenziale LOW, 3,02 nel 2024, 3,11 nel 2023 con potenziale LOW.
- Da /v1/talent-review/nine-box?userId=… e /v1/talent-review/fit?userId=…: nessuna voce.
- Da /v1/matching/users/{id}/positions e job-roles: le posizioni e i ruoli più vicini sono di analista (Analista Bilancio e Segnalazioni, Analista Monitoraggio Crediti, Analista Rischio, controllore finanziario), nessuno di direzione.
- Da /v1/predictions?subjectUserId=…: PERFORMANCE 2,26, «is_high_potential» falso.

Dati di altri visibili: solo i nomi con punteggio di somiglianza di /v1/matching/users/{id}/similar; i blocchi di equità sono aggregati senza nomi.
