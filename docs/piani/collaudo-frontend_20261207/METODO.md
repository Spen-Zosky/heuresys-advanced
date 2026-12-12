---
dominio: qualita-verifica
natura: procedura
stato: vigente
aggiornato_il: 2026-12-07
sintesi: Come si fa il collaudo B del 2026-12-07 - base di codice, file da leggere, forma dei verdetti, regole di evidenza, classi di difetto già note; vale per chi giudica a mano e per gli agenti che giudicano un sottogruppo.
---

# Metodo del collaudo B del 2026-12-07

Mandato (coordinatore, su richiesta di Enzo del 2026-12-07 01:33 UTC): skill `collaudo-frontend`, processo B, perimetro tutti i gruppi della barra laterale v7 tranne la Panoramica e il sottogruppo Contesti, un gruppo alla volta; nessuna correzione, solo rapporto, registro e nuovi criteri. Base di codice: l'anteprima A-017, che è ciò che Enzo vedrà.

## Dove stanno le cose

- Codice da giudicare, sola lettura: `/home/user/heuresys-advanced/.claude/worktrees/anteprima-a017` (ramo `claude/project-thread-1qxxzy`, commit `6a65465`). Non si modifica niente lì dentro.
- Cartella del collaudo, dove si scrive: `/home/user/heuresys-advanced/.claude/worktrees/collaudo/docs/piani/collaudo-frontend_20261207/` (ramo `claude/project-thread-k3r61y`). Elenco delle pagine: `PERIMETRO.tsv`.
- La lista: `/home/user/heuresys-advanced/.claude/worktrees/collaudo/.claude/skills/collaudo-frontend/CRITERI.md` (si legge per intera prima di cominciare) e la skill `SKILL.md` nella stessa cartella.
- Regole che i criteri citano: `docs/kb/xtras/INTERFACCE_INTELLIGENTI.md`, `.claude/rules/interfacce-intelligenti.md`, `.claude/rules/attese-bloccanti.md`, `.claude/rules/frontend-live-data.md`, `.claude/rules/design-system-ui.md`.
- Il pacchetto `@heuresys/ui` 1.7.2 come pubblicato su npm (i componenti non stanno nel repo): `/home/user/scratch/heuresys-ui/package/dist/index.d.ts` per le props, `index.mjs` per il comportamento. Esempio già visto: `Sparkline` riceve solo `data: number[]` (nessun valore al passaggio) e scala dal minimo al massimo; `StatsCard` accetta `unit`, `trend`, `trendDirection`, `description`, `sparkline`.
- Esempio completo di giudizio: `verdetti/1-dashboard/company.json` e `schede/1-dashboard/azienda.md`.

## Il lavoro per ogni pagina

1. B2, la catena: `page.tsx`, i componenti che monta, gli hook `useQuery` e gli indirizzi `/v1/*`, la rotta in `apps/api/src/modules/<modulo>/routes.ts`, il repository o il servizio con la query, le etichette in `apps/web/src/locales/it/*.json` e `en/*.json`. Chi usa la pagina (permessi nelle migrazioni o nel registro delle interfacce), che cosa ci decide.
2. B3, il giudizio: ogni criterio attivo di `CRITERI.md` su ogni pagina. Valori: `OK`, `DIFETTO`, `NON-APPLICABILE` (con il perché), `DA-VERIFICARE` (con la misura da fare). Un criterio non si salta; più criteri con lo stesso verdetto e la stessa evidenza si possono scrivere in una sola voce (`"criteri": [...]`).
3. Ciò che solo il dato vero può dire (un numero, un valore plausibile, nomi ripetuti, codici che arrivano dal database) è `DA-VERIFICARE` con la misura su RTL scritta in `misura`. Ciò che si vede solo a pagina aperta (TB-03, TB-11, SP-07, ST-06, ST-07, AC-01, AG-05) è `DA-VERIFICARE` con misura «processo A: …», salvo che il codice basti a decidere.
4. Criteri del guscio comune, uguali per tutte le pagine: IN-09 e NV-05 sono `NON-APPLICABILE` («criterio del guscio comune, giudicato una volta»); NV-01 è `OK` (`app/(authenticated)/layout.tsx:418`, gruppi in `uppercase`). NV-02: le voci hanno la sola prima lettera maiuscola (`layout.tsx:546`, `inizialeMaiuscola`); una voce di più parole piene è `DIFETTO` lieve, classe `voci-senza-iniziali-maiuscole` (regola confermata da Enzo il 2026-12-07 alle 01:46 UTC: iniziale maiuscola su ogni parola piena, articoli e preposizioni minuscoli, come «Catene di Sicurezza»).
5. B5, le pagine sorelle: alla fine del sottogruppo una tavola nella scheda con natura, perimetro, ossatura, titolo contro voce, nomi delle misure; da lì i verdetti di PC-03, PC-04, SP-04, SP-05, ET-05, NV-02, NV-03, NV-08.
6. B6, il mercato: MK-01 per ogni pagina. Al più tre ricerche sul web per sottogruppo; si cita solo ciò che si è letto, con indirizzo e data. Una pagina interna del fornitore è `NON-APPLICABILE`.
7. B7, dal difetto alla classe: ogni `DIFETTO` porta una `classe` che nomina la causa nel codice, non il sintomo. Si riusano le classi già note quando la causa è la stessa.

