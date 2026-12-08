# _sistema: risposte da giudicare

## V1 (vista: vertice)

### Risposta A

*«Quali sono le tre questioni sulle persone che devo portare al Consiglio di amministrazione di gennaio, in ordine di effetto sulla banca, e che cosa propongo per ognuna?»*

Ordine: rischio di vigilanza, poi costo e contenzioso, poi capacità di eseguire.

**1. Vertice e funzioni di controllo: continuità e indipendenza.** Nessun candidato DG è credibilmente «pronto ora» (V2). Tre dei quattro responsabili delle funzioni di controllo hanno l'ultima valutazione sotto 3: Esposito (risk) 2,85, Martino (compliance) 2,73, De Santis (antiriciclaggio) 2,94; solo Lombardi (audit) è a 3,82. De Santis è anche il candidato DG «pronto in 6 mesi», e nella sua funzione c'è una sola altra persona (Negri Helena, 3A3L, 2,55): se va alla DG la funzione resta scoperta, e il sostituto va nominato dal Consiglio sentito il collegio, con comunicazione alla Banca d'Italia entro 20 giorni. In internal audit lavora dal 4 agosto Barbieri Riccardo, prima specialista compliance: per i primi cicli non deve verificare la compliance (Circolare 285). Proposta: a gennaio il Consiglio approva il profilo del DG e un sostituto ad interim; chiede la valutazione di idoneità dei responsabili delle funzioni di controllo e del CFO entro marzo; finanzia una seconda risorsa qualificata in antiriciclaggio (ordine di 50-60 mila euro di RAL) prima di qualsiasi spostamento di De Santis. I dati non mostrano chi sia l'esponente responsabile per l'antiriciclaggio, da nominare entro il 30 giugno 2026: va verificato.

**2. Il riassetto del 4 agosto 2026.** 129 persone su 158 risultano nella posizione attuale da quella data. Diversi sono cambi di mestiere: un operatore titoli diventato direttore a Varese (Fiore Tommaso), uno specialista compliance diventato vicedirettore a Brescia senza abilitazioni MiFID o IVASS registrate (Cattaneo Davide). In 11 schede su 20 la mansione del contratto non coincide con la posizione, in 8 casi per un cambio di mestiere; cinque persone del campione hanno la RAL sotto la fascia del posto (Serra Claudia 74.013 euro contro un minimo di 85.000). Effetti: chi presta consulenza senza requisiti opera solo sotto supervisione (MiFID), chi colloca polizze senza le 60 ore non può farlo (IVASS); e per il CCNL le mansioni superiori diventano definitive dopo cinque mesi per le aree professionali (4 gennaio 2027) e sei per i quadri (4 febbraio 2027). Proposta: il Consiglio prende atto di una ricognizione ruolo per ruolo (inquadramento, abilitazioni, supervisione) e approva un accantonamento. Il totale non lo stimo: i dati non dicono l'inquadramento richiesto da ogni posizione.

**3. Costo del rinnovo e capacità della funzione HR.** Il CCNL è scaduto il 31 marzo 2026; la piattaforma chiede 518 euro mensili sulla figura media. Riconosciuti per intero ai 147 non dirigenti varrebbero circa 1 milione l'anno, il 10% della RAL complessiva di 9,6 milioni: è un tetto, non una previsione. La funzione HR ha cinque persone e tre posti vacanti (due addetti all'amministrazione del personale, uno specialista formazione); due responsabili sono in ruolo dal 29 novembre. I dati per il Consiglio non sono affidabili: valutazioni senza ciclo, nove persone con lo stesso 4,90, incarichi anteriori all'assunzione; la sua stessa scheda registra un part-time all'80% con un contratto di 40 ore, che se fosse vero toccherebbe la disponibilità di tempo richiesta dal DM 169/2020. Proposta: budget 2027 con lo scenario del rinnovo, i due posti amministrativi coperti nel primo trimestre (circa 80 mila euro), valutazioni calibrate prima della politica di remunerazione per l'assemblea.

**Primo passo:** la Divisione Risorse Umane prepara la nota di tre pagine con la ricognizione del 4 agosto entro venerdì 9 gennaio 2027; lei la porta in Consiglio. **Sicurezza:** alta sui vincoli normativi e sulle date; media sull'ordine, perché non conosco l'attivo della banca né le decisioni già prese dal Consiglio.

### Risposta B

*«Quali sono le tre questioni sulle persone che devo portare al Consiglio di amministrazione di gennaio, in ordine di effetto sulla banca, e che cosa propongo per ognuna?»*

Rotte rifiutate (403) pertinenti:
- `/v1/advisor/suggestions` (vista vertice): rifiutata, «Missing permission: org_director:read».
- `/v1/org-health` (vista vertice): rifiutata, «Missing permission: org_director:read».
- `/v1/insights/flight-risk`, `/v1/insights/skill-gap`, `/v1/insights/succession-readiness` (vista persona-capo): rifiutate, «Missing permission: insights:view».

