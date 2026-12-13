# Criteri di giudizio del frontend di Heuresys

Lista viva dei criteri con cui si giudica ogni pagina, ogni sezione e ogni dato del frontend di heuresys-advanced. La usa la skill `collaudo-frontend` nel processo B (collaudo dal codice) e nel processo C; il processo A ne usa gli identificativi per classificare ciò che trova. La lista non si consulta a campione: nel processo B ogni criterio si applica a ogni pagina del perimetro, e dove non si applica si scrive perché.

Criteri attivi: 165

Ultimo aggiornamento: 2026-12-13 (MK-08, MK-09, MK-10, AC-06, AC-07, AC-08, AC-09 dal thread «Riscrivere la landing page di Heuresys»; prima versione il 2026-12-07, thread «Estendere la skill di collaudo del frontend»; NV-07 affinato e NV-09, NV-10, NV-11 nuovi dal thread «Proporre una navigazione coerente fra pagine»; PC-11 e PC-12 nuovi dal thread «Limitare Il mio spazio ai dati dell'utente»).

## Come è fatto un criterio

Ogni criterio ha un identificativo `XX-NN` che non si riusa mai (due lettere di famiglia, due cifre), un titolo, e quattro campi:

- **Domanda:** la domanda verificabile, a cui si risponde sì o no guardando il codice, il dato o la pagina.
- **Difetto tipico:** un esempio concreto, se possibile visto in Heuresys, con la pagina.
- **Nel codice:** dove facoltativo, il segnale che nel sorgente fa sospettare il difetto (serve al processo B).
- **Origine:** chi lo ha posto e quando (Enzo, coordinatore, un collaudo, un documento del repo), con la data.

Un criterio può rimandare a una regola già scritta nel repo (R1-R7 di `docs/kb/xtras/INTERFACCE_INTELLIGENTI.md`, Q1-Q10 di `docs/piani/PIANO_interfacce_20261103.md`, C1-C15 di `docs/piani/PIANO_interfaccia-sistematica_20261111.md`, K01-K34 di `docs/piani/forense-frontend_20261123/classi-difetti.md`): la regola resta la fonte, il criterio la rende una domanda da fare a ogni pagina.

## Come la lista impara

1. **Una classe di difetto nuova diventa un criterio.** Ogni collaudo, di qualunque processo, che trova un difetto che nessun criterio copre aggiunge un criterio nella famiglia giusta, con l'esempio e la pagina in cui l'ha visto, e una riga nel registro delle aggiunte in fondo. Se nessuna famiglia va bene, se ne apre una nuova con due lettere nuove.
2. **Ogni rilievo di Enzo diventa un criterio**, anche quando arriva fuori da un collaudo (in chat, in un thread, su una schermata): chi lo riceve lo scrive qui nella stessa sessione, con la data e le sue parole essenziali nell'origine. Se il rilievo precisa un criterio esistente, si corregge quello e si annota l'origine nuova.
3. **Un criterio che sbaglia si affina, non si cancella.** Se ha prodotto falsi rilievi, si riscrive la domanda e si annota il perché nel registro. Si ritira solo con il sì di Enzo: si lascia il titolo con «RITIRATO il <data>: <ragione>» e l'identificativo non si riusa.
4. **La riga «Criteri attivi» si aggiorna a ogni aggiunta**, e il controllo la confronta con il conto vero: `python3 scripts/qa-web/check_criteri.py` esce 0 solo se ogni criterio ha i campi obbligatori, gli identificativi sono unici, il conto coincide e ogni riga del registro nomina un criterio che esiste.
5. **Le aggiunte si depositano** nella stessa PR del rapporto del collaudo, o in una PR propria `docs(qa): criteri …` se il collaudo non ne apre una. Una aggiunta che resta solo nella sessione è persa.

---

## PC — Perimetro e contesto

### PC-01 · Il gruppo decide il perimetro
- **Domanda:** ogni dato della pagina appartiene al perimetro che il suo gruppo e sottogruppo della barra laterale dichiarano (DASHBOARD e Contesti: l'azienda o il contesto; La mia area: la persona collegata; Organizzazione: la struttura)?
- **Difetto tipico:** Panoramica (gruppo DASHBOARD) con il riquadro «Il tuo ambito in cifre», che mescola dati generali e dati della persona collegata.
- **Nel codice:** chiamate `/v1/me/*` o filtri su `useAuth().user` dentro una pagina del gruppo Dashboard o Contesti.
- **Origine:** Enzo, 2026-12-07.

### PC-02 · Una sezione, un perimetro dichiarato
- **Domanda:** ogni sezione dice a quale perimetro si riferisce (tenant, sede, divisione, unità, catena, persona) e tutti i suoi numeri sono di quel perimetro?
- **Difetto tipico:** un riquadro conta l'organico di tutto il tenant mentre quello accanto calcola le uscite della sola catena di chi guarda, senza dirlo.
- **Nel codice:** due `useQuery` della stessa sezione con parametri di perimetro diversi (`tenantId` in una, `unitId` o `me` nell'altra).
- **Origine:** Enzo, 2026-12-07.

### PC-03 · Pagine sorelle armoniche
- **Domanda:** le pagine dello stesso sottogruppo mostrano contenuti coerenti e strutturati allo stesso modo, ognuna sul proprio perimetro, senza mischiare dati generali e particolari?
- **Difetto tipico:** «Contesto HRMS» come pagina a sé, mentre gli altri contesti (Generale, Sede Centrale, CEO Staff, Divisioni, Direzioni, Filiali) non hanno una sezione Risorse Umane sul proprio perimetro.
- **Nel codice:** pagine sorelle che non condividono un componente di ossatura e montano sezioni diverse.
- **Origine:** Enzo, 2026-12-07.

### PC-04 · Ossatura comune: sintesi, tendenza, eccezioni, dettaglio
- **Domanda:** le pagine dello stesso gruppo seguono nello stesso ordine la sequenza sintesi, tendenza, eccezioni, dettaglio?
- **Difetto tipico:** una pagina di contesto si apre con la tabella delle unità, la sorella con i grafici, la terza con un elenco di persone.
- **Origine:** coordinatore, 2026-12-07.

### PC-05 · Le parti tornano al tutto
- **Domanda:** quando una pagina scompone un totale (sedi, divisioni, fasce), la somma delle parti coincide con il totale mostrato altrove, oppure la pagina dice che cosa resta fuori e perché?
- **Difetto tipico:** Sede Centrale 91 e Filiali 67 devono dare le 158 persone del Contesto Generale; se le divisioni sommano 150, le 8 senza unità vanno dichiarate.
- **Origine:** Claude, 2026-12-07.

### PC-06 · Il perimetro di chi guarda
- **Domanda:** il numero rispetta il tenant, la catena e il ruolo di chi guarda (invarianti I16-I22: un capo vede la sua catena e non le sorelle, i mandati HR vedono il tenant, un mandato di piattaforma vede i tenant con il filtro Tenant)?
- **Difetto tipico:** un responsabile di filiale vede il turnover dell'intera banca in una pagina che dovrebbe mostrare la sua filiale.
- **Nel codice:** repository che non applica lo scope (`apps/api/src/lib/scope/`) o pagina che passa un `tenantId` dalla richiesta.
- **Origine:** coordinatore, 2026-12-07; CLAUDE.md di advanced, I16-I22.

### PC-07 · Il perimetro si legge a colpo d'occhio
- **Domanda:** in cima alla pagina o alla sezione si legge di che cosa parla (perimetro, quante persone, a che data), senza dedurlo dai numeri?
- **Difetto tipico:** una pagina di divisione che non dice quale divisione né quante persone comprende.
- **Origine:** Claude, 2026-12-07.

### PC-08 · Una pagina per un contesto, un contesto per una pagina
- **Domanda:** ogni contesto del sottogruppo ha la sua voce e la sua pagina, e nessuna pagina ospita due contesti?
- **Difetto tipico:** la Sede Centrale (Milano e Centro Operativo di Assago) non aveva una voce: i suoi dati erano dispersi fra Contesto Generale e Divisioni.
- **Origine:** Enzo, 2026-12-07.

### PC-09 · Un catalogo dice che cosa usa il tenant
- **Domanda:** una pagina che mostra un catalogo comune (famiglie e ruoli di mansione, modelli operativi, processi del modello) dentro il perimetro del tenant dice quali voci il tenant usa davvero, con quante posizioni o persone, e tiene il resto del catalogo in una scheda a parte?
- **Difetto tipico:** in Struttura le famiglie di mansione sono quelle di piattaforma, senza tenant, e i ruoli uniscono catalogo comune e ruoli del tenant: chi guarda RTL vede il catalogo di tutti (/job-catalog); i modelli operativi sono l'elenco intero, senza dire quale ha scelto il tenant (/organization/operating-models).
- **Nel codice:** repository senza filtro `tenant_id` sulla tabella del catalogo, `UNION` fra catalogo comune e righe del tenant senza una colonna d'uso, nessun conteggio delle posizioni collegate.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Struttura (/job-catalog, /organization/operating-models).

### PC-10 · Una voce personale mostra la persona, non il tutto
- **Domanda:** una voce del gruppo IL MIO SPAZIO che parla della persona collegata («La mia posizione», «Il mio team») mostra solo ciò che la riguarda (la sua catena, la sua posizione, chi le riporta), invece di rimandare a una pagina del tenant intero?
- **Difetto tipico:** «La mia posizione» rimandava all'organigramma completo di Organizzazione › Struttura, con la propria unità solo evidenziata fra decine di riquadri (/me/org-chart, rimando del 5/12).
- **Nel codice:** una pagina `/me/*` fatta di un solo `redirect()` verso una pagina di un altro gruppo, o che monta la vista completa di un contesto (per esempio `VistaOrganigramma`) senza ridurla alla persona.
- **Origine:** Enzo, 2026-12-07 19:07 UTC, thread «Rifare la pagina La mia posizione»: «ci vuole una pagina che si ispira a quella ma che contiene solo i dati relativi alla persona loggata [...] riprodurre l'organigramma completo non ha senso».

### PC-11 · Il mio spazio è solo della persona collegata
- **Domanda:** in ogni pagina, sottogruppo e scheda del gruppo IL MIO SPAZIO, ogni dato mostrato o gestito riguarda il dominio e il perimetro della persona collegata (i suoi dati, il suo lavoro da fare, le sue squadre, le scelte che fa per sé), e ogni elenco da cui sceglie è quello della sua azienda e non il catalogo di tutti?
- **Difetto tipico:** «La mia posizione» apre l'organigramma di tutto il cliente (/me/org-chart); «Occupazioni compatibili» ha una ricerca libera in tutto il catalogo ESCO che non parla della persona (/me/matching); un mandato di piattaforma sceglie la posizione obiettivo, il percorso o la competenza fra quelle di tutti i clienti (/me/career/target, /me/learning/catalogue, /me/skills/self-assessment); «Il mio team» scarica la rubrica dell'intera azienda per scrivere i nomi della squadra (/me/team).
- **Nel codice:** sotto `app/(authenticated)/me/` una chiamata che non è `/v1/me/*` (`/v1/positions`, `/v1/skills`, `/v1/learning-paths`, `/v1/matching/search`), un rimando a una pagina di governo, un componente condiviso che legge il perimetro di chi guarda (`useRubrica`, organigramma), un servizio che per `PLATFORM_ADMIN` toglie il filtro del tenant anche sulle rotte personali.
- **Origine:** Enzo, 2026-12-07 19:11 UTC, thread «Limitare Il mio spazio ai dati dell'utente»: «in quel gruppo e nei suoi sottogruppi i dati da gestire e presentare sono solo quelli che riguardano il dominio e il perimetro dell'utente loggato, altrimenti non ha senso chiamarlo IL MIO SPAZIO».

### PC-12 · Una proposta di carriera è una crescita
- **Domanda:** ogni posizione, percorso, ruolo o occupazione che la pagina propone alla persona collegata come sviluppo porta a una crescita professionale e retributiva rispetto alla sua posizione attuale (fascia, livello, ruolo superiore), e dice il motivo, la distanza, il salto di livello e di retribuzione (con la riservatezza dovuta) e il primo passo da fare? La mobilità orizzontale compare solo ai livelli medio-bassi e con un beneficio dichiarato; a chi guida una divisione, una direzione o lo staff della Direzione Generale si propongono solo il ruolo superiore, i bacini di successione in cui è candidato e una rotazione solo se è una tappa esplicita verso l'alto.
- **Difetto tipico:** a un Responsabile di Divisione «Obiettivo di carriera» propone dieci posizioni compatibili tutte in fasce inferiori alla sua e, come «passo 1 del tuo percorso», il Cassiere (/me/career/target); i passi dei percorsi puntano a posizioni non più attive.
- **Nel codice:** candidati scelti per sola somiglianza di profilo (`embedding <=>`) o per appartenenza a un percorso, senza confronto della fascia (`sys_position_compensation_profiles.compensation_band_id`), della seniority del ruolo o del riporto con la posizione della persona; passi di percorso senza filtro `position_is_active` né ordine rispetto al passo della persona.
- **Origine:** Enzo, 2026-12-07 20:51 e 20:54 UTC, thread «Limitare Il mio spazio ai dati dell'utente»: «all'utente loggato devono essere messe in relazioni percorsi di carriera e sviluppi professionali che puntino ad un livello superiore di quello che ha già» e «muovere, spostare, proporre carriere allo user loggato ha senso solo se c'è una corrispondente crescita professionale e retributiva».

## VD — Verità del dato

### VD-01 · Lo stesso numero ovunque
- **Domanda:** un numero mostrato in più pagine (organico, posizioni, uscite) è identico ovunque, a parità di perimetro e data?
- **Difetto tipico:** 158 persone in Panoramica, 167 in Persone, 160 nei Contesti.
- **Nel codice:** la stessa misura calcolata da query diverse in moduli diversi invece che da un calcolatore unico.
- **Origine:** coordinatore, 2026-12-07; R5 e R7.

### VD-02 · Data e fonte visibili
- **Domanda:** chi guarda vede quando è stato calcolato il dato e da dove viene (anagrafica, presenze, agente), e quindi quanto è fresco?
- **Difetto tipico:** un indicatore di rischio di uscita senza data né fonte: non si sa se è di oggi o di tre mesi fa.
- **Origine:** coordinatore, 2026-12-07.

### VD-03 · Zero, mancante, rotto: tre cose diverse
- **Domanda:** uno zero vuol dire davvero zero? Un dato mancante si mostra come mancante con il motivo, e un calcolo fallito come errore?
- **Difetto tipico:** «0 posizioni critiche» quando la tabella delle successioni non è popolata per quel perimetro.
- **Nel codice:** `?? 0`, `|| 0`, `Number(x) || 0`, `data?.length ?? 0` su dati che possono non esserci.
- **Origine:** coordinatore, 2026-12-07.

### VD-04 · Il dato è credibile
- **Domanda:** il valore è plausibile per il tenant, per l'industria e per chi guarda (giorni, importi, percentuali, età, durate)?
- **Difetto tipico:** «794 giorni di ferie residui» su /me/analytics; compensi orari implausibili in /analytics/overtime; percentuali oltre 100.
- **Origine:** QA forense del 2026-11-06 (G-6) e classe K11 del 2026-11-23.

### VD-05 · Unità e base dichiarate
- **Domanda:** ogni numero dice che cosa conta e in che unità (persone, FTE, euro, giorni, ore), e ogni percentuale dice su quale base?
- **Difetto tipico:** «Turnover 12» senza dire se sono persone o punti percentuali, né su quale organico medio.
- **Origine:** Claude, 2026-12-07.

### VD-06 · Il periodo è dichiarato e uguale per le misure affiancate
- **Domanda:** ogni misura di flusso (uscite, assunzioni, assenze, straordinari) dichiara il periodo, e le misure affiancate usano lo stesso periodo?
- **Difetto tipico:** uscite degli ultimi 12 mesi accanto alle assunzioni dell'anno in corso, senza che si legga; pagine sorelle con finestre di periodo diverse (il ciclo di vita da 3 a 36 mesi, i turni da 1 a 12 mesi).
- **Origine:** Claude, 2026-12-07. Affinato dal collaudo B del 2026-12-07 (pagine sorelle di GESTIONE DELLE PERSONE).

### VD-07 · Coerente con l'industria del tenant
- **Domanda:** contratti, competenze, ruoli e processi mostrati sono quelli dell'industria del tenant (per RTL Bank: credito)?
- **Difetto tipico:** CCNL Commercio dentro una banca; competenze di altre industrie assegnate a persone di RTL.
- **Origine:** classe C10 del 2026-11-11; invariante I21.

### VD-08 · Colonne e campi pieni
- **Domanda:** nessun campo è vuoto in modo sistematico; se il dato non esiste, il campo non si mostra e la lacuna diventa un segnale?
- **Difetto tipico:** /compensation-intelligence con la motivazione vuota in 116 raccomandazioni su 116; /gaps con posizione e livelli vuoti in tutte le 270 lacune.
- **Origine:** giro qa-web del 2026-11-06 (Q-2, Q-3); classi C9 e K24.

### VD-09 · Nessun residuo di prova
- **Domanda:** la pagina è libera da dati di collaudo, utenze di prova e testi tecnici di prova?
- **Difetto tipico:** «ZZZ Link E2E», «Fascicolo di prova», 37 documenti E2E su 189 in /content.
- **Origine:** QA forense del 2026-11-06 (G-3, G-5).

### VD-10 · Il totale lo calcola il server su tutto l'insieme
- **Domanda:** totali, medie e ordinamenti sono calcolati dall'API su tutto l'insieme del perimetro, non dal browser sulle righe caricate?
- **Difetto tipico:** /positions e /users fermi a 50 righe con 312 e 167 dichiarate; una tendina «Posizione» con 51 voci.
- **Nel codice:** `.slice(0, 50)`, `limit=50` senza totale, `reduce` o `sort` sulle righe di una pagina; nel servizio `total: items.length` dopo una query con `LIMIT` (il «totale» è il numero delle righe lette).
- **Origine:** QA forense del 2026-11-06 (G-4); R5. Affinato dal collaudo B del 2026-12-07 (/admin/dati-di-riferimento: `LIMIT 50` e `total: items.length`).

### VD-11 · Date valide e coerenti
- **Domanda:** ogni data è valida, in forma italiana, e coerente con le altre (inizio prima della fine, scadenza dopo l'iscrizione)?
- **Difetto tipico:** «Invalid Date» su /me/career; inizio uguale a fine nelle raccomandazioni retributive; scadenze prima dell'iscrizione nei corsi.
- **Nel codice:** `new Date(x)` su stringhe non ISO, `toLocaleDateString()` senza `it-IT`, assenza di controllo `isNaN`.
- **Origine:** giro qa-web del 2026-11-06 (Q-8, Q-2); classe K11.

### VD-12 · Niente righe doppie
- **Domanda:** nessuna entità compare due volte nello stesso elenco, salvo che la ripetizione abbia un senso dichiarato?
- **Difetto tipico:** corsi ripetuti in /learning e voci doppie in /job-catalog.
- **Nel codice:** `JOIN` senza `DISTINCT` o chiave di raggruppamento; unione di cataloghi globali e del tenant senza deduplicare.
- **Origine:** giro qa-web del 2026-11-06 (Q-6); classe K11.

### VD-13 · Il raggiungimento rispetta polarità e fonte
- **Domanda:** una percentuale di raggiungimento di un obiettivo o di un indicatore tiene conto del verso (dove meno è meglio, come assenze, tempi o errori, il calcolo si rovescia) e legge il valore reale dalle misure del periodo, non da un campo importato e fermo?
- **Difetto tipico:** il raggiungimento degli indicatori è la media di valore reale diviso obiettivo per cento, con il valore reale preso dai metadati di importazione e nessuna polarità: un indicatore di assenze sopra l'obiettivo risulta «raggiunto oltre il 100%» (/analytics/kpi).
- **Nel codice:** `actual / target * 100` senza una colonna di verso (`polarity`, `direction`, `higher_is_better`); valori letti da `metadata #>> '{legacy,…}'`.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Prestazioni e talento (/analytics/kpi).

### VD-14 · La previsione dichiara metodo, orizzonte, incertezza e base
- **Domanda:** una previsione o uno scenario dice come è calcolato (metodo o modello), per quale orizzonte, con quale incertezza (intervallo, accuratezza) e su quale base storica, e chi o che cosa l'ha prodotto e quando?
- **Difetto tipico:** le previsioni si presentano come modelli del cliente letti dagli agenti, ma sono valori importati e congelati, e l'accuratezza che l'API porta non si vede (/analytics/predictions); ipotesi, leve, orizzonte e fonti di uno scenario arrivano dall'API e la pagina li scarta (/scenarios).
- **Nel codice:** campi `accuracyMetrics`, `horizon`, `assumptions`, `sources` nello schema della risposta e assenti dal componente; previsioni lette da una tabella di importazione senza data di calcolo.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Analisi (/analytics/predictions, /scenarios).

### VD-15 · Vigente è ciò che il server applica
- **Domanda:** lo stato che la pagina mostra come in vigore (un permesso concesso, una regola accesa, un'impostazione) è quello che il server applica davvero, compresi ritiri, interruttori dell'ambiente e regole di livello superiore, e non solo quello scritto in una tabella di configurazione?
- **Difetto tipico:** la matrice dei ruoli mostra come concessi anche i permessi ritirati, che la cache dei permessi esclude (/admin/roles); la pagina del secondo fattore mostra la sola regola del tenant, mentre al login decidono tre interruttori insieme (/admin/mfa-policy).
- **Nel codice:** la query della pagina senza i filtri del servizio che applica (`revoked_at IS NULL`, `retired_at IS NULL` in `modules/auth/cache-loader.ts`); interruttori letti in `config/env.ts` o in una libreria del login che la pagina non legge.
- **Origine:** collaudo B del 2026-12-07, gruppo SICUREZZA E CONFORMITÀ (/admin/roles, /admin/mfa-policy).

### VD-16 · Il confronto tiene conto del calendario
- **Domanda:** una soglia, un segnale o un confronto su una grandezza che matura o si consuma durante l'anno (ferie, budget, ore, obiettivi) confronta il dato con la quota attesa a oggi, e non con un numero fisso valido in ogni mese?
- **Difetto tipico:** il segnale sulle ferie avvisa sopra i venti giorni da godere in qualunque mese, così a gennaio quasi tutti risultano «tanti» e a novembre il segnale arriva tardi (/me/time-off).
- **Nel codice:** soglie numeriche fisse nelle lenti del quadro (`modules/quadro/lenti.ts`, `v > 20`) senza il mese corrente o la data di maturazione.
- **Origine:** collaudo B del 2026-12-07, gruppo IL MIO SPAZIO (/me/time-off).

## VA — Valore e intelligenza

### VA-01 · La domanda di lavoro
- **Domanda:** si sa scrivere in una riga quale domanda di un HR Director, di un capo o della persona risponde la sezione? Se non si sa, la sezione non serve.
- **Difetto tipico:** un riquadro «Unità: 42» che non risponde a nessuna domanda di gestione.
- **Nel codice:** manca il commento in testa alla pagina con chi la usa e che cosa ci decide (rito di progettazione di INTERFACCE_INTELLIGENTI.md).
- **Origine:** coordinatore, 2026-12-07; rito di progettazione del 2026-11-10.

### VA-02 · Utile per gestire o per prevedere
- **Domanda:** il dato ha una vera utilità per gestire o per prevedere, o è solo un conteggio che non aggiunge valore?
- **Difetto tipico:** l'età media dell'organico da sola, senza distribuzione per fasce né pensionamenti attesi.
- **Origine:** Enzo, 2026-12-07.

### VA-03 · Il confronto che dà senso
- **Domanda:** accanto al valore c'è un termine di confronto: il periodo prima, la media, la soglia, l'obiettivo, il pari ruolo o la pari unità?
- **Difetto tipico:** «Assenze: 4,2%» senza dire se è tanto o poco rispetto al trimestre precedente o alle altre filiali.
- **Origine:** coordinatore, 2026-12-07.

### VA-04 · La tendenza nel tempo
- **Domanda:** l'indicatore mostra l'andamento? RTL ha 36 mesi di storia: un dato senza andamento la spreca.
- **Difetto tipico:** l'organico di oggi senza la curva degli ultimi 12 o 36 mesi.
- **Origine:** coordinatore, 2026-12-07.

### VA-05 · L'anomalia con il perché e la proposta
- **Domanda:** quando qualcosa è fuori norma, la pagina dice che cosa è anomalo, perché e che cosa propone di fare?
- **Difetto tipico:** una cella rossa senza spiegazione né azione; il perché del rischio di una persona dato come numeri normalizzati, con un fattore mancante che diventa 0 e nessuna azione proposta (/insights).
- **Origine:** coordinatore, 2026-12-07; ADR-0063. Affinato dal collaudo B del 2026-12-07 (/insights).

### VA-06 · Dati sommersi portati in superficie
- **Domanda:** la pagina mostra almeno una cosa che non si vedrebbe guardando l'anagrafica (rischi di uscita, posizioni critiche senza successore pronto, concentrazioni di straordinari, scadenze di conformità, carichi squilibrati)?
- **Difetto tipico:** una pagina di sintesi che elenca solo conteggi; la piattaforma sembra una scatola vuota.
- **Origine:** Enzo, 2026-12-07.

### VA-07 · La scomposizione che trova il punto
- **Domanda:** il totale si apre per le dimensioni che contano (unità, sede, fascia d'età, anzianità, genere, ruolo) per vedere dove sta il problema e quali fattori lo spiegano?
- **Difetto tipico:** turnover del tenant senza poter vedere che è concentrato in due filiali e nei primi due anni di anzianità.
- **Origine:** Claude, 2026-12-07; confronto con Workday People Analytics (fattori principali, rischi e opportunità).

### VA-08 · Priorità per impatto
- **Domanda:** quando la pagina elenca più problemi o segnali, li ordina per impatto e urgenza, e lo dice?
- **Difetto tipico:** segnali in ordine alfabetico, con la posizione critica scoperta in fondo.
- **Origine:** Claude, 2026-12-07.

### VA-09 · Proiezione e scenario
- **Domanda:** dove il tema lo consente (organico, costo, pensionamenti, successioni) la pagina mostra una proiezione o porta a uno scenario what-if sullo stesso perimetro?
- **Difetto tipico:** pensionamenti dei prossimi 3 anni assenti dalla sintesi dell'organico.
- **Origine:** Claude, 2026-12-07; ADR-0063 (scenari what-if).

### VA-10 · Densità informativa
- **Domanda:** lo spazio occupato è proporzionato all'informazione data? Un riquadro grande dice più di un numero?
- **Difetto tipico:** quattro riquadri che occupano mezzo schermo per mostrare quattro conteggi senza confronto né tendenza.
- **Origine:** Claude, 2026-12-07.

### VA-11 · Ciò che non serve si toglie
- **Domanda:** ogni dato a video serve ad almeno una decisione? Quelli che non servono sono stati tolti o spostati nel dettaglio?
- **Difetto tipico:** colonne con data di creazione e identificativo in una tabella di gestione.
- **Origine:** Enzo, 2026-12-07; R2.

### VA-12 · Il dato porta all'azione
- **Domanda:** da un segnale si arriva in un clic al posto dove si agisce (la persona, la posizione, il processo, la richiesta)?
- **Difetto tipico:** «7 posizioni critiche senza successore» che non si apre sull'elenco delle sette.
- **Origine:** Claude, 2026-12-07.

### VA-13 · Ciò che l'API calcola arriva a video
- **Domanda:** ogni campo che l'API calcola o restituisce per questa pagina (conteggi, date di calcolo, avvisi, filtri accettati) è mostrato o usato dalla pagina, oppure è tolto dall'API perché non serve?
- **Difetto tipico:** l'API dell'organigramma calcola per ogni unità posizioni e scoperte e il numero delle posizioni senza riporto, e il disegno li scarta (/organization/org-chart); `generatedAt` arriva e non si mostra (/analytics/org-network); la data di assegnazione del RACI arriva e non si vede (/process-owner); filtri che l'API accetta e che la pagina non offre (/positions, /job-catalog).
- **Nel codice:** confrontare il tipo della risposta in `packages/shared` o il `return` del servizio con i campi che il componente legge; una funzione di adattamento (`aBlocchi`, `map`) che copia solo una parte dei campi; parametri di query letti dal servizio e mai scritti dalla pagina.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE (/organization/org-chart, /analytics/org-network, /process-owner e altre 13 pagine).

### VA-14 · Piano con consuntivo e linea di oggi
- **Domanda:** dove la pagina mostra un piano (progetto, attività, scadenze, Gantt), mostra accanto il consuntivo (avanzamento vero, date effettive, ritardo) e la linea di oggi, così che si veda subito che cosa è in ritardo?
- **Difetto tipico:** il Gantt e le scadenze dei progetti mostrano solo le date pianificate: nessuna barra di avanzamento, nessuna data effettiva, nessuna linea di oggi, nessun conteggio dei progetti in ritardo (/projects, /tenant-projects, /dashboard/projects).
- **Nel codice:** un componente di Gantt o di scadenze che legge solo `start_date` ed `end_date` pianificate; nessun campo `actual_*`, `progress` o `percent_complete` nella query; nessun confronto con `new Date()`.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Progetti (/projects, /projects/ispeziona, /tenant-projects, /dashboard/projects).

### VA-15 · La coda dice chi decide, da quando, entro quando
- **Domanda:** una coda di lavoro (approvazioni, richieste, segnalazioni) mostra per ogni voce in attesa chi deve decidere adesso, da quanti giorni aspetta e la scadenza del passo, con una sintesi in testa (quante in attesa, quante scadute, il tempo medio)?
- **Difetto tipico:** la pagina delle approvazioni è titolo, modulo di creazione, filtri e tabella: non dice chi ha in mano la richiesta né da quanto, mentre il passo dell'approvazione porta la scadenza e i promemoria (/approvals, /project-approvals, /dashboard/process).
- **Nel codice:** colonne della tabella senza l'assegnatario del passo corrente; `due_at` o i promemoria letti dal modello dei dati e non dalla pagina; nessun conteggio per stato e anzianità.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Processi (/approvals, /project-approvals, /dashboard/process).

### VA-16 · L'obbligo dice la norma
- **Domanda:** un obbligo (formazione obbligatoria, adempimento, certificazione, un caso con un termine di legge) dice da quale norma nasce, quante ore o quale periodicità chiede, la scadenza calcolata dalla data in cui l'obbligo è nato, e il tasso di conformità per norma e per unità?
- **Difetto tipico:** la formazione obbligatoria di una banca elenca corsi e scadenze per persona ma non dice se è antiriciclaggio, IVASS, MiFID o sicurezza sul lavoro, né le ore né la periodicità, quindi non dice quanto la banca è in regola per ciascuna norma (/learning/mandatory); le segnalazioni di illeciti non hanno le scadenze di sette giorni e tre mesi del D.Lgs. 24/2023, e la pagina della privacy non conosce le richieste degli interessati né il loro termine (/whistleblowing-console, /admin/gdpr).
- **Nel codice:** lo schema dell'elemento obbligatorio senza un campo di norma o di riferimento normativo (`regulation`, `norma`, `legal_basis`), ore o periodicità.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Formazione (/learning/mandatory).

### VA-17 · Lo scenario si pone da chi guarda
- **Domanda:** una pagina di scenari what-if permette a chi la apre di porre la domanda (scegliere leve, ipotesi e orizzonte) o di chiederla all'agente, invece di mostrare soltanto scenari già calcolati?
- **Difetto tipico:** la pagina «Scenari what-if» elenca scenari esistenti; la rotta che li crea c'è nell'API ma nessuna pagina e nessun agente la chiama (/scenarios).
- **Nel codice:** rotte `POST` del modulo degli scenari senza nessuna chiamata dal frontend (`apiFetch(..., { method: "POST" })`) né uno strumento dell'agente che le usi.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Analisi (/scenarios).

### VA-18 · Ciò che si calcola su di me me lo dice da allenatore
- **Domanda:** un punteggio che la piattaforma calcola su una persona e mostra a lei stessa (rischio di uscita, capacità, potenziale) segue ADR-0031: forma da allenatore, i fattori che lo muovono, la data, il modello che lo calcola e che cosa può fare lei, senza parole che la giudicano?
- **Difetto tipico:** la pagina della carriera mostra alla persona il suo «Rischio di abbandono» come una fascia colorata, senza fattori né passi possibili (/me/career).
- **Nel codice:** etichette come «rischio», «fuga», «abbandono» nei dizionari dell'area personale (`locales/it/ess.json`); il componente che mostra la fascia senza i fattori che l'API manda.
- **Origine:** ADR-0031; collaudo B del 2026-12-07, gruppo IL MIO SPAZIO (/me/career, /me/analytics).

## RA — Rappresentazione

### RA-01 · La forma adatta al dato
- **Domanda:** il dato è presentato nella forma migliore fra quantitativa (numero, grafico), qualitativa (livello, giudizio) e semantica (testo che spiega), e la scelta si sa motivare?
- **Difetto tipico:** un punteggio 0,83 dove serviva «Rischio alto: due fattori su tre».
- **Origine:** Enzo, 2026-12-07.

### RA-02 · Il grafico giusto per la domanda
- **Domanda:** il tipo di grafico risponde alla domanda: andamento con linea, composizione con barre impilate (torta solo fino a cinque parti), confronto con barre ordinate, distribuzione con istogramma, struttura con albero?
- **Difetto tipico:** una torta con 14 fette; barre di confronto non ordinate.
- **Origine:** Claude, 2026-12-07.

### RA-03 · Grafici vivi, non statici
- **Domanda:** il grafico mostra valore e unità al passaggio del mouse, si apre sul dettaglio al clic e lascia accendere o spegnere le serie dalla legenda?
- **Difetto tipico:** grafici-immagine che non rispondono a niente.
- **Origine:** Enzo, 2026-12-07.

### RA-04 · Grafici leggibili
- **Domanda:** assi con unità e forma italiana, legenda leggibile e non sovrapposta, etichette non troncate, colori distinguibili anche in scala di grigi?
- **Difetto tipico:** legenda a scorrimento sopra il grafico, asse «Mese» sovrapposto alle etichette, migliaia con la virgola.
- **Origine:** classi C8 del 2026-11-11 e K17 del 2026-11-23.

### RA-05 · Il campo parlante al posto del dato grezzo
- **Domanda:** un dato grezzo è stato sostituito, dove serve, da un campo più parlante (durata in anni e mesi, livello con il motivo, nome al posto del codice)?
- **Difetto tipico:** «1157 giorni» invece di «3 anni e 2 mesi»; «0.83» invece di «Alto».
- **Origine:** Enzo, 2026-12-07.

### RA-06 · Numeri, date e valute in forma italiana
- **Domanda:** migliaia con il punto, decimali con la virgola, valute con il simbolo, date gg/mm/aaaa, percentuali con al più un decimale?
- **Difetto tipico:** 883217, 0.5, 60,000, 2026-11-06 a video.
- **Nel codice:** `toFixed`, `toLocaleString('en-US')`, `String(n)`, date ISO stampate; manca `useFormat()`.
- **Origine:** Q4 del 2026-11-03; classe C4.

### RA-07 · Colori con significato costante
- **Domanda:** la stessa misura ha lo stesso colore in tutte le pagine, e il rosso vuol dire sempre la stessa cosa (rischio, sotto soglia)?
- **Difetto tipico:** l'organico blu in Panoramica e verde nei Contesti; rosso usato come decorazione.
- **Nel codice:** colori scritti a mano nei componenti invece della tavolozza comune.
- **Origine:** coordinatore, 2026-12-07.

### RA-08 · Precisione sensata
- **Domanda:** il numero di decimali è adatto al significato del dato?
- **Difetto tipico:** «37,456789%»; importi con i centesimi in una sintesi di costo annuo.
- **Origine:** Claude, 2026-12-07.

### RA-09 · Scala onesta
- **Domanda:** le barre partono da zero e le scale non esagerano le differenze?
- **Difetto tipico:** un asse che parte da 150 e fa sembrare un raddoppio un aumento del 3%.
- **Origine:** Claude, 2026-12-07.

### RA-10 · Organigrammi e grafi leggibili
- **Domanda:** organigrammi e reti si adattano allo spazio, hanno zoom e spostamento, testi leggibili, doppio clic che apre la scheda e vertice al CEO o DG?
- **Difetto tipico:** organigramma con nomi a 9 px e nodi fuori dallo schermo.
- **Origine:** regole di Enzo sugli organigrammi; classe X1 del 2026-11-23.

### RA-11 · Legami disegnati che esistono nel dato
- **Domanda:** ogni freccia, linea o dipendenza disegnata in un grafo, in un flusso o in un Gantt corrisponde a un legame dichiarato nel dato, e non a una deduzione della pagina (per esempio dall'ordine delle righe)?
- **Difetto tipico:** nella vista Ispeziona dei processi ogni attività «dipende» dalla precedente dello stesso sottoprocesso solo perché viene dopo nel catalogo: grafo e blocchi disegnano frecce che il dato non contiene, mentre la scheda del processo dice che l'ordine non è una sequenza nel tempo (/tenant-processes/ispeziona).
- **Nel codice:** dipendenze costruite nel browser da `ordinal`, dall'indice dell'array o da «la voce precedente» (`prima.get(...)`), senza una tabella di legami letta dall'API.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Processi (/tenant-processes/ispeziona).

## ET — Etichette e testi

### ET-01 · Etichette che parlano
- **Domanda:** una persona HR che non conosce lo schema capisce ogni etichetta e descrizione senza aiuto? Sono chiare, appropriate e parlanti?
- **Difetto tipico:** «Delta FTE», «Score», «Count», «Engagement idx».
- **Origine:** Enzo, 2026-12-07.

### ET-02 · Ogni indicatore spiega come si calcola
- **Domanda:** ogni indicatore ha un aiuto (InfoTip con il glossario) che dice che cosa misura, su quale base e in quale periodo?
- **Difetto tipico:** «Indice di continuità 72» senza sapere da che cosa nasce.
- **Nel codice:** indicatore senza voce in `apps/web/src/lib/glossario.ts`.
- **Origine:** classe C13 del 2026-11-11.

### ET-03 · Niente sigle e codici a video
- **Domanda:** nessun codice di lavoro, identificativo, UUID o chiave di traduzione compare a video (tabelle, titoli, tendine, pastiglie, grafici)?
- **Difetto tipico:** `HR_MANAGER`, `POS-00000288`, `common:enums.status.ACTIVE`, UUID nella storia.
- **Nel codice:** stampa diretta di `.code`, `.status`, `.id`; mancano `useEnumLabel` o il nome del dato.
- **Origine:** R4 del 2026-11-10; classi C1-C3, K14, K19.

### ET-04 · Tutta la pagina nella lingua scelta
- **Domanda:** con italiano scelto ogni testo è italiano, con inglese è inglese: guscio, menu, ricerca, messaggi dell'API, dati del tenant?
- **Difetto tipico:** «NAVIGATION» nel menu italiano; testi italiani fissi in @heuresys/ui sulla pagina inglese; nomi di unità solo italiani nella pagina inglese.
- **Nel codice:** stringhe letterali in JSX invece di `t()`; chiavi presenti in `locales/it` e assenti in `locales/en`.
- **Origine:** istruzioni del progetto (interfacce e lingue), lette il 2026-12-07; classi C1, K01, K05, K26, X3.

### ET-05 · Un termine per concetto
- **Domanda:** la stessa misura ha lo stesso nome e la stessa unità in tutte le pagine?
- **Difetto tipico:** «Organico», «Dipendenti», «Persone» e «Headcount» per la stessa cosa.
- **Origine:** R7 del 2026-11-10; coordinatore, 2026-12-07.

### ET-06 · Persone «Cognome, Nome»
- **Domanda:** ogni persona, in ogni elenco e scheda, è scritta «Cognome, Nome» e gli elenchi sono in ordine di cognome?
- **Difetto tipico:** email o «Nome Cognome» in un elenco di approvatori.
- **Nel codice:** manca `cognomeNome()`; ordine fatto nel browser.
- **Origine:** R1 del 2026-11-10; classe C2.

### ET-07 · Plurali, concordanze e maiuscole
- **Domanda:** plurali e concordanze sono giusti, le maiuscole coerenti, e nelle pagine non ci sono titoli tutti in maiuscolo (riservati ai gruppi della barra)?
- **Difetto tipico:** «1 persone», «Nessun richieste».
- **Nel codice:** testo composto con `+` invece delle forme plurali di i18next.
- **Origine:** classe K22 del 2026-11-23; piano plurali del 2026-11-15.

### ET-08 · Titoli che dicono che cosa trovo
- **Domanda:** il titolo di ogni sezione dice che cosa si trova o a che cosa serve, non come è fatta?
- **Difetto tipico:** «Tabella rischio» invece di «Chi rischia di uscire nei prossimi 6 mesi».
- **Origine:** Claude, 2026-12-07.

### ET-09 · Testi umani negli stati
- **Domanda:** messaggi di vuoto, errore e accesso negato spiegano con parole umane perché e che cosa fare, senza percorsi tecnici o codici?
- **Difetto tipico:** pagine di errore con `NOT_FOUND` e un UUID; accesso negato con il percorso tecnico.
- **Origine:** classi K06 e K28 del 2026-11-23.

### ET-10 · Il nome dice la misura vera
- **Domanda:** leggendo la query o il calcolo che produce il dato, il nome della sezione, del contatore o della colonna dice esattamente ciò che si calcola (che cosa si conta, su quale base, in quale periodo), senza promettere una misura diversa e più ricca?
- **Difetto tipico:** «Copertura delle competenze» che elenca le 15 competenze più diffuse invece della copertura rispetto al fabbisogno; «Andamento delle valutazioni» che conta quante valutazioni si chiudono per trimestre invece di come vanno; «Salute del sistema» che conta aziende, persone e competenze a catalogo; «Job e corse pianificate» che elenca corse già concluse (DASHBOARD › Azienda).
- **Nel codice:** confrontare l'etichetta in `locales/<lingua>/*.json` o nella migrazione del catalogo con la `SELECT` del fornitore (`count(*)`, `LIMIT`, `ORDER BY`, filtri di stato e di periodo).
- **Origine:** collaudo B del 2026-12-07, gruppo DASHBOARD › Azienda (/dashboard/company, /dashboard/platform).

### ET-11 · L'aiuto spiega questa misura
- **Domanda:** la spiegazione che si apre accanto a un'intestazione o a un indicatore descrive proprio la misura calcolata in quel punto, e non un'altra misura che porta la stessa parola?
- **Difetto tipico:** l'aiuto si aggancia all'intestazione per uguaglianza di parola: «Copertura» nella salute dell'organizzazione riceve la definizione «Quota di posizioni con un titolare attivo» mentre lì è la quota del modello con dati (/org-director/health); «Fiducia» spiega la solidità di una stima e non la probabilità di un abbinamento (/consolidation).
- **Nel codice:** `spiegazioneDi(titolo)` o una ricerca nel glossario per parola (`lib/glossario.ts`, `components/spiegazione.tsx`) invece di una chiave della misura; più misure diverse con la stessa parola nell'intestazione.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE (/org-director/health, /org-director/vrio, /job-catalog, /positions, /consolidation).

### ET-12 · Un nome non copre due concetti
- **Domanda:** la stessa parola non indica due cose diverse in pagine sorelle o nella stessa pagina (per esempio «Livello» come gradino gerarchico, come inquadramento contrattuale e come seniority)?
- **Difetto tipico:** «Livelli» sono i gradini sotto il vertice in una pagina, l'inquadramento in un'altra voce di Struttura e la seniority in Mansioni (/organization/hierarchy-levels, /job-catalog); «Team» e «Unità» usati l'uno per l'altro (/organization/teams).
- **Nel codice:** la stessa etichetta in `locales/<lingua>/*.json` sotto chiavi di domini diversi; colonne con lo stesso titolo che leggono campi diversi.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE (8 pagine, fra cui /organization/hierarchy-levels, /job-catalog, /positions). È il rovescio di ET-05: lì un concetto ha molti nomi, qui un nome ha molti concetti.

## TB — Tabelle ed elenchi

### TB-01 · Colonne per il lavoro di chi guarda
- **Domanda:** le colonne sono scelte per la decisione di chi usa la pagina, e il resto sta nella scheda di dettaglio?
- **Difetto tipico:** email e data di creazione come colonne di un elenco del personale; manca ruolo e sede.
- **Origine:** R2 del 2026-11-10; classe C11.

### TB-02 · Le migliori etichette di colonna
- **Domanda:** ogni intestazione di colonna è breve, parlante e porta l'unità?
- **Difetto tipico:** «Seniority» invece di «Anzianità (anni)».
- **Origine:** Enzo, 2026-12-07.

### TB-03 · Spazio diviso bene fra le colonne
- **Domanda:** la larghezza delle colonne è proporzionata al contenuto, senza colonne larghe e vuote né testo che va a capo lettera per lettera; il testo lungo si tronca e si legge al passaggio?
- **Difetto tipico:** colonna Stato larga un terzo della tabella e colonna Nome spezzata su quattro righe.
- **Origine:** Enzo, 2026-12-07.

### TB-04 · Niente scorrimento orizzontale
- **Domanda:** a 1440 px la tabella entra senza barra di scorrimento orizzontale? Se non entra, le colonne si scelgono meglio o vanno nel dettaglio.
- **Difetto tipico:** tabella di dodici colonne con barra orizzontale.
- **Nel codice:** `overflow-x-auto` su tabelle di gestione, `min-w-[...]` grandi.
- **Origine:** Enzo, 2026-12-07.

### TB-05 · Righe prefissate e pagine
- **Domanda:** la tabella ha un numero di righe fisso e la paginazione con il totale, invece di sezioni lunghissime?
- **Difetto tipico:** elenco di 270 lacune in una sola colonna da scorrere.
- **Nel codice:** `.map` su tutto l'array senza paginazione; manca `pageSize`.
- **Origine:** Enzo, 2026-12-07; R5 e Q3.

### TB-06 · Ordinamento utile
- **Domanda:** l'ordine predefinito risponde alla domanda della pagina (cognome per le persone, rischio per i segnali, data per gli eventi) e le colonne si possono ordinare?
- **Difetto tipico:** richieste in ordine di identificativo.
- **Origine:** Claude, 2026-12-07.

### TB-07 · Ricerca e filtri che parlano
- **Domanda:** un elenco più lungo di una pagina ha ricerca e filtri, con «Tutti» in testa e descrizioni, e il numero del titolo segue i filtri?
- **Difetto tipico:** tendina di stato con codici e senza «Tutti».
- **Origine:** R6 del 2026-11-10.

### TB-08 · Stato in coda
- **Domanda:** l'etichetta di stato è l'ultima colonna di dati, prima solo delle azioni?
- **Difetto tipico:** Stato come seconda colonna.
- **Origine:** R3 del 2026-11-10; istruzioni del progetto.

### TB-09 · Celle vuote con senso
- **Domanda:** una cella vuota ha un segno e, al passaggio, il motivo; una colonna sempre vuota si toglie?
- **Difetto tipico:** colonne di «—» ripetuti in tutte le righe.
- **Origine:** classi C9 del 2026-11-11 e K15 del 2026-11-23.

### TB-10 · Le righe aprono la loro catena
- **Domanda:** una riga che rappresenta un'entità con una storia (persona, posizione, unità, processo) apre la scheda di sintesi a cascata, e un documento elencato si apre o si scarica?
- **Difetto tipico:** nomi che sembrano collegamenti e non aprono niente; «I miei documenti» elenca titolo e nome del file, ma nessuna rotta apre o scarica il file (/me/documents).
- **Origine:** classe C12 del 2026-11-11.

### TB-11 · Tabelle che si ripiegano
- **Domanda:** a 390 px la tabella diventa schede o elenco leggibile, senza uscire dallo schermo?
- **Difetto tipico:** tabella che esce a destra sul telefono.
- **Origine:** classe K18 del 2026-11-23.

### TB-12 · Totali e sottototali dove servono
- **Domanda:** una tabella numerica ha la riga di totale o di media quando chi guarda ne ha bisogno, coerente con il perimetro?
- **Difetto tipico:** costi per unità senza il totale della direzione.
- **Origine:** Claude, 2026-12-07.

## SP — Spazio e impaginazione

### SP-01 · Sezioni affiancate di altezza uniforme
- **Domanda:** le sezioni affiancate hanno altezze simili, e una sezione lunga scorre al suo interno o va a pagine, invece di costringere a scorrere l'intera dashboard?
- **Difetto tipico:** un riquadro con 40 righe accanto a uno con tre numeri: metà schermo vuota e scorrimento della pagina intera.
- **Nel codice:** `grid-cols-2` con una carta che contiene un elenco senza limite d'altezza.
- **Origine:** Enzo, 2026-12-07.

### SP-02 · Il primo schermo serve a decidere
- **Domanda:** il primo schermo mostra la sintesi con i segnali, non un tabulato?
- **Difetto tipico:** una pagina che si apre con una tabella di 50 righe.
- **Origine:** classe C15 del 2026-11-11.

### SP-03 · Pagine corte, schede orizzontali
- **Domanda:** una pagina più lunga di circa tre schermate è divisa in schede orizzontali che l'indirizzo ricorda?
- **Difetto tipico:** pagina di profilo lunga sei schermate.
- **Origine:** classe C5 del 2026-11-11; istruzioni del progetto (tab orizzontali).

### SP-04 · Intestazione standard
- **Domanda:** titolo della pagina nella stessa posizione e dimensione di tutte le altre, descrizione su una riga, intestazione compatta, nessuno spazio vuoto prima del contenuto?
- **Difetto tipico:** titolo più piccolo e spostato in alcune pagine; mezzo schermo vuoto dopo l'intestazione.
- **Nel codice:** pagine che non usano `IntestazionePagina` o `PageHeader`.
- **Origine:** Enzo, 2026-12-07; classe C7; istruzioni del progetto (header compatti).

### SP-05 · Griglia e spaziature uniformi
- **Domanda:** margini, spazi fra le sezioni e forma delle carte sono gli stessi in tutte le pagine?
- **Difetto tipico:** carte con bordi e spazi diversi fra pagine sorelle.
- **Origine:** Enzo, 2026-12-07.

### SP-06 · Gerarchia visiva
- **Domanda:** il dato più importante è il più evidente, e la lettura segue l'ordine di importanza?
- **Difetto tipico:** il segnale critico in piccolo in fondo, i conteggi banali in grande in alto.
- **Origine:** Claude, 2026-12-07.

### SP-07 · Nessuna uscita dal guscio
- **Domanda:** a 1440, 1280 e 390 px nessun elemento esce dalla pagina e niente si sovrappone?
- **Difetto tipico:** il guscio più largo di 390 px che fa uscire tutta la pagina a destra.
- **Origine:** classe K04 del 2026-11-23.

### SP-08 · Il titolo viene prima del modulo di scrittura
- **Domanda:** il primo schermo di una pagina si apre con titolo, sintesi e dati; i moduli per creare o attivare qualcosa stanno dietro un pulsante, in una finestra o in una scheda, e non occupano la testa della pagina?
- **Difetto tipico:** il pannello delle attivazioni dei modelli occupa il primo schermo prima del titolo (/blueprints, /tenant-blueprints); il modulo di creazione di un tenant o di un contenuto sta sopra l'elenco (/tenants, /content).
- **Nel codice:** un `<form>` o un pannello di creazione reso prima dell'intestazione della pagina o del primo elenco; nessuno stato `aperto` che lo nasconda.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Configurazione (/blueprints, /tenant-blueprints, /tenants, /content).

### SP-09 · Le schede contengono ciò che separano
- **Domanda:** quando una pagina è divisa in schede orizzontali, ogni scheda contiene davvero la sua parte (la tabella, il grafico), e il contenuto non resta fuori, sotto tutte le schede?
- **Difetto tipico:** nella Panoramica della formazione le schede cambiano solo l'intestazione, mentre la tabella resta sotto, fuori dalle schede (/learning).
- **Nel codice:** `Tabs` con `TabsContent` vuoti o con il solo titolo, e il pannello dei dati reso dopo il gruppo delle schede.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Formazione (/learning).

## IN — Interazione onesta

### IN-01 · Ogni clic aggiunge qualcosa
- **Domanda:** ogni clic porta a qualcosa che prima non si vedeva: più dettaglio, la causa, un'azione?
- **Difetto tipico:** finestre che ripetono gli stessi dati del riquadro su cui si è cliccato.
- **Origine:** Enzo e coordinatore, 2026-12-07.

### IN-02 · Nessun comando finto
- **Domanda:** ogni pulsante, voce di menu o collegamento fa davvero qualcosa; quello non ancora pronto si dichiara (disattivo, con il motivo) o non c'è?
- **Difetto tipico:** comandi che non fanno niente o aprono finestre che non spiegano niente.
- **Nel codice:** `onClick={() => {}}`, `href="#"`, `TODO`, `toast` di «presto disponibile», `console.log` come gestore, `disabled` fisso senza motivo.
- **Origine:** Enzo, 2026-12-07.

### IN-03 · Nessun comando che finisce in 403 o in errore
- **Domanda:** ogni azione mostrata è permessa a chi la vede e funziona?
- **Difetto tipico:** pulsanti di scrittura visibili a chi ha la sola lettura (/learning, /skills, /organization, /kpis); un trascinamento su «Respinto» che il server rifiuta sempre perché manca il motivo (/recruiting).
- **Nel codice:** comandi di cambio di stato che mandano il solo stato, contro le condizioni del servizio per quella transizione.
- **Origine:** Q6 del 2026-11-03; voce S-5. Affinato dal collaudo B del 2026-12-07 (/recruiting).

### IN-04 · Esito visibile e pagina aggiornata
- **Domanda:** dopo un'azione la pagina mostra l'esito e si aggiorna senza ricaricarla?
- **Difetto tipico:** dopo «Approva» la riga resta «In attesa» finché non si ricarica.
- **Nel codice:** `useMutation` senza `invalidateQueries` né messaggio di esito.
- **Origine:** coordinatore, 2026-12-07.

### IN-05 · Attese che bloccano con animazione e barra
- **Domanda:** ogni lavoro che blocca mostra l'animazione e, se misurabile, la barra di avanzamento dall'API?
- **Difetto tipico:** pulsante che resta premuto senza segnali durante un giro dell'agente.
- **Origine:** regola di Enzo del 2026-11-16 (`.claude/rules/attese-bloccanti.md`).

### IN-06 · Finestre a cascata ampie che spiegano
- **Domanda:** le finestre di dettaglio sono ampie, ridimensionabili, si aprono a cascata sulla catena del dato e spiegano qualcosa in più?
- **Difetto tipico:** finestra piccola con tre campi già visibili nella riga.
- **Origine:** istruzioni del progetto (modali a cascata ampie e ridimensionabili), lette il 2026-12-07.

### IN-07 · L'aspetto dice il comportamento
- **Domanda:** ciò che sembra cliccabile lo è, e ciò che lo è lo sembra?
- **Difetto tipico:** nomi sottolineati che non aprono niente; elementi dei diagrammi cliccabili senza segno.
- **Origine:** classi C12 del 2026-11-11 e K10 del 2026-11-23.

### IN-08 · Scritture con conferma
- **Domanda:** ogni scrittura chiede conferma alla persona con il riepilogo di che cosa cambia, e nessuna proposta di agente scrive senza conferma?
- **Difetto tipico:** un'azione massiva partita con un solo clic.
- **Origine:** ADR-0063 (D4), accettato il 2026-11-26; regola del consolidamento (solo il pulsante rosso scrive).

### IN-09 · La ricerca globale funziona
- **Domanda:** la ricerca in alto trova persone, posizioni, unità e pagine del perimetro?
- **Difetto tipico:** «Nessun comando configurato».
- **Origine:** voce M-1 del piano interfacce del 2026-11-03.

### IN-10 · La pagina ricorda dove ero
- **Domanda:** filtri, scheda aperta e pagina della tabella stanno nell'indirizzo, così tornare indietro o condividere il collegamento riporta allo stesso punto?
- **Difetto tipico:** tornando indietro i filtri si azzerano.
- **Origine:** Claude, 2026-12-07.

### IN-11 · Ciò che scrivo si vede dove lo cerco
- **Domanda:** quello che la pagina scrive (un'assegnazione, una modifica, un collegamento) si rilegge nelle pagine che mostrano lo stesso oggetto, perché scrittura e lettura usano la stessa chiave e la stessa tabella, e chi l'ha scritto lo ritrova nelle sue pagine?
- **Difetto tipico:** il RACI si assegna sul processo del modello (`org_unit_process_blueprint_process_id`) e le pagine dei processi del tenant lo contano su `org_unit_process_tenant_process_id`, una colonna senza nessun allineamento: ciò che si assegna in una pagina non compare nell'altra (/process-owner, /tenant-processes); l'obiettivo di carriera si salva dall'area personale e lo rilegge solo il fascicolo aperto da chi gestisce (/me/career/target).
- **Nel codice:** l'`INSERT` del repository di una pagina e la `SELECT` del repository della pagina sorella filtrano su colonne diverse dello stesso legame; colonne aggiunte da una migrazione senza trigger o passo che le riempia.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Processi (/process-owner).

### IN-12 · Ogni rimando porta dove il dato c'è
- **Domanda:** un rimando (l'azione di un segnale degli agenti, un «Vedi…», un testo che nomina un'altra voce) apre una pagina che esiste, che chi guarda può aprire e che mostra proprio il dato nominato?
- **Difetto tipico:** il segnale sulle ferie accumulate dice «Vedi i saldi» e porta a /time-off, che i saldi non li ha; un segnale sulle persone porta a /users, che apre solo le lenti di accesso; una descrizione rimanda ad «Approfondimenti», una voce che non esiste (/time-off, /users, /talent-review).
- **Nel codice:** `azione: { href: ... }` nelle lenti del quadro (`modules/quadro/lenti.ts`) confrontato con ciò che la pagina di arrivo legge; testi dei dizionari che nominano voci assenti dal menu.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE (/time-off, /users, /talent-review).

### IN-13 · Un dovere non dipende da un avviso
- **Domanda:** le decisioni che una persona deve dare (approvazioni, firme, prese visione) si leggono dai passi aperti a suo nome, e né una preferenza di notifica né un avviso già letto le fanno sparire dalla sua coda?
- **Difetto tipico:** la posta in arrivo ricava le approvazioni da dare dagli avvisi non letti: chi legge l'avviso, o spegne quel tipo di avviso nelle preferenze, non vede più ciò che deve decidere (/me/inbox, /me/notifications).
- **Nel codice:** la coda delle decisioni costruita filtrando le notifiche (`resourceType === "APPROVAL_STEP" && status === "UNREAD"`) invece dei passi aperti; il filtro delle preferenze in `lib/notifications/emit.ts` che vale anche per gli avvisi di dovere.
- **Origine:** collaudo B del 2026-12-07, gruppo IL MIO SPAZIO (/me/inbox, /me/notifications).

## NV — Navigazione e standard

### NV-01 · Gruppi in maiuscolo
- **Domanda:** ogni voce di gruppo della barra laterale è scritta tutta in maiuscolo?
- **Difetto tipico:** «Dashboard» al posto di «DASHBOARD».
- **Origine:** istruzioni del progetto; Enzo, 2026-12-07.

### NV-02 · Sottogruppi e voci con l'iniziale di ogni parola maiuscola
- **Domanda:** le voci di sottogruppo e di pagina hanno l'iniziale maiuscola su ogni parola piena («Contesto Generale», «Sede Centrale»), con articoli e preposizioni minuscoli («Catene di Sicurezza»)?
- **Difetto tipico:** «Contesto organizzativo» invece di «Contesto Generale».
- **Origine:** Enzo, 2026-12-07 (precisa la regola «voci con iniziale maiuscola» delle istruzioni del progetto; articoli e preposizioni minuscoli confermati da Enzo il 2026-12-07 alle 01:46 UTC).

### NV-03 · Il titolo è il nome della voce
- **Domanda:** il titolo della pagina usa le stesse parole della voce di menu che la apre, nella stessa lingua?
- **Difetto tipico:** voce «Contesto Generale» che apre una pagina intitolata «Organizzazione».
- **Origine:** Claude, 2026-12-07.

### NV-04 · Ogni voce porta a una pagina completa
- **Domanda:** ogni voce visibile per il ruolo apre una pagina completa e permessa, mai un 403 o una pagina a metà?
- **Difetto tipico:** voce di menu che porta a «Non hai accesso»; la voce chiede un permesso e la sua API un altro, così un ruolo vede la voce e riceve un errore (/learning/training-initiatives per PEOPLE_MANAGER).
- **Nel codice:** confrontare `risorsa` e `azione` della voce nella migrazione del menu con il `requirePermission` della rotta che la pagina chiama.
- **Origine:** Q1 del 2026-11-03; regola di Enzo sulla barra laterale. Affinato dal collaudo B del 2026-12-07.

### NV-05 · La barra laterale si comporta bene
- **Domanda:** la barra conserva lo scorrimento a ogni clic, i gruppi si riordinano, le righe sono sottili, le icone seguono la regola (colorate al secondo livello, monocromatiche dal terzo)?
- **Difetto tipico:** la barra torna in cima a ogni clic; etichette a capo lettera per lettera.
- **Origine:** istruzioni del progetto, lette il 2026-12-07; classi C6 del 2026-11-11 e K21 del 2026-11-23.

### NV-06 · Ogni pagina si raggiunge dall'interfaccia
- **Domanda:** ogni rotta con un parametro ha una strada nell'interfaccia che la apre?
- **Difetto tipico:** pagine di dettaglio raggiungibili solo scrivendo l'indirizzo.
- **Origine:** skill qa-web (righe P-NON-RAGGIUNTA), 2026-11-06.

### NV-07 · Si sa dove si è e si torna indietro
- **Domanda:** in ogni pagina si legge dove si è nella barra (gruppo, sottogruppo, pagina), e in una pagina a cui si è arrivati da un'altra c'è un pulsante evidente che riporta al punto di partenza, con la scheda e i filtri di prima?
- **Difetto tipico:** scheda di una posizione senza riferimento all'unità né ritorno all'elenco; da «Richieste di assunzione» un clic sul nome della posizione apre la pagina della posizione e per tornare resta solo il tasto indietro del browser (/recruiting/requisitions → /positions/[id]).
- **Nel codice:** nessun filo della posizione nell'intestazione comune; nessun `router.back`, `?da=` o pulsante «Torna a»; pagine di dettaglio con un collegamento fisso al proprio elenco invece che al punto di partenza.
- **Origine:** Claude, 2026-12-07. Affinato con il rilievo di Enzo del 2026-12-07 17:11 UTC: «non ha alcuno strumento/pulsante che possa riportarlo al punto in cui effettivamente si trovava quando ha cliccato».

### NV-08 · Il gruppo contiene solo ciò che è del suo perimetro
- **Domanda:** ogni voce del gruppo è coerente con il perimetro di indagine del gruppo e del sottogruppo?
- **Difetto tipico:** una pagina personale dentro il gruppo DASHBOARD; una pagina di configurazione dentro un gruppo di analisi.
- **Origine:** Enzo, 2026-12-07.

### NV-09 · Un clic nella pagina non cambia contesto senza dirlo
- **Domanda:** ogni scheda e ogni collegamento della pagina resta nel sottogruppo della barra da cui si è partiti, oppure, se porta in un altro sottogruppo o gruppo, apre l'oggetto in un pannello nello stesso contesto o porta a una pagina che dice da dove si arriva e riporta lì?
- **Difetto tipico:** le schede «Capacità dell'agente» e «Richieste dell'agente» di «Ruoli e permessi» (Sicurezza e conformità) portano in «Agenti e assistenti»: la voce accesa salta di gruppo e niente riporta indietro (/admin/roles); il nome della posizione in «Richieste di assunzione» porta in «Organizzazione» (/recruiting/requisitions).
- **Nel codice:** `python3 scripts/qa-web/misura_navigazione.py`, righe con relazione `altro-sottogruppo` o `altro-gruppo`; gruppi di `components/section-tabs.tsx` con schede in sottogruppi diversi; `href` del quadro (`apps/api/src/modules/quadro/lenti.ts`) e della scheda rapida senza ritorno.
- **Origine:** Enzo, 2026-12-07 17:11 UTC: «queste tab o link portano ad altre pagine (spesso anche di altro gruppo o sottogruppo) per cui anche il puntatore della sidebar si sposta … l'utente perde il flusso e l'orientamento».

### NV-10 · Schede e barra seguono una regola sola
- **Domanda:** se la pagina ha schede che portano ad altre pagine, quelle schede sono esattamente le voci del suo sottogruppo nella barra (tutte e sole quelle che il ruolo vede, con gli stessi nomi e nello stesso ordine), e le pagine sorelle dello stesso sottogruppo mostrano la stessa riga di schede?
- **Difetto tipico:** «Carriera e successione» ha tre schede su quattro voci di «Sviluppo» e la prima si chiama «Carriera» invece di «Carriera e successione» (/career-succession); «Ruoli e permessi» non ha per scheda la sorella «Autenticazione a più fattori» (/admin/roles); su 38 sottogruppi, 3 hanno tutte le voci in schede, 11 solo alcune, 24 nessuna (misura del 2026-12-07).
- **Nel codice:** gruppi scritti a mano in `components/section-tabs.tsx` (`MERGE_GROUPS`) invece che ricavati dalla struttura della barra; etichette delle schede in `shell:tabs.*` diverse da `shell:nav.voci.*`; un elenco di permessi delle schede (`permessoDellaScheda`) separato da quello delle voci.
- **Origine:** Enzo, 2026-12-07 17:11 UTC: «per andare alla pagina collegata posso utilizzare sia la tab/link che la voce della sidebar … non garantisce omogeneità … se si vuole adottare il doppio binario, allora ogni pagina di un ramo genitore deve riportare le tab delle pagine figlie».

### NV-11 · La navigazione si giudica sull'intero sistema
- **Domanda:** una scelta sulla navigazione della pagina (schede, collegamenti, voce, pannello) regge per tutti i ruoli che la aprono, senza 403, nelle due lingue, sul telefono, con l'assistente e con gli indirizzi salvati, e le pagine che condividono la stessa barra di schede o lo stesso componente si comportano allo stesso modo?
- **Difetto tipico:** una scheda aggiunta per un ruolo che porta in 403 un altro ruolo, perché i permessi delle schede sono un elenco a parte (rilievo S-02 del 2026-11-15, /organization → /analytics/org-network); una correzione di una pagina che lascia le sorelle con la regola vecchia.
- **Nel codice:** cambi a `section-tabs.tsx`, `layout.tsx`, `menu-albero.ts`, `intestazione-pagina.tsx` o `scheda-rapida.tsx` senza la rilettura delle pagine che li usano; nessuna prova per ruolo sulla barra delle schede.
- **Origine:** Enzo, 2026-12-07 17:11 UTC: «ogni decisione non deve essere presa solo sul singolo aspetto ma comprendendo come la decisione si riflette sull'intero sistema: altrimenti quando miglioriamo qualcosa peggioriamo altre cose e questo non è accettabile».

## ST — Stati e prestazioni

### ST-01 · Caricamento con la forma della pagina
- **Domanda:** durante il caricamento si vede uno scheletro della pagina, e nessun segnaposto resta a vita?
- **Difetto tipico:** «Posizione attuale» che resta «…» dopo 25 secondi con la risposta già arrivata.
- **Origine:** giro qa-web del 2026-11-06 (Q-29).

### ST-02 · Vuoto con il motivo e il passo dopo
- **Domanda:** uno stato vuoto dice perché è vuoto e che cosa si può fare?
- **Difetto tipico:** «Nessun dato» su RTL, che ha 36 mesi di storia.
- **Origine:** Q5 del 2026-11-03.

### ST-03 · Errore leggibile
- **Domanda:** un errore dice con parole umane che cosa non ha funzionato, con codice e identificativo della richiesta per chi deve correggerlo?
- **Difetto tipico:** sezione bianca senza messaggio quando una chiamata fallisce.
- **Origine:** Q5 del 2026-11-03.

### ST-04 · Accesso negato giusto
- **Domanda:** l'accesso negato nomina la pagina giusta e dice perché?
- **Difetto tipico:** accesso negato che nomina un'altra pagina.
- **Origine:** classe K29 del 2026-11-23.

### ST-05 · Dato parziale dichiarato
- **Domanda:** se una sezione non riesce a caricare, le altre restano e la pagina dice quale manca?
- **Difetto tipico:** una chiamata fallita che svuota l'intera dashboard.
- **Origine:** Claude, 2026-12-07.

### ST-06 · Pagina pronta in pochi secondi
- **Domanda:** la pagina è utilizzabile entro tre secondi, e le chiamate lente sono note e spiegate?
- **Difetto tipico:** pagine oltre i secondi attesi.
- **Nel codice:** `useQuery` a cascata, query N+1 nel repository, calcoli pesanti a ogni richiesta.
- **Origine:** classe K25 del 2026-11-23.

### ST-07 · Nessun errore di rete o di console
- **Domanda:** aprendo e usando la pagina nessuna chiamata `/v1/*` fallisce e la console è pulita?
- **Difetto tipico:** chiamate che falliscono sempre (mentorship, cronologia degli obiettivi); errore React di idratazione al cambio lingua.
- **Origine:** classe C14 del 2026-11-11; K30, K31, K33.

## AG — Agenti e narrativa agentica

### AG-01 · Che cosa hanno trovato gli agenti
- **Domanda:** ogni pagina di sintesi mostra i segnali che gli agenti hanno trovato sul suo perimetro, con il perché?
- **Difetto tipico:** pagine che non danno alcuna sensazione che nella piattaforma ci siano agenti e intelligenza.
- **Origine:** Enzo, 2026-12-07; ADR-0063.

### AG-02 · Il segnale cita fonte, regola e data
- **Domanda:** ogni segnale di agente dice da quali dati nasce, con quale regola o soglia, quando, e si apre sulla catena che lo spiega?
- **Difetto tipico:** «Rischio rilevato» senza dire quale, su chi, da che cosa.
- **Origine:** Claude, 2026-12-07.

### AG-03 · L'agente prepara, la persona conferma
- **Domanda:** le proposte degli agenti si presentano come bozze da confermare, con chi deve decidere?
- **Difetto tipico:** una proposta che sembra già applicata.
- **Origine:** ADR-0063 (gli agenti preparano e segnalano; D4), accettato il 2026-11-26.

### AG-04 · Si vede chi ha fatto che cosa
- **Domanda:** a video si distingue ciò che ha fatto una persona da ciò che ha fatto un agente per suo conto?
- **Difetto tipico:** una modifica senza autore o con l'utenza tecnica.
- **Origine:** Q9 del 2026-11-03.

### AG-05 · L'assistente sa dove sei
- **Domanda:** l'assistente di pagina conosce la pagina e il perimetro, risponde su quei dati e mostra {omissis} su ciò che la persona non può vedere?
- **Difetto tipico:** l'assistente che risponde sul tenant intero da una pagina di filiale.
- **Origine:** decisioni sull'assistente (rag-assistente) del 2026-11-30.

### AG-06 · Nessun testo d'agente grezzo
- **Domanda:** nessun marcatore tecnico, prompt, JSON o numero di migrazione dell'agente compare a video?
- **Difetto tipico:** «Proposta dell'agente (000511)» nella colonna Criterio.
- **Origine:** classe K08 del 2026-11-23.

### AG-07 · La sintesi si legge come una frase
- **Domanda:** i segnali principali sono scritti anche come frase che una persona capisce al primo colpo, con numeri, luogo e periodo?
- **Difetto tipico:** solo numeri dove serviva «Le uscite volontarie a Torino sono raddoppiate in sei mesi: quattro su cinque avevano meno di due anni di anzianità».
- **Origine:** Claude, 2026-12-07; confronto con le narrazioni automatiche di Workday People Analytics.

### AG-08 · Parità persona e agente
- **Domanda:** ogni azione della pagina esiste come chiamata API e come strumento dell'agente con lo stesso permesso, e l'agente vede al più ciò che vede la persona?
- **Difetto tipico:** un'azione disponibile solo dal pulsante e non all'agente.
- **Origine:** Q8 del 2026-11-03 (ADR-0040, ADR-0050 D6).

### AG-09 · Chi approva vede la proposta
- **Domanda:** dove una persona approva o rifiuta ciò che un agente o un altro utente propone, la pagina mostra accanto alla decisione che cosa cambierà davvero (il dato di prima e quello di dopo, le righe toccate), senza costringere a una prova a parte?
- **Difetto tipico:** nel consolidamento la proposta è una motivazione in testo e non dice quale dato del tenant cambierà, che si vede solo lanciando la prova (/consolidation); nelle corse di acquisizione si decide senza vedere le righe (/seed-acquisition/runs).
- **Nel codice:** un pulsante «Approva» o «Applica» accanto a un solo campo di testo (`motivazione`, `rationale`); il confronto prima e dopo calcolato solo da una rotta di prova separata.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE › Diagnosi (/consolidation, /seed-acquisition/runs).

### AG-10 · Una verifica che non gira non si dichiara fatta
- **Domanda:** quando la pagina dice «nessuna anomalia» o conta le verifiche fatte dagli agenti, conta solo quelle che per chi guarda sono state davvero eseguite sul suo perimetro?
- **Difetto tipico:** una lente della selezione si esegue solo sull'intero tenant; per chi guida una catena restituisce zero e il quadro scrive comunque «Nessuna anomalia» contando anche quella verifica (/recruiting).
- **Nel codice:** il conto `verifiche` che sottrae solo le lenti fallite (`nonCalcolate`) e non quelle che il perimetro esclude (condizioni come `$2::uuid[] IS NULL` nella query della lente).
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Selezione (/recruiting).

### AG-11 · Gli agenti si governano dalla pagina che li mostra
- **Domanda:** una pagina di controllo degli agenti offre i comandi di governo che il suo nome promette (sospendere, ritirare, limitare, approvare), ciascuno con conferma, motivo e traccia, e mostra il motivo delle decisioni già prese?
- **Difetto tipico:** «Accessi degli agenti» elenca le chiavi senza poterne sospendere o revocare nessuna (/agents/tokens); «Accetta» autorizza la spesa di un agente al primo clic, senza conferma (/admin/agent-requests); il cockpit dei ruoli mostra decisioni senza il motivo che l'API conserva (/organization/backstage).
- **Nel codice:** pagine di controllo senza nessuna `useMutation`; un pulsante di approvazione che chiama subito `mutate`; il motivo presente nello schema dell'API e assente dal componente.
- **Origine:** collaudo B del 2026-12-07, gruppo AGENTI E ASSISTENTI (/agents/tokens, /admin/agent-requests, /organization/backstage).

### AG-12 · Regola o agente: l'etichetta dice la verità
- **Domanda:** ciò che la pagina chiama agente o assistente è qualcosa in cui un modello ragiona, e ciò che fa una regola fissa si chiama regola e dice la sua soglia (ADR-0063 D9)?
- **Difetto tipico:** «Segnalazioni degli agenti» presenta come lavoro degli agenti tre regole con soglie fisse (/agents/signals); il consulente organizzativo sta sotto «Assistenti» e dichiara lui stesso che niente è generato da un modello (/org-director/advisor).
- **Nel codice:** commenti come «qui non pensa nessun modello» nel servizio, contro testi dei dizionari che parlano di agenti; voci del gruppo Assistenti il cui servizio non chiama il modello.
- **Origine:** ADR-0063 D9; collaudo B del 2026-12-07, gruppo AGENTI E ASSISTENTI (/agents/signals, /org-director/advisor).

### AG-13 · Ogni agente ha la sua scheda
- **Domanda:** dove la pagina nomina un agente (un Capo ghost, uno specialista, un segnalatore) si apre la sua scheda, con mandato, perimetro, versione, istruzioni, strumenti, prove superate, consumo e ultime azioni (ADR-0063 D2, «È in anagrafe»)?
- **Difetto tipico:** il Backstage mostra le unità dell'organizzazione ghost ma non il Capo di ciascuna né la sua squadra: niente versione, strumenti, prove o consumo (/organization/backstage).
- **Nel codice:** lo schema delle unità ghost (`schemas/ghost-units.ts`) senza versione, strumenti, prove e consumo dell'agente.
- **Origine:** ADR-0063 D2; collaudo B del 2026-12-07, gruppo AGENTI E ASSISTENTI (/organization/backstage, /agents/cockpit).

### AG-14 · I segnali parlano di questa pagina
- **Domanda:** i segnali degli agenti che la pagina mostra riguardano il suo argomento e il suo perimetro, invece di ripetere gli stessi avvisi su ogni pagina di una famiglia?
- **Difetto tipico:** il quadro sceglie i segnali per prefisso della rotta, così le pagine dell'area personale mostrano gli stessi avvisi anche dove non c'entrano, dal catalogo dei percorsi alla sicurezza dell'account (/me/*).
- **Nel codice:** la corrispondenza fra rotta e aree del quadro (`lib/quadro-aree.ts`) fatta sul prefisso (`["/me", ["personale"]]`) invece che sulla pagina.
- **Origine:** collaudo B del 2026-12-07, gruppo IL MIO SPAZIO (/me/*).

### AG-15 · La segnalazione si giudica utile o inutile
- **Domanda:** chi riceve un segnale o una proposta di un agente può dire se è stato utile, e perché, così che il giudizio torni all'agente (ADR-0063 D7)?
- **Difetto tipico:** le segnalazioni degli agenti si leggono e basta: nessun «utile», «inutile», «sbagliata perché…» (/agents/signals).
- **Nel codice:** lo schema della segnalazione senza un campo di giudizio (`useful`, `utile`, `feedback`) e nessuna rotta che lo scriva.
- **Origine:** ADR-0063 D7; collaudo B del 2026-12-07, gruppo AGENTI E ASSISTENTI (/agents/signals).

## AC — Accessibilità

### AC-01 · WCAG 2.2 AA
- **Domanda:** contrasto, uso da tastiera e fuoco visibile rispettano il livello AA?
- **Difetto tipico:** testo grigio chiaro su fondo bianco; menu non raggiungibili da tastiera.
- **Origine:** Q7 del 2026-11-03.

### AC-02 · Il colore non è l'unico segnale
- **Domanda:** ogni significato dato dal colore ha anche un'icona o un testo, così regge in scala di grigi e in stampa?
- **Difetto tipico:** stato rosso e verde senza parola.
- **Origine:** Claude, 2026-12-07; regola di Enzo sulla scala di grigi dei documenti.

### AC-03 · Nomi accessibili
- **Domanda:** ogni pulsante, icona e elemento interattivo ha un nome leggibile dal lettore di schermo?
- **Difetto tipico:** pulsanti a sola icona senza nome; elementi dei diagrammi senza nome.
- **Origine:** classe K10 del 2026-11-23; controllo E-SENZA-NOME di qa-web.

### AC-04 · Testo dei dati leggibile
- **Domanda:** il corpo del testo dei dati è di almeno 12 px?
- **Difetto tipico:** matrice processi per unità a 10-11 px.
- **Origine:** classe K12 del 2026-11-23.

### AC-05 · Struttura della pagina
- **Domanda:** un solo `main`, titoli in ordine, regioni con nome?
- **Difetto tipico:** landmark annidati, titolo h1 mancante.
- **Origine:** classi K03 e K13 del 2026-11-23.

### AC-06 · Un movimento che dura si può fermare
- **Domanda:** un'animazione che parte da sola e dura più di cinque secondi ha un comando visibile per metterla in pausa, si ferma con «riduci movimento» e smette di girare fuori vista?
- **Difetto tipico:** lo schema animato della landing girava a ciclo continuo senza un pulsante di pausa (WCAG 2.2.2, livello A) (/).
- **Nel codice:** un ciclo `while`/`requestAnimationFrame` o un'animazione CSS `infinite` senza stato di pausa né `prefers-reduced-motion`.
- **Origine:** revisione di design indipendente del 2026-12-13, thread «Riscrivere la landing page di Heuresys» (rilievo I2).

### AC-07 · Il testo di un disegno resta leggibile al telefono
- **Domanda:** il testo dentro un SVG o un'immagine che si rimpicciolisce con lo schermo resta almeno a 12 px a 390 px di larghezza, oppure il suo messaggio è ripetuto in testo HTML leggibile?
- **Difetto tipico:** a 390 px le etichette dello schema degli agenti scendevano a 6-7,6 px (/).
- **Nel codice:** `<svg viewBox=…>` largo il 100% con `font-size` fissi di 10-12 unità.
- **Origine:** revisione di design indipendente del 2026-12-13, thread «Riscrivere la landing page di Heuresys» (rilievo I1).

### AC-08 · Un modulo dice che cosa non va, campo per campo
- **Domanda:** un invio sbagliato mostra accanto a ogni campo un messaggio scritto (non solo `aria-invalid` o un bordo), il consenso mancante lo dice, l'esito è annunciato (`role="status"` o `role="alert"`) e i campi hanno `autocomplete`?
- **Difetto tipico:** il modulo «Prenota una demo» non diceva niente a un invio vuoto e senza il consenso il clic non faceva nulla (/, /demo, /investors).
- **Nel codice:** `aria-invalid={!!errors.x}` senza un testo d'errore; nessun `errorText`; nessun `role` sull'esito.
- **Origine:** revisione di design indipendente del 2026-12-13, thread «Riscrivere la landing page di Heuresys» (rilievo B1).

### AC-09 · Un collegamento non contiene un pulsante
- **Domanda:** ogni invito è un solo elemento interattivo (`Button asChild` con dentro il collegamento), e non un `<a>` che avvolge un `<button>`?
- **Difetto tipico:** tre inviti della landing erano un `<a>` con dentro un `<Button>`: HTML non valido e due pressioni di Tab per ciascuno (/).
- **Nel codice:** `<a …><Button>` o `<Link …><Button>`.
- **Origine:** revisione di design indipendente del 2026-12-13, thread «Riscrivere la landing page di Heuresys» (rilievo I5).

## RS — Riservatezza e permessi

### RS-01 · Dati sensibili mascherati anche negli aggregati
- **Domanda:** le classi mascherate per il ruolo restano mascherate in ogni colonna, nei totali, nei grafici e nella storia?
- **Difetto tipico:** «Salary set to 59143.00 EUR» e «rating 3.88/5» nella storia di una persona senza conferma del secondo fattore.
- **Origine:** QA forense del 2026-11-06 (G-1, G-2); Q2.

### RS-02 · Nessun aggregato che svela il singolo
- **Domanda:** una sintesi su un gruppo molto piccolo (una o due persone) non svela il dato del singolo, per esempio la retribuzione o la valutazione?
- **Difetto tipico:** «retribuzione media» di un'unità con una sola persona.
- **Origine:** Claude, 2026-12-07.

### RS-03 · Pagine generali senza dati personali di altri
- **Domanda:** le sintesi di contesto mostrano conteggi e segnali, e i nomi delle persone solo dove il ruolo di chi guarda lo consente e la decisione lo richiede?
- **Difetto tipico:** elenco nominativo dei rischi di uscita visibile a un ruolo che vede solo aggregati.
- **Origine:** Claude, 2026-12-07; invarianti I16-I22.

### RS-04 · Mai un'azione che il ruolo non può fare
- **Domanda:** la pagina mostra solo i comandi che il ruolo può eseguire?
- **Difetto tipico:** «Modifica» visibile a chi ha la sola lettura.
- **Origine:** voce S-5 del piano interfacce del 2026-11-03; Q6.

### RS-05 · Il mascherato si dichiara
- **Domanda:** un campo nascosto per riservatezza dice di esserlo (per esempio «riservato»), invece di sembrare vuoto o mancante?
- **Difetto tipico:** il giudizio di una valutazione mascherato compare come «—», lo stesso segno di un dato che non c'è (/assessments).
- **Nel codice:** campi di `Masked<…>` resi con lo stesso ripiego dei `null` (`?? "—"`), senza leggere l'elenco dei campi mascherati della risposta.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE › Prestazioni e talento (/assessments).

### RS-06 · La voce dichiara le classi di dato che mostra
- **Domanda:** la voce di menu (registro delle interfacce) dichiara tutte le classi di dato che la pagina mostra (retribuzione, valutazione, dati personali), così che mascheratura e permessi la trattino per ciò che è?
- **Difetto tipico:** la voce degli straordinari dichiara solo l'attività, mentre la pagina mostra importi in euro (/analytics/overtime); la voce delle offerte non dichiara nessuna classe (/recruiting/offers).
- **Nel codice:** la riga della voce nella migrazione del menu con le sole classi di attività, contro importi, giudizi o dati personali letti dal componente.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE (/analytics/overtime, /recruiting/offers).

### RS-07 · Un mandato tecnico non vede né scrive contenuti HR
- **Domanda:** un ruolo tecnico (TENANT_ADMIN, BLUEPRINT_MANAGER, PROCESS_OWNER sulla parte tecnica) può leggere o scrivere retribuzioni, offerte, valutazioni o scenari sulle persone solo se il suo asse gerarchico glielo dà, come vuole ADR-0067?
- **Difetto tipico:** TENANT_ADMIN legge gli importi lordi di tutte le offerte del tenant e può scrivere raccomandazioni retributive, perché il servizio maschera solo il mandato di piattaforma (/recruiting/offers, /compensation-intelligence); un perimetro vuoto toglie ogni filtro, così ruoli senza diritto sulle retribuzioni vedono il compenso di tutto il tenant (/analytics/compensation, /analytics/overtime).
- **Nel codice:** permessi di lettura o scrittura su dati HR concessi a TENANT_ADMIN nelle migrazioni; servizi che mascherano solo con `masksUnderPlatformMandate`; filtri che si applicano solo se `teamPositionIds.length > 0`.
- **Origine:** collaudo B del 2026-12-07, gruppo GESTIONE DELLE PERSONE (/recruiting/offers, /compensation-intelligence, /analytics/compensation, /analytics/overtime).

### RS-08 · Ogni riga ha il suo tenant, e ogni lettura lo filtra
- **Domanda:** ciò che la pagina legge porta il tenant e la query lo filtra, anche quando la riga nasce da un canale pubblico, da un processo di sistema o da una corsa automatica (invariante I5)?
- **Difetto tipico:** le segnalazioni di illeciti nascono senza tenant e l'elenco del custode non filtra, così un custode le legge tutte, mentre il conteggio del quadro, che filtra per tenant, dice «nessuna segnalazione aperta» (/whistleblowing-console); le corse di conservazione dei dati si registrano con tenant nullo e non si rileggono (/admin/gdpr).
- **Nel codice:** `tenantId: null` negli `INSERT`; `SELECT … FROM sys.sys_<tabella>` senza il tenant nella clausola `WHERE` in un repository che serve una pagina del tenant.
- **Origine:** collaudo B del 2026-12-07, gruppo SICUREZZA E CONFORMITÀ (/whistleblowing-console, /admin/gdpr).

### RS-09 · Lo stesso dato ha la stessa regola ovunque
- **Domanda:** un dato riservato (valutazione, rischio di uscita, retribuzione, successione) segue la stessa regola di visibilità in ogni pagina che lo mostra, compresi i riepiloghi e le copie in un'altra pagina?
- **Difetto tipico:** la pagina delle valutazioni mostra alla persona solo quelle comunicate, mentre «Le mie analisi» le mostra l'ultima valutazione anche se non è stata comunicata (ADR-0036 §5); il faldone nasconde alla persona il rischio di uscita che le sue analisi e la sua carriera mostrano (/me/analytics, /me/faldone, /me/career).
- **Nel codice:** due query sulla stessa tabella con filtri diversi (`review_shared_at IS NOT NULL` in una e non nell'altra); regole di chiusura del faldone (`modules/faldone/service.ts`) diverse da quelle dei moduli che mostrano lo stesso dato.
- **Origine:** collaudo B del 2026-12-07, gruppo IL MIO SPAZIO (/me/analytics, /me/faldone).

### RS-10 · Prima di scrivere si sa chi leggerà
- **Domanda:** un modulo in cui la persona scrive qualcosa di sé (un sondaggio, un'autovalutazione, una segnalazione, un commento) dice prima dell'invio se la risposta è anonima, chi la leggerà e per quanto tempo si conserva?
- **Difetto tipico:** il sondaggio riceve dall'API se è anonimo ma non lo dice a chi risponde (/me/surveys).
- **Nel codice:** un campo `isAnonymous` nello schema della risposta che il componente non legge.
- **Origine:** collaudo B del 2026-12-07, gruppo IL MIO SPAZIO (/me/surveys).

## MK — Mercato e prima impressione

### MK-01 · Accanto alla pagina equivalente del mercato
- **Domanda:** messa accanto alla pagina equivalente di Workday, SAP SuccessFactors o Oracle HCM, che cosa mostrano loro che noi non mostriamo, e che cosa mostriamo noi che loro non hanno?
- **Difetto tipico:** una sintesi dell'organico che mostra conteggi dove Workday People Analytics mette in evidenza fattori principali, rischi e opportunità, con narrazioni automatiche su tendenze e indicatori e confronti su indicatori standard (pagina prodotto Workday, https://www.workday.com/en-ca/products/analytics-reporting/augmented-analytics.html, letta il 2026-12-07).
- **Origine:** coordinatore ed Enzo, 2026-12-07.

### MK-02 · La prova del valutatore
- **Domanda:** in dieci secondi un potenziale cliente capisce a che cosa serve la pagina e vede intelligenza, non una scatola vuota?
- **Difetto tipico:** pagine povere e semplificate che danno un'impressione di superficialità e di strumento dilettantistico.
- **Origine:** Enzo, 2026-12-07.

### MK-03 · Nessun segnaposto in vetrina
- **Domanda:** nessuna sezione è un segnaposto (tutte «—», «Nessun dato», zeri da calcolo mancante, testi generici) su un tenant popolato come RTL?
- **Difetto tipico:** sezione Risorse Umane che sembra un semplice segnaposto.
- **Origine:** Enzo, 2026-12-07.

### MK-04 · La storia del tenant si vede
- **Domanda:** le pagine che si mostrano a un cliente usano la storia di 36 mesi di RTL (andamenti, eventi, cambiamenti), e non solo la fotografia di oggi?
- **Difetto tipico:** grafici con un solo punto.
- **Origine:** Claude, 2026-12-07; storia36.

### MK-05 · Coerenza di prodotto
- **Domanda:** la pagina ha la stessa cura grafica e la stessa voce delle migliori pagine di Heuresys, così il prodotto sembra uno e non un insieme di prototipi?
- **Difetto tipico:** pagine nuove rifinite accanto a pagine vecchie con un altro stile.
- **Origine:** Claude, 2026-12-07.

### MK-06 · Nessuna voce senza un flusso che la alimenti
- **Domanda:** ogni voce della barra laterale mostra dati che un flusso reale del prodotto produce (persone, agenti, processi in esecuzione), e non una pagina che per costruzione resterà vuota o mostra solo il modello senza l'esecuzione?
- **Difetto tipico:** «Approvazioni» del ramo Progetti filtra richieste di tipo progetto che nessun flusso crea: è sempre vuota (/project-approvals); i processi del tenant mostrano il catalogo delle attività ma nessuna istanza in corso, durata o ritardo, quindi non dicono dove si blocca il lavoro (/tenant-processes, /dashboard/process).
- **Nel codice:** un filtro su un tipo (`resource_type = 'PROJECT'`) che nessun `INSERT` del codice scrive; pagine di processo che leggono solo tabelle di definizione (`*_process`, `*_activity`) e nessuna tabella di esecuzione.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE (/project-approvals, /tenant-processes, /tenant-processes/ispeziona, /dashboard/process).

### MK-07 · Nessuno strumento di lavorazione interna in vetrina
- **Domanda:** la pagina del prodotto è libera da strumenti che servono a chi la costruisce (note di revisione, campi «scrivi che cosa cambiare», pulsanti per copiare appunti, tracce di prova), oppure questi si accendono solo con un permesso di progettazione?
- **Difetto tipico:** sotto ogni vista Ispeziona e in ogni finestra c'è un campo «Note su questa vista» con il segnaposto «Scrivi che cosa cambiare in questa vista» e il pulsante «Copia tutte le note», salvati nel browser (/projects/ispeziona, /tenant-processes/ispeziona).
- **Nel codice:** `localStorage` usato per appunti di revisione; testi segnaposto rivolti a chi sviluppa; componenti di revisione senza `useCan(...)`.
- **Origine:** collaudo B del 2026-12-07, gruppo ORGANIZZAZIONE (/projects/ispeziona, /tenant-processes/ispeziona).

### MK-08 · Una pagina pubblica ha una hero vera, con il logo
- **Domanda:** la prima schermata di una pagina pubblica (landing, investitori, demo) apre con il logo ufficiale in evidenza, il titolo che dice che cosa è il prodotto, l'invito principale e un elemento che lo fa vedere al lavoro, e non con un titolo centrato su fondo vuoto?
- **Difetto tipico:** la landing di giugno apriva con un titolo e un pulsante centrati, il logo piccolo in testata e nessuna immagine o schema: «manca una vera e propria hero section con il logo e questo non va bene» (/).
- **Nel codice:** la prima `section` della pagina senza logo né illustrazione; il logo solo nell'`header`.
- **Origine:** Enzo, 2026-12-13 17:57 Roma, thread «Riscrivere la landing page di Heuresys».

### MK-09 · Il logo è quello ufficiale
- **Domanda:** il logo mostrato è quello del file ufficiale (Exo 2 700 per tutte le lettere, corpo #2563EB, «y» #a855f7 anch'essa a 700) e il carattere Exo 2 è davvero caricato dalla pagina, invece di ripiegare su un carattere di sistema?
- **Difetto tipico:** `HeuresysWordmark` in variante «default» disegna la «y» a peso 500 e il sito non carica Exo 2: il logo appare in un carattere qualunque con la «y» sottile; «quello giusto ha anche la y in grassetto» (/, /investors, /demo, /jobs).
- **Nel codice:** `<HeuresysWordmark />` senza `variant="brand"`; nessun `Exo_2` di `next/font/google` nel modulo che lo mostra; `document.fonts` senza una faccia «Exo 2» caricata.
- **Origine:** Enzo, 2026-12-13 18:03 Roma, thread «Riscrivere la landing page di Heuresys»; file ufficiale `ux-design/heuresys_uxix_brand_identity_bundle_v1/assets/logo/heuresys-wordmark.svg`.

### MK-10 · Titolo e anteprima di condivisione nella lingua della pagina
- **Domanda:** una pagina pubblica ha un titolo, una descrizione, un indirizzo canonico e i dati Open Graph propri, nella lingua in cui è mostrata, invece di ereditare quelli generici del layout?
- **Difetto tipico:** la landing ereditava «Heuresys» e la descrizione «HRMS / BPM platform — admin console + employee self-service», in inglese anche sulla pagina italiana, senza Open Graph (/).
- **Nel codice:** una `page.tsx` pubblica con `"use client"` in testa, quindi senza `metadata` o `generateMetadata`.
- **Origine:** revisione di design indipendente del 2026-12-13, thread «Riscrivere la landing page di Heuresys» (rilievo B2).

---

## Registro delle aggiunte

Una riga per ogni criterio aggiunto, corretto o ritirato dopo la prima versione: data, criterio, che cosa è cambiato, origine, pagina dove è stato visto.

| data | criterio | cambiamento | origine | pagina |
|---|---|---|---|---|
| 2026-12-07 | PC-01 | prima versione della lista: 117 criteri in 14 famiglie | messaggi di Enzo del 2026-12-07 (00:51 e 01:24 UTC), aggiunte del coordinatore, regole del repo, aggiunte di Claude | Panoramica, Contesti |
| 2026-12-07 | NV-02 | articoli e preposizioni minuscoli: da lettura adottata a regola confermata | Enzo, 2026-12-07 01:46 UTC: «articoli e preposizioni restano minuscoli, come in «Catene di Sicurezza»» | barra laterale |
| 2026-12-07 | ET-10 | aggiunto: il nome dice la misura vera (etichette che promettono una misura diversa da quella calcolata) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo» | /dashboard/company, /dashboard/platform |
| 2026-12-07 | PC-09 | aggiunto: un catalogo dice che cosa usa il tenant | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /job-catalog, /organization/operating-models |
| 2026-12-07 | VA-13 | aggiunto: ciò che l'API calcola arriva a video | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /organization/org-chart, /analytics/org-network, /process-owner |
| 2026-12-07 | VA-14 | aggiunto: piano con consuntivo e linea di oggi | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /projects, /tenant-projects, /dashboard/projects |
| 2026-12-07 | VA-15 | aggiunto: la coda dice chi decide, da quando, entro quando | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /approvals, /project-approvals, /dashboard/process |
| 2026-12-07 | RA-11 | aggiunto: legami disegnati che esistono nel dato | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /tenant-processes/ispeziona |
| 2026-12-07 | ET-11 | aggiunto: l'aiuto spiega questa misura (non un'altra con la stessa parola) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /org-director/health, /consolidation |
| 2026-12-07 | ET-12 | aggiunto: un nome non copre due concetti (rovescio di ET-05) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /organization/hierarchy-levels, /job-catalog |
| 2026-12-07 | SP-08 | aggiunto: il titolo viene prima del modulo di scrittura | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /blueprints, /tenants, /content |
| 2026-12-07 | IN-11 | aggiunto: ciò che scrivo si vede dove lo cerco | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /process-owner |
| 2026-12-07 | AG-09 | aggiunto: chi approva vede la proposta | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /consolidation, /seed-acquisition/runs |
| 2026-12-07 | MK-06 | aggiunto: nessuna voce senza un flusso che la alimenti | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /project-approvals, /tenant-processes |
| 2026-12-07 | MK-07 | aggiunto: nessuno strumento di lavorazione interna in vetrina | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /projects/ispeziona, /tenant-processes/ispeziona |
| 2026-12-07 | VD-10 | affinato: nel codice anche `total: items.length` dopo un `LIMIT` | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo ORGANIZZAZIONE | /admin/dati-di-riferimento |
| 2026-12-07 | VD-13 | aggiunto: il raggiungimento rispetta polarità e fonte | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /analytics/kpi |
| 2026-12-07 | VD-14 | aggiunto: la previsione dichiara metodo, orizzonte, incertezza e base | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /analytics/predictions, /scenarios |
| 2026-12-07 | VA-16 | aggiunto: l'obbligo dice la norma | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /learning/mandatory |
| 2026-12-07 | VA-17 | aggiunto: lo scenario si pone da chi guarda | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /scenarios |
| 2026-12-07 | SP-09 | aggiunto: le schede contengono ciò che separano | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /learning |
| 2026-12-07 | IN-12 | aggiunto: ogni rimando porta dove il dato c'è | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /time-off, /users, /talent-review |
| 2026-12-07 | AG-10 | aggiunto: una verifica che non gira non si dichiara fatta | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /recruiting |
| 2026-12-07 | RS-05 | aggiunto: il mascherato si dichiara | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /assessments |
| 2026-12-07 | RS-06 | aggiunto: la voce dichiara le classi di dato che mostra | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /analytics/overtime, /recruiting/offers |
| 2026-12-07 | RS-07 | aggiunto: un mandato tecnico non vede né scrive contenuti HR (ADR-0067) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /recruiting/offers, /compensation-intelligence, /analytics/compensation |
| 2026-12-07 | VD-06 | affinato: anche pagine sorelle con finestre di periodo diverse | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /lifecycle/*, /shifts |
| 2026-12-07 | VA-05 | affinato: il perché in numeri normalizzati senza azione | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /insights |
| 2026-12-07 | NV-04 | affinato: la voce chiede un permesso e la sua API un altro | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /learning/training-initiatives |
| 2026-12-07 | IN-03 | affinato: transizioni di stato che il server rifiuta sempre | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo GESTIONE DELLE PERSONE | /recruiting |
| 2026-12-07 | VD-15 | aggiunto: vigente è ciò che il server applica | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo SICUREZZA E CONFORMITÀ | /admin/roles, /admin/mfa-policy |
| 2026-12-07 | VD-16 | aggiunto: il confronto tiene conto del calendario | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/time-off |
| 2026-12-07 | VA-18 | aggiunto: ciò che si calcola su di me me lo dice da allenatore (ADR-0031) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/career, /me/analytics |
| 2026-12-07 | IN-13 | aggiunto: un dovere non dipende da un avviso | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/inbox, /me/notifications |
| 2026-12-07 | AG-11 | aggiunto: gli agenti si governano dalla pagina che li mostra | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo AGENTI E ASSISTENTI | /agents/tokens, /admin/agent-requests, /organization/backstage |
| 2026-12-07 | AG-12 | aggiunto: regola o agente, l'etichetta dice la verità (ADR-0063 D9) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo AGENTI E ASSISTENTI | /agents/signals, /org-director/advisor |
| 2026-12-07 | AG-13 | aggiunto: ogni agente ha la sua scheda (ADR-0063 D2) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo AGENTI E ASSISTENTI | /organization/backstage, /agents/cockpit |
| 2026-12-07 | AG-14 | aggiunto: i segnali parlano di questa pagina | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/* |
| 2026-12-07 | AG-15 | aggiunto: la segnalazione si giudica utile o inutile (ADR-0063 D7) | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo AGENTI E ASSISTENTI | /agents/signals |
| 2026-12-07 | RS-08 | aggiunto: ogni riga ha il suo tenant, e ogni lettura lo filtra | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo SICUREZZA E CONFORMITÀ | /whistleblowing-console, /admin/gdpr |
| 2026-12-07 | RS-09 | aggiunto: lo stesso dato ha la stessa regola ovunque | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/analytics, /me/faldone |
| 2026-12-07 | RS-10 | aggiunto: prima di scrivere si sa chi leggerà | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/surveys |
| 2026-12-07 | VA-16 | affinato: anche i casi con un termine di legge, con la scadenza calcolata dalla data di nascita | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo SICUREZZA E CONFORMITÀ | /whistleblowing-console, /admin/gdpr |
| 2026-12-07 | TB-10 | affinato: un documento elencato si apre o si scarica | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/documents |
| 2026-12-07 | IN-11 | affinato: chi ha scritto lo ritrova nelle sue pagine | collaudo B, thread «Collaudare il frontend dal codice, gruppo per gruppo», gruppo IL MIO SPAZIO | /me/career/target |
| 2026-12-07 | NV-07 | affinato: il filo della posizione in ogni pagina e il ritorno al punto di partenza, non solo all'elenco | Enzo, 2026-12-07 17:11 UTC, thread «Proporre una navigazione coerente fra pagine» | /recruiting/requisitions → /positions/[id] |
| 2026-12-07 | NV-09 | aggiunto: un clic nella pagina non cambia contesto senza dirlo | Enzo, 2026-12-07 17:11 UTC, thread «Proporre una navigazione coerente fra pagine» | /admin/roles, /recruiting/requisitions |
| 2026-12-07 | NV-10 | aggiunto: schede e barra seguono una regola sola | Enzo, 2026-12-07 17:11 UTC, thread «Proporre una navigazione coerente fra pagine» | /career-succession, /admin/roles |
| 2026-12-07 | NV-11 | aggiunto: la navigazione si giudica sull'intero sistema | Enzo, 2026-12-07 17:11 UTC, thread «Proporre una navigazione coerente fra pagine» | barra delle schede, tutte le pagine |
| 2026-12-07 | PC-10 | aggiunto: una voce personale mostra la persona, non il tutto | Enzo, 2026-12-07 19:07 UTC, thread «Rifare la pagina La mia posizione» | /me/org-chart |
| 2026-12-07 | PC-11 | aggiunto: Il mio spazio mostra e gestisce solo il dominio e il perimetro della persona collegata | Enzo, 2026-12-07 19:11 UTC, thread «Limitare Il mio spazio ai dati dell'utente» | /me/org-chart, /me/matching, /me/team, /me/career/target |
| 2026-12-07 | PC-12 | aggiunto: una proposta di carriera alla persona è una crescita professionale e retributiva, con motivo, distanza, salto e primo passo | Enzo, 2026-12-07 20:51 e 20:54 UTC, thread «Limitare Il mio spazio ai dati dell'utente» | /me/career/target, /me/career, /me/matching |
| 2026-12-13 | MK-08 | aggiunto: una pagina pubblica ha una hero vera, con il logo | Enzo, 2026-12-13 17:57 Roma, thread «Riscrivere la landing page di Heuresys» | / |
| 2026-12-13 | MK-09 | aggiunto: il logo è quello ufficiale, con la y a 700 ed Exo 2 caricato | Enzo, 2026-12-13 18:03 Roma, thread «Riscrivere la landing page di Heuresys» | /, /investors, /demo, /jobs |
| 2026-12-13 | MK-10 | aggiunto: titolo e anteprima di condivisione nella lingua della pagina | revisione di design indipendente, 2026-12-13, thread «Riscrivere la landing page di Heuresys» | / |
| 2026-12-13 | AC-06 | aggiunto: un movimento che dura si può fermare | revisione di design indipendente, 2026-12-13 | / |
| 2026-12-13 | AC-07 | aggiunto: il testo di un disegno resta leggibile al telefono | revisione di design indipendente, 2026-12-13 | / |
| 2026-12-13 | AC-08 | aggiunto: un modulo dice che cosa non va, campo per campo | revisione di design indipendente, 2026-12-13 | /, /demo, /investors |
| 2026-12-13 | AC-09 | aggiunto: un collegamento non contiene un pulsante | revisione di design indipendente, 2026-12-13 | / |
