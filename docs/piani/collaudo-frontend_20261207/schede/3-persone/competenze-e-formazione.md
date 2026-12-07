---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per GESTIONE DELLE PERSONE › Competenze (Mappa, Tassonomia e le cinque Analisi delle competenze) e › Formazione (Panoramica, Formazione obbligatoria, Percorsi formativi, Iniziative formative), con le tavole delle pagine sorelle, il giudizio sulle sovrapposizioni, la conformità bancaria e il confronto con il mercato.
---

# GESTIONE DELLE PERSONE › Competenze e Formazione — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`, le migrazioni in `db/migrations/`. Nei verdetti `data-table-panel.tsx`, `stato-pagina.tsx`, `indicatori-leggibili.tsx` e `semantic-search-panel.tsx` sono in `apps/web/src/components/`, `lib/glossario.ts` in `apps/web/src/`, i testi in `apps/web/src/locales/<lingua>/`; `KGGraphCanvas` è del pacchetto `@heuresys/ui` 1.7.2 pubblicato (`dist/index.mjs:7858-7900`).

Il metro dei due sottogruppi. Per le competenze: chi gestisce le persone di una banca vuole sapere quali competenze ha, dove mancano rispetto a ciò che le posizioni chiedono, come cambiano nel tempo e chi può colmare il vuoto; il catalogo comune (ESCO, 14.031 voci secondo `analytics/skills-graph/page.tsx:46`) serve solo da dizionario, e il tenant ne vede il proprio perimetro (I21, ADR-0043 righe 63, 81, 84). Per la formazione: quanta formazione si fa, chi è in regola con gli obblighi della banca, che cosa è in calendario e se i percorsi portano a un risultato.

## Mappa — /skills

Chi la usa: ogni ruolo del tenant (`skill:read` in `000005_auth_foundation.sql:448, 470, 496, 516, 540, 569`); creare e correggere chiede `skill:create` e `skill:update`. Che cosa dovrebbe decidere: quali competenze ha la banca e chi le ha.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Ricerca semantica | occupazioni e competenze ESCO con «Affinità» | `semantic-search-panel.tsx:45-110` | catalogo comune | due tabelline, codice ISCO |
| Ricerca testuale | codice o nome | `skills/page.tsx:84-95` | catalogo comune + tenant | casella |
| Nuova competenza | modulo chiuso | `skills/_components/skill-forms.tsx:80-200` | tenant (globale solo piattaforma) | pannello |
| Tabella | codice, nome, perimetro (globale o azienda), Modifica | `skills/page.tsx:17-39`, `modules/skills/repository.ts:61-102` | ~14.000 voci impaginate dal server | DataTablePanel |
| Competenza aperta | modifica, sinonimi, legami | `skills/page.tsx:98-106`, `skill-relations.tsx` | una voce | pannelli sopra la tabella |

Giudizio in breve:
- La voce «Mappa» apre «Catalogo skill»: il catalogo comune intero, non la mappa delle competenze della banca (PC-09, ET-10, NV-03).
- Nessun legame con le persone: né chi possiede la competenza, né a che livello, né quali posizioni la chiedono; la riga apre la scheda che ripete le colonne.
- Due caselle di ricerca, codice in prima colonna, «skill» e «tenant» in italiano, «Modifica» anche a chi legge soltanto, sinonimi e legami cancellati con un clic.
- Buono: impaginazione dal server con il totale, moduli chiusi di default, ricerca per significato su ESCO (che il mercato letto non mostra in questa forma).

## Tassonomia — /skill-taxonomy

Chi la usa: ogni ruolo in lettura; scrive solo il mandato di piattaforma (`000199_rbac_g2_residual_permissions.sql`, `modules/skill-families/service.ts:35-42`). Che cosa dovrebbe decidere: in quali famiglie di competenze la banca è forte o scoperta.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Famiglie | codice, nome, descrizione, conteggio | `taxonomy-panels.tsx:51-170`, `modules/skill-families/repository.ts:3` | piattaforma, senza tenant | tabella in una scheda |
| Categorie | codice, nome, famiglia, conteggio, filtro famiglia | `taxonomy-panels.tsx:301-400` | piattaforma, tetto 200 | tabella in una scheda |
| Livelli | grado, codice, nome, descrizione | `taxonomy-panels.tsx:563-609` | scala comune | tabella con nota «l'API espone solo l'elenco» |

