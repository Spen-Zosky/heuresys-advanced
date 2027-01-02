# Longo, Yuri: piattaforma, vista capo (profilo BRANCH_MANAGER)

Chi interroga: Fabbri, Daniela. Rispondono 200 solo le quattro rotte di abbinamento (`/v1/matching/users/…/*`); tutte le altre rispondono 403.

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
- da `/v1/matching/users/…/positions` (evidenze usate: 5): Gestore Piccole Imprese (POS-FIL-BG-CEN-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-BG-DAL-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-CO-CEN-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MB-MON-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-CEN-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-PRO-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-SEM-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-MI-SSG-GEST-1) 0,693; Gestore Piccole Imprese (POS-FIL-VA-CEN-GEST-1) 0,693; Responsabile della Divisione Finanza e Amministrazione (POS-00000384) 0,689;
- da `/v1/matching/users/…/job-roles` (evidenze usate: 5): gestore delle relazioni bancarie (MID) 0,723; Legal Counsel (SENIOR) 0,721; responsabile risorse umane (LEAD) 0,716; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711; Manager (MID) 0,711;
- da `/v1/matching/users/…/occupations` (evidenze usate: 5): responsabile del servizio qualità 0,655; responsabile di servizi alle imprese 0,655; responsabile beni e servizi 0,651; analista di business 0,642; responsabile della documentazione TIC 0,641; account manager per le TIC 0,641; responsabile dei servizi post vendita 0,638; responsabile del servizio di assistenza TIC 0,636; operatore del servizio assistenza TIC/operatrice del servizio assistenza TIC 0,636; responsabile operativo TIC 0,636.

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

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Silvia Martelli, Elena Fiore, Michele Monti, Marco Ferri, Simone Russo, Beatrice Gentile, Laura Moretti, Laura Ferrari, Roberta Gallo, Silvia Colombo (solo nome e punteggio di somiglianza). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