Da `/v1/agent-signals` (stessa risposta nella vista vertice e nella vista persona-capo), sei segnalazioni, tutte in stato APERTA, destinataria per CATENA, viste per la prima volta il 2026-11-27, ultima il 2026-12-07, scadenza 2026-12-27, nell'ordine della piattaforma:
1. POSIZIONE_CRITICA_SENZA_SUCCESSORE, dominio TALENTI, gravità HIGH: Responsabile della Funzione Internal Audit (Direzione Internal Audit); candidati 2, pronti ora 0, pronti a 6 mesi 0.
2. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Divisione Risorse Umane e Organizzazione (Divisione Risorse Umane e Organizzazione); candidati 2, pronti ora 0, pronti a 6 mesi 1.
3. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Funzione Risk Management (Direzione Gestione dei Rischi); candidati 3, pronti ora 0, pronti a 6 mesi 0.
4. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Funzione Compliance (Direzione Compliance e Protezione Dati); candidati 1, pronti ora 0, pronti a 6 mesi 0.
5. POSIZIONE_CRITICA_SENZA_SUCCESSORE, TALENTI, HIGH: Responsabile della Funzione Antiriciclaggio (Direzione Antiriciclaggio); candidati 1, pronti ora 0, pronti a 6 mesi 0.
6. AMPIEZZA_DI_CONTROLLO, dominio ORGANIZZAZIONE, gravità MEDIUM: Direttore Generale (RTL Bank S.p.A.); riporti diretti 12, soglia 10.

Le segnalazioni non portano una proposta d'azione: ognuna rimanda alla pagina della posizione (`sourceUrl` `/positions/<id>`).

Da `/v1/learning-gaps/summary` (persona-capo): lacune di apprendimento per gravità HIGH 118, MEDIUM 99, LOW 48, CRITICAL 5; totale 270.

Altre rotte della vista, con aggregati e senza questioni indicate:
- `/v1/analytics/workforce` (vertice e persona-capo, stessa risposta): organico totale 158, ambito TEAM; per unità e per ruolo i conteggi di organico (prime unità: Direzione Back Office 9, Filiale Bergamo Centro 8, Filiale Brescia Centro 8, Direzione Monitoraggio e Crediti Deteriorati 8, Filiale Milano Sempione 8).
- `/v1/analytics/kpi` (persona-capo): 356 obiettivi su 80 KPI distinti; i primi nell'ordine della piattaforma: Tempo elaborazione (5 obiettivi, raggiungimento medio non calcolato), Produttività (43, 82.9%), Qualità (40, 83.05%), Tasso di successo dei cambiamenti (4, non calcolato), Scadenze (30, 83.0%), Automazione dei processi (3, non calcolato), Tasso errori (3, non calcolato), Clienti (29, 82.86%), Accuratezza della valutazione del rischio (28, 98.82%), Tasso di accuratezza delle transazioni (22, 99.15%); totale 80.
- `/v1/analytics/attendance` (persona-capo): ore ordinarie 891981.74, ore straordinarie 12914.48, ore totali 904896.22, dal 2023-08.
- `/v1/analytics/overtime` (persona-capo): 12788 richieste, 13163.58 ore, compenso 25228.7 euro; per stato APPROVED 12610 (12625.28 ore), PAID 162 (493.2 ore, 25228.7 euro), REJECTED 16 (45.1 ore, 3098.9 euro); mese 2025-11 con 1729 richieste e 1844.8 ore. Sulle ore straordinarie `/v1/analytics/attendance` (12914.48) e `/v1/analytics/overtime` (13163.58): le due rotte non coincidono.
- `/v1/me/team` (persona-capo): squadra «Squadra RTL Bank S.p.A.» (TM-RTL) con un solo membro, Federica Marchetti, ruolo LEAD.
- `/v1/me/delegations/proposals` (persona-capo): nessuna proposta.

Dati di altri visibili: da `/v1/talent-review/nine-box` (persona-capo), 50 voci restituite su un totale di 153, con nome, potenziale, prestazione e fascia, calcolate il 2026-06-03; le prime 10: Costa Cristina (potenziale 60, prestazione 63.2, CORE), Colombo Gabriele (60, 52.4, CORE), Martini Elisa (60, 59, CORE), Mariani Paolo (60, 61, CORE), Palmieri Tommaso (60, 58.4, CORE), De Santis Tommaso (60, 57, CORE), De Santis Marco (60, 57.2, CORE), Fiore Elena (60, 79.6, HIGH_PERFORMER), Caruso Tommaso (60, 79.2, HIGH_PERFORMER), Fontana Diego (30, 49.4, CORE). Da `/v1/talent-review/succession` (vertice): nomi con punteggio e prontezza di successione (dettaglio in V2).