Giudizio in breve:
- Una gerarchia a tre livelli mostrata come tre tabelle piatte, senza conteggi d'uso del tenant (ADR-0043 riga 84 la vuole in sola lettura sul perimetro).
- I conteggi accanto ai titoli sono le righe lette (con `?? 0` in attesa) e le categorie si fermano a 200 senza avviso.
- La scala dei livelli non coincide con il glossario («da 1 a 5», `common.json:2476`) né con le sei voci delle evidenze (`000006_user_profiles_and_evidence.sql:240`): da misurare su RTL.
- Buono: comandi di scrittura solo a chi li ha, schede orizzontali, ricerca sul server.

## Analisi delle competenze › Panoramica — /analytics/skills

Chi la usa: i sei ruoli con `analytics:view` (`000057_analytics_permission_seed.sql:21-29`), un capo sulla sua catena. Che cosa dovrebbe decidere: dove la banca è sotto il fabbisogno di competenze.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Intestazione | «Copertura competenze», pastiglia «Ambito TENANT» | `analytics/skills/page.tsx:105-113` | livello di chi guarda | titolo e codice grezzo |
| Carte | evidenze, persone con evidenze, unità con evidenze | `page.tsx:116-141`, `modules/analytics/service.ts:165-190` | persone del perimetro | tre numeri senza confronto |
| Mappa di calore | evidenze per unità e livello dichiarato | `page.tsx:145-162`, `modules/analytics/repository.ts:543-626` | idem | ECharts, valore al passaggio, nessun clic |
| Nota | «non un gap… i requisiti non sono ancora popolati» | `page.tsx:159-161` | — | testo di lavorazione |
| Barre | evidenze per livello | `page.tsx:164-178` | idem | barre |

Giudizio in breve:
- Il nome promette la copertura e la misura conta dichiarazioni (ET-10 grave); la pagina lo ammette con una nota tecnica a video.
- Nessun andamento sui 36 mesi, nessun confronto, nessun segnale; `generatedAt` arriva e non si vede.
- «Copertura» nel glossario è la quota di posizioni con titolare (`common.json:2313-2315`): un nome per due concetti.
- Buono: perimetro applicato dal server (`buildScope`, filtro sulle persone), mappa per unità e livello leggibile in frase e tabella.

## Analisi delle competenze › Competenze per categoria — /analytics/skills-by-category

Chi la usa e che cosa decide: come la Panoramica, sull'asse delle categorie.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Carte | evidenze, persone, categorie toccate | `skills-by-category/page.tsx:117-142` | persone del perimetro | due carte uguali alla Panoramica |
| Mappa di calore | evidenze per categoria e livello | `page.tsx:146-163`, `modules/analytics/repository.ts:662-743` | idem | ECharts, nomi in 160 px |
| Barre | evidenze per categoria, ordinate | `page.tsx:165-179` | idem | barre |

Giudizio in breve:
- È un clone dichiarato della Panoramica (`repository.ts:628-629`): stessa misura, stessa nota, stesse carte. Va unita alla Panoramica con un selettore d'asse.
- Diversa dalla sorella nei dettagli: qui l'intestazione resta durante il caricamento, là no.

## Analisi delle competenze › Grafo delle competenze — /analytics/skills-graph

Chi la usa: chi ha `analytics:view` per la voce (`000555_…sidebar_v7.sql:68`). Che cosa dovrebbe decidere: quali competenze vicine a quelle che mancano la banca ha già (riqualificazione).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Ricerca e salti | competenza di partenza, 1-3 salti | `skills-graph/page.tsx:71-121` | catalogo comune + tenant | casella e pulsanti |
| Carte | nodi, legami dichiarati, legami di appartenenza | `page.tsx:140-156` | vicinato | tre numeri |
| «Grafo» | nodi e archi | `page.tsx:158-172`, `KGGraphCanvas` | vicinato del catalogo | elenco puntato con testi inglesi e codici |

