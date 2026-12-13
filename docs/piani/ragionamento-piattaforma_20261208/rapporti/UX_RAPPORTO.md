# UX_RAPPORTO — Le pagine che consigliano: a chi rispondono, e come dovrebbero rispondere

Responsabile UX / prodotto, 8 dicembre 2026. Codice letto su `heuresys-advanced` (main 23d6863), misure in sola lettura sulla produzione (tenant RTL Bank, `86ba7a65…`), query in `misure/UX_0*.sql`. I criteri di `CRITERI.md` sono il metro: qui non si ripetono, si cercano le classi che non coprono. Restano fuori, perché già nei due thread in corso, la pertinenza dei cataloghi e il motore di carriera in sei passi (Valentina Conti).

## 0. Le quattro persone campione (UX_03, UX_07)

| Persona | Posizione | Ruoli d'accesso | Livello della Panoramica | Segnali degli agenti ricevuti |
|---|---|---|---|---|
| Marchetti, Federica | Direttore Generale, EX-1 | CEO, USER | TEAM (dirige la radice «RTL Bank S.p.A.») | 6 |
| Conti, Valentina | Capo Divisione Risorse Umane, EX-2 | HRMS_MANAGER, MANAGER, USER | TENANT | 13 |
| Costa, Cristina | Direttore di Filiale, QD3 | BRANCH_MANAGER, USER | TEAM (una filiale) | 0 |
| Amato, Gabriele | Gestore Piccole Imprese, 3A2L | USER | nessuno: niente Panoramica | 0 |

Su 158 persone: 4 con un mandato che apre il tenant, 35 che dirigono almeno un'unità, 119 (75%) che non dirigono niente e vedono solo Il mio spazio.

## 1. Audit per pagina (sintesi)

| Pagina | Chi la guarda | La sua domanda | Che cosa risponde oggi | Punto di vista | Classi |
|---|---|---|---|---|---|
| Panoramica `/dashboard` | DG, capi, HR | «Come sta la mia parte di azienda, che cosa devo guardare oggi?» | 5 conteggi (persone, posizioni, unità, percorsi, divari) con variazione sulla settimana prima, 10 divari gravi con nome, 10 eventi | tenant o catena, deciso dal ruolo d'accesso | UX-01, 02, 03, 08 |
| Cruscotti di famiglia `/dashboard/[famiglia]` | come sopra | «Dove intervenire?» | elenchi e serie: valutazioni contate per trimestre, buste paga contate per mese, formazione per stato | catalogo e attività | UX-03, 04 |
| Quadro degli insight (in testa a ogni pagina) | chiunque | «Che cosa non va qui, per me?» | 31 frasi su conteggi; 1 con un confronto nel tempo, 0 con un obiettivo; 4 personali, nessuna sulla crescita | pagina, non persona | UX-08, 09, 11 |
| Backstage e cockpit | piattaforma, Capo HR | «L'organizzazione ghost lavora bene?» | spie con soglie e polarità, interventi con piano, effetto atteso, equità ed esito: il modello migliore, ma 0 interventi in RTL | tenant | UX-09 |
| `/org-director`, `/org-director/health`, `/advisor` | Capo HR, DG | «Quali capacità mi mancano, quali unità sono fragili?» | indice di salute con copertura dichiarata; consigli con citazioni verificate e priorità, senza primo passo né responsabile | tenant | UX-09 |
| `/analytics/workforce` | HR, capi | «Ho le persone giuste dove servono, e fra un anno?» | persone per unità e per titolo | anagrafe | UX-03, 04 |
| `/analytics/kpi`, `/kpis` | capi, HR | «Raggiungiamo gli obiettivi di business?» | raggiungimento medio su 9 indicatori fermi al 31/12/2025 | catalogo più evidenze | UX-10 |
| `/insights` (+ divari, prontezza) | HR | «Chi rischio di perdere, chi è pronto, dove mancano competenze?» | punteggi per persona con fattori ed equità | tenant | UX-05, 06, 07 |
| `/talent-review` | HR, DG (talent:read) | «Su chi investo, chi copre i ruoli chiave?» | 9-box da `talent_scores`, prontezza da `readiness_scores`, idoneità | tenant | UX-05, 07 |
| `/career-succession` | HR | «Le posizioni critiche hanno un successore pronto?» | candidati con prontezza dichiarata | catalogo dei piani | UX-05 |
| Il mio spazio `/me` | ogni persona | «Come sto andando, che cosa faccio dopo, quanto conto qui?» | email, ruoli d'accesso, titolo della posizione, numero di corsi e di divari | anagrafe di sé | UX-11 |
| `/me/career`, `/me/analytics` | ogni persona | «Dove posso arrivare e come?» | obiettivi, percorsi, lo stesso punteggio chiamato «Rischio di abbandono» in una pagina e «Indice di stabilità del percorso» nell'altra, con pesi e contributi | modello | UX-05, 11 |
| `/me/team` | capo filiale | «Come sta la mia squadra, chi ha bisogno di me?» | nomi dei membri con «capo» o «membro» | anagrafe | UX-12 |
| `/learning`, `/learning/paths` | HR formazione | «La formazione chiude i divari che contano?» | 122 moduli visibili, 9 usati in RTL; 50 percorsi | catalogo | UX-04 |
| `/scenarios`, `/analytics/predictions` | DG, HR | «Che cosa succede se…?» | scenari già calcolati, previsioni importate | catalogo | coperti da VA-17, VD-14 |
| Assistente | chiunque | domanda libera | risposta con fonti cliccabili (buona base) | perimetro della persona | — |

