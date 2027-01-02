# Fiore, Tommaso: piattaforma, vista persona-capo (profilo BRANCH_MANAGER)

Chi interroga: Fiore, Tommaso.

## K1

*«Come è andata la mia unità nel 2026: risultati, obiettivi, presenze e clima; chi traina e chi frena; che cosa cambio nel 2027?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Rotte negate (403):
- `/v1/analytics/attendance`, `/v1/analytics/kpi`, `/v1/analytics/overtime`, `/v1/analytics/workforce`: «Missing permission: analytics:view»;
- `/v1/insights/flight-risk`, `/v1/insights/skill-gap`: «Missing permission: insights:view»;
- `/v1/learning-gaps/summary`: «Missing permission: gap_analysis:read»;
- `/v1/talent-review/nine-box`: «Missing permission: talent:read».

Rotte che rispondono senza contenuto: `/v1/agent-signals` (nessun segnale) e `/v1/me/delegations/proposals` (nessuna proposta).

L'unica rotta con contenuto è `/v1/me/team`: una squadra, «Squadra Banca Commerciale» (codice TM-COMM, unità DIV-COMM), attiva, responsabile Paolo Caputo (ruolo LEAD), 33 componenti con nome, indirizzo di posta e ruolo, nessun risultato, obiettivo, presenza o indicatore di clima. I primi 10 nell'ordine della piattaforma: Paolo Caputo (LEAD), Alessandro Gatti, Antonio Bernardi, Beatrice Gentile, Claudia Serra, Cristina Costa, Daniele Mariani, Elena Fiore, Gabriele Giordano, Gabriele Santoro; totale 33. Tommaso Fiore compare nella squadra con ruolo MEMBER.

## K2

*«Chi copre le assenze della mia unità fra il 22 dicembre e il 6 gennaio, e dove sono scoperto?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista mostra assenze, ferie, turni o coperture. Rotte negate (403) pertinenti: `/v1/analytics/attendance`, `/v1/analytics/overtime` e `/v1/analytics/workforce` («Missing permission: analytics:view»). `/v1/me/delegations/proposals` risponde con nessuna proposta di delega; `/v1/me/team` elenca i 33 componenti della squadra senza dati di presenza.

## K3

*«Chi mi succede, e quando sarebbe pronto?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Rotte negate (403) pertinenti: `/v1/insights/succession-readiness` («Missing permission: insights:view») e `/v1/talent-review/nine-box` («Missing permission: talent:read»). Nessun'altra rotta di questa vista indica successori o tempi di prontezza.

Dati di altri visibili: da `/v1/me/team`, nome, indirizzo di posta e ruolo nella squadra dei 33 componenti. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