Giudizio in breve:
- Non è un grafo: `KGGraphCanvas` disegna un elenco con «Knowledge graph», «nodes · edges» e i codici SKILL, GROUP, EXPLICIT a 10 px; niente zoom, spostamento, clic.
- È un esploratore del catalogo, senza persone: sta meglio accanto alla Tassonomia, oppure diventa un'analisi delle competenze vicine a quelle scoperte.
- Buono: il limite di tre salti è motivato, lo stato iniziale spiega che cosa fare, la legenda distingue i due tipi di legame.

## Analisi delle competenze › Quote delle competenze per gruppo — /analytics/skills-group-share

Chi la usa: `analytics:view`. Che cosa dovrebbe decidere: in quali gruppi di competenze è concentrato il capitale della banca.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Carte | competenze raggruppate, gruppi, senza gruppo | `skills-group-share/page.tsx:72-97` | competenze tenute da persone del tenant | tre numeri di catalogo |
| Barre | primi 25 gruppi ESCO più «Altri» | `page.tsx:101-118`, `modules/analytics/repository.ts:1132-1239` | idem | barre orizzontali |
| Tabella | gruppo, codice ESCO, numero, quota con due decimali | `page.tsx:120-141` | idem | ripete le barre |

Giudizio in breve:
- Conta tipi di competenza distinti da `sys_user_skills`, non persone e non evidenze come le sorelle: due fonti e due unità nello stesso sottogruppo.
- Un capo o TENANT_ADMIN (livello TEAM) riceve la ripartizione di tutta la banca (`modules/analytics/service.ts:274-276`), non della sua catena.
- Tabella e grafico dicono la stessa cosa; nessun andamento né fabbisogno.

## Analisi delle competenze › Divario di competenze — /insights/skill-gap

Chi la usa: i sei ruoli con `insights:view` (`000083_insights_permission_seed.sql:27-28`), con il perimetro organizzativo sui nomi; ricalcola chi ha `insights:admin`. Che cosa dovrebbe decidere: chi è più lontano dal suo ruolo e che cosa fare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Tabella | persona «Cognome, Nome», ruolo attuale, divario, segmento | `insights/skill-gap/page.tsx:66-120`, `modules/insights/service.ts:550-560` | catena o tenant; valore mascherato alla piattaforma | DataTablePanel ordinata per divario |
| Equità | dichiarazione del controllo di equità | `page.tsx:122-127` | idem | riquadro |
| Ricalcola | punteggi di tutto il perimetro e notifiche | `page.tsx:101-107`, `service.ts:563-582` | perimetro di chi ricalcola | pulsante senza conferma |
| Spiegazione | due fattori pesati, modello, evidenze | `page.tsx:141-190` | una persona | carta sotto la tabella |

Giudizio in breve:
- «Divario» è un indice: 0,7 per la distanza di affinità dal ruolo più 0,3 per la scarsità di evidenze (`service.ts:370-414`), mentre il glossario lo spiega come distanza di livello sulla competenza: il nome e l'aiuto ingannano.
- Non dice quali competenze mancano; le lacune per competenza esistono (`/v1/learning-gaps`) e la loro pagina `/gaps` non ha voce di menu.
- Il ricalcolo riscrive i punteggi e manda le notifiche con un clic; la data del calcolo non si vede; «modello skill-gap-v1» a video.
- Buono: perimetro e mascheratura corretti, «Cognome, Nome», ordine per divario, spiegazione fattore per fattore, evidenze a un clic, dichiarazione di equità. È la pagina più vicina a ciò che chiede ADR-0063.

## Panoramica della formazione — /learning