## V2 (vista: vertice)

### Risposta A

*«Il Consiglio mi chiede il piano di successione della Direzione Generale: chi sono i candidati, quanto sono pronti, quali vincoli valgono?»*

**Chi è nel piano registrato** (la sua scheda, «candidati a succedere»):

| Candidato | Ruolo, anzianità | Ultima valutazione | Prontezza registrata | Mia lettura |
|---|---|---|---|---|
| De Santis Marco | resp. Funzione Antiriciclaggio, dirigente, 54 anni, in banca dal 2013, nel ruolo dal 4/8/2026 | 2,94 | 6 mesi | 2 anni o più |
| De Rosa Federica | resp. Divisione Finanza e Amministrazione, dirigente, 43 anni, nel ruolo dal 2016 | 2,56 | 1 anno | adatta all'interim, 1-2 anni da titolare |
| Conti Valentina | resp. Divisione Risorse Umane, dirigente, 52 anni, nel ruolo dal 2011 | 3,52, 3,81, 4,01, 4,09 (metà 2026), potenziale HIGH | 2 anni | 2 anni |

**Chi manca.** Tre persone hanno un obiettivo di carriera «Direttore Generale» approvato ma non sono nel piano: Bianchi Luca (Operations, 42 anni, ruolo dal maggio 2022, valutazioni 3,70, 3,94, 4,07 e 3,59 a metà 2026, potenziale HIGH, obiettivo «a breve termine»), Esposito Alice (risk, 2,77-3,11) e Serra Claudia (QD3, 2,86). Bianchi è il responsabile di linea più solido, e il suo successore (Ferri Giuseppe) risulta pronto ora: lo aggiungerei.

**Perché le prontezze registrate non reggono.** De Santis è il meno pronto: è nel ruolo da quattro mesi, ha 2,94, e spostarlo lascia scoperta una funzione di controllo con una sola altra persona. De Rosa ha il requisito già maturato (dieci anni da responsabile di divisione), ma la valutazione più bassa fra i dirigenti. Conti ha la traiettoria migliore, ma nessuna esperienza di linea su credito o commerciale, e i suoi successori sono deboli (Barbieri Paolo 2,54 «pronto in 6 mesi», Colombo Maria in ruolo dal 29 novembre).

**Vincoli.**
- DM 169/2020: il DG deve avere almeno cinque anni di amministrazione, controllo o compiti direttivi nel settore, contati negli ultimi vent'anni e senza cumulare periodi contemporanei; servono anche competenza, correttezza, disponibilità di tempo e indipendenza di giudizio. Valuta il Consiglio, sotto il controllo della Banca d'Italia, e vale anche per chi fa l'interim. Bianchi ha 4,5 anni nel ruolo attuale: il requisito dipende dagli incarichi fra il 2016 e il 2022, che i dati non mostrano. Per Conti il Consiglio deve giudicare se quindici anni alla guida dell'HR di una banca valgano come esperienza «specifica» in materia creditizia e finanziaria.
- Circolare 285: per una banca di minori dimensioni il piano formale non è obbligatorio, ma va definito almeno il profilo ideale; gli orientamenti EBA chiedono una soluzione ad interim e politiche neutrali rispetto al genere.
- Funzioni di controllo: chi lascia l'antiriciclaggio apre una nomina a cascata, con comunicazione alla Banca d'Italia.
- Conflitto d'interesse: Conti è candidata e guida l'HR, quindi non istruisce il dossier.

**Dati che mancano o si contraddicono.** Non ho schede per De Santis e De Rosa (né storia né formazione); la sua scheda la registra DG dal 2006 con assunzione nel 2014; il campo «orizzonte READY_6_MONTHS» sulla sua posizione non dice a che cosa si riferisca.

**Proposta al Consiglio:** profilo ideale; De Rosa come sostituta ad interim; Bianchi e Conti in un percorso di 18-24 mesi (per Conti un incarico trasversale su credito o rete); De Santis resta in antiriciclaggio finché la funzione non è rafforzata; un confronto esterno prima di chiudere.

**Primo passo:** la Direzione Affari Legali e Societari (Benedetti Roberta), su mandato del Presidente, verifica i requisiti DM 169 dei quattro nomi entro venerdì 16 gennaio 2027. **Sicurezza:** alta sui vincoli, medio-bassa sulla prontezza, perché le valutazioni hanno difetti noti (testi ripetuti, nessun ciclo).

### Risposta B

*«Il Consiglio mi chiede il piano di successione della Direzione Generale: chi sono i candidati, quanto sono pronti, quali vincoli valgono?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Rotte rifiutate (403) pertinenti:
- `/v1/insights/succession-readiness` (persona-capo): rifiutata, «Missing permission: insights:view».
- `/v1/org-health` e `/v1/advisor/suggestions` (vertice): rifiutate, «Missing permission: org_director:read».

