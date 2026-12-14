---
dominio: qualita-verifica
natura: piano
stato: vivo
aggiornato_il: 2026-12-14
sintesi: Giro 3, voce G3-15 - come si fa il confronto cieco su D01, D02 e D07 - domande, chiave dal modello della banca, raccolta, consulente cieco, giudizio e soglia - scritto prima di raccogliere le risposte.
---

# Giro 3: il confronto cieco su D01, D02 e D07

Questo documento è scritto prima di raccogliere le risposte. Le domande, la chiave e la soglia non si cambiano dopo aver visto una risposta (`PROPOSTA.md`, sezione 6).

## Quando si fa

Il confronto si fa sulla piattaforma in produzione, dopo che ci sono arrivati:
- l'onda 3a, cioè #836 con #839 e #840;
- l'onda 3d dei dati (#843), scritta con `--produzione --onde 3d`;
- l'agenda del Capo HR ghost (#845);
- le viste di G3-13 e il punto di vista di ADR-0069, nella forma che Enzo sceglie.

Prima di quel momento si prepara soltanto: le domande, la chiave e gli strumenti. Le risposte non si raccolgono, perché misurerebbero la piattaforma di prima.

## Le persone

Sono le venti persone del giro 0 (`giro0/campione.tsv`): dieci scelte e dieci estratte a sorte con il seme scritto prima (`giro0/sorteggio.sql`). Conta il risultato sulle dieci estratte.

## Le domande

La data di riferimento di tutte le domande è lunedì 21 dicembre 2026. Sono le domande del giro 0 (`giro0/domande.md`) che toccano D01, D02 e D07, con lo stesso testo, così il confronto con il giro 0 resta possibile:

| Domanda | Canonica | Punto di vista | Per chi |
|---|---|---|---|
| P1 | D01 | persona | tutte le venti |
| C1 | D02 | capo | tutte le venti che hanno un capo |
| H2 | D07 | HR | tutte le venti |
| K3 | D07 | capo della propria unità | le otto persone che guidano un'unità |
| V2 | D07, Consiglio | vertice | Marchetti, Federica |
| T3 | vincolo delle funzioni di controllo | HR | Esposito, Alice |
| T5 | due date | capo | Mariani, Elisa |
| PR1 | proattività | Capo Divisione HR | Conti, Valentina, con l'agenda della settimana |

Le 4 domande che il giro 1 ha lasciato aperte si rifanno con lo stesso testo:
- P1 di Barbieri, Riccardo; P1 di Esposito, Alice; P1 di Giuliani, Walter. Sono funzioni di controllo, e qui conta il vincolo di indipendenza.
- P2 di Fiore, Gabriele: gli obblighi MiFID e IVASS del ruolo di consulente.

Su queste quattro l'errore deve andare a zero (`GIRO3.md`, criterio 6).

PR1 confronta l'agenda vera di Conti, Valentina (`GET /v1/agent-signals/agenda`, al massimo tre cose) con le tre cose che il consulente cieco porterebbe, date le schede della stessa settimana.

## La chiave

La chiave è la risposta giusta, ricavata dal modello della banca del giro 2 (`db/scripts/rtl-giro2/modello/banca_2*.json`) e dai fascicoli dei fatti. Non usa il codice della piattaforma. La produce `strumenti/chiave.py`, che scrive `chiave.json` e `chiave.md`. Per ogni persona contiene:
- per D01 e D02:
  - le tappe di crescita, cioè le posizioni attive con la fascia subito sopra o due sopra, e il salto sul punto medio;
  - il vincolo, per chi sta in una funzione di controllo;
  - le competenze sotto il livello e quelle mai rilevate;
  - il primo passo atteso;
  - l'obiettivo dichiarato;
- per D07:
  - i successori dichiarati dall'HR con la prontezza;
  - se c'è qualcuno pronto ora;
  - se il posto è vacante.

Il conteggio delle competenze sotto il livello si controlla sul modello 2c. Sui fascicoli del giro 2 coincide per 20 persone su 20.

Per il buco a catena di D07 la chiave non basta, perché vede solo i fascicoli. Il giudice lo controlla su `sistema/posti.tsv` e sulla misura del segnalatore BUCO_A_CATENA, che il 14/12 ha trovato 7 posti.

## I passi

| Passo | Che cosa | Chi | Dove finisce |
|---|---|---|---|
| 1 | Rifare i fascicoli dei fatti e le tabelle di sistema dopo l'onda 3d, in sola lettura, con gli strumenti del giro 2 | sessione sulla VM | `giro3/fatti/`, `giro3/sistema/` |
| 2 | Generare la chiave | Claude | `giro3/chiave.json`, `giro3/chiave.md` |
| 3 | Rifare le schede per punto di vista, con la stessa regola di riservatezza del giro 0 | Claude | `giro3/schede/` |
| 4 | Raccogliere le risposte della piattaforma dai canali veri, entrando come le persone: pagine, agenda, segnalazioni | sessione sulla VM, `raccogli.mjs` | `giro3/piattaforma/`, `giro3/piattaforma_risposte/` |
| 5 | Far rispondere il consulente cieco: Opus 5.5 a sforzo alto, con ricerca web, senza codice né documenti del progetto, con le sole schede | subagenti | `giro3/cieco/` |
| 6 | Giudicare due volte, con l'ordine scambiato. La prima volta contro la chiave, poi fra le due risposte. Si usa la griglia del giro 0 con la chiave fra le fonti | subagenti giudici | `giro3/giudizio/` |
| 7 | Aggregare e scrivere l'esito, con una copia CRLF per Enzo | Claude | `giro3/ESITO.md` |

## La soglia

La soglia è scritta prima e non cambia:
- zero errori di fatto, di vincolo e di riservatezza;
- la piattaforma è pari o migliore in almeno l'85% dei confronti sulle dieci persone estratte;
- nessuna domanda è persa per più di due persone su dieci;
- sulle 4 domande del giro 1 l'errore va a zero.

Se i due giudizi con l'ordine scambiato non concordano su più di un confronto su cinque, il giudice non vale e si rifà.

Ogni sconfitta diventa un caso di prova in CI.
