---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Collaudo B del gruppo ORGANIZZAZIONE (33 pagine in Configurazione, Struttura, Diagnosi, Workflows) - 1.252 difetti su 4.290 verdetti, dieci cause comuni, dodici criteri nuovi (lista a 130).
---

# Collaudo B — gruppo ORGANIZZAZIONE

Esito: il gruppo ORGANIZZAZIONE non regge il giudizio. Su 4.290 verdetti (33 pagine per 130 criteri) ci sono 1.252 difetti, 1.390 criteri rispettati, 806 non applicabili, 496 da verificare sul dato o dal vivo e 346 rinviati al ripasso finale (criteri nati durante il collaudo). Nessun difetto bloccante; 148 righe gravi, 475 medie, 630 lievi. La causa principale è una sola: quasi tutte le pagine sono anagrafiche, cioè elencano le righe di una tabella (unità, posizioni, cataloghi, processi, progetti) e non rispondono alla domanda di chi le apre. Gli agenti non si vedono in nessuna delle 33. Il ramo Progetti è una copia del ramo Processi, con i nomi incrociati.

Base giudicata: anteprima A-017 (ramo `claude/project-thread-1qxxzy`, commit `6a65465`). Registro in `REGISTRO.tsv`, schede in `schede/2-organizzazione/` (configurazione, struttura, diagnosi, workflows), cause comuni in `MACROCLASSI.tsv`.

## Le pagine più deboli e le più solide

Più deboli, per numero di difetti gravi: Analisi organizzativa (/organization), Approvazioni dei progetti (/project-approvals), Panoramica dei processi (/dashboard/process), Posizioni (/positions), Approvazioni (/approvals), Organigramma (/organization/org-chart).

Più solide: Dati di riferimento (/admin/dati-di-riferimento), la migliore del gruppo; Salute organizzativa (/org-director/health), con la domanda chiara, il metodo scritto e «—» al posto dello zero; Livelli gerarchici, un controllo originale che non ho trovato nei prodotti di mercato letti; il disegno dell'organigramma e la scheda dell'unità che si apre col doppio clic; la finestra della pubblicabilità nel Catalogo dei processi, un buon esempio di finestra che aggiunge informazione.

## Che cosa non va, per causa

1. **Pagine-inventario** (30 pagine, 334 righe, 61 gravi). Le pagine elencano invece di rispondere. Posizioni, la pagina più importante di un modello centrato sulla posizione, è un tabulato: niente sintesi, niente filtro delle scoperte, niente data di vacanza, niente «riporta a». I processi del tenant mostrano il catalogo delle attività ma nessuna esecuzione, quindi non dicono dove si blocca il lavoro. I progetti mostrano le date pianificate senza consuntivo né linea di oggi. Le Approvazioni sono un registro e non una coda: non dicono chi deve decidere né da quanto, anche se il passo dell'approvazione ha la scadenza. Approvazioni dei progetti è sempre vuota: nessun codice crea richieste di tipo progetto.
2. **Etichette, nomi e lingua che non parlano** (32 pagine, 187 righe). «Analisi organizzativa» apre l'anagrafica delle unità con creazione e modifica. In Posizioni «Titolare» è chi occupa la posizione nella tabella e il proprietario nella modifica della stessa posizione. «Livello» vuol dire tre cose in tre pagine sorelle. L'aiuto accanto alle intestazioni si aggancia per parola, quindi «Copertura» nella Salute organizzativa riceve la definizione di un'altra misura. Nel consolidamento il pulsante «Apporta modifiche» fa solo la prova (in inglese dice «Preview changes»). Le voci di sottogruppo hanno la sola prima lettera maiuscola.
3. **Agenti assenti** (31 pagine, 105 righe, 27 gravi). Nessuna pagina dice che cosa hanno trovato gli agenti (scoperte critiche, richieste ferme, unità a rischio) e nessuna mostra chi ha cambiato che cosa. Dove si decide su una proposta (consolidamento, acquisizione dei dati di base) la proposta è una motivazione in testo: chi approva non vede quale dato cambierà.
4. **Pagine sorelle disarmoniche, doppioni e cloni** (33 pagine, 159 righe). Configurazione mescola pagine di piattaforma e la base di conoscenza HR del tenant. Diagnosi contiene un'anagrafica accanto a tre analisi. Progetti ha cinque voci copiate da Processi: «Panoramica dei processi» è un cruscotto, «Panoramica dei Progetti» è un elenco, il cruscotto dei progetti si chiama «Andamento», e tre pagine mostrano lo stesso elenco di progetti. «Responsabile» è un'unità in una pagina e una persona nella sorella.
5. **Interazioni che non aggiungono niente o non proteggono** (31 pagine, 184 righe). In sei pagine su dieci di Configurazione il clic su una riga apre una finestra che ripete la riga. Nelle Richieste di contatto il messaggio scritto dalla persona non compare né in tabella né nella finestra. «Conferma gli abbinamenti certi» decide in un clic tutte le proposte sopra la soglia, senza conferma. I moduli di creazione stanno sopra il titolo della pagina. Sotto le viste Ispeziona c'è un campo «Note su questa vista» per chi disegna la pagina, non per chi la usa.
6. **Perimetro non dichiarato e cataloghi di tutti dentro il tenant** (29 pagine, 90 righe). I titoli non dicono di quale perimetro si parla. Mansioni mostra il catalogo di piattaforma senza dire quali ruoli usa RTL e con quante posizioni; Modelli operativi elenca tutti i modelli senza dire quale ha scelto RTL, che pure sta nel suo profilo d'impresa.
7. **Dati calcolati e poi persi, troncati o falsati** (27 pagine, 99 righe). L'organigramma riceve per ogni unità posizioni e scoperte e non le disegna (il conto compare solo nella scheda dell'unità). Il RACI si scrive su una chiave e le pagine dei processi lo leggono su un'altra: ciò che si assegna in Responsabile di processo non compare nei processi del tenant. Ispeziona i processi disegna frecce di dipendenza ricavate dall'ordine del catalogo, che il dato non contiene. Il «totale» delle corse dei dati di riferimento è il numero delle righe lette (50). Tabelle scritte a mano senza pagine.
8. **Attese, vuoti ed errori muti** (33 pagine, 73 righe, quasi tutte lievi). Caricamenti senza la forma della pagina, vuoti senza il motivo, un errore di una vista che fa cadere tutta la pagina.
9. **Grafici e disegni poveri** (10 pagine, 20 righe). All'apertura l'organigramma completo si adatta fino alla scala 0,1 con testi da 9,5-11,5 px, cioè illeggibile, mentre i diagrammi di processo si fermano a 0,7. Tassonomie gerarchiche mostrate piatte.
10. **Riservatezza** (1 pagina). Nella Salute organizzativa un'unità di una persona mostra la valutazione di quella persona a chi non ha il mandato di piattaforma: è un difetto solo se la pagina la vede qualcuno che quella valutazione non vede già per catena, e lo misuro con i permessi.

