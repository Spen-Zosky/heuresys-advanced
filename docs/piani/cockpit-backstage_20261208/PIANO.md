---
dominio: agenti-ia
natura: piano
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Piano per completare i cockpit di tutti i ruoli ghost del Backstage (14 di RTL oltre a quello HR, poi i 3 di Heuresys) sul metodo approvato da Enzo il 2026-11-30; stato misurato, catalogo dei modelli per tipo di ruolo con parametri, squadre, decisioni e fonti, dati mancanti e incoerenti, voci del ciclo e scelte che aspettano Enzo.
---

# Cockpit del Backstage per tutti i ruoli ghost: piano

Richiesta di Enzo del 2026-12-08 (02:29 UTC): mancano ancora i cockpit per gli altri componenti del Backstage. Il metodo è quello approvato il 2026-11-30 (scelte A-D, documento «Cockpit dei ruoli ghost: come si preparano, si vedono, si approvano e si portano nei tenant»): A un modello riusabile per tipo di ruolo, agganciato all'unità ghost del tenant; B approvazione a due mani (il mandato di piattaforma per il tenant, chi tiene il ruolo per le soglie); C visione per catena secondo ADR-0036, senza permessi nuovi; D ordine in RTL: Retail con Capo filiale, Crediti, altre divisioni, vertice per ultimo. Valgono anche le regole di Enzo del 2026-12-07 e 2026-12-08: ogni misura, proposta e intervento ragiona in modo gestionale e pertinente al tipo di tenant (RTL è una banca retail regionale) e alla persona servita.

## 1. Dove siamo (misurato il 2026-12-08, `misure/ESITI_20261208.md`)

- In produzione esiste un solo modello (`RISORSE_UMANE_ORGANIZZAZIONE`, 39 strumenti, migrazioni 000528-000534 e 000548) e un solo cockpit, quello della Divisione Risorse Umane e Organizzazione di RTL, in prova. Le altre 14 unità ghost di RTL e le 3 di Heuresys non ne hanno.
- I passi 2, 4, 5 e 6 del piano del 30/11 non sono fatti: il calcolo degli strumenti è per tutto il tenant (nessuno strumento accetta un perimetro), non c'è l'anteprima «come lo vede», non c'è la fotografia notturna. Il passo 3 (modelli, stati, Approva e Ritira) è in produzione con #701.
- Tutti gli strumenti di oggi parlano di persone. Un cockpit di divisione o di direzione deve parlare prima del mestiere dell'unità: per i Crediti il deterioramento e i tempi di delibera, per la Rete la raccolta e il servizio, per l'Antiriciclaggio le segnalazioni e l'adeguata verifica. Questi numeri in RTL non esistono: 55 obiettivi KPI di business sono assegnati per il 2026, nessuno ha una misura.
- I processi delle unità sono pochi e poveri (da 0 a 4 per unità ghost) e i 25 progetti non hanno avanzamento né scadenza. La rappresentazione dei processi è il lavoro del thread «Rappresentare tutti i processi di business del tenant»: qui è una dipendenza, non si duplica.

## 2. Come è fatto ogni cockpit

Ogni cockpit ha la stessa cornice del prototipo HR approvato (`/mnt/project-files/cockpit-hrms/cockpit-hrms.html`): la striscia dell'unità, sei parametri di volo con le soglie, allarmi e spie, i pannelli delle squadre del Capo ghost, gli interventi preparati che aspettano la conferma, le viste Mese e Trimestre con le decisioni, gli strumenti mancanti. Cambia il contenuto, che viene dal modello del tipo di ruolo.

Ogni modello ha tre famiglie di strumenti:

