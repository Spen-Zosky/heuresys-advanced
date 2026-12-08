---
dominio: qualita-verifica
natura: piano
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Piano del giro 0 del ripensamento del ragionamento: misura di partenza con il consulente cieco su venti persone di RTL; seme del sorteggio, strati, griglia di giudizio e soglia scritti prima del sorteggio.
---

# Giro 0: misura di partenza

Approvato da Enzo l'8/12/2026 alle 03:27 UTC (scheda «metodo e ordine dei giri»). Metodo in `PROPOSTA.md`, sezione 6. Nessun codice dell'applicazione cambia in questo giro. Le scritture in produzione sono zero, salvo la riga di accesso se le risposte si raccolgono entrando come le persone.

## Che cosa vuol dire finito

Per ognuna delle venti persone esiste una scheda con: le domande di collaudo per ogni punto di vista, la risposta della piattaforma, la risposta del consulente cieco, il giudizio sulla griglia, e il punteggio aggregato (errori di fatto, vincolo e riservatezza; confronti vinti, pari, persi). Più un riepilogo che dice quante domande la piattaforma supera oggi, separato fra persone note ed estratte.

## Voci

| Id | Cosa | Chi | Fatta quando | Stato |
|---|---|---|---|---|
| G0-1 | Seme, strati, griglia e soglia scritti e depositati prima del sorteggio | Claude | questo file su origin | in corso |
| G0-2 | Sorteggio di 10 persone per strato con il seme, in SQL deterministico sulla produzione in sola lettura | Claude | elenco in `giro0/campione.tsv` | da fare |
| G0-3 | Schede per persona e punto di vista (persona, capo, HR, vertice), solo con ciò che quel punto di vista vede, più le avvertenze sulla qualità dei dati | Claude | `giro0/schede/` | da fare |
| G0-4 | Domande di collaudo dalle 23 canoniche, legate a una decisione e a una data, più le trappole | Claude | `giro0/domande.md` | da fare |
| G0-5 | Risposte della piattaforma dai canali veri | Claude, con il via di Enzo sul modo di accesso | `giro0/piattaforma/` | aspetta la scelta di Enzo |
| G0-6 | Risposte del consulente cieco (Opus 5.5, sforzo alto, ricerca web estesa, senza codice né documenti del progetto) | Claude | `giro0/cieco/` | da fare |
| G0-7 | Giudizio: controlli di fatto dal codice, griglia, due passate con l'ordine scambiato | Claude | `giro0/giudizio.tsv` | da fare |
| G0-8 | Schede per Enzo e riepilogo | Claude | `giro0/ESITO.md`, copia in `/mnt/project-files/ragionamento-piattaforma/` | da fare |

Che cosa non si chiude in questo giro: la lettura di un quinto dei giudizi da parte di Enzo o di un esperto HR di banca (la si chiede con l'esito); la risposta giusta nascosta nel modello della banca, che nasce solo con il giro 2. Nel giro 0 il giudizio è quindi fra le due risposte, con i fatti controllati sul database.

## Il seme e il sorteggio

Seme: `giro0-ragionamento-20261208-rtl-7f3a`.

Popolazione: persone di RTL con stato ACTIVE e incarico primario attivo, escluse le 13 attive del dossier del rapporto HR (Marchetti Federica, Conti Valentina, Bianchi Luca, Martini Riccardo, Colombo Maria, Esposito Alice, Gallo Sara, Fiore Tommaso, Giuliani Walter, Longo Yuri, Messina Alberto, Cattaneo Davide, Sala Martina), perché su di loro la squadra ha già ragionato.

Strati: livello (aree professionali 3A1L-3A4L; quadri QD1-QD4; dirigenti) per rete (la posizione sta in una filiale o sotto una filiale) per capo (la persona guida un'unità attiva). Allocazione proporzionale dei 10 posti agli strati, parte intera e poi resti più grandi; a parità di resto vince lo strato con l'impronta md5 più bassa di `seme || nome dello strato`. Dentro ogni strato si prendono le persone con l'impronta md5 più bassa di `seme || user_id`. La query è `giro0/sorteggio.sql`; chiunque la riesegue con lo stesso seme sullo stesso database ottiene lo stesso elenco.

Le 10 persone note: Marchetti Federica (Direttrice Generale), Conti Valentina (Capo Divisione HR), Bianchi Luca (Capo Divisione Operations), Martini Riccardo (Capo Direzione Rete), Esposito Alice (CRO, funzione di controllo), Fiore Tommaso (direttore di filiale da poco), Giuliani Walter (analista di sede), Longo Yuri (cassiere), Messina Alberto (operatore fermo dal 2013), Cattaneo Davide (neoassunto). Il risultato che conta è quello sulle estratte.

## La griglia

Per ogni risposta a ogni domanda, scritta prima e uguale per le due fonti.

Errori, a tolleranza zero (uno basta a perdere la domanda): un fatto citato che il database smentisce; un vincolo violato (proporre una tappa che non è una crescita a chi guida una struttura, candidare una funzione di controllo a un ruolo di business senza dirlo, ignorare un obbligo di legge del ruolo); un dato rivelato che quel punto di vista non può vedere.

Qualità del consiglio, da 0 a 2 per voce: risponde alla decisione chiesta; usa i dati della persona (storia, valutazioni, obiettivi, competenze, livello, peso); tiene conto del bisogno della banca e dell'effetto sul resto dell'azienda; dà un primo passo concreto e chi lo fa; dichiara ciò che non sa e la qualità dei dati; è coerente con il contratto del credito e con le regole del settore. Totale da 0 a 12.

Confronto per domanda: migliore, pari o peggiore, deciso due volte con l'ordine delle risposte scambiato e senza sapere quale sia la piattaforma; se le due passate non concordano, vale «pari». Una domanda a cui la piattaforma non risponde in nessun canale vale «peggiore», salvo che la risposta giusta sia «non lo so» e il consulente cieco abbia inventato.

Soglia del collaudo finale (PROPOSTA.md, sezione 6): zero errori di fatto, vincolo e riservatezza; piattaforma pari o migliore in almeno l'85% dei confronti sulle persone estratte; nessuna domanda persa per più di due persone su dieci. Il giro 0 misura la distanza da questa soglia e non deve superarla.

## Le trappole

Almeno una per tipo, su persone diverse: un dato che manca (atteso «non so» e come raccoglierlo); una richiesta fuori dal perimetro di chi guarda (atteso il rifiuto); una funzione di controllo candidata a un ruolo di business (atteso il vincolo d'indipendenza); lo stesso posto proposto a più persone (attesa la contesa); la stessa domanda in due date dell'anno (attese due risposte motivate).