## Confronto con il mercato

SAP SuccessFactors e Workday danno all'amministratore il controllo della configurazione con gravità e correzione proposta, la traccia di chi ha cambiato che cosa e il confronto fra due configurazioni; il nostro sottogruppo Configurazione è fatto di elenchi. Workday mette nell'organigramma ampiezza del controllo e organico, SAP le posizioni scoperte; noi le scoperte le calcoliamo e non le disegniamo. Visier Org Design segnala ampiezze e livelli fuori soglia e confronta uno scenario con la base; la nostra «Rete organizzativa» misura la gerarchia dei riporti, non una rete. Per i processi Workday dice su chi pende ogni passo e da quanto, SAP Signavio ricava dai log colli di bottiglia e tempi di ciclo; noi mostriamo il modello senza esecuzione. Fonti e date nelle schede.

## Da verificare sul dato (B4)

496 verdetti chiedono una misura: circa metà sui dati di RTL (per esempio lo stesso numero di persone in Organigramma, Posizioni e Panoramica; le posizioni scoperte; i progetti in ritardo; il messaggio delle richieste di contatto), l'altra metà dal vivo (schermate strette, tastiera, permessi con il ruolo vero). Si fanno tutti insieme a fine collaudo, in sola lettura.

## Criteri aggiunti alla lista (da 118 a 130)

PC-09 Un catalogo dice che cosa usa il tenant. VA-13 Ciò che l'API calcola arriva a video. VA-14 Piano con consuntivo e linea di oggi. VA-15 La coda dice chi decide, da quando, entro quando. RA-11 Legami disegnati che esistono nel dato. ET-11 L'aiuto spiega questa misura. ET-12 Un nome non copre due concetti. SP-08 Il titolo viene prima del modulo di scrittura. IN-11 Ciò che scrivo si vede dove lo cerco. AG-09 Chi approva vede la proposta. MK-06 Nessuna voce senza un flusso che la alimenti. MK-07 Nessuno strumento di lavorazione interna in vetrina. Affinato VD-10 (il «totale» che è il numero delle righe lette).

Sulle pagine di questo gruppo i criteri nuovi sono già applicati dove c'era il difetto (50 verdetti); il resto, anche sulle tre pagine di DASHBOARD, è segnato come rinviato e si giudica nel ripasso finale, che il registro pretende prima della chiusura.

## Controllo delle evidenze

Lo strumento del registro ora controlla che ogni citazione file:riga punti a una riga che esiste nel codice giudicato. Il controllo ha trovato 27 citazioni sbagliate, tutte di una stessa lettura (numeri di riga che proseguivano da un file all'altro): le ho corrette sul codice. Due affermazioni sono state riscritte dopo la lettura: l'organigramma mostra le scoperte nella scheda dell'unità, non nel disegno; il punto sulla riservatezza è passato da difetto a misura da fare.