1. **Il mestiere dell'unità**: i KPI di business del suo dominio, con l'obiettivo del tenant quando c'è e la misura periodica. Oggi la misura manca ovunque: lo strumento è acceso ma tratteggiato, dice quale obiettivo ha e da dove dovrebbe arrivare il dato.
2. **Le persone dell'unità**: gli stessi strumenti del cockpit HR, ma sul perimetro dell'unità (il sottoalbero, o le filiali per il Capo filiale): copertura delle posizioni, successione delle posizioni critiche, lacune di competenze critiche, abilitazioni e formazione obbligatoria del mestiere, obiettivi, uscite e rischio di uscita, carico (straordinari, assenze).
3. **Processi, progetti, rischi e controlli dell'unità**: i processi di cui l'unità è responsabile e il loro stato, i progetti con avanzamento e scadenza, gli obblighi normativi che la toccano, le segnalazioni degli agenti sul suo perimetro.

La regola tecnica che lo rende possibile una volta sola: ogni calcolatore riceve un perimetro (tenant, sottoalbero di un'unità, insieme di filiali). Lo strumento HR diventa riusabile in tutti i cockpit senza copie. La visione per catena (scelta C) è la stessa cosa vista dalla persona: il responsabile della filiale di Monza vede il cockpit del Capo filiale con il perimetro della sua filiale.

## 3. I modelli, uno per tipo di ruolo

Codici dei modelli nel catalogo della piattaforma; in RTL ciascuno si aggancia a una sola unità ghost. In un'altra banca o in un'azienda di un altro settore il modello si aggancia all'unità che ne fa il mestiere; un tipo di ruolo che non c'è nel tenant non si aggancia.

| # | modello | unità ghost in RTL | chi lo tiene | ordine (scelta D) |
|---|---|---|---|---|
| M1 | `RETE_COMMERCIALE_RETAIL` | DIV-RETAIL | responsabile della divisione | 1 |
| M2 | `FILIALE` | Capo filiale (10 filiali) | responsabile di ogni filiale, sul suo perimetro | 1 |
| M3 | `CREDITI` | DIV-CRED | responsabile della divisione | 2 |
| M4 | `FINANZA_AMMINISTRAZIONE` | DIV-CFO | responsabile della divisione | 3 |
| M5 | `OPERATIONS` | DIV-OPS | responsabile della divisione | 3 |
| M6 | `IT_DIGITALE` | DIV-IT | responsabile della divisione | 3 |
| M7 | `MARKETING_COMUNICAZIONE` | DIV-MKT | responsabile della direzione | 3 |
| M8 | `GESTIONE_DEI_RISCHI` | DIR-RISKM | responsabile della funzione | 3 |
| M9 | `COMPLIANCE` | DIR-COMPL | responsabile della funzione | 3 |
| M10 | `ANTIRICICLAGGIO` | DIR-AML | responsabile della funzione | 3 |
| M11 | `INTERNAL_AUDIT` | DIR-AUDIT | responsabile della funzione | 3 |
| M12 | `AFFARI_LEGALI_SOCIETARI` | DIR-LEGAL | responsabile della direzione | 3 |
| M13 | `DIREZIONE_GENERALE` | DG | direttore generale | 4 |
| M14 | `VERTICE` | RTL | amministratore delegato | 4 |
| (M0) | `RISORSE_UMANE_ORGANIZZAZIONE` | DIV-HRO | responsabile della divisione (HRMS_MANAGER) | in prova |

Le tre funzioni di controllo (compliance, antiriciclaggio, internal audit) hanno modelli separati: la Circolare 285 vuole funzioni indipendenti, con mestieri, obblighi e misure diversi; un modello unico confonderebbe proprio ciò che il regolatore tiene distinto.

## 4. Il contenuto di ogni modello

Per ogni modello: che cosa deve sapere il Capo ghost ogni giorno (i sei parametri di volo), le squadre di specialisti con i loro strumenti, le decisioni del mese e del trimestre, e lo stato del dato in RTL oggi. «Misura mancante» vuol dire che l'obiettivo o la definizione c'è e il numero no.

### M1 Rete commerciale retail (DIV-RETAIL)

Il Capo ghost governa come la rete genera ricavi e serve i clienti: volumi e qualità della crescita, servizio, presidio dei rischi di vendita (adeguatezza, antiriciclaggio allo sportello, rapina), e le persone che vendono, con le loro abilitazioni.

- Parametri di volo: raccolta netta retail (misura mancante, catalogo del modello); quota della rete che raggiunge l'obiettivo di vendita (obiettivo RTL 75%, misura mancante); prodotti per cliente (obiettivo 4, misura mancante); indice di raccomandazione della rete (obiettivo 21-22, misura mancante); reclami chiusi entro 60 giorni (obiettivo 100%, misura mancante); posizioni della rete coperte (80 su 84, misurato).
- Squadre: Vendite e clientela; Servizio e reclami; Rischi di vendita e conformità (adeguatezza MiFID, abilitazioni IVASS e RUI, antiriciclaggio allo sportello, sicurezza antirapina); Persone della rete; Governo della rete (dimensionamento delle filiali, carico).
- Decisioni del mese: chi deve rinnovare un'abilitazione per poter vendere; filiali con carico fuori misura; reclami vicini al termine. Del trimestre: obiettivi per filiale, ridistribuzione degli addetti, piano di formazione commerciale.
- Dato in RTL: 16 obiettivi, 0 misure; 30 posizioni su 38 misurabili con una lacuna critica (79%), 42 posizioni senza requisiti critici; 27 persone su 80 con iscrizione RUI sezione D.

### M2 Filiale (Capo filiale, 10 filiali)

Un solo ruolo per tutte le filiali (ADR-0063 D2, E1). Il cockpit ha due letture: il responsabile di una filiale vede la sua; chi vede tutte le filiali (il responsabile della rete) vede il confronto, che è lo strumento più utile del ruolo.

- Parametri di volo: obiettivo di vendita della filiale raggiunto (misura mancante); indice di raccomandazione della filiale (misura mancante); giorni con cassa quadrata (misura mancante); tempo medio di attesa allo sportello (misura mancante); personale con formazione antirapina dell'anno (obiettivo 100%, misura mancante); obiettivi delle persone in ritardo (260 su 435, misurato).
- Squadre: Vendite e relazione; Cassa e sportello; Sicurezza; Persone della filiale; Confronto fra filiali.
- Decisioni del mese: coperture di sportello nei giorni scoperti, rinnovi delle abilitazioni, straordinari. Del trimestre: obiettivi per filiale e spostamenti fra filiali.
- Dato in RTL: 5 filiali su 10 non hanno nessun KPI assegnato; la formazione antirapina è assegnata come obiettivo in 2 filiali su 10; straordinari degli ultimi 90 giorni da 3,7 ore pro capite (Dalmine) a 7,5 (Monza).

### M3 Crediti (DIV-CRED)

Il Capo ghost governa la qualità del portafoglio e la velocità e correttezza della delibera: deterioramento, recupero, tempi di istruttoria, rispetto delle deleghe, e le competenze di chi istruisce e delibera.

- Parametri di volo: rapporto dei crediti deteriorati (obiettivo 3%, misura mancante); tasso di deterioramento dei nuovi finanziamenti retail (obiettivo 0,6%, misura mancante); tempo medio di istruttoria dei fidi (obiettivo 5 giorni, misura mancante); tempo di approvazione delle pratiche PMI (obiettivo 3,5 giorni, misura mancante); riduzione dello stock deteriorato (obiettivo 2,3%, misura mancante); posizioni con una lacuna di competenze critiche (10 su 16 misurabili, 62%, misurato).
- Squadre: Istruttoria ed erogazione; Monitoraggio e deteriorati; Rating e modelli; Deleghe e poteri di delibera; Persone dei crediti.
- Decisioni del mese: pratiche oltre il tempo di servizio, posizioni da passare a deteriorato, chi ha la formazione sul processo del credito scaduta (25 assegnazioni nel tenant). Del trimestre: revisione delle deleghe, piano di riduzione del deteriorato, piano delle competenze di istruttoria.
- Dato in RTL: 9 obiettivi, 0 misure; uno degli obiettivi non è plausibile (1.467 addetti al servizio clienti per miliardo di fatturato, in una banca di 158 persone); manca ogni dato sulle deleghe di delibera.

### M4 Finanza e amministrazione (DIV-CFO)

Liquidità, chiusure, segnalazioni di vigilanza, budget e costi.

- Parametri di volo: indice di copertura della liquidità (LCR; due obiettivi diversi nella stessa divisione, 195% e 240%, da riconciliare); giorni per la chiusura contabile mensile (obiettivo 6, misura mancante); segnalazioni di vigilanza consegnate nei termini (catalogo, misura mancante); rapporto costi e ricavi (catalogo, misura mancante); utilizzo del limite di rischio di mercato (catalogo, misura mancante); posizioni con una lacuna critica (7 su 8, misurato).
- Squadre: Tesoreria e liquidità; Bilancio e segnalazioni; Pianificazione e controllo; Persone della finanza.

### M5 Operations (DIV-OPS)

Pagamenti, back office, servizio interno alla rete.

- Parametri di volo: bonifici SEPA entro D+1 (obiettivo 100%); bonifici istantanei entro 10 secondi (obiettivo 100%); reclami sui pagamenti nei termini (obiettivo 100%); errori nelle variazioni dei conti (obiettivo 1%); tempo di chiusura di un conto (obiettivo 20 giorni); transazioni in autonomia dei clienti (obiettivo 78%). Tutti con misura mancante.
- Squadre: Pagamenti; Back office conti; Qualità e reclami operativi; Persone delle operations.
- Dato in RTL: tutte le 16 posizioni sono senza requisiti critici, quindi la lacuna di competenze non si può misurare.

### M6 IT e digitale (DIV-IT)

- Parametri di volo: disponibilità del sistema centrale (catalogo, misura mancante); progetti IT consegnati in tempo (obiettivo 80%, misura mancante); conformità delle patch di sicurezza (obiettivo 95%); tempo di applicazione delle patch critiche (obiettivo 48 ore); difetti dopo il rilascio (obiettivo 2%); persone a rischio di uscita medio (4 su 8, misurato).
- Squadre: Esercizio e continuità (DORA); Sicurezza informatica; Sviluppo e rilasci; Progetti; Persone dell'IT.
- Dato in RTL: metà delle persone a rischio di uscita medio, 2 posizioni critiche con 1 successore pronto.

### M7 Marketing e comunicazione (DIV-MKT)

- Parametri di volo: tasso di conversione delle campagne; clienti attivati; clienti diventati inattivi; notorietà di marca; ritorno delle campagne; rispetto delle scadenze verso gli analisti (obiettivo 100%). Misure mancanti.
- Dato in RTL: gli obiettivi di ritorno delle campagne (500% e 600%) non sono plausibili e vanno rivisti.

### M8 Gestione dei rischi (DIR-RISKM)

- Parametri di volo: indicatori di rischio entro soglia del quadro di propensione al rischio (RAF); sconfinamenti dei limiti; eccezioni del backtesting (obiettivo 2); prove di stress eseguite secondo calendario; puntualità della reportistica al consiglio; successione della funzione (1 posizione critica, nessun successore pronto, misurato).

### M9 Compliance (DIR-COMPL)

- Parametri di volo: copertura del piano annuale dei controlli; nuove norme mappate nei tempi; alert normativi chiusi entro i tempi; formazione obbligatoria della banca completata (25 assegnazioni scadute, misurato); richieste degli interessati (GDPR) chiuse nei termini (7 su 7, misurato); successione della funzione (1 posizione critica, nessun successore pronto; 1 uscita su 2 persone nell'anno).
- Squadre: Conformità normativa; Protezione dei dati; Obblighi formativi della banca; Persone della funzione.
- Dato in RTL: nessun obiettivo KPI assegnato; i 20 obblighi del modello di banca non sono collegati alle posizioni.

### M10 Antiriciclaggio (DIR-AML)

- Parametri di volo: segnalazioni di operazioni sospette inviate nei termini; alert chiusi nei tempi; clientela con profilo di rischio aggiornato; adeguata verifica completata nei termini; personale formato in antiriciclaggio nell'anno (obbligo D.Lgs. 231/2007, art. 16); successione della funzione (1 posizione critica, nessun successore pronto; 1 uscita su 2 persone).
- Dato in RTL: nessun obiettivo assegnato, nessuna misura.

### M11 Internal audit (DIR-AUDIT)

- Parametri di volo: esecuzione del piano annuale di audit (obiettivo 92,5%); rilievi chiusi nei tempi per gravità; rilievi di gravità alta aperti; rilievi ripetuti; tempo di emissione del rapporto (obiettivo 90% nei tempi); successione della funzione.
- Vincolo: il cockpit non conta le segnalazioni di illeciti (isolamento di ADR-0036 §5, come il cockpit HR).

### M12 Affari legali e societari (DIR-LEGAL)

- Parametri di volo: contenziosi aperti e rischio stimato; esito favorevole dei contenziosi chiusi; tempo di revisione dei contratti; delibere del consiglio attuate nei termini; verbali trasmessi nei termini; adempimenti societari in scadenza.
- Dato in RTL: nessun obiettivo, nessuna misura.

### M13 Direzione generale (DG)

Esecuzione del piano e coordinamento delle divisioni: il DG guarda le divisioni attraverso i loro cockpit.

- Parametri di volo: obiettivi annuali delle unità raggiunti (misura mancante); scostamento dal piano industriale (misura mancante); progetti strategici in tempo (19 progetti, nessuno con avanzamento né scadenza: strumento in avaria); posizioni critiche con successore pronto (4 su 6, misurato); obiettivi delle persone in ritardo (547 su 924, 59%, misurato); posizioni coperte (142 su 151, misurato).
- Squadre: Piano ed esecuzione; Divisioni a confronto (le spie dei cockpit delle divisioni); Progetti; Persone; Comitati.

### M14 Vertice (RTL)

Per ultimo, come deciso. Redditività (ROE, obiettivo 13,55%), crescita di raccolta e impieghi (obiettivo 2,7%), costi e ricavi, capitale e liquidità, qualità del credito della banca, controlli (rilievi gravi aperti delle tre funzioni), successione del vertice (11 posizioni critiche, 4 con successore pronto), clima e reputazione.

## 5. I dati: che cosa manca e che cosa è incoerente

Proposte strutturali (indispensabili per tutti i modelli):

- **D1 Le misure dei KPI di business.** Una sola via per tutti i domini: le misure periodiche (mensili) di ogni KPI dell'unità in `sys_kpi_measurements`, legate alla posizione responsabile e quindi all'unità, invece di una tabella per ogni dominio. In un tenant vero arrivano dal sistema della banca (core banking, datawarehouse) con un'importazione; in RTL, tenant dimostrativo, vanno generate come storia coerente (vedi la scelta che aspetta Enzo).
- **D2 Gli obiettivi mancanti.** Le unità senza obiettivi (antiriciclaggio, compliance, legale, 5 filiali) ricevono gli obiettivi del catalogo del modello di banca, ripulito.
- **D3 Il perimetro nei calcolatori** (sezione 2).
- **D4 Gli obblighi normativi collegati alle posizioni** del tenant, per misurare abilitazioni e formazione obbligatoria del mestiere (IVASS e RUI, MiFID, antiriciclaggio, sicurezza).
- **D5 Progetti con avanzamento e scadenza**, e i processi dell'unità (dal thread dei processi).
- **D6 Le deleghe di delibera del credito**, l'unico dato di dominio senza cui il cockpit dei Crediti non può dire se si delibera nei poteri; si propone come dato di organizzazione (poteri per posizione), non come pratica di credito.

Incoerenze trovate (da correggere nella stessa onda o segnalate al thread «Ripensare il ragionamento della piattaforma»):

- Il conteggio delle certificazioni «scadute» conta i record storici: per la Divisione Retail 208 record contro 7 casi veri. Il cockpit HR in produzione porta lo stesso difetto.
- Certificazioni non pertinenti o non plausibili: `ABA Bank Teller Certificate` (statunitense) per 22 persone, `GDPR Data Protection Officer` per 52 persone su 158, `CFA` per 49.
- Obiettivi non plausibili o doppi: piano strategico e ROE con lo stesso valore 13,55%; due LCR diversi nella stessa divisione; 1.467 addetti per miliardo; ritorni delle campagne al 500-600%; clienti B2B nel marketing di una banca retail da verificare.
- Catalogo dei KPI del modello: 400 voci, 73 senza unità, doppioni, unità in «dollari».
- 76 posizioni di RTL senza requisiti critici (tutte le 16 delle operations, 39 su 67 nelle filiali).
- 25 progetti tutti `ACTIVE` senza avanzamento né data di fine.

## 6. Voci del ciclo

| id | cosa | chi | fatta quando | stato |
|---|---|---|---|---|
| V1 | Misura dello stato in produzione | Claude | `misure/ESITI_20261208.md` | fatta |
| V2 | Questo piano con il catalogo dei 14 modelli | Claude | file su main tramite PR | fatta (in bozza) |
| V3 | Prototipi navigabili dei 14 cockpit con i dati veri di RTL | Claude | pagina allegata nel thread, vista da Enzo | fatto il 2026-12-08: `prototipo/cockpit-backstage.html` (14 ruoli in una pagina con il selettore, italiano e inglese, provata con Playwright su tutte le viste); aspetta lo sguardo di Enzo |
| V4 | Scelta di Enzo sulle misure di business di RTL (D1) | Enzo | risposta sulla scheda | fatto il 2026-12-08 alle 03:50 Roma: scelta C, prima l'import mensile, poi la storia di RTL caricata attraverso l'import |
| V5 | Calcolatori con perimetro (D3) e strumenti delle persone riusati | Claude | API: `GET /v1/cockpit/oggi?ghost=<codice>` risponde per ogni unità; prova di integrazione rossa prima e verde dopo | da fare dopo V3 |
| V6 | Migrazione dei 14 modelli e dei loro strumenti, cockpit agganciati in stato PROTOTIPO | Claude | migrazione provata con la catena intera su copia della produzione; numero dal governatore | da fare dopo l'approvazione dei prototipi |
| V7 | Pagina del Backstage: il cockpit di ogni unità ghost, con «come lo vede» | Claude | anteprima :3023 con login di una persona vera per ruolo | da fare dopo V6 |
| V8a | Import mensile delle misure: `kpi:importa` (JSON o CSV), anteprima e scrittura; senza rotta HTTP (tabella «importato», mandato K, DIF-4), modulo `kpi-measurements` | Claude | prove unitarie viste rosse e poi verdi, prove d'integrazione verdi in CI | scritto il 2026-12-08, 10 prove unitarie verdi; integrazione in CI |
| V8b | Storia di RTL: `db/seeds/storia36/kpi_business/genera_misure.py`, 50 indicatori su 55, 36 mesi, 1.800 misure; 5 esclusi perché si ricavano da dati del tenant | Claude | caricata attraverso l'import su una copia fresca della produzione: anteprima senza scarti, seconda corsa tutta UGUALE, custodia storia36 verde | scritto il 2026-12-08; prova su copia sulla VM da fare |
| V8c | Caricamento in produzione | Claude | backup verificato, anteprima, scrittura, conteggio dal vivo | dopo V8b e dopo il via di Enzo al rilascio |
| V8d | Avanzamento mensile delle misure (il mese appena chiuso) dentro `storia36.sh avanzamento` | Claude | il mese nuovo compare da sé il primo del mese | dopo V8c |
| V9 | Cockpit dei 3 ruoli di Heuresys | Claude | stessi modelli agganciati | dopo V7 |

Non si chiude in questa sessione: V5-V9 (codice, migrazione, anteprima e rilascio). Il rilascio di advanced è in pausa per decisione di Enzo; la PR resterà in bozza finché lui non approva i prototipi.

## 7. Che cosa serve da Enzo

1. Guardare i prototipi (V3) e dire, modello per modello, se i parametri di volo e le squadre sono quelli giusti.
2. Scegliere come avere le misure di business in RTL (V4).
