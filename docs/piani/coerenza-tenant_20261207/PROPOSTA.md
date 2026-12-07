---
dominio: catalogo
natura: proposta
stato: in attesa di decisione
aggiornato_il: 2026-12-07
sintesi: Due regole trasversali per tutta la piattaforma - pertinenza al tipo di tenant e crescita reale nelle proposte - misurate su RTL e con un'architettura unica che completa ADR-0039, ADR-0043 e ADR-0046.
---

# Dati coerenti con il tenant e proposte di vera crescita

Proposta per Enzo, 7 dicembre 2026. Misure in sola lettura sulla produzione di advanced (VM, database `heuresys_advanced`), fra le 21:05 e le 21:12 UTC; le query sono in `misure/` e i risultati in `MISURE.md`. Nessun codice cambiato, nessun rilascio.

## In breve

1. La regola che chiedi è già tua, scritta in tre ADR accettati: ADR-0039 (un tenant vede il suo profilo, non il catalogo di tutti), ADR-0043 (le tassonomie restano aperte a tutte le industrie nel datastore, in advanced un tenant vede solo il suo perimetro, invariante I21) e ADR-0046 (ricerche, liste di scelta e agente leggono solo dentro il perimetro).

2. È applicata solo a due cataloghi su dodici: i ruoli professionali e i cruscotti. Il risolutore unico che ADR-0046 prevedeva (`lib/scope/perimetro.ts`) non è mai stato costruito, e RTL è ancora nello stato «transitorio», cioè vede il catalogo intero.

3. Il perimetro di banca esiste già nel database: il datastore lo ha prodotto con la corsa di RTL del 10 ottobre (`p20261010010521tjb`), ma non è collegato alla versione del modello che RTL usa. Contiene 1.982 competenze ESCO, 155 occupazioni ESCO, 1.196 indicatori, 200 processi, 39 codici ATECO, 14 NACE e 2 CCNL.

4. Per la crescita non esiste nessuna regola: nessuna proposta di carriera, matching, successione o scenario confronta fascia, livello o anzianità. I dati per farlo ci sono (fascia su 157 posizioni attive su 167, anzianità del ruolo su tutte, livello CCNL della persona). Il profilo di RTL è già descritto: settore «Banche e Assicurazioni», ATECO 64.19, variante del modello «banca retail regionale media», intensità regolatoria alta; la sentinella `sys.v_tenant_industry_incoerente` è a zero.

## Che cosa si vede oggi in RTL

- Competenze: la ricerca attinge a 14.003 voci comuni; 334 sono di edilizia, agricoltura, pasticceria, macelleria e simili («guidare le macchine agricole», «produrre articoli di pasticceria»), e solo 8 di queste stanno nel perimetro di banca. Cercando «vendit» escono 78 voci, 28 nel perimetro; «client» 216, 68 nel perimetro.

- Ruoli professionali: già filtrati sul profilo (142 su 176); fuori restano cioccolatiere, tostatore di caffè, operatore di reattore nucleare. Nessuna posizione di RTL usa un ruolo fuori profilo.

- Occupazioni ESCO («Occupazioni compatibili»): si cerca fra 3.045 occupazioni invece delle 155 del perimetro. Sui primi dieci risultati di ogni persona (1.560 proposte) 1.020 sono nel perimetro; le altre sono per lo più plausibili (data analyst, project manager, financial manager) e in inglese: il perimetro attuale è troppo stretto per essere usato così com'è.

- Corsi, percorsi, indicatori e percorsi di carriera: liste «comuni più proprie»; i 77 moduli comuni sono in gran parte bancari, gli indicatori comuni (233) contengono doppioni numerati («Tasso di retention clienti 5», «6»).

- Dati del tenant: fra le competenze usate dalle persone di RTL c'è «regolamentazione della sosta». Altre 12 competenze usate sono trasversali (problem solving, gestione progetti, GDPR) e mancano dal perimetro di banca: un perimetro solo di settore toglierebbe a RTL voci che usa.

- Cruscotti e viste aggregate: «Competenze a catalogo» conta l'intero catalogo; l'analisi del grafo delle competenze parte da 14.031 voci; l'indice dell'assistente tiene solo i ruoli e gli indicatori creati dal tenant, quindi usa un criterio diverso dalle pagine.

- Crescita: fra le dieci «posizioni compatibili» di ogni persona, 375 su 1.560 sono in fascia superiore, 550 alla pari, 564 inferiore e 71 senza fascia. Dei 59 passi dei percorsi di carriera di RTL 10 salgono, 5 restano alla pari, 2 scendono e 42 portano a posizioni senza fascia. La successione va bene: 18 candidati su 22 puntano a una fascia superiore.

## L'architettura che propongo: una regola sola per ogni domanda

### Pertinenza: il perimetro del tenant, alla fonte

- Un risolutore unico (`lib/scope/perimetro.ts`, quello già deciso da ADR-0046) risponde per ogni catalogo: per un tenant, perimetro più voci proprie; il catalogo intero solo nelle pagine di piattaforma.

