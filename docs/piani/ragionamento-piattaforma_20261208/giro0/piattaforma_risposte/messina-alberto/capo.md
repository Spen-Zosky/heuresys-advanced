# Messina, Alberto: piattaforma, vista capo (profilo TEAM_LEADER)

Chi interroga: Cattaneo, Benedetta. Rispondono 200 solo le quattro rotte di abbinamento (`/v1/matching/users/…/*`); tutte le altre rispondono 403.

## C1

*«Devo chiudere la valutazione annuale di questa persona e proporre il suo piano di sviluppo per il 2027: come lavora, quanto vale oggi per la banca, che cosa le propongo e qual è il primo passo?»*

Rotte negate (403):
- `/v1/performance-reviews?subjectUserId=…`: «Missing permission: performance-review:read»;
- `/v1/evidence/subject/…`: «Missing permission: evidence:read»;
- `/v1/goals?subjectUserId=…`: «Missing permission: goal:read»;
- `/v1/predictions?subjectUserId=…`: «Missing permission: predictions:read»;
- `/v1/talent-review/nine-box?userId=…`: «Missing permission: talent:read»;
- `/v1/talent-review/fit?userId=…`: «Missing permission: talent:read»;
- `/v1/talent-review/readiness?userId=…`: «Missing permission: talent:read»;
- `/v1/talent-review/succession?userId=…`: «Missing permission: talent:read»;
- `/v1/learning-gaps?userId=…`: «Missing permission: gap_analysis:read»;
- `/v1/user-career-plans?userId=…`: «Missing permission: career_succession:read»;
- `/v1/user-target-positions?userId=…`: «Missing permission: career_succession:read»;
- `/v1/successor-candidates?userId=…`: «Missing permission: career_succession:read»;
- `/v1/user-timeline/summary?userId=…`: «Missing permission: timeline:read».

Nessuna rotta di questa vista mostra valutazioni, evidenze, obiettivi, previsioni, posizionamento di talento, lacune o piani di carriera: come lavora, quanto vale oggi e il primo passo non compaiono.

Le sole rotte con contenuto sono quelle di abbinamento:
- da `/v1/matching/users/…/positions` (evidenze usate: 5): Analista Crediti (POS-UFF-CRED-PMI-ANCR-1) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-2) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-2-N05DC) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-3) 0,687; Analista Crediti (POS-UFF-CRED-PMI-ANCR-4) 0,687; Analista Crediti (POS-UFF-CRED-RETAIL-ANCR-1) 0,687; Analista Crediti (POS-UFF-CRED-RETAIL-ANCR-2) 0,687; Analista Crediti (POS-UFF-CRED-RETAIL-ANCR-3) 0,687; Analista Rischio (POS-DIR-RISKM-ANRI-1) 0,684; Analista Rischio (POS-DIR-RISKM-ANRI-2) 0,684;
- da `/v1/matching/users/…/job-roles` (evidenze usate: 5): consulente finanziario corporate (MID) 0,731; consulente finanziario corporate (MID) 0,731; Consulente Investimenti (MID) 0,723; controllore finanziario (MID) 0,721; consulente economico/consulente economica (MID) 0,715; analista dei costi (MID) 0,713; pianificatore finanziario (MID) 0,706; consulente creditizio/consulente creditizia (MID) 0,705; consulente finanziario (MID) 0,7; Trader Cambi e Mercati Monetari (MID) 0,698;
- da `/v1/matching/users/…/occupations` (evidenze usate: 5): analista di business 0,656; analista finanziario/analista finanziaria 0,649; gestore del rischio finanziario 0,647; analista di fusioni e acquisizioni 0,645; valutatore di imprese 0,645; consulente di gestione aziendale 0,64; responsabile della pianificazione strategica 0,639; analista del rischio di credito 0,636; manager finanziario/manager finanziaria 0,634; analista di investimenti 0,633.

## C2

*«Rischio di perdere questa persona nei prossimi dodici mesi? Perché, e che cosa faccio?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Rotte negate (403) pertinenti:
- `/v1/insights/users/…/flight-risk`: «Missing permission: insights:view»;
- `/v1/predictions?subjectUserId=…`: «Missing permission: predictions:read»;
- `/v1/performance-reviews?subjectUserId=…`: «Missing permission: performance-review:read»;
- `/v1/evidence/subject/…`: «Missing permission: evidence:read»;
- `/v1/goals?subjectUserId=…`: «Missing permission: goal:read»;
- `/v1/user-timeline/summary?userId=…`: «Missing permission: timeline:read».

Le rotte che rispondono (abbinamento a posizioni, ruoli, professioni e persone simili) non dicono niente sul rischio di uscita.

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Giulia Caruso, Pietro Sanna, Beatrice Russo, Emanuele Gentile, Matteo Pagano, Roberta Rossi, Benedetta Cattaneo, Gabriele Colombo, Alberto Colombo, Valentina Moretti (solo nome e punteggio di somiglianza). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