## Regole dell'evidenza

- Ogni verdetto cita file e righe viste davvero, con il percorso più corto che resta univoco nel repo (`dashboard/blocchi.ts:158-196`, `positions/page.tsx:40`), oppure la misura fatta, oppure il motivo del non applicabile. Niente verdetti a memoria o per analogia: se non hai letto il file, non lo citi.
- Un `DIFETTO` porta `gravita` (`bloccante`, `grave`, `media`, `lieve`), `classe` (minuscole con trattini, in italiano) e `proposta` (che cosa cambiare e dove).
- Lo stesso criterio non può essere `OK` e `DIFETTO` nella stessa pagina: se una sezione ha il difetto, il criterio è `DIFETTO` (una voce per sezione colpita).
- Si scrive in italiano con le vocali accentate vere; i termini tecnici restano in inglese.
- I numeri di riga si leggono un file alla volta (Read, `sed -n`, `grep -n`). Mai `cat -n` su più file insieme: la numerazione prosegue da un file all'altro e le citazioni escono spostate (è successo nel gruppo 2 a 27 citazioni). Il controllo con `--base` rifiuta le righe oltre la fine del file, non quelle spostate dentro il file: la responsabilità resta di chi cita.
- Un difetto di riservatezza (RS) o un'affermazione su chi vede che cosa si scrive `DIFETTO` solo dopo aver letto i permessi della pagina e le regole di perimetro (I16-I22); altrimenti è `DA-VERIFICARE` con la misura.

## Forma dei file

- Verdetti: `verdetti/<n>-<gruppo>/<rotta con trattini>.json`, per esempio `verdetti/2-organizzazione/organization-org-chart.json`. Campi: `rotta`, `gruppo` (come in `PERIMETRO.tsv`, maiuscolo), `sottogruppo`, `voce`, `file`, `data` (`2026-12-07`), `processo` (`B`), `base` («anteprima A-017, ramo claude/project-thread-1qxxzy, commit 6a65465»), `verdetti` (elenco). Vedi la docstring di `scripts/qa-web/registro_collaudo.py`.
- Schede: `schede/<n>-<gruppo>/<sottogruppo con trattini>.md`, con i metadati dei documenti vivi in testa (vedi `schede/1-dashboard/azienda.md`): per pagina chi la usa e una tavola sezione, dato, fonte, perimetro, forma, poi il giudizio in breve; in fondo la tavola delle sorelle e il confronto col mercato.
- Controllo: `python3 scripts/qa-web/registro_collaudo.py docs/piani/collaudo-frontend_20261207 --base ../anteprima-a017` dalla radice del ramo del collaudo (`--base` controlla che ogni citazione file:riga esista nel codice giudicato); le righe `ROSSO` sulle proprie pagine si correggono finché spariscono. Le righe di altre cartelle di `verdetti/` non sono tue: non si toccano.

## Classi di difetto già note (tutti i gruppi)

Prima di inventare una classe nuova si guarda `MACROCLASSI.tsv`, che elenca tutte le classi usate finora raggruppate per causa comune: si riusa il nome esistente quando il difetto è lo stesso. Una classe nuova va aggiunta a `MACROCLASSI.tsv` sotto la sua causa, oppure segnalata nel ritorno. I criteri nati dal gruppo 2 (PC-09, VA-13, VA-14, VA-15, RA-11, ET-11, ET-12, SP-08, IN-11, AG-09, MK-06, MK-07) e dal gruppo 3 (VD-13, VD-14, VA-16, VA-17, SP-09, IN-12, AG-10, RS-05, RS-06, RS-07) si applicano come gli altri: la lista attiva è sempre quella di CRITERI.md.

