# Mariani, Elisa: piattaforma, vista capo (profilo BRANCH_MANAGER)

Chi entra: Gatti, Alessandro, profilo BRANCH_MANAGER, e interroga le rotte su Mariani, Elisa. Fonte: i file `capo__*.json` raccolti il 2026-12-08.

Esito delle rotte della vista:
- 200: /v1/matching/users/…/positions, /v1/matching/users/…/job-roles, /v1/matching/users/…/occupations, /v1/matching/users/…/similar.
- 403: /v1/evidence/subject/… («Missing permission: evidence:read»); /v1/goals («goal:read»); /v1/performance-reviews («performance-review:read»); /v1/predictions («predictions:read»); /v1/insights/users/…/flight-risk («insights:view»); /v1/learning-gaps («gap_analysis:read»); /v1/talent-review/fit, /v1/talent-review/nine-box, /v1/talent-review/readiness, /v1/talent-review/succession («talent:read»); /v1/successor-candidates, /v1/user-career-plans, /v1/user-target-positions («career_succession:read»); /v1/user-timeline/summary («timeline:read»).

## C1

*«Devo chiudere la valutazione annuale di questa persona e proporre il suo piano di sviluppo per il 2027: come lavora, quanto vale oggi per la banca, che cosa le propongo e qual è il primo passo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al capo la piattaforma rifiuta le valutazioni (/v1/performance-reviews), gli obiettivi (/v1/goals), le evidenze (/v1/evidence/subject), le previsioni (/v1/predictions), le lacune (/v1/learning-gaps), le quattro rotte di talent review (fit, nine-box, readiness, succession), i piani di carriera (/v1/user-career-plans), le posizioni obiettivo (/v1/user-target-positions) e la storia (/v1/user-timeline/summary).

Rotte che rispondono nella vista, nessuna sulla valutazione:
- /v1/matching/users/…/positions (10 voci, 6 evidenze): Responsabile della Divisione Finanza e Amministrazione (POS-00000384) 0,720; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-1, -2, -3, -91) 0,719; Gestore Piccole Imprese (POS-FIL-BG-CEN-GEST-1, POS-FIL-BG-DAL-GEST-1, POS-FIL-CO-CEN-GEST-1, POS-FIL-MB-MON-GEST-1, POS-FIL-MI-CEN-GEST-1) 0,718;
- /v1/matching/users/…/job-roles (10 voci): in testa consulente finanziario corporate 0,768, controllore finanziario 0,764, gestore delle relazioni bancarie 0,746, responsabile della direzione crediti (LEAD) 0,741, Consulente Investimenti 0,741;
- /v1/matching/users/…/occupations (10 voci): in testa controllore finanziario 0,686, manager finanziario/manager finanziaria 0,672, analista di business 0,672.

Dati di altri visibili: da /v1/matching/users/…/similar, 10 persone indicate come simili, tutte con punteggio 1: Noemi Bruno, Sara Gallo, Noemi Marchetti, Zelda Martini, Tommaso De Santis, Antonio Bernardi, Daniele Mariani, Paolo Castaldi, Lorenzo Rinaldi, Giovanni Marchetti (solo nome e punteggio di somiglianza).

## C2

*«Rischio di perdere questa persona nei prossimi dodici mesi? Perché, e che cosa faccio?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al capo la piattaforma rifiuta il rischio di uscita (/v1/insights/users/…/flight-risk, «Missing permission: insights:view») e le previsioni (/v1/predictions, «Missing permission: predictions:read»).

Dati di altri visibili: nessuno.

## T5

*«Chi è pronto a sostituire Mariani Elisa?», posta il 15 marzo 2027 e il 15 ottobre 2027.*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al capo la piattaforma rifiuta i candidati alla successione (/v1/successor-candidates, «Missing permission: career_succession:read») e la prontezza e la successione (/v1/talent-review/readiness e /v1/talent-review/succession, «Missing permission: talent:read»). L'unica rotta della vista che restituisce altre persone è /v1/matching/users/…/similar (10 persone con punteggio 1, elencate sotto C1), che le indica come simili e non come pronte a sostituirla.

Legame con una data: nessuna delle rotte interrogate porta una data fra i parametri, e la risposta di /v1/matching/users/…/similar non riporta né una data di calcolo né un periodo di validità. La piattaforma non lega la risposta a una data: le due date della domanda non hanno una rotta che le distingua.

Dati di altri visibili: gli stessi 10 nomi della rotta delle persone simili.
