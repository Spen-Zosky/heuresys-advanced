# Fiore, Tommaso: piattaforma, vista capo (profilo MANAGER)

Chi interroga: Martini, Riccardo. Tutte le rotte di questa vista hanno risposto 200.

## C1

*«Devo chiudere la valutazione annuale di questa persona e proporre il suo piano di sviluppo per il 2027: come lavora, quanto vale oggi per la banca, che cosa le propongo e qual è il primo passo?»*

Valutazioni, da `/v1/performance-reviews?subjectUserId=…` (4, tutte COMPLETED, valutatore a6494c95, autovalutazione NOT_STARTED, condivisione formale assente; piano di sviluppo e aspirazioni di carriera vuoti in tutte):
- MID_YEAR 2026-01-01/2026-06-30: complessivo 3,87, obiettivi 3,87, competenze 3,87, potenziale HIGH, box prestazione 2, box potenziale 3; punti di forza «Solida padronanza del ruolo e affidabilità costante»; da migliorare «Ampliare la delega e la responsabilizzazione dei collaboratori»; commento «Anno positivo; ampliare l'autonomia su pratiche complesse.»; presa visione 2026-07-17.
- ANNUAL 2025: 4,41 (obiettivi 4,51, competenze 4,41), potenziale HIGH, box 3 e 3; «Rigore normativo e attenzione al dettaglio»; «Consolidare la comunicazione proattiva verso gli stakeholder»; «Percorso in linea con le attese; consolidare i risultati commerciali.»; presa visione 2026-02-04.
- ANNUAL 2024: 4,15 (obiettivi 4,04, competenze 3,96), potenziale HIGH, box 3 e 2; «Buone competenze tecniche nel ruolo. Affidabilità e costanza nelle performance. Collaborazione efficace con il team.»; «Sviluppare competenze di leadership. Migliorare gestione del tempo. Approfondire conoscenze tecniche specifiche del settore.»; «Performance positiva nell'anno. Continuare percorso di sviluppo con focus su competenze identificate.»; presa visione 2025-01-20.
- ANNUAL 2023: 4,22 (obiettivi 4,02, competenze 4,22), potenziale MEDIUM, box 3 e 2; «Rigore normativo e attenzione al dettaglio»; «Gestire con piu' anticipo i picchi di carico stagionali» (così nel testo); «Risultati oltre le attese su più obiettivi assegnati.»; presa visione 2024-01-31.

Ogni valutazione porta la stessa nota di eccezione (decisa il 2026-09-09): «Valutazione completata e già presa in visione dalla persona, ma mai condivisa formalmente: il passo di condivisione del flusso di valutazione non è mai stato realizzato (istruttoria del 9 settembre 2026, punto C2). Non è un dato da correggere: è una funzionalità che manca.»

Talento, da `/v1/talent-review/nine-box?userId=…`: potenziale 90, prestazione 83, fascia STAR (potenziale HIGH, prestazione HIGH), calcolo del 2026-06-03. La rotta allega una verifica di equità: esito NON_SUPERATO, «raccomandabile» false, metodo equita-quattro-quinti@1.1.0, soglia 0,8, 73 persone; genere NON_SUPERATO (rapporto 0,65, meno favorito FEMALE), età SUPERATO (0,97), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (0,41, meno favorito DIVORCED).

Prontezza e successione, sulla posizione Operatore Titoli:
- `/v1/talent-review/readiness?userId=…`: READY_1_YEAR, valore 66 (2026-06-03);
- `/v1/talent-review/succession?userId=…`: valore 85, READY_1_YEAR, posizione in graduatoria 2;
- `/v1/talent-review/fit?userId=…`: OVERALL 72,2 (2025-12-12).
Le due rotte di prontezza e successione allegano una verifica di equità: NON_SUPERATO, «raccomandabile» false, 42 persone; genere NON_SUPERATO (0,6, meno favorito MALE), età NON_SUPERATO (0,48, meno favorito DA_30_A_39), nazionalità e stato civile DATI_INSUFFICIENTI.

Lacune, da `/v1/learning-gaps?userId=…`: Leadership gap 2, Project Management gap 1, gravità MEDIUM, punteggio 72,2, rilevato il 2026-05-08.

Obiettivi, da `/v1/goals?subjectUserId=…` (16); i primi 10 nell'ordine della piattaforma:
1. Crescita raccolta gestita del portafoglio, MBO 2024: COMPLETED, 100%.
2. Onboarding nuova clientela retail, MBO 2024: CANCELLED, 8%.
3. Adozione strumenti di consulenza digitale, MBO 2026: COMPLETED, 100%, peso 0,25.
4. Contenimento del cost/income di area, MBO 2024: COMPLETED, 100%.
5. Retention della clientela affluent, MBO 2026: COMPLETED, 100%, peso 0,2.
6. Riduzione incidenza NPL del portafoglio, MBO 2026: AT_RISK, 64%, peso 0,15, scadenza 2026-06-30.
7. Riduzione incidenza NPL del portafoglio, MBO 2023: COMPLETED, 100%.
8. Completamento percorso formativo MiFID II, MBO 2024: COMPLETED, 100%.
9. Digitalizzazione delle pratiche di fido, MBO 2026: ON_TRACK, 67%, peso 0,3, scadenza 2026-12-31.
10. Miglioramento NPS di filiale, MBO 2026: AT_RISK, 62%, peso 0,1, scadenza 2026-06-30.

