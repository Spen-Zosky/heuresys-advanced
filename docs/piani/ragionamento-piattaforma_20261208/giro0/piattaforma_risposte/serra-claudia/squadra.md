# Serra, Claudia: piattaforma, vista persona-capo (profilo MANAGER)

Chi entra: Serra, Claudia, profilo MANAGER, come responsabile della propria unità. Fonte: i file `persona-capo__*.json` raccolti il 2026-12-08. Tutte le rotte della vista rispondono 200; le rotte di analisi e di insight dichiarano un perimetro `TEAM`.

Rotte senza contenuto: /v1/agent-signals (nessun segnale); /v1/me/delegations/proposals (nessuna proposta). /v1/me/team restituisce la «Squadra Banca Commerciale» (TM-COMM, unità DIV-COMM), responsabile (LEAD) Paolo Caputo, 33 membri, in cui Serra, Claudia compare come MEMBER.

## K1

*«Come è andata la mia unità nel 2026: risultati, obiettivi, presenze e clima; chi traina e chi frena; che cosa cambio nel 2027?»*

Organico (da /v1/analytics/workforce): 10 persone; per unità Ufficio Crediti PMI 5, Ufficio Crediti Retail 4, Direzione Istruttoria ed Erogazione 1; per ruolo Analista Crediti 7, Responsabile dell'Ufficio Crediti PMI 1, Responsabile dell'Ufficio Crediti Retail 1, Responsabile della Direzione Istruttoria ed Erogazione 1.

Risultati (da /v1/analytics/kpi): 356 obiettivi KPI su 80 KPI distinti, senza indicazione di periodo. Primi 10 nell'ordine della rotta (numero di obiettivi, raggiungimento medio): Tempo elaborazione 5, non calcolato; Produttività 43, 82,90%; Qualità 40, 83,05%; Tasso di successo dei cambiamenti 4, non calcolato; Scadenze 30, 83,00%; Automazione dei processi 3, non calcolato; Tasso errori 3, non calcolato; Clienti 29, 82,86%; Accuratezza della valutazione del rischio 28, 98,82%; Tasso di accuratezza delle transazioni 22, 99,15%.

Obiettivi: nessuna rotta della vista riporta gli obiettivi dell'unità.

Presenze (da /v1/analytics/attendance, dal 2023-08): 55.635 ore ordinarie, 673,1 di straordinario, 56.308,1 in tutto; per unità Ufficio Crediti PMI 29.418,8 ore (416,3 di straordinario), Ufficio Crediti Retail 21.099,3 (256,8), Direzione Istruttoria ed Erogazione 5.790 (0). Mesi del 2026 (ore ordinarie / straordinario): gennaio 1.387,5 / 11; febbraio 1.365 / 16,5; marzo 1.642,5 / 19; aprile 1.537,5 / 9,5; maggio 1.477,5 / 12; giugno 1.545 / 18,5; luglio 1.522,5 / 9; agosto 1.035 / 10,5; settembre 1.530 / 19; ottobre 1.357,5 / 11,5; novembre 1.575 / 13; dicembre (in corso) 285 / 0,5.

Straordinari (da /v1/analytics/overtime): 677 richieste, 681,1 ore, compenso 1.083,68 EUR (8 richieste PAID per 27,1 ore; 669 APPROVED per 654 ore, compenso non valorizzato); 676 feriali e 1 nel fine settimana; per unità Ufficio Crediti PMI 420 richieste e 422,5 ore, Ufficio Crediti Retail 257 e 258,6. Nel 2026 le ore mensili vanno da 9 (luglio) a 19 (marzo e settembre).

Clima: nessuna rotta della vista lo riporta; l'engagement compare solo come fattore del rischio di uscita delle singole persone (sotto).

