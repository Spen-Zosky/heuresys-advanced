# Rossi, Roberta: piattaforma, vista capo (profilo TEAM_LEADER)

Chi entra: Cattaneo, Benedetta, profilo TEAM_LEADER, e interroga le rotte su Rossi, Roberta. Fonte: i file `capo__*.json` raccolti il 2026-12-08.

Esito delle rotte della vista:
- 200: /v1/matching/users/…/positions, /v1/matching/users/…/job-roles, /v1/matching/users/…/occupations, /v1/matching/users/…/similar.
- 403: /v1/evidence/subject/… («Missing permission: evidence:read»); /v1/goals («goal:read»); /v1/performance-reviews («performance-review:read»); /v1/predictions («predictions:read»); /v1/insights/users/…/flight-risk («insights:view»); /v1/learning-gaps («gap_analysis:read»); /v1/talent-review/fit, /v1/talent-review/nine-box, /v1/talent-review/readiness, /v1/talent-review/succession («talent:read»); /v1/successor-candidates, /v1/user-career-plans, /v1/user-target-positions («career_succession:read»); /v1/user-timeline/summary («timeline:read»).

## C1

*«Devo chiudere la valutazione annuale di questa persona e proporre il suo piano di sviluppo per il 2027: come lavora, quanto vale oggi per la banca, che cosa le propongo e qual è il primo passo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al capo la piattaforma rifiuta le valutazioni (/v1/performance-reviews), gli obiettivi (/v1/goals), le evidenze (/v1/evidence/subject), le previsioni (/v1/predictions), le lacune (/v1/learning-gaps), le quattro rotte di talent review (fit, nine-box, readiness, succession), i piani di carriera (/v1/user-career-plans), le posizioni obiettivo (/v1/user-target-positions) e la storia (/v1/user-timeline/summary).

Rotte che rispondono nella vista, nessuna sulla valutazione:
- /v1/matching/users/…/positions (10 voci, 5 evidenze): Analista Crediti (POS-UFF-CRED-PMI-ANCR-1, -2, -2-N05DC, -3, -4, POS-UFF-CRED-RETAIL-ANCR-1, -2, -3) 0,687; Analista Rischio (POS-DIR-RISKM-ANRI-1, -2) 0,684;
- /v1/matching/users/…/job-roles (10 voci): in testa consulente finanziario corporate (PROTO-2-2 e PROTO-2-8) 0,731, Consulente Investimenti 0,723, controllore finanziario 0,721, consulente economico/consulente economica 0,715;
- /v1/matching/users/…/occupations (10 voci): in testa analista di business 0,656, analista finanziario/analista finanziaria 0,649, gestore del rischio finanziario 0,647.

Dati di altri visibili: da /v1/matching/users/…/similar, 10 persone indicate come simili, tutte con punteggio 1: Giulia Caruso, Alberto Messina, Pietro Sanna, Beatrice Russo, Emanuele Gentile, Matteo Pagano, Benedetta Cattaneo, Gabriele Colombo, Alberto Colombo, Valentina Moretti (solo nome e punteggio di somiglianza).

## C2

*«Rischio di perdere questa persona nei prossimi dodici mesi? Perché, e che cosa faccio?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al capo la piattaforma rifiuta il rischio di uscita (/v1/insights/users/…/flight-risk, «Missing permission: insights:view») e le previsioni (/v1/predictions, «Missing permission: predictions:read»).

Dati di altri visibili: nessuno.