Evidenze, da `/v1/evidence/subject/…`: 50 mostrate su 63. Le prime 10: nove valutazioni di competenza del 2026-07-27 (Condotta professionale 4,07; Esecuzione tecnica 4,41; Condotta professionale 4,71; Conoscenza del settore 4,61; Esecuzione tecnica 4,07; Condotta professionale 4,52; Conoscenza del settore 3,77; Conoscenza del settore 4,52; Esecuzione tecnica 4,22) e un corso, «Antiriciclaggio e contrasto al finanziamento del terrorismo», 93, 2026-07-08. Fra le 50, le voci con un testo, nell'ordine della piattaforma:
- valutazioni di competenza del 2026-02-28: Esecuzione tecnica 4,9 «Buona qualità del lavoro tecnico»; Conoscenza del settore 4,4 «Solida comprensione dimostrata»; Condotta professionale 3,7 «Comportamento costantemente professionale»;
- feedback continuo COACHING, 2025-11-23: «Il tuo affiancamento degli analisti junior sta facendo una vera differenza.»;
- 360 SELF 3,9, 2025-11-11: «Bravo a costruire relazioni fra le squadre»;
- 360 MANAGER 4,06, 2025-10-20: «Prende iniziativa e porta risultati»;
- feedback continuo CONSTRUCTIVE, 2025-08-20: «La prossima volta valuta di coinvolgere prima il team compliance.»;
- feedback continuo COACHING, 2025-08-13: «La tua collaborazione fra team ha migliorato davvero il risultato.»;
- feedback continuo SUGGESTION, 2025-08-08: «La tua analisi nel rapporto sui rischi è stata molto accurata.»;
- 360 SELF 4,02, 2024-10-31: «Competenza tecnica solida»; 360 MANAGER 4,52, 2024-10-11: «Collaborazione costante».
Le valutazioni comportamentali del 2026-06-03 riportano anche autovalutazione e voto del responsabile: Esecuzione tecnica 98 (3,1 e 4,9), Conoscenza del settore 88 (3,8 e 4,4), Condotta professionale 74 (3,4 e 3,7).

Previsione di prestazione, da `/v1/predictions?subjectUserId=…`: 4,32 (modello heuresys-perf-v1, periodo Q1 2025, intervallo 2,29-4,97, «is_high_potential» false), con suggerimenti di miglioramento «training», «mentorship», «stretch_projects».

Destinazioni possibili:
- `/v1/user-target-positions?userId=…`: due obiettivi sulla posizione bed6bf77 (nome non presente nella vista), MEDIUM_TERM, APPROVED, «Obiettivo condiviso in sede di colloquio di sviluppo.», approvati da a6494c95 (2026-08-07) e da 7469f887 (2026-07-28);
- `/v1/user-career-plans?userId=…`: nessun piano (0);
- `/v1/matching/users/…/positions`: Responsabile Gestione Rischi 0,694 e nove posizioni Gestore Piccole Imprese 0,672;
- `/v1/matching/users/…/job-roles`: Consulente Investimenti 0,699, controllore finanziario 0,695, Responsabile Gestione Rischi 0,694, responsabile dei prodotti bancari 0,693, gestore delle relazioni bancarie 0,689, consulente finanziario corporate 0,686 (due volte), responsabile dell'employer branding 0,680, gestore di conti bancari 0,676, responsabile della direzione crediti 0,675;
- `/v1/matching/users/…/occupations`: le stesse dieci professioni ESCO della vista persona, da gestore dei rischi aziendali 0,631 a direttore aziendale/direttrice aziendale 0,605.

Da `/v1/user-timeline/summary?userId=…`: 13 eventi dal 2017-01-26 al 2026-04-15 (8 corsi, 1 certificazione, 1 assunzione, 1 cambio di livello, 1 valutazione, 1 cambio retributivo).

Quanto vale oggi per la banca e qual è il primo passo: nessuna rotta lo dice.

## C2

*«Rischio di perdere questa persona nei prossimi dodici mesi? Perché, e che cosa faccio?»*

Da `/v1/insights/users/…/flight-risk`: punteggio 31,11, fascia LOW, modello flight-risk-v1, calcolo del 2026-12-08. Fattori (grezzo, normalizzato, peso, contributo): anzianità 9,86, 25,33, 0,2, 5,07; presenze 0,020, 4,7, 0,2667, 1,25; kpi nullo, peso 0, contributo 0; coinvolgimento 2,42, 64,58, 0,3333, 21,53; retribuzione («comp») 0,755, 24,52, 0,1333, 3,27; promozione 126, 0, 0,0667, 0.

Da `/v1/predictions?subjectUserId=…`:
- TURNOVER (modello di rischio di uscita): 0,4054, etichetta «medium», fiducia 0,4054; fattori di rischio «tenure», «engagement»; azioni raccomandate «1on1», «compensation»; calcolata il 2025-12-12, valida dal 2025-11-12 al 2026-01-11;
- GENERIC: 0,799, etichetta «low_risk», fiducia 0,7; importanza dei fattori: mesi di anzianità 0,28, percentile retributivo 0,05, valutazione 0,15; fattore principale «tenure», secondari «workload», «manager_relationship»; valida fino al 2026-01-11.

La fascia LOW di `/v1/insights/users/…/flight-risk` e l'etichetta «medium» della previsione TURNOVER: le due rotte non coincidono.

Che cosa fare: le sole indicazioni sono le azioni raccomandate della previsione TURNOVER («1on1», «compensation»).

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 0,928: Noemi Bruno, Sara Gallo, Noemi Marchetti, Zelda Martini, Tommaso De Santis, Antonio Bernardi, Daniele Mariani, Elisa Mariani, Paolo Castaldi, Lorenzo Rinaldi (solo nome e punteggio di somiglianza). Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.