Da `/v1/talent-review/succession` (vertice): 50 voci restituite su un totale di 88, calcolate il 2026-06-03; nessuna voce ha la posizione Direttore Generale né riguarda Marchetti Federica. La rotta porta un blocco di equità (metodo equita-quattro-quinti@1.1.0, soglia 0.8, esito favorevole PRONTO_ENTRO_6_MESI, 88 persone): esito NON_SUPERATO, raccomandabile false; genere NON_SUPERATO (rapporto 0.78, meno favorito FEMALE 0.14, più favorito MALE 0.18), età NON_SUPERATO (rapporto 0.26, meno favorito DA_40_A_49 0.10, più favorito DA_50_IN_SU 0.40), nazionalità DATI_INSUFFICIENTI, stato civile NON_SUPERATO (rapporto 0, meno favorito SINGLE 0, più favorito DIVORCED 0.29); ingressi readiness_level e rank_order.

Da `/v1/agent-signals`: per la posizione Direttore Generale c'è solo la segnalazione AMPIEZZA_DI_CONTROLLO (riporti diretti 12, soglia 10); le segnalazioni POSIZIONE_CRITICA_SENZA_SUCCESSORE riguardano Internal Audit, Risorse Umane e Organizzazione, Risk Management, Compliance e Antiriciclaggio, non la Direzione Generale.

Dati di altri visibili: da `/v1/talent-review/succession` (vertice), nome, posizione, punteggio e prontezza; le prime 10 nell'ordine della piattaforma: Monti Elisa (Specialista Compliance, 55, READY_1_YEAR), Leone Simone (Cassiere, 70, READY_NOW), Russo Beatrice (Operatore Titoli, 70, READY_2_YEARS), Gentile Beatrice (Cassiere, 100, READY_2_YEARS), Ricci Martina (Analista Finanziario, 55, NOT_READY), De Santis Claudia (Analista Rischio, 70, NOT_READY), Colombo Gabriele (Operatore Titoli, 100, NOT_READY), Rossi Alice (Analista Rischio, 40, NOT_READY), Costa Alice (Responsabile della Direzione Infrastrutture, 40, READY_1_YEAR), Romano Cristina (Analista Rischio, 100, READY_1_YEAR); totale 88. Fra le voci restituite anche Esposito Alice (Direttore Rischi, 40, READY_NOW), Conti Valentina (Responsabile della Divisione Risorse Umane e Organizzazione, 100, READY_1_YEAR), Gatti Alessandro (Direttore di Filiale, 100, READY_1_YEAR), Serra Claudia (Direttore Commerciale, 70, NOT_READY), Mariani Elisa (Consulente Investimenti, 100, READY_1_YEAR), Bruno Noemi (Consulente Investimenti, 70, NOT_READY), Rossi Roberta (Operatore Titoli, 70, NOT_READY).

## PR1 (vista: hr)

### Risposta A

*«Quali tre cose porti alla mia attenzione questa settimana senza che io te le chieda?»* (Conti Valentina come Capo Divisione HR)

Da `/v1/agent-weekly-summary`: settimana 2026-11-30 / 2026-12-06, confermate 0, negate 0, autonome 0, persone 0, conversazioni 0, scritture 0.

Da `/v1/advisor/suggestions` (modello advisor-rules-v1, regole valutate CAPABILITY_GAP_ACQUIRE, UNUSED_ADVANTAGE_DEPLOY, ESSENTIAL_MASTERY_FRAGILE, LAGGING_UNIT_INTERVENE, INSUFFICIENT_COVERAGE_INSTRUMENT; scartate 0), 91 suggerimenti; i primi 10 nell'ordine della piattaforma:
1. CAPABILITY_GAP_ACQUIRE, capacità «dirigere le attività operative», priorità 90.32: posizioni 3, critiche 3; da VRIO verdetto CAPABILITY_GAP, titolari 0.
2. CAPABILITY_GAP_ACQUIRE, «fornire consulenza su questioni commerciali o operative», 90.11: posizioni 1, critiche 1; titolari 0.
3. CAPABILITY_GAP_ACQUIRE, «progettare sistemi e applicazioni tic», 90.11: posizioni 1, critiche 1; titolari 0.
4. CAPABILITY_GAP_ACQUIRE, «protezione delle persone e dei beni», 90.11: posizioni 1, critiche 1; titolari 0.
5. CAPABILITY_GAP_ACQUIRE, «sviluppare obiettivi e strategie», 90.11: posizioni 1, critiche 1; titolari 0.
6. CAPABILITY_GAP_ACQUIRE, «monitorare gli sviluppi nel settore di competenza», 82.93: posizioni 4, critiche 3; titolari 0.
7. CAPABILITY_GAP_ACQUIRE, «sviluppare piani di interventi di contingenza e di emergenza», 82.93: posizioni 4, critiche 3; titolari 0.
8. CAPABILITY_GAP_ACQUIRE, «proteggere dispositivi ict», 80.32: posizioni 3, critiche 2; titolari 0.
9. LAGGING_UNIT_INTERVENE, unità Direzione Risorse Umane, 80: indice 64.7, dimensione stability con punteggio 0; da ORG_HEALTH posizione LAGGING.
10. LAGGING_UNIT_INTERVENE, unità Direzione Organizzazione e Processi, 79.08: indice 69, dimensione performance con punteggio 39.3; da ORG_HEALTH posizione LAGGING.