Chi la usa: ogni ruolo (`learning:read`, `000005_auth_foundation.sql:448, 472, 497, 517, 542, 571`; `000432_r6_people_manager.sql:144`). Che cosa dovrebbe decidere: se la banca forma abbastanza e le persone giuste.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Intestazione | «Catalogo moduli», N moduli di piattaforma e dell'azienda | `learning/page.tsx:77-91` | catalogo comune + tenant | conteggio diviso |
| Scheda «Moduli» | ricerca, nuovo modulo | `page.tsx:109-126` | — | casella e pannello |
| Scheda «Percorsi» | il pannello dei percorsi | `page.tsx:128` | come /learning/paths | doppione |
| Tabella | nome, codice (secondario), durata in minuti, perimetro, Modifica | `page.tsx:19-46` | ~92 moduli (misura nel codice, `page.tsx:63`) | DataTablePanel fuori dalle schede |

Giudizio in breve:
- Una «Panoramica» che è il catalogo: niente ore, completamenti, conformità, calendario, andamento (ET-10, NV-03, PC-04 gravi).
- Le schede non contengono la tabella: scegliendo «Percorsi» si vedono i percorsi e sotto ancora i moduli; la scheda «Percorsi» ripete la voce «Percorsi formativi».
- Tipo, modalità e descrizione arrivano e non si vedono; i filtri dell'API non sono offerti; durata in minuti grezzi.

## Formazione obbligatoria — /learning/mandatory

Chi la usa: `learning:read`, con il perimetro organizzativo (`modules/mandatory-training/service.ts:17-22`). Che cosa dovrebbe decidere: chi non è in regola con gli obblighi formativi e per quando.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Carte | scadute, in scadenza (30 giorni), completate su N, persone | `learning/mandatory/page.tsx:67-77`, `service.ts:23-27` | catena o tenant | quattro numeri |
| Filtri | vista aperte o tutte, stato | `page.tsx:79-99` | idem | due tendine, fuori dall'indirizzo |
| Tabella | persona, unità, corso, tipo, scadenza, giorni, stato | `page.tsx:104-133`, `modules/mandatory-training/repository.ts:59-70` | idem | tabella a mano, tutte le righe |

Giudizio in breve:
- È la pagina più utile del sottogruppo: sintesi in testa, ordine per scadenza, perimetro giusto, «Cognome, Nome», stato in coda.
- Non mostra la norma: l'obbligo non porta il riferimento (IVASS, antiriciclaggio, MiFID, sicurezza sul lavoro), le ore né la periodicità (`packages/shared/src/schemas/mandatory-training.ts:25-39`). La pagina dice «scaduto», non «in regola con quale obbligo»: per una banca è la domanda dell'ispezione. La presenza di corsi con questi titoli su RTL è da misurare (`misura` nei verdetti).
- Manca il tasso di conformità con soglia e andamento, la scomposizione per unità e norma, il sollecito dalla riga; giorni negativi a video; tabella senza pagine.

## Percorsi formativi — /learning/paths

Chi la usa: `learning:read` (`000544_…sql:60`). Che cosa dovrebbe decidere: quali percorsi portano a un risultato e chi li segue.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Carta | titolo, conteggio piattaforma e azienda, ricerca | `learning/_components/learning-paths.tsx:164-200` | catalogo + tenant (tetto 200) | carta sotto un'altra intestazione |
| Tabella | codice, nome, risultato atteso, perimetro, Apri | `learning-paths.tsx:136-162` | idem | EntityTable |
| Percorso aperto | dati e passi in ordine, sposta, togli | `learning-paths.tsx:349-490` | un percorso | elenco con comandi |

Giudizio in breve:
- È lo stesso pannello della scheda «Percorsi» di /learning (doppione dichiarato in `paths/page.tsx:13-15`), con titolo ripetuto.
- Mostra la definizione e non l'uso: niente iscritti, completamenti, durata totale.
- I comandi sui passi compaiono anche sui percorsi di piattaforma, dove l'API risponde 403 (`modules/learning-path-steps/service.ts:36-40`); un passo si toglie senza conferma; il nome di ogni modulo è una chiamata a sé.

## Iniziative formative — /learning/training-initiatives