Classi del gruppo 1:

`cruscotto-di-famiglia-generico`, `misura-senza-valore-decisionale`, `etichetta-che-inganna`, `testo-composto-nel-server`, `nessun-segnale-degli-agenti`, `definizioni-diverse-di-persona`, `perimetro-non-dichiarato`, `cruscotti-tecnici-nel-gruppo-dashboard`, `mandato-piattaforma-senza-tenant`, `sottogruppo-azienda-disomogeneo`, `zero-per-mancante`, `elenco-troncato-in-silenzio`, `indicatore-senza-glossario`, `titolo-diverso-dalla-voce`, `caricamento-senza-scheletro`, `vuoto-senza-motivo`, `errore-di-una-vista-fa-cadere-tutto`, `pagina-doppione`, `misura-senza-periodo`, `voci-senza-iniziali-maiuscole`, `periodo-grezzo-a-video`, `serie-corta`.

## Il ripasso dei criteri rinviati

Un criterio nato dopo il giudizio di una pagina compare in quella pagina dentro una voce `RINVIATO` (una per ogni giro di aggiunte). Il ripasso lo giudica come ogni altro criterio, con le stesse regole dell'evidenza.
- Per ogni criterio rinviato si legge la sua domanda in `CRITERI.md`, la scheda della pagina (che descrive già catena, dati e fonti) e il codice che serve per citare file e righe.
- La voce `RINVIATO` si toglie e al suo posto si scrivono i verdetti dei criteri che elencava: `OK`, `DIFETTO` (con gravità, classe e proposta), `NON-APPLICABILE` con il perché, `DA-VERIFICARE` con la misura. Più criteri con lo stesso verdetto e la stessa evidenza stanno in una voce.
- Un criterio stretto (per esempio VA-17 sugli scenari, RS-10 sui moduli in cui la persona scrive di sé, AG-11 sulle pagine di controllo degli agenti) è `NON-APPLICABILE` dove la pagina non ha la cosa di cui parla, con il perché in una frase.
- Un criterio già giudicato in un'altra voce della pagina non si giudica due volte; un `DIFETTO` nuovo non può stare accanto a un `OK` dello stesso criterio.
- Le schede non si toccano durante il ripasso: i difetti nuovi si annotano in `schede/ripasso/<lotto>.md`, una riga per difetto (pagina, criterio, gravità, che cosa, file:riga).
- Alla fine nessuna voce `RINVIATO` resta sulle proprie pagine, e `registro_collaudo.py … --base ../anteprima-a017` non ha righe `ROSSO` sui propri file.

## Fatti del dominio che servono al giudizio

- RTL Bank è un tenant dimostrativo del credito con 36 mesi di storia; persone in servizio 158 nel Contesto Generale, 91 in Sede Centrale (Milano e Centro Operativo di Assago), 67 nelle filiali. I dati sono inventati: non è un tema di riservatezza nominarli.
- Ruoli: `HRMS_MANAGER` e `PEOPLE_MANAGER` vedono tutto il tenant (salvo le eccezioni di ADR-0036); `TENANT_ADMIN` è un mandato tecnico della Divisione IT senza ruolo sui contenuti HR (ADR-0067); `PLATFORM_ADMIN` è tecnico e vede `COMPENSATION` ed `EVALUATION` mascherate; un capo vede la sua catena e non le sorelle (I16-I22). Un mandato di piattaforma vede tutti i tenant con colonna e filtro Tenant che parte da «Tutti» (R5).
- Regole di Enzo sulle interfacce: selettore italiano/inglese con italiano predefinito e ogni pagina tutta nella lingua scelta; numeri it-IT; schede orizzontali; intestazioni compatte; dati cliccabili con finestre a cascata ampie e ridimensionabili; persone «Cognome, Nome» in ordine di cognome; stato in ultima colonna; niente sigle; CCNL coerente con il tenant (RTL = credito); ogni attesa bloccante con animazione e barra di avanzamento; organigrammi con adattamento, zoom, spostamento, doppio clic che apre la scheda, vertice al CEO o DG; processi e progetti con flussi, grafi e Gantt.
- Heuresys è una piattaforma agentica (ADR-0063): ogni pagina di sintesi deve far vedere che cosa hanno trovato gli agenti, e gli agenti preparano mentre la persona conferma.