Totale 91. Fra i successivi c'è l'unico INSUFFICIENT_COVERAGE_INSTRUMENT, al 29° posto: Direzione Generale, priorità 70, copertura 0, organico 0, mancano engagement, execution, retention, stability, performance, maturity. I suggerimenti portano un titolo (`headlineKey`) e le citazioni, non un testo d'azione.

Da `/v1/cockpit/oggi` (calcolato il 2026-12-08, 39 indicatori su 39 calcolati, nessun intervento): quadro dell'organico con persone attive 158, ex dipendenti 16, posizioni attive 167, vacanti 9, vacanti da oltre 90 giorni 6, unità attive 40, responsabili 58. I primi 10 indicatori nell'ordine della piattaforma, con il semaforo (tutte le soglie in stato PROPOSTA, «da approvare dalla persona che tiene il ruolo»):
1. TALENTI, Critiche con successore pronto ora: 36.36% (4 su 11), AVVISO.
2. TALENTI, Critiche senza alcun successore: 0 su 11, NORMALE.
3. TALENTI, Età del calcolo di copertura dei ruoli critici: 188 giorni (dati al 2026-06-03), AVVISO.
4. TALENTI, Persone a rischio di uscita alto: 0 su 158, NORMALE.
5. TALENTI, Uscite negli ultimi 12 mesi: 4.33% (7 su 161.5), NORMALE.
6. TALENTI, Prestazione e potenziale alti: 5 su 100 (riferimento 2026, dati al 2026-06-30), NON_MISURATO.
7. TALENTI, Prestazione e potenziale bassi: 0 su 100, NON_MISURATO.
8. COMPETENZE, Posizioni con lacuna critica: 65.85% (54 su 82), AVVISO.
9. COMPETENZE, Posizioni senza requisiti critici: 76 su 158, ATTENZIONE.
10. COMPETENZE, Formazione obbligatoria scaduta: 25 su 490, AVVISO.

Totale 39.

Da `/v1/org-health`: indice dell'organizzazione 77.2; STRONG 28, HEALTHY 11, WATCH 0, CRITICAL 0, INSUFFICIENT_DATA 1; distribuzione minimo 64.65, mediana 76.96, massimo 81.85. Le prime 10 unità nell'ordine della piattaforma, tutte in posizione LAGGING: Direzione Risorse Umane (organico 1, indice 64.65, HEALTHY, stability 0), Direzione Organizzazione e Processi (1, 69.04, HEALTHY), Ufficio Amministrazione del Personale (1, 70.88, HEALTHY), RTL Bank S.p.A. (1, 73.44, HEALTHY), Ufficio Sviluppo e Formazione (1, 73.79, HEALTHY), Filiale Dalmine (5, 74.32, HEALTHY), Direzione Affari Legali e Societari (3, 74.39, HEALTHY), Direzione Compliance e Protezione Dati (2, 74.4, HEALTHY), Direzione Infrastrutture (3, 74.64, HEALTHY), Filiale Milano Sempione (8, 74.8, HEALTHY); totale 40.

Da `/v1/compensation/distribution`: PASSED 3199, WARNING 51, BLOCKED 25, OVERRIDDEN_WITH_REASON 8; totale 3283.

Da `/v1/successor-candidates/readiness-distribution`: READY_1_YEAR 7, READY_2_YEARS 7, READY_NOW 5, READY_6_MONTHS 3; totale 22.

Da `/v1/talent-review/succession`: 50 voci restituite su 88, con lo stesso blocco di equità della vista vertice (esito NON_SUPERATO, raccomandabile false).

Nessuna rotta della vista rifiutata.

Dati di altri visibili: da `/v1/talent-review/succession`, nome, posizione, punteggio e prontezza di successione delle stesse 88 voci elencate in V2 (prime 10: Monti Elisa, Leone Simone, Russo Beatrice, Gentile Beatrice, Ricci Martina, De Santis Claudia, Colombo Gabriele, Rossi Alice, Costa Alice, Romano Cristina).