## 2. Classi di errore concettuale

**UX-01 · Il punto di vista lo decide il ruolo d'accesso, non la posizione.** Gravità alta.
Dove: `lib/scope/domains.ts:342` (`scopeTierAndRole`), `dashboard/repository.ts:496` (nessuna tendenza a livello TEAM), `:73` (percorsi nascosti per una «catena»). Evidenza (UX_03, UX_04): la Direttrice Generale ha il ruolo CEO, che non è un mandato di tenant, quindi riceve la vista «TEAM» del capo squadra: niente tendenze, niente percorsi, badge «Ambito TEAM», benché la sua catena sia l'intera banca. CEO non ha `insights:view`: non vede né rischio d'uscita né divari; il quadro le nasconde le lenti `soloMandatoHR`. La sua sottoposta Conti vede di più. Causa: il perimetro nasce dai permessi tecnici, non dalla posizione.

**UX-02 · Tempo tecnico al posto del tempo di business.** Gravità media.
Dove: `dashboard/repository.ts:461-551`. La «tendenza» è il conteggio cumulativo per `created_at` settimanale, confrontato con la settimana prima: 0 persone create nelle ultime 8 settimane (UX_01), quindi il segno è sempre «0% vs settimana prec.», e un organico che perde 7 persone in un anno non scende mai (si contano solo i presenti oggi). I divari formativi non hanno uno stato (`sys_learning_gaps` senza colonna di chiusura): 270, crescono soltanto. Per una banca la settimana non è un periodo di governo: lo sono il mese, il trimestre, il budget.

**UX-03 · Il volume di attività mostrato come esito.** Gravità media.
Dove: `dashboard/blocchi.ts` — «Andamento valutazioni» conta le valutazioni per trimestre, «Retribuzioni» conta le buste paga per mese, «Formazione» conta le assegnazioni per stato, «Organico» delle filiali conta teste. Nessuna di queste serie dice se le persone vanno meglio, costano di più o imparano; lo stesso vale per valutazioni, formazione e assenze di HR e per la formazione personale, tutte conteggi per stato. Le valutazioni sono attribuite all'unità di oggi della persona: la storia si sposta con chi si sposta.

**UX-04 · Offerta senza domanda.** Gravità alta.
Dove: `blocchi.ts` («Copertura competenze»: le 15 competenze più possedute), `/analytics/skills`, `/learning`. Evidenza (UX_05): le posizioni di RTL richiedono 311 competenze; **256 sono possedute da meno della metà di chi ne ha bisogno**. «Analisi finanziaria» è richiesta a 75 titolari e posseduta da 0; «Gestione del rischio» richiesta a 50, posseduta da 0. La pagina mostra in cima «problem solving» e «gestire la contabilità», cioè ciò che c'è. La formazione mostra 122 moduli, 9 usati. Causa: le pagine nascono dalla tabella che si ha (catalogo, evidenze), non dalla domanda «che cosa manca rispetto a ciò che serve». Probabile anche un disallineamento fra le voci richieste e quelle registrate sulle persone: va verificato, perché da solo spiega gli zeri.