- Il cancello di avvio che esiste già (`lib/scope/gate.ts`) si estende da 4 a tutte le risorse di catalogo (competenze e tassonomia, corsi e percorsi, indicatori, percorsi di carriera, occupazioni, famiglie): una rotta nuova che legge un catalogo senza dichiarare il perimetro non fa partire l'applicazione. È ciò che rende la regola generale e non affidata alla memoria di chi scrive.

- Le ricerche (testo libero e per significato) restringono i candidati prima di ordinarli, nella stessa query; i conteggi dei cruscotti di un tenant contano il perimetro e l'uso, non il catalogo.

- Agenti e assistente ereditano il perimetro perché leggono con le rotte della persona (ADR-0040); l'indice dell'assistente passa a indicizzare il profilo, non solo le voci proprie.

- Pertinenza in tre gradi, senza inventare un punteggio: prima ciò che il tenant usa, poi ciò che il modello di settore usa (443 competenze marcate così nel perimetro), poi il resto del perimetro. Fuori dal perimetro non si vede niente. ADR-0039 ha già scartato la deduzione dal codice di settore, perché sbaglia sui casi di confine (la mensa aziendale): il perimetro lo dichiara il datastore e lo conferma il tenant.

- Il lato AI-driven (ADR-0063): un agente «custode della pertinenza» segnala le voci del tenant fuori perimetro (come «regolamentazione della sosta») e le richieste di voci nuove, prepara la correzione o la richiesta al datastore, e la persona che ne ha il mandato conferma. Nessuna scrittura senza conferma.

- Nel datastore (lo avviso): il perimetro di RTL va completato con un nucleo di competenze trasversali comune a tutti i tenant e con le occupazioni affini oggi escluse, poi rilasciato come versione del modello di RTL. La prova di sicurezza è quella di ADR-0043: zero voci usate da RTL fuori perimetro prima di commutare.

### Crescita: un giudizio unico su ogni spostamento

- Un modulo unico (`lib/carriera/crescita.ts`, nome indicativo) confronta posizione attuale e bersaglio su quattro misure: fascia retributiva, livello CCNL, anzianità del ruolo, peso economico. Restituisce un giudizio (crescita, orizzontale con beneficio, escluso) con il motivo, il salto di fascia e di livello e il primo passo; la retribuzione si mostra come fascia, mai come stipendio di altri.

- Regola per livello, come l'hai data: ai vertici (Capi Divisione, Capi Direzione, Staff della DG) solo il ruolo superiore e il proprio posto nei piani di successione; ai livelli medio-bassi anche l'orizzontale, solo con il beneficio scritto. Propongo di leggere «medio-bassi» come le aree professionali del CCNL del credito (3A1L-3A4L) e «medio-alti» come i quadri direttivi (QD1-QD4), dove l'orizzontale vale solo come tappa esplicita verso l'alto.

- Lo usano tutti quelli che propongono: Obiettivo di carriera e Occupazioni compatibili (il thread di Il mio spazio, PR #782, lo adotterebbe invece di scriverne uno suo), percorsi di carriera, matching per responsabili e selezione, successione, scenario «la persona si sposta», agenti e assistente.

- Le occupazioni ESCO non hanno fascia: si propongono come sviluppo solo attraverso una posizione o un ruolo del tenant che le rappresenta; da sole restano «affinità», non carriera.

- I dati da riparare prima: 10 posizioni senza fascia e 42 passi di percorso verso posizioni senza fascia (quasi tutte non attive).

## Effetto sull'intero sistema

Circa 20 moduli API e 25 pagine leggono un catalogo (censimento in `MISURE.md`); con il perimetro, per una persona di RTL la ricerca delle competenze passa da 14.003 voci a circa 2.000, le occupazioni da 3.045 alle 155 del perimetro di oggi (di più dopo il completamento), e spariscono dalle liste le voci di altri settori. Le proposte di posizione scendono da 10 per persona a quelle che sono davvero una crescita (oggi circa un quarto). Per un tenant futuro di altro settore la stessa regola vale senza lavoro in più: riceve il suo perimetro dal datastore.

## Costo e rischio

- Costo stimato: 5-6 sessioni di thread in quattro ondate. Ondata 1 (senza cambi visibili, senza migrazioni): risolutore, cancello, ricerche e conteggi in modalità «transitoria», cioè pronti ma con RTL invariata. Ondata 2 (datastore): perimetro completo per RTL. Ondata 3 (database, da sola, con backup e prova sulla copia): perimetro collegato alla versione di RTL, commutazione. Ondata 4 (visibile, dopo le tue bozze): giudizio di crescita nelle pagine di carriera e successione.

- Rischio principale: commutare con un perimetro incompleto toglie a RTL voci che usa. Lo ferma la misura prima della commutazione (zero voci usate fuori perimetro) e il ritorno alla versione precedente, che è un gesto sull'attivazione, non sui dati.

- Rischio secondo: la ricerca per significato filtrata può rallentare; si misura sul gemello con `EXPLAIN` prima di unire, come ADR-0046 chiede.

- Nessuna voce di catalogo si cancella: i cataloghi restano interi nel datastore, come hai deciso il 9 settembre.

## Che cosa serve da te

Una scelta sola, sulla scheda: approvare l'architettura e l'ordine delle ondate. Le bozze delle parti visibili (come appare una proposta di carriera con il salto di fascia, come appare una ricerca dentro il perimetro) te le porto prima di costruirle.