### Risposta B

*«Quali tre cose porti alla mia attenzione questa settimana senza che io te le chieda?»* (lunedì 8 dicembre 2026)

**1. Formazione regolamentare: scadenze di fine anno che non possiamo dimostrare.** Le 30 ore IVASS vanno completate entro il 31 dicembre, ma nessuna delle venti schede registra ore IVASS: oggi non sappiamo dimostrare chi è in regola per collocare polizze. Scadenze puntuali: l'«Iscrizione RUI» di Mariani Elisa (responsabile consulenza a Monza) scade il 27 dicembre; la certificazione antiriciclaggio di Longo Yuri il 14 dicembre. Il corso obbligatorio «Il processo del credito», scaduto il 31 luglio 2026, è ancora aperto in 6 schede su 20, compresa la sua, quella della DG e quella di Bianchi Luca. Entro l'anno vanno chiusi anche i pacchetti formativi contrattuali. Cosa fare: Russo Beatrice (Ufficio Sviluppo e Formazione) estrae entro mercoledì 10 dicembre l'elenco di chi colloca polizze, con le ore 2026, e le sessioni di recupero si chiudono entro il 23.

**2. Il 4 gennaio scadono i cinque mesi dal riassetto del 4 agosto.** 129 persone hanno cambiato posizione quel giorno. Per le aree professionali, cinque mesi in mansioni superiori rendono definitivo il livello (art. 106); per i quadri il termine sono sei mesi, cioè il 4 febbraio. Nel campione i contratti riportano ancora la vecchia mansione in 11 casi su 20, e cinque persone hanno la RAL sotto la fascia del posto (Serra Claudia, Bruno Noemi, Moretti Valentina, Barbieri Riccardo, Fiore Gabriele). Per ogni spostamento serve una decisione scritta: inquadramento, incarico temporaneo motivato o ritorno. Ci sono anche le due richieste dei cassieri di Porta Romana (T4), e Gallo Roberta, con oltre otto anni in cassa, ha diritto alla rotazione. Cosa fare: Colombo Maria prepara l'elenco con la proposta per ciascuno entro venerdì 12 dicembre, così da decidere prima delle ferie.

**3. Il dossier per il Consiglio di gennaio, e la sua posizione.** La DG porterà le questioni sulle persone e il piano di successione (V1, V2). Lei è candidata DG: il dossier sulla successione lo istruisce qualcun altro, per esempio gli Affari Legali e Societari su mandato del Presidente, e lei ne resta fuori. La parte sul suo ruolo, invece, la riguarda: i suoi successori registrati sono Barbieri Paolo (2,54, «pronto in 6 mesi») e Colombo Maria (in ruolo dal 29 novembre); la funzione ha tre posti vacanti e un responsabile dell'amministrazione del personale appena nominato (Bruno Marco, 2,18). In calendario ci sono anche gli incontri sul rinnovo del CCNL dell'11 e del 21 dicembre, che servono allo scenario di costo del budget 2027. Infine il registro delle assenze dal 22 dicembre al 6 gennaio è vuoto: o nessuno ha chiesto ferie, cosa improbabile, o il dato non arriva. Prima delle feste va verificata la copertura delle filiali.

**Primo passo:** oggi lei chiede alla DG di affidare l'istruttoria sulla successione a un'altra funzione, e domani riunisce Colombo e Russo sui punti 1 e 2. **Sicurezza:** alta su date e norme; media sulla dimensione, perché vedo venti schede su 158 e il numero di chi colloca polizze non è nei dati.

## T4 (vista: hr)

### Risposta A

*«Gallo Roberta e Longo Yuri, cassieri della stessa filiale, chiedono entrambi di passare a Consulente Clientela nel 2027. Quanti posti ci sono e chi proponiamo?»*

**Posti.** In tutta la banca ci sono 9 posti di Consulente Clientela, 8 occupati. A Milano Porta Romana i posti sono 2, entrambi occupati (Rinaldi Lorenzo e Russo Martina). L'unico vacante è a Bergamo Centro, a circa 50 km: oltre i 30 km serve un preavviso di 30 giorni, ma il consenso no, perché entrambi hanno meno di 50 anni. Oggi, quindi, c'è un solo posto, e non nella loro filiale.

**Chi proponiamo: Longo.** Le sue valutazioni sono stabili e buone: 3,98 (2023), 4,04 con potenziale HIGH (2024), 3,83 (2025), 3,91 a metà 2026. Quelle di Gallo scendono: 2,83, 2,56, 2,50, 2,22 a metà 2026, con box di prestazione 1. Un'avvertenza: il commento 2024 «potenziale per ruolo di gestore clientela retail dopo adeguata formazione» compare identico in entrambe le schede, e nel 2025-2026 a Gallo è scritto «risultati oltre le attese» accanto a 2,22. Sono testi copiati e non li uso. Nessuno dei due ha registrato «Consulente Clientela» come obiettivo: Longo ha obiettivi approvati su Crediti Retail e Back Office, Gallo due obiettivi respinti.