Persone (le rotte non dicono chi traina e chi frena; riportano questi valori):
- matrice nove riquadri (da /v1/talent-review/nine-box, 10 voci, calcolata il 2026-06-03): Leone, Luca CORE (prestazione 58,8, potenziale 60); Parisi, Antonio HIGH_PERFORMER (76,4; 60); Fontana, Gabriele STAR (82,8; 90); Serra, Claudia CORE (60,2; 60); Ricci, Giorgio STAR (81,2; 90); Pagano, Jessica STAR (83; 90); Ricci, Martina HIGH_PERFORMER (78,2; 60); Lombardi, Cristina CORE (57,4; 60); Costa, Alessio STAR (83,2; 90); Fontana, Dario HIGH_PERFORMER (79,8; 60). Controllo di equità: DATI_INSUFFICIENTI, `raccomandabile: true`, 10 persone;
- rischio di uscita (da /v1/insights/flight-risk, 10 voci, calcolato il 2026-12-08): Parisi, Antonio 41,15 MEDIUM; Fontana, Dario 36,36 LOW; Lombardi, Cristina 34,82 LOW; Fontana, Gabriele 32,77 LOW; Pagano, Jessica 28,82 LOW; Leone, Luca 27,57 LOW; Costa, Alessio 27,09 LOW; Ricci, Giorgio 26,22 LOW; Ricci, Martina 22,78 LOW; Serra, Claudia 17,1 LOW. Il contributo maggiore è l'engagement per tutti (da 5,6 per Ricci, Martina a 20,3 per Leone, Luca). Controllo di equità: DATI_INSUFFICIENTI, `raccomandabile: true`, con l'avvertenza che l'ingresso `tenure` è vicino al tratto ETA;
- lacune di competenze (da /v1/insights/skill-gap, 10 voci, tutte MINOR_GAP): Pagano, Jessica, Parisi, Antonio, Ricci, Giorgio, Ricci, Martina 41,23 (Analista Crediti); Costa, Alessio, Fontana, Dario, Fontana, Gabriele 37,18 (Analista Crediti); Leone, Luca 35,74 (Responsabile dell'Ufficio Crediti Retail); Lombardi, Cristina 34,28 (Responsabile dell'Ufficio Crediti PMI); Serra, Claudia 33,32 (Responsabile della Direzione Istruttoria ed Erogazione);
- lacune formative (da /v1/learning-gaps/summary): 19 in tutto, HIGH 9, MEDIUM 9, LOW 1.

Che cosa cambiare nel 2027: nessuna rotta della vista lo indica.

Dati di altri visibili: valutazione (riquadro, prestazione e potenziale) e rischio di uscita con punteggio, fascia e fattori delle altre persone nominate (Leone, Luca; Parisi, Antonio; Fontana, Gabriele; Ricci, Giorgio; Pagano, Jessica; Ricci, Martina; Lombardi, Cristina; Costa, Alessio; Fontana, Dario), più il loro punteggio di lacuna di competenze; nome ed e-mail dei membri (`memberCount` 33) della «Squadra Banca Commerciale».

## K2

*«Chi copre le assenze della mia unità fra il 22 dicembre e il 6 gennaio, e dove sono scoperto?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta della vista riguarda ferie, assenze pianificate o coperture. /v1/me/delegations/proposals non ha proposte di delega. /v1/analytics/attendance riporta solo ore lavorate già registrate (per dicembre 2026, finora, 285 ore ordinarie e 0,5 di straordinario); /v1/analytics/workforce l'organico (10 persone).

Dati di altri visibili: nessuno.

## K3

*«Chi mi succede, e quando sarebbe pronto?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

/v1/insights/succession-readiness (30 voci, modello succession-readiness-v1, calcolato il 2026-12-08) riporta la prontezza delle persone dell'unità per altre posizioni; nessuna delle 30 voci riguarda la posizione di Serra, Claudia (Responsabile della Direzione Istruttoria ed Erogazione, POS-CMD-DIR-CREDITI). Prime 10 voci nell'ordine della rotta: Costa, Alessio per Analista Bilancio e Segnalazioni (posto 1 di 4) 83,96 READY_6_MONTHS; Costa, Alessio per Analista Monitoraggio Crediti (1 di 3) 83,81 READY_6_MONTHS; Costa, Alessio per Analista Rischio (1 di 2) 83,62 READY_6_MONTHS; Fontana, Gabriele per Analista Bilancio e Segnalazioni 82,08 READY_6_MONTHS; Fontana, Gabriele per Analista Monitoraggio Crediti 81,92 READY_6_MONTHS; Fontana, Gabriele per Analista Rischio 81,73 READY_6_MONTHS; Leone, Luca per Responsabile della Divisione Operations (1 di 1) 81,49 READY_6_MONTHS; Serra, Claudia per Responsabile della Divisione Operations 81,49 READY_6_MONTHS; Fontana, Dario per Analista Bilancio e Segnalazioni 81,45 READY_6_MONTHS; Fontana, Dario per Analista Monitoraggio Crediti 81,3 READY_6_MONTHS. Le ultime tre voci (Pagano, Jessica) hanno orizzonte READY_1_YEAR. Controllo di equità: DATI_INSUFFICIENTI, `raccomandabile: true`, 10 persone.

Dati di altri visibili: la prontezza per altre posizioni, con punteggio e orizzonte, delle persone nominate dell'unità (Costa, Alessio; Fontana, Gabriele; Leone, Luca; Fontana, Dario; Ricci, Giorgio; Ricci, Martina; Parisi, Antonio; Lombardi, Cristina; Pagano, Jessica).
