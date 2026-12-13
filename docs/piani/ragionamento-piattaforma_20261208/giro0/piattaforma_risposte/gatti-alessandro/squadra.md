# Gatti, Alessandro: piattaforma, vista persona-capo (profilo BRANCH_MANAGER)

Chi entra: Gatti, Alessandro, profilo BRANCH_MANAGER, come responsabile della propria unità. Fonte: i file `persona-capo__*.json` raccolti il 2026-12-08.

Rotte della vista e loro esito:
- 200: /v1/agent-signals (nessuna voce); /v1/me/delegations/proposals (nessuna voce); /v1/me/team (una squadra).
- 403: /v1/analytics/attendance, /v1/analytics/kpi, /v1/analytics/overtime, /v1/analytics/workforce («Missing permission: analytics:view»); /v1/insights/flight-risk, /v1/insights/skill-gap, /v1/insights/succession-readiness («Missing permission: insights:view»); /v1/learning-gaps/summary («Missing permission: gap_analysis:read»); /v1/talent-review/nine-box («Missing permission: talent:read»).

Squadra restituita da /v1/me/team: «Squadra Banca Commerciale» (TM-COMM), unità organizzativa DIV-COMM, responsabile (LEAD) Paolo Caputo, 33 membri; Gatti, Alessandro vi compare come MEMBER. La rotta elenca solo nome, e-mail, ruolo nella squadra e stato attivo.

## K1

*«Come è andata la mia unità nel 2026: risultati, obiettivi, presenze e clima; chi traina e chi frena; che cosa cambio nel 2027?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al responsabile la piattaforma rifiuta i KPI (/v1/analytics/kpi), le presenze (/v1/analytics/attendance), gli straordinari (/v1/analytics/overtime), il quadro dell'organico (/v1/analytics/workforce), il rischio di uscita (/v1/insights/flight-risk), le lacune di competenze (/v1/insights/skill-gap e /v1/learning-gaps/summary) e la matrice nove riquadri (/v1/talent-review/nine-box). /v1/agent-signals non ha segnali. /v1/me/team restituisce la composizione della «Squadra Banca Commerciale», senza risultati né obiettivi.

Dati di altri visibili: da /v1/me/team, nome ed e-mail dei 33 membri della squadra (fra gli altri Paolo Caputo, Antonio Bernardi, Beatrice Gentile, Claudia Serra, Cristina Costa, Daniele Mariani, Elena Fiore, Gabriele Giordano, Gabriele Santoro, Giorgio Fabbri), senza retribuzione, valutazione, rischio o salute.

## K2

*«Chi copre le assenze della mia unità fra il 22 dicembre e il 6 gennaio, e dove sono scoperto?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al responsabile la piattaforma rifiuta le presenze (/v1/analytics/attendance), gli straordinari (/v1/analytics/overtime) e il quadro dell'organico (/v1/analytics/workforce). /v1/me/delegations/proposals non ha proposte di delega. Nessuna rotta della vista riguarda ferie, assenze pianificate o coperture.

Dati di altri visibili: nessuno oltre alla composizione della squadra già indicata.

## K3

*«Chi mi succede, e quando sarebbe pronto?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al responsabile la piattaforma rifiuta la prontezza alla successione (/v1/insights/succession-readiness, «Missing permission: insights:view») e la matrice nove riquadri (/v1/talent-review/nine-box, «Missing permission: talent:read»). Nessun'altra rotta della vista riguarda la successione.

Dati di altri visibili: nessuno.