Chi la usa: la voce chiede `learning:read` (`000306_nessuna_pagina_irraggiungibile.sql:81`), l'elenco `training_initiative:list` (`modules/training-initiatives/routes.ts:24`). Che cosa dovrebbe decidere: quali edizioni sono in calendario, piene o vuote.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuova iniziativa | corso, coorte, date, posti | `training-initiatives/iniziative-forms.tsx:74-127` | tenant | pannello chiuso |
| Tabella | coorte («ND» se manca), inizio, fine, posti, stato, Modifica | `training-initiatives/page.tsx:14-36` | tenant | DataTablePanel |

Giudizio in breve:
- La tabella non dice quale corso si eroga: `moduleId` e il docente arrivano e non si vedono (`training-initiatives.ts:25, 30`); niente iscritti, quindi i «Posti» non dicono quanti sono liberi, mentre l'aiuto del glossario lo promette.
- PEOPLE_MANAGER vede la voce e il pulsante di creazione ma non ha `training_initiative:list` (`000432_r6_people_manager.sql:127-128, 144, 150`): al posto dell'elenco riceve un errore.
- Filtri dell'API non offerti, «schedulata», tre nomi per la stessa cosa (iniziativa, sessione di erogazione, edizione).

## Le pagine sorelle insieme (B5)

### Competenze

| | Mappa | Tassonomia | Panoramica | Per categoria | Grafo | Quote per gruppo | Divario |
|---|---|---|---|---|---|---|---|
| natura | catalogo comune + tenant | tassonomia di piattaforma | aggregato di evidenze | clone della Panoramica | esploratore del catalogo | aggregato di catalogo | indice per persona |
| perimetro | nessuno (tutto il catalogo) | nessuno (piattaforma) | persone del livello di chi guarda | idem | catalogo | tenant anche per TEAM | catena o tenant, mascherato alla piattaforma |
| fonte delle competenze | `sys_skills` | famiglie, categorie, livelli | evidenze dichiarate | evidenze dichiarate | legami del catalogo | `sys_user_skills` | affinità di ruolo e numero di evidenze |
| unità contata | voci | voci | evidenze | evidenze | nodi e archi | tipi di competenza | punti su 100 |
| ossatura | DataTablePanel con moduli | tre schede di tabelle | tre carte, mappa, barre | tre carte, mappa, barre | ricerca, tre carte, elenco | tre carte, barre, tabella | tabella, equità, spiegazione sotto |
| sintesi, tendenza, eccezioni | no, no, no | no, no, no | conteggi, no, no | conteggi, no, no | no, no, no | conteggi, no, no | no, no, sì (ordine per divario) |
| intestazione in caricamento | sì | sì | no | sì | sì | no | sì |
| titolo contro voce | «Catalogo skill» / «Mappa» | «Tassonomia Competenze» / «Tassonomia» | «Copertura competenze» / «Panoramica» | uguale | uguale | «… (classificazione ESCO)» | uguale |

PC-03: il sottogruppo non è armonico. Tre pagine (Mappa, Tassonomia, Grafo) sono cataloghi comuni senza persone, due (Panoramica e Per categoria) sono la stessa misura su due assi, una (Quote) usa un'altra fonte e un'altra unità, una sola (Divario) lavora sulle persone con nomi e spiegazione. Le sovrapposizioni: Panoramica e Per categoria sono una pagina sola; Mappa, Tassonomia e Grafo sono tre viste dello stesso catalogo comune e ne basterebbe una, in amministrazione, con la vista d'uso del tenant qui (I21, ADR-0043 righe 81 e 84); il Divario ha una sorella orfana più precisa, `/gaps` (lacune per competenza), senza voce. ET-05 ed ET-12: «evidenza», «competenza dichiarata» e «competenza» per la stessa cosa; «copertura» e «divario» con due significati fra pagine e glossario. SP-05: l'intestazione in caricamento c'è in quattro pagine e manca in due. NV-02: «Analisi delle competenze» e le voci di più parole vanno con le iniziali maiuscole.

### Formazione

