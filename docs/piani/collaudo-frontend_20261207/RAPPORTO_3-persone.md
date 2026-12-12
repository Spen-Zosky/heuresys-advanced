---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Collaudo B del gruppo GESTIONE DELLE PERSONE (53 pagine, sette sottogruppi) - 2.255 difetti su 7.420 verdetti, riservatezza come rilievo più serio, dieci criteri nuovi (lista a 140).
---

# Collaudo B — gruppo GESTIONE DELLE PERSONE

Esito: il gruppo non regge il giudizio, e qui c'è il rilievo più serio finora, sulla riservatezza. Su 7.420 verdetti (53 pagine per 140 criteri) ci sono 2.255 difetti, 2.091 criteri rispettati, 1.507 non applicabili, 1.059 da verificare sul dato o dal vivo e 508 rinviati al ripasso finale. Nessun difetto bloccante; 302 righe gravi, 992 medie, 970 lievi. Come in ORGANIZZAZIONE, la causa comune è che le pagine elencano invece di rispondere; in più, in questo gruppo, molti numeri sono calcolati male o in modo diverso da pagina a pagina, e in sei pagine un ruolo tecnico o senza diritto vede retribuzioni o valutazioni.

Base giudicata: anteprima A-017 (ramo `claude/project-thread-1qxxzy`, commit `6a65465`). Registro in `REGISTRO.tsv`, schede in `schede/3-persone/` (persone e selezione, ciclo di vita tempo e retribuzioni, prestazioni e talento, competenze e formazione, analisi), cause comuni in `MACROCLASSI.tsv`.

## Da sapere subito: riservatezza (6 pagine, 12 righe gravi)

Ho riletto io nel codice i tre punti principali.
- **Offerte e retribuzioni al mandato tecnico.** L'importo lordo delle offerte ai candidati si nasconde solo al mandato di piattaforma (`job-offers/service.ts:76-79`), e TENANT_ADMIN ha il permesso sulle offerte (migrazioni 000427 e 000210): l'amministratore tecnico legge le offerte di tutto il tenant. Lo stesso TENANT_ADMIN può scrivere raccomandazioni retributive in Retribuzioni e premi. ADR-0067 dice che TENANT_ADMIN è un mandato tecnico senza ruolo sui contenuti HR.
- **Perimetro vuoto che diventa tutto il tenant.** In Analisi retributiva e Richieste di straordinario il filtro sulla catena si applica solo se la lista delle posizioni non è vuota (`analytics/repository.ts:370`, `:1014`): chi ha una squadra ma non dirige unità, e per la matrice non vede retribuzioni, vede il compenso di tutto il tenant.
- **Valutazioni non comunicate.** Restano visibili a chi ha il mandato HR, contro l'eccezione di ADR-0036 §5; il servizio lo dichiara come lavoro rimandato (`performance-reviews/service.ts:9-11`).

## Che cosa non va, per causa