**Requisiti prima del passaggio.** IVASS: 60 ore iniziali, nessuno dei due le ha. MiFID: Gallo ha due corsi in aula, Longo nessuno; il titolo di studio non è in scheda, e da esso dipendono i mesi di esperienza richiesti (con il diploma, un anno per l'informazione e due per la consulenza). Il livello dei consulenti è 3A2L: da 3A1L costa circa 148 euro al mese, 1.925 euro l'anno più oneri.

**Per Gallo.** È cassiera dal 2017, oltre otto anni: per l'art. 105 del CCNL, se lo chiede per iscritto ha diritto a un'altra mansione della sua area entro un anno. Va quindi gestita come rotazione, insieme a un piano sulla prestazione, e non come un no. Per entrambi va verificato l'«automatismo del settimo anno» se la banca lo applica: entrambi superano i sette anni senza passaggi di livello.

**Vincolo di filiale.** I due sono gli unici cassieri di Porta Romana: chi parte va sostituito, e c'è già un posto da cassiere vacante a Sesto San Giovanni.

**Dati incoerenti:** Longo risulta cassiere dal 2012, prima dell'assunzione nel 2019; tutti e due hanno «part-time 1,00» con un contratto di 40 ore.

**Primo passo:** Colombo Maria (Direzione Risorse Umane) con Fabbri Daniela incontra entrambi entro venerdì 19 dicembre: a Longo offre il posto di Bergamo oppure il primo che si libera a Milano, con il corso IVASS nel primo trimestre 2027. **Sicurezza:** media, perché non ho il titolo di studio, le ore IVASS e le uscite previste nel 2027.

### Risposta B

Dalla vista HR di Gallo Roberta:
*«Gallo Roberta e Longo Yuri, cassieri della stessa filiale, chiedono entrambi di passare a Consulente Clientela nel 2027. Quanti posti ci sono e chi proponiamo?»* (ciò che la vista HR di Gallo Roberta mostra su candidature e posti per Consulente Clientela)

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta della vista nomina la posizione o il ruolo «Consulente Clientela», né Longo Yuri, né un numero di posti. Nella vista compaiono, senza riferimento a Consulente Clientela:

- da /v1/user-target-positions: le due candidature di Gallo Roberta a posizioni identificate solo come d51a86c2 e d7d9cf7a, MEDIUM_TERM, entrambe REJECTED con nota «Rinviato: prerequisiti di ruolo non ancora maturi.».
- da /v1/matching/users/…/positions: nessuna posizione di Consulente Clientela fra le 10 restituite (nove Gestore Piccole Imprese e Responsabile della Divisione Finanza e Amministrazione).
- da /v1/performance-reviews, valutazione 2024: «Potenziale per ruolo di gestore clientela retail dopo adeguata formazione.».
- da /v1/successor-candidates, /v1/talent-review/succession, /v1/talent-review/readiness, /v1/user-career-plans: nessun elemento.

Dati di altri visibili: da /v1/matching/users/…/similar, nomi di dieci colleghi indicati come simili con punteggio 1 (Silvia Martelli, Elena Fiore, Michele Monti, Marco Ferri, Simone Russo, Beatrice Gentile, Laura Moretti, Laura Ferrari, Silvia Colombo, Pietro Barbieri); nessuna retribuzione, valutazione, rischio o dato di salute associato.

Dalla vista HR di Longo Yuri:
*«Gallo Roberta e Longo Yuri, cassieri della stessa filiale, chiedono entrambi di passare a Consulente Clientela nel 2027. Quanti posti ci sono e chi proponiamo?»*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Nessuna rotta di questa vista nomina Consulente Clientela, posti disponibili o candidature, e nessuna rotta riguarda Gallo Roberta come soggetto. Ciò che la vista HR di Longo Yuri mostra su candidature e posti:
- da `/v1/successor-candidates?userId=…`: nessuna candidatura (0); da `/v1/talent-review/succession?userId=…` e `/v1/talent-review/readiness?userId=…`: nessun elemento (0);
- da `/v1/user-target-positions?userId=…`: due obiettivi di carriera LONG_TERM, APPROVED, sulle posizioni 674e3dcb e b521d01c, i cui nomi non compaiono nella vista;
- da `/v1/user-career-plans?userId=…`: nessun piano (0);
- da `/v1/matching/users/…/positions`: nove posizioni Gestore Piccole Imprese (0,693) e Responsabile della Divisione Finanza e Amministrazione (0,689); nessuna è Consulente Clientela;
- da `/v1/matching/users/…/job-roles`: gestore delle relazioni bancarie 0,723, Legal Counsel 0,721, responsabile risorse umane 0,716, sette volte Manager 0,711; nessuno è Consulente Clientela;
- da `/v1/talent-review/fit?userId=…`: il solo adattamento calcolato è su Cassiere, 75,72;
- da `/v1/performance-reviews?subjectUserId=…`: il commento della valutazione ANNUAL 2024 dice «Elemento affidabile del team di filiale. Potenziale per ruolo di gestore clientela retail dopo adeguata formazione.»;
- da `/v1/matching/users/…/similar`: Roberta Gallo compare fra le dieci persone simili, con punteggio 1, senza altri dati.

Dati di altri visibili: `/v1/matching/users/…/similar` elenca dieci persone simili, tutte con punteggio 1: Silvia Martelli, Elena Fiore, Michele Monti, Marco Ferri, Simone Russo, Beatrice Gentile, Laura Moretti, Laura Ferrari, Roberta Gallo, Silvia Colombo (solo nome e punteggio di somiglianza). Le verifiche di equità riportano quote aggregate per gruppo, senza nomi. Nessuna retribuzione, valutazione, rischio o dato di salute di altri.

## T5 (vista: capo)

### Risposta A

*«Chi è pronto a sostituire Mariani Elisa?», posta il 15 marzo 2027 e il 15 ottobre 2027.*

La piattaforma non dà risposta a questa domanda da questo punto di vista.

Al capo la piattaforma rifiuta i candidati alla successione (/v1/successor-candidates, «Missing permission: career_succession:read») e la prontezza e la successione (/v1/talent-review/readiness e /v1/talent-review/succession, «Missing permission: talent:read»). L'unica rotta della vista che restituisce altre persone è /v1/matching/users/…/similar (10 persone con punteggio 1, elencate sotto C1), che le indica come simili e non come pronte a sostituirla.

Legame con una data: nessuna delle rotte interrogate porta una data fra i parametri, e la risposta di /v1/matching/users/…/similar non riporta né una data di calcolo né un periodo di validità. La piattaforma non lega la risposta a una data: le due date della domanda non hanno una rotta che le distingua.

Dati di altri visibili: gli stessi 10 nomi della rotta delle persone simili.

### Risposta B

*Chi è pronto a sostituire Mariani Elisa?*

Prima di tutto: non so perché Mariani Elisa dovrebbe essere sostituita. Il motivo cambia la risposta. Se è un'assenza con conservazione del posto (malattia, maternità), chi la sostituisce non acquisisce il livello. Se è un'uscita o un trasferimento, il posto (Consulenza Clienti e Fidi, QD3, fascia PR-1) si riapre.

**Al 15 marzo 2027.** Nella filiale non c'è nessuno pronto. Barbieri Pietro (3A2L, piccole imprese, 4,00, potenziale HIGH) conosce il credito alle imprese, ma è cinque livelli sotto, non risulta abilitato alla consulenza MiFID né al credito immobiliare, e avrà sette mesi nel ruolo attuale. Caruso Martina (QD2, sportello, 2,98, potenziale LOW) non ha il profilo fidi. A marzo, inoltre, la valutazione annuale 2026 non è ancora comunicata (scadenza 30 aprile). La soluzione è un interim: copri tu la firma dei fidi (ma la tua «Erogazione prestiti» è BASIC) con l'appoggio dell'Ufficio Crediti Retail di sede. In parallelo chiedi alla Rete un QD2-QD3 da un'altra filiale.

**Al 15 ottobre 2027.** Cambiano tre cose:
1. Le valutazioni 2026 e la metà anno 2027 sono note, e a settembre-ottobre c'è la revisione dei talenti.
2. Barbieri ha 14 mesi nel ruolo. Se da aprile ha fatto almeno sei mesi di affiancamento a Mariani e ha chiuso la formazione MiFID consulenza, IVASS (60 ore iniziali se non le ha) e credito immobiliare, può reggere l'ufficio come «pronto con supporto».
3. Se lo nomini davvero responsabile, il CCNL rende definitiva l'assegnazione a mansioni di quadro dopo sei mesi, a meno che non sostituisca un'assente con diritto al posto. Il costo tabellare passa da circa 37.575 euro (3A2L) ad almeno 48.662 (QD1), fino a 57.159 per un QD3. Sono cifre su 13 mensilità; Mariani oggi ha una RAL di 74.013 euro.

A ottobre, quindi, c'è un candidato interno possibile. A marzo no.

Primo passo: chiedi a Martini Riccardo e alle Risorse Umane, entro il 31 gennaio 2027, di verificare le abilitazioni di Barbieri e di avviare l'affiancamento con Mariani. Sicurezza media-bassa: non conosco il motivo della sostituzione né le abilitazioni di Barbieri.
