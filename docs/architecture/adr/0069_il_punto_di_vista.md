# ADR-0069 — Il punto di vista: chi guarda, chi è il capo, chi vede la successione

- **Status**: ACCETTATO IN PARTE il 2027-01-02 da Enzo Spenuso, alle 12:53 ora di Roma («sì» alla proposta sulla PR 838): D2, D4 e, di D3, obiettivi e valutazioni. D1, D5, D6 e il resto di D3 restano PROPOSTI. Vedi §6.
- **Date**: 2026-12-14
- **Redatto da**: Claude Code, thread «Ripensare il ragionamento della piattaforma» del progetto «ENZO: heuresys ecosystem». Giro 3, voce G3-9 (`docs/piani/ragionamento-piattaforma_20261208/GIRO3.md`).
- **Richiesta**: `PROPOSTA.md` del ragionamento, sezione 4.3, approvata da Enzo l'8/12/2026 alle 03:27 UTC. Chiede che il perimetro lo decidano la posizione e la catena di chi guarda, con un ADR nuovo da portare a Enzo prima di costruire.
- **Builds on**: ADR-0036 (domini gerarchici e funzionali, matrice M1), ADR-0063 (organizzazione ghost, D3 e D5), ADR-0066 (un profilo alla volta), ADR-0067 (amministratore del tenant fuori dai mandati HR), regola `punti-che-ragionano.md` (Enzo, 2026-12-08).
- **Metro ADR-0063**: assi 2 (persone e carriere) e 10 (punto di vista della persona); criteri 1, 2 e 3.
- **Non tocca**: gli invarianti I16-I22 e le cinque eccezioni al mandato HR (ADR-0036, sezione 5). Non tocca nemmeno il mascheramento della piattaforma (ADR-0032).

> **In parole semplici.**
> 1. Oggi il codice ha sei modi diversi di dire chi è il capo di una persona, e danno risposte diverse in 35 coppie. Da qui in poi ne vale uno solo: il responsabile dell'unità.
> 2. Oggi i capi d'ufficio e i direttori di filiale non vedono obiettivi, valutazioni e sviluppo delle proprie persone: ricevono 403 su 14 rotte su 18. La regola che glieli dà esiste dall'agosto 2026 (ADR-0036), ma i permessi dei loro ruoli non sono mai stati allineati. Si allineano.
> 3. La successione è riservata. I nomi dei successori li vedono l'HR e il capo che sta sopra la posizione. Chi occupa il posto vede quanto è coperto, non da chi.
> 4. La successione e la valutazione della Direttrice Generale spettano al Consiglio di amministrazione. Finché il Consiglio non ha persone nella piattaforma, le vede solo l'HR, segnate come materia del Consiglio.
> 5. Le funzioni di controllo vedono i dati aggregati della banca (obblighi, formazione, politiche di remunerazione), non le valutazioni delle singole persone. Non possono ricevere come proposta di carriera un ruolo dell'area che controllano.

## §1 — Contesto

Il giro 0 del ragionamento (8/12/2026) ha raccolto le risposte della piattaforma per 20 persone di RTL, con quattro viste: persona, capo, HR e vertice (`giro0/RACCOLTA.md`). Tre fatti riguardano questo ADR.

1. **Il capo non è uno.** Le sei definizioni stanno in `giro3/CAPO.md`. Le principali sono quattro:
   - il responsabile dell'unità (perimetro, cruscotti, leadership di carriera);
   - il titolare della posizione superiore (ferie, «Il mio lavoro», crescita);
   - un approvatore ibrido (giro 1, voce G1-13);
   - il capo d'unità più vicino salendo (segnali degli agenti).

   L'albero delle unità e quello delle posizioni divergono in 35 coppie (RT-01, giro 1). ADR-0036 (§1, punto 2) ha già detto che la forma vera dell'organizzazione è l'albero delle unità, ma solo il perimetro lo segue.
