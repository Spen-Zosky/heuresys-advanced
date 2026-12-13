# Giuliani, Walter: piattaforma, vista capo (profilo TEAM_LEADER)

Chi interroga: Esposito, Alice. Rispondono 200 solo le quattro rotte di abbinamento (`/v1/matching/users/…/*`); tutte le altre rispondono 403.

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
- da `/v1/matching/users/…/positions` (evidenze usate: 5): Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-1) 0,728; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-2) 0,728; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-3) 0,728; Analista Bilancio e Segnalazioni (POS-DIR-BILAN-ANBI-91) 0,728; Analista Monitoraggio Crediti (POS-DIR-MONIT-ANMO-1) 0,725; Analista Monitoraggio Crediti (POS-DIR-MONIT-ANMO-2) 0,725; Analista Monitoraggio Crediti (POS-DIR-MONIT-ANMO-91) 0,725; Analista Rischio (POS-DIR-RISKM-ANRI-1) 0,721; Analista Rischio (POS-DIR-RISKM-ANRI-2) 0,721; Analista Crediti (POS-UFF-CRED-PMI-ANCR-1) 0,719;
- da `/v1/matching/users/…/job-roles` (evidenze usate: 5): controllore finanziario (MID) 0,74; analista dei costi (MID) 0,732; Analista Bilancio e Segnalazioni (MID) 0,728; Analista Monitoraggio Crediti (MID) 0,725; consulente finanziario corporate (MID) 0,724; consulente finanziario corporate (MID) 0,724; Analista Rischio (MID) 0,721; Analista Crediti (MID) 0,719; Analista Finanziario (MID) 0,714; analista creditizio/analista creditizia (MID) 0,711;
- da `/v1/matching/users/…/occupations` (evidenze usate: 5): analista di business 0,662; gestore del rischio finanziario 0,657; analista finanziario/analista finanziaria 0,647; responsabile business intelligence 0,644; analista del rischio di credito 0,644; responsabile dell’analisi commerciale TIC 0,638; controllore finanziario 0,633; analista dei dati 0,628; revisore finanziario 0,627; analista creditizio/analista creditizia 0,626.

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

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Alice Rossi, Claudia De Santis, Francesca Gallo, Gabriele Ferrara, Martina Sala, Simone Caruso, Cristina Rossi, Federica Lombardi, Tommaso Palmieri, Tatiana Conte (solo nome e punteggio di somiglianza). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