| | Panoramica della formazione | Formazione obbligatoria | Percorsi formativi | Iniziative formative |
|---|---|---|---|---|
| natura | catalogo dei moduli | coda di scadenze per persona | catalogo dei percorsi | calendario delle edizioni (in tabella) |
| perimetro | catalogo comune + tenant | catena o tenant | catalogo comune + tenant | tenant |
| ossatura | DataTablePanel con schede che non contengono la tabella | quattro carte, filtri, tabella a mano | carta con titolo e tabella | DataTablePanel con modulo |
| sintesi in testa | no | sì | no | no |
| tendenza | no | no | no | no |
| il corso si chiama | modulo | Corso | Modulo formativo | (non mostrato) |
| titolo contro voce | «Catalogo moduli» / «Panoramica della formazione» | uguale | uguale, ripetuto nella carta | uguale |
| chi non può aprirla | nessuno | nessuno | nessuno | PEOPLE_MANAGER (errore) |

PC-03 e PC-04: solo Formazione obbligatoria ha l'ossatura sintesi → dettaglio; la «Panoramica» non riassume le sorelle, è il catalogo. Percorsi compare due volte (voce propria e scheda della Panoramica). ET-05: il corso ha tre nomi. Formazione obbligatoria e conformità bancaria: la pagina non può mostrare IVASS, antiriciclaggio, MiFID o sicurezza sul lavoro perché l'assegnazione obbligatoria non porta la norma, le ore né la periodicità; è il difetto più serio del sottogruppo per un cliente del credito (classe nuova `obbligo-senza-norma`).

## Confronto con il mercato (B6)

Ricerche del 2026-12-07: due per Competenze, due per Formazione. Si cita solo ciò che gli estratti dei risultati dicono.

- Competenze, Workday Skills Cloud: la pagina del prodotto descrive un'ontologia di oltre 73.000 competenze «mappate per rivelare le relazioni nella forza lavoro», una matrice a colori delle competenze della forza lavoro con i divari e, per i responsabili, opportunità e rischi in ordine di priorità (https://www.workday.com/en-us/products/human-resource-management/skills-cloud.html; datasheet https://www.workday.com/content/dam/web/en-us/documents/datasheets/workday-skills-cloud-datasheet-enus.pdf, che parla di un'intelligenza che individua divari, talenti e mobilità interna). Le cifre di esito sono del fornitore. Noi abbiamo il catalogo e conteggi di dichiarazioni; ci mancano la matrice sul fabbisogno, le priorità e la mobilità.
- Competenze, SAP SuccessFactors Talent Intelligence Hub: separa la Attributes Library dell'organizzazione, con scale di padronanza per tipo e storia delle valutazioni, dal Growth Portfolio della persona; le competenze dedotte dall'intelligenza artificiale restano da confermare prima di essere usate (https://learning.sap.com/courses/sap-successfactors-platform-administration/understanding-talent-intelligence-hub). Noi non abbiamo la libreria del tenant presa dal catalogo comune; abbiamo, e loro non mostrano in questa forma, la ricerca per significato su ESCO e un divario per persona con regola trasparente e dichiarazione di equità.
- Formazione, SAP SuccessFactors Learning: il responsabile ha un cruscotto della squadra con le voci in ritardo, i solleciti e un indicatore di conformità del piano (KBA 3574192 e 3692248, https://userapps.support.sap.com/sap/support/knowledge/en/3574192, https://userapps.support.sap.com/sap/support/knowledge/en/3692248). Noi abbiamo le scadute in testa, senza sollecito né indicatore di conformità.
- Formazione, Workday Learning: assegnazioni richieste con scadenza da campagne e iscrizioni di massa, «Required for You» per la persona, rapporto del responsabile con scadenze, completamenti e ritardi, ripetizione periodica automatica (guida https://doc.workday.com/workday-education/en-us/course-manuals/learning-for-administrators/administer-learning.html; guide di ateneo https://hr.wisc.edu/hr-guides/for-hr-professionals/overview-of-the-learning-management-system-in-workday-for-employees/ e https://hr.virginia.edu/manager-essentials, esempi di configurazione). Noi non abbiamo la periodicità dell'obbligo, la campagna né l'iscrizione della squadra; le edizioni non dicono nemmeno il corso.