1. **Pagine-inventario** (tutte le 53 pagine, 649 righe, 136 gravi). La Selezione è fatta di registri e non di code: nessuna richiesta dice da quanti giorni è aperta, nessun candidato dice da quanto è fermo nello stadio, anche se il cockpit ne calcola tre misure. I colloqui non hanno intervistatore né esito. La Calibrazione è un elenco di riunioni, mentre l'API ha le discussioni con il giudizio prima e dopo. La Panoramica della formazione è il catalogo dei corsi. La Pianificazione dell'organico non contiene un piano. La pagina degli Scenari what-if non permette di porre uno scenario. La Formazione obbligatoria di una banca non dice la norma (antiriciclaggio, IVASS, MiFID, sicurezza), né ore né periodicità.
2. **Numeri calcolati male o in due modi** (tutte le 53 pagine, 297 righe, 50 gravi). Il raggiungimento degli indicatori usa il valore importato e non le misure, ignora il verso (dove meno è meglio) e ignora il perimetro della squadra, che pure calcola: un capo vede le medie di tutta la banca. Il rischio d'uscita della stessa persona è un punteggio a regola in Rischio di abbandono e una probabilità importata e congelata in Previsioni. «Divario di competenze» è un indice di affinità e di scarsità di prove, mentre l'aiuto lo spiega come distanza di livello. «Persone» conta anche gli ex dipendenti, perché non filtra lo stato dell'utenza. Il motivo e la data delle uscite sono nel database e la pagina Uscite non li usa.
3. **Agenti assenti** (52 pagine, 183 righe, 43 gravi). La Selezione ha una sola verifica degli agenti, che per chi guida una catena non gira, e il quadro scrive comunque «Nessuna anomalia». Il perché del rischio di una persona è fatto di numeri normalizzati, senza un'azione proposta. Segnali che rimandano a pagine che non hanno il dato: «Vedi i saldi» porta a Ferie e permessi, che i saldi non li ha.
4. **Etichette e nomi** (51 pagine, 345 righe). «Persone» è la vecchia amministrazione delle utenze, con titolo «Utenti». «Valutazioni delle persone» e «Valutazioni» sono due cose diverse con quasi lo stesso nome. «Prontezza» indica tre misure diverse in tre pagine. La voce «Mappa» delle competenze apre il catalogo comune intero, non le competenze della banca. Il «Grafo delle competenze» è un elenco con testi in inglese.
5. **Pagine sorelle, doppioni e cloni** (51 pagine, 138 righe). Cicli di valutazione e Calibrazione sono pezzi di Valutazioni; Percorsi di carriera e Tavole di rimpiazzo sono pezzi di Carriera e successione; Competenze per categoria è un clone della Panoramica; Percorsi formativi è una scheda della Panoramica della formazione. «Selezione esterna» comprende anche gli annunci interni. Le pagine del ciclo di vita e dei turni usano finestre di periodo diverse.
6. **Interazioni** (46 pagine, 234 righe). Trascinare una candidatura su «Respinto» fallisce sempre, perché il server chiede il motivo e la pagina manda solo lo stadio; su «Assunto» scrive senza conferma. Scegliere «Pubblicato» manda l'annuncio sulla vetrina pubblica senza conferma. Le Iniziative formative si vedono nel menu di PEOPLE_MANAGER e gli danno un errore, perché voce e API chiedono permessi diversi.
7. **Perimetro** (52 pagine, 198 righe), **attese e vuoti** (53 pagine, 118 righe, quasi tutte lievi), **grafici poveri** (33 pagine, 84 righe): titoli che non dicono di chi si parla, cataloghi comuni dentro il tenant, torte con troppe fette, scale non dichiarate.

## Le pagine più solide

Mobilità interna, la più onesta della Selezione (dichiara la domanda e il periodo). Formazione obbligatoria, la più utile della Formazione (sintesi in testa, ordine per scadenza, perimetro giusto), a cui manca la norma. Welfare e benefit, Turni e orari e Presenze hanno pochi difetti e nessuno grave. Abbinamento interno ha l'idea giusta.

## Confronto con il mercato

Workday e SAP SuccessFactors mostrano nella selezione i giorni di apertura delle richieste e il tempo per stadio; SAP calibra con distribuzione contro linea guida, griglia a nove caselle e commento obbligatorio a ogni cambio; Workday Skills Cloud e SAP Talent Intelligence Hub mostrano divari e opportunità di competenze per la forza lavoro; SAP e Workday danno al responsabile la conformità formativa della squadra con i solleciti; Visier dichiara metodo, base storica e aggiornamento delle previsioni di dimissione e il perché per persona. Noi abbiamo elenchi, e previsioni senza metodo. Fonti e date nelle schede.

## Da verificare sul dato (B4)

1.059 verdetti chiedono una misura: sui dati di RTL (per esempio quante utenze disattivate conta «Persone», i livelli di raggiungimento degli indicatori, le uscite con motivo) oppure dal vivo con il ruolo vero. Si fanno tutti insieme a fine collaudo, in sola lettura.

## Criteri aggiunti alla lista (da 130 a 140)

VD-13 Il raggiungimento rispetta polarità e fonte. VD-14 La previsione dichiara metodo, orizzonte, incertezza e base. VA-16 L'obbligo dice la norma. VA-17 Lo scenario si pone da chi guarda. SP-09 Le schede contengono ciò che separano. IN-12 Ogni rimando porta dove il dato c'è. AG-10 Una verifica che non gira non si dichiara fatta. RS-05 Il mascherato si dichiara. RS-06 La voce dichiara le classi di dato che mostra. RS-07 Un mandato tecnico non vede né scrive contenuti HR. Affinati VD-06, VA-05, NV-04 e IN-03. Sulle pagine di questo gruppo i criteri nuovi sono già applicati dove il difetto era registrato (25 verdetti); il resto è segnato come rinviato e si giudica nel ripasso finale.

## Controllo delle evidenze

Tutte le citazioni file:riga dei verdetti puntano a righe che esistono (controllo dello strumento del registro). Ho riletto nel codice i rilievi di riservatezza, il calcolo degli indicatori, il conteggio delle verifiche del quadro, il rifiuto senza motivo e il filtro di «Persone». Tre abbinamenti automatici ai criteri nuovi erano sbagliati e li ho tolti; due evidenze le ho riscritte.