2. **I capi diretti non vedono le loro persone.** Il 403 riguarda TEAM_LEADER e BRANCH_MANAGER, sulle schede delle persone del proprio ufficio o della propria filiale. Le rotte sono:
   - obiettivi, valutazioni, lacune, prove;
   - nove caselle, piani e obiettivi di carriera, candidature di successione;
   - storia.

   Mancano i permessi `goal:read`, `performance-review:read`, `gap_analysis:read`, `evidence:read`, `talent:read`, `career_succession:read` e `timeline:read`. La matrice M1 di ADR-0036 dà invece al dominio `line_management` (chi guida un'unità) EVALUATION in `edit`, SKILL in `read` e COMPENSATION in `mask`. Il difetto sta nei permessi dei ruoli, non nella regola. MANAGER e CEO non ne soffrono.
3. **Mancano due osservatori.** La successione e la valutazione della Direttrice Generale oggi le valuta l'amministratore della piattaforma. Le funzioni di controllo (Compliance, Risk Management, Internal Audit, Antiriciclaggio) non hanno una vista propria, e la piattaforma le proponeva per ruoli di business senza il vincolo di indipendenza: tre domande del giro 1 su quattro rimaste in errore.

## §2 — Decisioni

**D1. Il punto di vista è un dato, e ogni punto che ragiona lo dichiara.** Il punto di vista è fatto di quattro cose:
- la persona collegata;
- il profilo scelto (ADR-0066);
- la sua posizione e la catena che guida;
- la domanda canonica (D01-D23).

Ogni rotta che giudica, propone, filtra o aggrega dichiara per quali punti di vista risponde. Lo fa accanto alla domanda che `punti-che-ragionano.md` già chiede. Una rotta che ragiona senza dichiararlo è rossa in CI, come la sezione 21 del datastore per i verbi.

**D2. Il capo di una persona è il responsabile della sua unità.** Si sale così:
- se la persona è lei stessa responsabile della sua unità, il capo è il responsabile dell'unità madre;
- se un'unità è senza responsabile, si sale finché se ne trova uno (`capoPiuVicino`).

La funzione sta in un posto solo, `lib/scope/org.ts`, e la usano ferie, richieste, «Il mio lavoro», crescita, segnali degli agenti e cruscotti. L'albero delle posizioni resta per due cose: descrivere i riporti e regolare la delega (`delegationChainUserIds`). Così il capo coincide sempre con chi può leggere la persona, ed è la catena di ADR-0036 (C5).

**D3. I permessi dei ruoli seguono la matrice M1.** TEAM_LEADER riceve i permessi di lettura delle sette famiglie del §1, punto 2. BRANCH_MANAGER li eredita (migrazione 000495). Il perimetro resta quello della catena (`canReadOrgTarget`, I18), quindi un capo vede solo le persone sotto di sé. La modalità resta quella di M1:
- la retribuzione mascherata (fascia sì, importo no);
- i voti non ancora comunicati nascosti (giro 1);
- la vita privata mascherata.

Le scritture (valutare, assegnare obiettivi) restano dei permessi che i ruoli hanno già. Questa decisione non è nuova: applica ADR-0036.

**D4. La successione è riservata.** Il titolare di una posizione vede quanta copertura ha la sua posizione: quanti successori dichiarati e con quale prontezza. Non vede chi sono. I nomi li vedono:
- il capo della posizione superiore (D2);
- l'HR con mandato;
- il Consiglio, per la Direttrice Generale e per i suoi riporti diretti (D5).

Un candidato vede che è in un piano di successione e per quale posizione solo dopo che l'HR glielo ha comunicato. Il campo di comunicazione è lo stesso dei voti (giro 1). La prontezza che si mostra è una sola, quella dichiarata dall'HR nella tavola di successione (`sys_successor_candidates`). La prontezza calcolata resta spenta (decisione 4 dell'8/12/2026; giro 3, voce G3-1).

**D5. Il Consiglio di amministrazione è un osservatore.** Sono materia del Consiglio la successione e la valutazione della Direttrice Generale, e la successione dei suoi riporti diretti. Gli organi sociali oggi non sono persone della piattaforma: il thread dei processi del tenant segnala che mancano. Finché è così, quelle voci le vede solo l'HR con mandato, con la marca «materia del Consiglio». Non le vede l'amministratore della piattaforma, che resta mascherato (ADR-0032). Quando gli organi sociali entreranno nel tenant, un ruolo del Consiglio leggerà quelle voci e nient'altro. Quel ruolo nasce con una migrazione sua.

**D6. Le funzioni di controllo vedono l'aggregato e sono vincolate nella carriera.** Chi guida una funzione di controllo vede, per tutta la banca:
- gli obblighi di legge per ruolo e il loro stato (in regola, in scadenza, scaduti);
- la formazione normativa;
- le politiche di remunerazione in forma aggregata.

Non vede le valutazioni individuali fuori dalla sua catena. Le funzioni di controllo si leggono dall'unità (`organization_unit_control_function`) e dalla posizione (`position_metadata->'giro2_regolamentare'`). In più, nessuna proposta di carriera porta una persona di una funzione di controllo a un ruolo dell'area che controlla, finché non è passato il periodo di raffreddamento. La proposta, se esiste, lo dice. La regola sta in `crescita.ts` (giro 3, voce G3-11) e si applica a ogni punto di vista.

## §3 — Alternative considerate

- **Il capo dall'albero delle posizioni.** È più vicino all'idea di «a chi riporto». Però la catena che decide il perimetro è quella delle unità (ADR-0036), e con due alberi un capo potrebbe approvare le ferie di qualcuno che non può leggere: è il caso che il giro 1 ha corretto a mano. Scartata.
- **I nomi dei successori visibili al titolare.** È più trasparente, ma nelle banche la tavola di successione è riservata al livello superiore e all'HR, e il titolare ha un conflitto di interesse evidente. Resta un'opzione che Enzo può scegliere.
- **Lasciare i capi diretti senza le schede delle persone.** Contraddice ADR-0036, e toglie al capo di filiale ciò che gli serve per valutare e far crescere le sue persone (domande D02 e D05). Scartata.

## §4 — Conseguenze

- Le voci G3-10 (capo unico e permessi) e G3-13 (viste) del giro 3 si costruiscono su questo ADR. I permessi passano da una migrazione dei ruoli e dalla prova della catena (G5).
- La rimisura del giro 3 rifà le 14 rotte del capo diretto: l'atteso è 200 entro la catena e 404 fuori.
- La regola D1 ha bisogno di un controllo in CI. Nasce con la prima rotta che la dichiara e si estende alle altre a ogni giro.

## §5 — Come si rimisura

- I 403 dei capi diretti: `giro0/piattaforma/_registro.tsv`, colonne `vista=capo` e `profilo` in TEAM_LEADER o BRANCH_MANAGER, rifatti con `giro0/strumenti/raccogli.mjs` sull'anteprima.
- I permessi dei ruoli: `SELECT r.auth_role_code, p.auth_permission_code FROM sys.sys_auth_role_permissions rp JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id WHERE r.auth_role_code IN ('TEAM_LEADER','BRANCH_MANAGER','MANAGER') ORDER BY 1, 2`.
- Le definizioni del capo: `giro3/CAPO.md`.

## §6 — Che cosa è accettato e com'è costruito (2027-01-02)

La frase approvata da Enzo dice tre cose, e solo quelle sono costruite (migrazione 000567):

1. **«Ogni persona avrebbe un solo capo, il responsabile della sua unità» (D2).** La funzione è `capoDellaPersona` / `capiDellePersone` in `apps/api/src/lib/scope/org.ts`; i segnali degli agenti usano la stessa risalita con `capoDellUnita`. La usano ferie e note spese (chi approva), «Il mio lavoro» e la scheda della persona (Responsabile), la scheda rapida e «La mia posizione» (dalla rubrica, campo `capoId`). Le richieste già aperte tengono l'approvatore che avevano.
2. **«I capi di ufficio e di filiale vedrebbero obiettivi e valutazioni delle proprie persone» (D3, in parte).** `goal:read` e `performance-review:read` a TEAM_LEADER e BRANCH_MANAGER. Le altre cinque famiglie del §1 (lacune, prove, nove caselle, carriera e successione, storia) non erano nella frase e restano chiuse. Le note di sintesi di una calibrazione, che riassumono giudizi anche su persone di altre catene, le legge solo chi ha un mandato sul tenant. La discussione di calibrazione su se stesso un capo non la legge, come nell'area personale; la propria valutazione comunicata resta intera (giro 1, G1-8).
3. **«I nomi dei successori resterebbero visibili solo al capo superiore e all'HR» (D4).** `successor-candidates` e `successor-readiness` davano a un capo anche i candidati al proprio posto e le candidature delle sue persone a posti fuori dalla sua catena: ora seguono la regola delle viste di successione (`postiSottoDiMe`).

Restano sull'albero delle posizioni, perché descrivono riporti e non dicono chi è il capo: la delega (ADR-0051), l'organigramma delle posizioni, i posti della squadra in «Chi mi succede» e il «ruolo superiore» dei passi di carriera (`crescita.ts`), che è il posto successivo e non una persona.

Prove: `apps/api/test/capo-unico.integration.test.ts`. Misura di chi cambia: `docs/piani/ragionamento-piattaforma_20261208/giro3/CAPO_UNICO_differenze_20270102.md`.
