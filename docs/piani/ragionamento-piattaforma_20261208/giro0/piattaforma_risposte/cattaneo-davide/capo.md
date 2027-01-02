# Cattaneo, Davide: piattaforma, vista capo (profilo BRANCH_MANAGER)

Chi interroga: Costa, Cristina. Rispondono 200 solo le quattro rotte di abbinamento (`/v1/matching/users/…/*`); tutte le altre rispondono 403.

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
- da `/v1/matching/users/…/positions` (evidenze usate: 6): Specialista Compliance (POS-DIR-COMPL-SPCM-1) 0,732; Specialista Compliance (POS-DIR-COMPL-SPCM-91) 0,732; Responsabile della Funzione Internal Audit (POS-AUDIT-HEAD) 0,731; Auditor (POS-DIR-AUDIT-AUDI-1) 0,731; Internal Auditor (POS-DIR-AUDIT-AUDI-2) 0,731; Internal Auditor (POS-DIR-AUDIT-AUDI-3) 0,731; Responsabile della Direzione Risorse Umane (POS-CMD-DIR-HR) 0,719; Responsabile della Divisione Operations (POS-00000338) 0,708; Legale (POS-DIR-LEGAL-LEGA-1) 0,707; Legale (POS-DIR-LEGAL-LEGA-91) 0,707;
- da `/v1/matching/users/…/job-roles` (evidenze usate: 6): Legal Counsel (SENIOR) 0,758; responsabile risorse umane (LEAD) 0,746; Responsabile Prodotto (EXECUTIVE) 0,741; Responsabile Operations (LEAD) 0,737; controllore finanziario (MID) 0,735; Specialista Compliance (MID) 0,732; Revisore Interno (MID) 0,731; Responsabile Risorse Umane (LEAD) 0,719; Direttore Operations (EXECUTIVE) 0,708; Legale (MID) 0,707;
- da `/v1/matching/users/…/occupations` (evidenze usate: 6): ingegnere responsabile della compliance 0,719; coordinatore della conformità di gasdotti e oleodotti/coordinatrice della conformità di gasdotti e oleodotti 0,677; operatore controllo qualità prodotti/operatrice controllo qualità prodotti 0,662; responsabile delle questioni regolamentari 0,661; responsabile della conformità e della sicurezza informatica 0,659; responsabile del controllo qualità delle TIC 0,659; responsabile della modifica e della configurazione delle risorse TIC 0,657; responsabile del servizio qualità 0,657; responsabile strategico/responsabile strategica 0,654; responsabile qualità di call center 0,651.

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

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Luca Conti, Alberto Serra, Roberta Benedetti, Helena Negri, Andrea Greco, Matteo Lombardi, Laura Santoro, Giulia Monti, Diego Fontana, Paolo Barbieri (solo nome e punteggio di somiglianza). Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