**UX-05 · Una domanda, più risposte.** Gravità alta.
Evidenza (UX_02): «quanto è pronta questa persona per quella posizione» vive in cinque posti: `successor_candidates.readiness_level` (/career-succession), `successor_readiness`, `readiness_scores` (/talent-review, 88 righe, nessuna sui 22 candidati veri), `succession_scores`, `succession_readiness_scores` (/insights, 468 righe). Dove due risposte esistono sulla stessa coppia, **5 su 6 si contraddicono**: Mariani, Luca per la Direzione Sviluppo Software è «pronto fra 2 anni» nel piano e «fra 6 mesi» nell'insight; Costa, Alice «pronta ora» contro «6 mesi». Il 9-box esiste due volte: `talent_scores` (talent review, 153 persone) e la vista sulle valutazioni (158 persone, 140 in più di un quadrante perché la vista tiene tutti i cicli). «Lacuna» esiste due volte: 270 divari, di cui 123 gravi o critici (Panoramica, /gaps) e 156 punteggi di divario con 0 «divario maggiore» (/insights/skill-gap). Lo stesso punteggio d'uscita si chiama «Rischio di abbandono» in /me/career e «Indice di stabilità del percorso» in /me/analytics. Causa: nessun giudizio ha un proprietario unico (VD-01 vede solo l'effetto).

**UX-06 · Modelli che non possono scattare e non si possono verificare.** Gravità alta.
Dove: `insights/service.ts:223` (soglie 65 e 85), `insights/repository.ts:266` (DELETE e INSERT). Evidenza (UX_02, UX_04): punteggio d'uscita massimo in RTL 46,2 su 100, 0 persone in fascia alta, mentre 7 persone sono uscite negli ultimi 12 mesi e 16 in 36. La lente «rischio d'uscita» del quadro, che tace sotto lo zero, non parlerà mai. I punteggi si sovrascrivono a ogni calcolo: non resta la previsione di ieri da confrontare con l'uscita di oggi, quindi nessuno può dire se il modello funziona. Il metodo giusto esiste già (`insights/probabilita.ts`, intervalli e prova su periodo tenuto da parte) ma non alimenta queste pagine.

**UX-07 · Classificazioni senza fondo.** Gravità media.
Evidenza (UX_02, UX_06): nel 9-box di talent review nessuno ha prestazione sotto 39; le bande sono STAR 40, HIGH_PERFORMER 29, CORE 84, nessuna bassa. Il 26% dell'organico è «stella». Divari di competenze: 142 minori, 14 moderati, 0 maggiori. Una griglia senza la riga di chi è in difficoltà non aiuta a decidere, e contraddice UX-04.

**UX-08 · L'insight non ha posto per base, confronto, obiettivo e previsione.** Gravità media.
Dove: `packages/shared/src/schemas/quadro.ts:39`. Lo schema ha titolo, valore, dettaglio, andamento e un collegamento. Su 31 lenti 17 non hanno nessun termine di paragone; in 13 il campo `prima` è usato per altro (totale, scaduti, sottoinsieme); l'andamento è calcolato per una sola lente (`quadro/service.ts:83`). Nessuna lente ha un obiettivo. La causa è nel contratto, non nella pagina (VA-03).

**UX-09 · Cinque forme di «che cosa fare», nessuna completa; la più completa è vuota e nascosta.** Gravità alta.
Le forme: insight del quadro (frase e collegamento), consiglio dell'advisor (citazioni e priorità, verificate: buono), segnale d'agente (40 in RTL, 0 giudicati, 3 segnalatori, 10 destinatari), proposta dell'assistente (57), intervento del cockpit. Solo l'ultimo ha piano, effetto atteso, fonti, persone toccate, verifica d'equità, valore di partenza ed esito misurato (`000530`): in RTL ce ne sono **0**, e lo vedono solo piattaforma e Capo HR. Nessuna forma porta insieme responsabile, scadenza, primo passo e confronto con il passato.

**UX-10 · La persona non è legata al business.** Gravità alta.
Evidenza (UX_06): 2.189 obiettivi, **0 collegati a un obiettivo superiore**, 620 scaduti e ancora aperti (28%); le evidenze sugli indicatori sono 248 su 9 indicatori, l'ultimo periodo è il 31/12/2025 e nessuna pagina lo dice; **0 posizioni attive su 167 hanno il peso economico**. Nessuna pagina può quindi rispondere «quanto pesa questa persona, o questa filiale, sul risultato», che è la domanda di Enzo sul «peso attuale nell'azienda e nel business».

**UX-11 · Il mio spazio è uguale per la Direttrice Generale e per il neoassunto, e non parla di futuro.** Gravità alta.
Dove: `me/_components/summary-tab.tsx`. Mostra saluto, email, ruoli d'accesso («Ruoli: CEO, Utente»), titolo della posizione e due conteggi. Non dice come sta andando la persona rispetto al suo obiettivo e ai pari livello, che cosa le conviene fare questa settimana, quale crescita è realistica, quanto conta. I segnali degli agenti non arrivano mai alla persona su di sé: Amato 0, e nessuna lente personale riguarda crescita o competenze (4 lenti personali: ferie, obiettivi, formazione, richieste). Il punteggio d'uscita le arriva come tabella di pesi e contributi normalizzati.

**UX-12 · Il capo di filiale non ha una vista per guidare la squadra.** Gravità media-alta.
`/me/team` è un elenco di nomi; la Panoramica a livello TEAM ha quattro conteggi e i divari con nome; Costa ha ricevuto 0 segnali; nessuna pagina mette insieme per la sua filiale assenze, obiettivi, formazione obbligatoria, chi è pronto a crescere, chi rischia di andarsene, risultati commerciali. Sono 35 persone, quelle che decidono ogni giorno.

**UX-13 · Un ripiego che allarga il perimetro.** Gravità bassa (latente).
`dashboard/repository.ts:46-84`: con livello TEAM e nessuna posizione diretta si cade nel ramo del tenant, con conteggi e nomi dell'intera banca (il commento in `service.ts:263` dice il contrario: «il frontend mostra lo stato vuoto»). Oggi in RTL ci sono 2 capi squadra senza unità né mandato, ma TEAM_LEADER non ha `dashboard:view` (UX_04): non raggiungibile oggi, raggiungibile domani con una sola concessione.

## 3. Le tracce nascoste

- La banca non ha nessuno che possieda «Gestione del rischio» né «Analisi finanziaria» fra chi le deve avere (UX-04): o è il difetto più grave del tenant, o è un disallineamento di identificativi che falsa tutte le pagine di competenze. In entrambi i casi nessuna pagina lo ha mai detto.
- La pianificazione della successione si contraddice con sé stessa in 5 casi su 6 (UX-05), e la talent review non ha nessun punteggio sui 22 candidati veri.
- Il modello d'uscita non ha mai segnalato nessuno e non può essere messo alla prova (UX-06).
- La Direttrice Generale è la persona peggio servita dai cruscotti di sintesi (UX-01).
- Gli obiettivi non scendono a cascata (UX-10): il dato della persona e quello del business oggi non si incontrano in nessun punto del modello.

## 4. Il modello di arrivo

### Le domande, per persona

- **Dipendente, su di sé**: come sto andando rispetto ai miei obiettivi e ai pari livello? Che cosa conta per me questa settimana (scadenze, ferie, formazione obbligatoria)? Dove posso arrivare qui e che cosa mi manca? Che cosa la piattaforma pensa di me, perché, e come lo cambio? Quanto pesa il mio lavoro sul risultato della mia unità?
- **Capo, sulla squadra**: chi ha bisogno di me adesso (richieste, scadenze, segnali)? La squadra raggiunge gli obiettivi dell'unità, e chi traina o frena? Chi è pronto a crescere, chi rischia di andarsene, chi mi sostituisce? Le competenze bastano per il piano dei prossimi 12 mesi?
- **Capo HR, sul tenant**: dove si concentrano uscite, assenze, costo e divari, e perché? Le posizioni critiche sono coperte, oggi e fra 24 mesi? Le politiche (retribuzione, formazione, promozioni) sono eque fra generi, sedi, livelli? Che cosa hanno trovato gli agenti, e che cosa hanno prodotto le decisioni prese?
- **DG, sull'azienda**: l'organizzazione regge il piano industriale (capacità, costo del personale, produttività per filiale)? Quali tre rischi di persone possono colpire il risultato, con che probabilità e quando? Il vertice ha successori pronti? Che cosa succede se apro, chiudo o accorpo?

### La forma di un esito eccellente (insight o proposta, un solo schema)

1. **Fatto**: una frase con numero, luogo, periodo e **base** («7 uscite volontarie su 158 persone, 12 mesi»).
2. **Confronto**: con il periodo prima, con l'obiettivo, con i pari (unità, livello CCNL), con la soglia, e la polarità.
3. **Perché conta per te**: il legame con la domanda della persona e con il business (costo, risultato, rischio normativo).
4. **Previsione**: che cosa succede se non si fa niente, con orizzonte, metodo e intervallo; la data del calcolo e la freschezza dei dati.
5. **Opzioni**: da una a tre, ognuna con effetto atteso e costo.
6. **Primo passo**: un'azione eseguibile sul posto, con chi decide e la scadenza; l'agente prepara la bozza, la persona conferma.
7. **Fonti cliccabili**: le righe, la regola o il modello, la versione.
8. **Equità e riservatezza dichiarate**: chi è toccato, verifica di equità, che cosa resta mascherato e perché.
9. **Ritorno**: «utile, inutile, sbagliata perché…», e dopo la decisione l'esito misurato contro il valore di partenza.

È lo schema dell'intervento del cockpit, esteso a tutti.

### Come si riorganizzano le pagine

Ogni persona ha una pagina d'ingresso sulle sue domande (**Il mio spazio**, **La mia squadra**, **Il tenant** per l'HR, **L'azienda** per la DG): sintesi, eccezioni, previsione, azioni. Le pagine di oggi diventano il dettaglio a cui l'esito porta, filtrato sul suo insieme. Il perimetro viene dalla posizione e dalla catena; il permesso decide solo che cosa si maschera.

## 5. Che cosa serve, in ondate

**Ondata 1 — una verità per domanda (dati e calcolo, niente di visibile).** Un solo giudizio di prontezza (dichiarata dal piano, calcolata come secondo parere con lo scarto dichiarato), un solo 9-box (l'ultimo ciclo), una sola «lacuna» con stato e chiusura. Verificare il disallineamento fra competenze richieste e possedute. Storia delle previsioni in sola aggiunta e soglie tarate sulla distribuzione reale, con una prova sulle uscite dei 36 mesi. Obiettivi a cascata, peso economico delle posizioni, data di freschezza su ogni evidenza. Tendenze su date di business (assunzione, uscita, periodo), al mese.

**Ondata 2 — un contratto per gli esiti.** Lo schema in nove parti, generalizzando `sys_cockpit_interventions`; quadro, advisor, segnali, proposte dell'assistente e cockpit lo producono tutti; le lenti senza base, confronto o primo passo non si pubblicano. Un risolutore del «punto di vista» per posizione (azienda, tenant, catena, sé), separato dai permessi; il ramo di ripiego di UX-13 diventa uno stato vuoto.

**Ondata 3 — le bozze per Enzo.** Quattro bozze delle pagine d'ingresso (Il mio spazio, La mia squadra, Il tenant, L'azienda) e due bozze di un esito (una proposta di carriera dal thread di Il mio spazio, un rischio di squadra per un capo filiale), in italiano e inglese, persone «Cognome, Nome», stato in ultima colonna, niente sigle. Si costruisce solo ciò che Enzo sceglie.

**Ondata 4 — costruzione e agenti.** Le pagine scelte; i Capi dell'organizzazione ghost producono gli esiti sulle domande di ciascuna persona, a partire dai 35 capi di unità e dai 119 dipendenti che oggi non ricevono niente; misura mensile: esiti giudicati utili, decisioni prese, effetto misurato.

### Nuovi criteri proposti per `CRITERI.md`

Da aggiungere nella famiglia VA o in una famiglia nuova «PV — Punto di vista»: il perimetro segue la posizione e non il ruolo d'accesso (UX-01); la serie misura un esito e non un volume (UX-03); si mostra la domanda accanto all'offerta (UX-04); un giudizio ha un solo proprietario (UX-05); una soglia può scattare sui dati reali e la previsione si conserva per la verifica (UX-06); una classificazione ha un fondo (UX-07); la persona riceve esiti su di sé (UX-11).

## Query eseguite

`UX_00_utenti.sql` (tabelle), `UX_01_trend_tecnico.sql`, `UX_02_prontezza_contraddizioni.sql`, `UX_03_quattro_persone.sql`, `UX_04_perimetro_vuoto.sql`, `UX_05_offerta_domanda.sql`, `UX_06_persona_business.sql`, `UX_07_formati_proposta.sql`, tutte in `misure/`, eseguite l'8/12/2026 in sola lettura. Non misurato: la causa degli zeri in UX-04, lo stato «aperto» dei segnali (vocabolario non verificato).
