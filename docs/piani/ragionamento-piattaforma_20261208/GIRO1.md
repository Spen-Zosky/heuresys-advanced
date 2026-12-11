---
dominio: qualita-verifica
natura: piano
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Piano del giro 1 del ripensamento del ragionamento, togliere il danno: spegnere per tutti i giudizi senza fondamento, chiudere tre difetti di riservatezza e quattro di metodo, poi rimisurare con gli stessi giudici del giro 0.
---

# Giro 1: togliere il danno

Approvato da Enzo l'8/12/2026 fra le 03:27 e le 03:30 UTC con le quattro schede: ordine dei giri, Occupazioni compatibili B, dati rigenerati (giro 2), rischio di uscita, prontezza calcolata e previsioni spenti per tutti. Il perimetro viene dalla tabella dei giri di `PROPOSTA.md` (sezione 7) e dalle scoperte del giro 0 (`giro0/ESITO.md`).

## Che cosa vuol dire finito

1. Nessuna rotta, pagina, lente, indicatore, notifica o strumento degli agenti mostra più un giudizio spento: chi chiama la rotta riceve 410 con il motivo, chi apre la pagina legge perché è spenta, la barra laterale non la offre.
2. I sette difetti della tabella sono corretti nel codice, ognuno con una prova vista rossa prima e verde dopo.
3. Rimisura: sulle domande del giro 0 toccate da questo giro (elenco in `giro1/domande_toccate.tsv`, da scrivere alla voce G1-17) la piattaforma ha zero errori di vincolo e di riservatezza, con gli stessi giudici e la stessa griglia. Il confronto con il consulente cieco non è il metro di questo giro: togliere il danno non rende la piattaforma migliore, la rende non dannosa. Il metro del confronto torna dal giro 3.
4. Anteprima vista da Enzo, poi PR con CI verde. Il rilascio segue le regole del repo.

## Voci

| Id | Cosa | Chi | Fatta quando | Stato |
|---|---|---|---|---|
| G1-0 | Indagine residua sui sei punti ancora senza file (sezione «Indagine») | Claude | sezione compilata qui | fatta |
| G1-1 | Elenco unico dei giudizi spenti, letto da API, barra laterale e pagine | Claude | `packages/shared/src/schemas/giudizi-spenti.ts` e prova | fatta |
| G1-2 | Rotte spente: 410 con motivo, attraverso il meccanismo dei ritiri | Claude | gruppo SPENTI in `apps/api/src/lib/rotte-ritirate.ts`, `rotte-ritirate.integration.test.ts` verde | fatta |
| G1-3 | Valori spenti tolti dalle risposte che li incorporano (sviluppo, analisi personale, lente, cockpit, salute delle unità, maturità, notifiche, strumenti degli agenti) | Claude | elenco della simulazione, ognuno con prova | fatta |
| G1-4 | Il ricalcolo notturno non scrive più i giudizi spenti | Claude | `insights/recompute-cli.ts`; le righe vecchie restano (ADR-0035) | fatta |
| G1-5 | Barra laterale e pagine: voci spente nascoste, pagina che dice perché | Claude | `ui-structure`, pagine elencate, prova | fatta |
| G1-6 | La tendenza della Panoramica non confronta più le date di caricamento | Claude | `dashboard/repository.ts`, `dashboard/page.tsx` | fatta |
| G1-7 | Il consigliere non scrive leggendo: il GET legge, il ricalcolo è un gesto a parte | Claude | `advisor/service.ts`, `advisor/repository.ts`, `advisor/routes.ts`, prova | fatta |
| G1-8 | Riservatezza: la persona non vede voti di valutazioni non comunicate | Claude | `evidence/repository.ts`, `me/repository.ts` (analisi), `performance-reviews/repository.ts` | fatta |
| G1-9 | Riservatezza: il capo non legge risposte nominative ai sondaggi di clima | Claude | `surveys/routes.ts` e `repository.ts`, prova | fatta |
| G1-10 | Riservatezza: un capo non vede come suoi i KPI di tutta la banca | Claude | `analytics/repository.ts` (`getKpiAchievement`) | fatta |
| G1-11 | Riservatezza: il livello di competenza del mentore non si mostra a chi cerca un mentore | Claude | `me/repository.ts` (`mentorLevel`), contratto in `packages/shared` | fatta |
| G1-12 | Il canale delle segnalazioni appartiene a una banca | Claude | esito dell'indagine G1-0 | fatta |
| G1-13 | Chi approva le ferie può vedere la persona che approva | Claude | esito dell'indagine G1-0 | fatta |
| G1-14 | «Non so» sotto soglia, età del dato, «regola» al posto di «agente», sui punti che restano accesi e che il giro 0 ha toccato | Claude | esito dell'indagine G1-0 | fatta |
| G1-15 | Regola nuova di «fatto» per i punti che ragionano | Claude | `.claude/rules/punti-che-ragionano.md` | fatta |
| G1-16 | Anteprima dal vivo per Enzo, poi PR e CI | Claude, Enzo guarda | voce del registro anteprima, PR | in corso |
| G1-17 | Rimisura delle domande toccate con gli stessi giudici | Claude | `giro1/ESITO.md` | fatta: riservatezza 2→0, vincolo 22→15, criterio 3 non soddisfatto |
| G1-18 | Togliere le 11 proposte senza crescita di `GET /v1/matching/users/:userId/positions` e `/job-roles` (viste HR e capo), poi rimisura delle 15 domande | Claude, Enzo sceglie come | scelta di Enzo: spegnerle fino al giro 3 o filtrarle con la crescita della PR #782 | fatta: Enzo ha scelto di spegnerle (14:37 UTC), giudizio `COMPATIBILI_DI_ALTRI`; rimisura 11 → 0 errori; restano 4 su 24, al giro 3 per scelta di Enzo (15:21 UTC) (`giro1/ESITO.md`) |

## Che cosa non si chiude in questo giro

- Le 4 domande ancora in errore dopo la G1-18 (Barbieri, Esposito, Giuliani P1: indipendenza delle funzioni di controllo nella vista della persona; Fiore Gabriele P2: obblighi MiFID e IVASS del ruolo). Enzo ha scelto l'8/12/2026 alle 15:21 UTC di portarle al giro 3: il criterio 3 di questo giro si chiude con 20 domande su 24 senza errori e queste 4 spostate per sua scelta.
- Il permesso dei capi diretti (BRANCH_MANAGER e TEAM_LEADER ricevono 403 su 14 rotte su 18 delle proprie persone, giro 0): cambia chi vede che cosa, quindi passa dall'ADR del punto di vista nel giro 3.
- Una verità sola per il capo (tre alberi di comando, RT-01) e per la prontezza: giro 3. Qui si toglie solo il caso dannoso, l'approvatore che non vede la persona.
- La misura dell'assistente della piattaforma, limite dichiarato del giro 0: è una misura, non una correzione; la propongo come giro 0 bis, prima della rimisura del giro 3.
- La rilettura umana di un quinto dei giudizi del giro 0: Enzo ha risposto «No» l'8/12/2026 alle 07:26 (ora di Roma). Non la fa e non serve l'esperto HR; i giudizi restano quelli dei giudici Fable, con le due passate concordi.
- Nessuna migrazione è prevista. Se l'indagine ne fa nascere una, va da sola, con il numero preso dal governatore.
- Il vincolo di indipendenza delle funzioni di controllo (e i requisiti degli esponenti, DM 169/2020) nella vista della persona: 3 domande del giro 1 (Barbieri, Esposito, Giuliani, `giro1/ESITO.md`). Il thread «Il mio spazio» non lo tocca nella PR #782: è una regola nuova che cambia ciò che la persona vede, quindi va a Enzo come scelta, e il filtro sta sulla posizione di partenza (`funzione_controllo`) in entrambe le fonti di `crescita.ts` (compatibili e ruoli, motivo SUPERIORE/SUCCESSIONE). Giro 3.
- Gli obblighi formativi di legge legati al ruolo (MiFID, IVASS): 1 domanda del giro 1 (Fiore Gabriele). Giro 3, con i dati del giro 2.

## Il meccanismo dello spegnimento

Esiste già: `apps/api/src/lib/rotte-ritirate.ts` sostituisce il gestore di una rotta con un 410 che porta motivo e alternativa, lascia autenticazione, permesso e CSRF come erano, e una prova confronta l'elenco con le rotte vere a ogni avvio. Spegnere un giudizio è quindi aggiungere un gruppo SPENTI con il motivo della decisione di Enzo. Nessuna riga del database si tocca: si spegne il gesto e il ricalcolo, non la storia (ADR-0035).

Per non avere tre elenchi che divergono, la fonte è una sola, `packages/shared/src/schemas/giudizi-spenti.ts`: per ogni giudizio spento l'id, il nome detto a una persona, le rotte, le pagine, il motivo e la condizione per riaccenderlo («supera una prova sui dati, giro 5»). Lo leggono il gruppo SPENTI dei ritiri, la struttura della barra laterale (che filtra le voci prima di mandarle) e le pagine (che mostrano il motivo invece del contenuto). La barra laterale viene dal registro `sys.sys_ui_interfaces`: filtrare nel codice evita una migrazione e lascia il registro di PLATFORM_ADMIN com'è, così riaccendere è togliere una riga dall'elenco.

Rotte spente (da confermare alla G1-0 con chi le consuma):

| Giudizio | Rotte |
|---|---|
| Rischio di uscita calcolato | GET `/v1/insights/flight-risk`, GET `/v1/insights/users/:userId/flight-risk`, POST `/v1/insights/recompute`, GET `/v1/me/risk` |
| Prontezza calcolata | GET `/v1/insights/succession-readiness`, POST `/v1/insights/succession-readiness/recompute` |
| Previsioni e prestazione prevista | GET `/v1/predictions/models`, `/v1/predictions/models/:id`, `/v1/predictions`, `/v1/predictions/:id`, GET `/v1/me/predictions` |
| Divario che misura la scarsità di dati | GET `/v1/insights/skill-gap`, POST `/v1/insights/skill-gap/recompute`, GET `/v1/me/skill-gap-scores` |
| Occupazioni compatibili come proposta di carriera (decisione B) | GET `/v1/matching/me/occupations`, GET `/v1/matching/users/:userId/occupations` |

Restano accese: le tavole di successione dichiarate (`career-succession/*`), la prontezza importata letta dalla revisione dei talenti come dato dichiarato con la sua data, le posizioni e i ruoli compatibili della ricerca HR (`recruiting/matching`), che non è una proposta di carriera alla persona.

## Simulazione delle voci

G1-1 e G1-2. Deve essere vero: le rotte dell'elenco esistono con quei percorsi (la prova dei ritiri lo controlla da sé e diventa rossa se no). Strumento: il gancio `onRoute` di `applicaRitiri`, registrato prima dei moduli. Chi porta il risultato: la PR, poi il rilascio. Serve Enzo: no, la decisione è presa. Guardia: la prova dei ritiri, più una prova nuova che chiama ogni rotta spenta con un utente che ha il permesso e pretende 410 con il motivo.

G1-3. Dove il valore spento è dentro un'altra risposta: `/v1/me/development` (rischio, `me/repository.ts:2236-2260`), la lente del quadro (`quadro/lenti.ts:249-266`), l'indicatore `HR.TAL.FLIGHT_RISK_HIGH` del cockpit (`cockpit/repository.ts:296-305`), la componente di permanenza della salute delle unità (`org-health/repository.ts:136-143`), il cancello di prontezza della maturità (`capability-maturity/repository.ts:60-65`), le notifiche del divario (`insights/service.ts:108-136`), gli strumenti degli agenti (`agent-gateway/mcp-tools.ts:306,315-317`) e le istruzioni (`istruzioni.ts:59`). Deve essere vero: il contratto Zod di ogni risposta ammette il campo assente o lo si toglie anche dal contratto; per gli indicatori composti (salute delle unità) la componente esce dal calcolo e il peso si ridistribuisce dichiarandolo, non resta a zero. Rischio: le regole costruite su regole (S2); la guardia è cercare ogni lettore di `sys_flight_risk_scores`, `sys_succession_readiness_scores` e `sys_skill_gap_scores` con `chi_sorveglia.py` prima di toccare.

G1-4. Il ricalcolo (`pnpm insights:recompute`, unità `heuresys-advanced-insights`) salta i giudizi spenti e lo scrive nel suo esito. L'unità non si ferma: calcola anche ciò che resta acceso.

G1-5. `ui-structure` toglie dall'albero le voci con rotta nell'elenco; le pagine `/insights`, `/insights/succession-readiness`, `/insights/skill-gap`, `/analytics/predictions`, `/me/matching` e la scheda del rischio in `/me/career` mostrano un avviso in italiano e in inglese con il motivo e niente numeri. Prima di toccare `/me/matching` e `/me/career` avviso il thread «Il mio spazio» (PR #782), che lavora su quelle pagine.

G1-6. La tendenza confronta `created_at` delle righe (`dashboard/repository.ts:460-551`) e segna sempre 0%. Si toglie la tendenza dove non c'è una serie con data di competenza; dove la serie esiste si confronta sulla data di competenza. Lo decide l'indagine riga per riga.

G1-7. Oggi GET `/v1/advisor/suggestions` cancella e riscrive i suggerimenti del tenant a ogni lettura (90 righe tolte e 91 scritte l'8/12 alle 04:01 UTC, giro 0). Il GET legge soltanto; il calcolo passa a un POST con CSRF e permesso di amministrazione, e la pagina `org-director/advisor` mostra la data dell'ultimo calcolo. Il consigliere non legge più il rischio di uscita spento.

G1-8. Il criterio è quello che `/v1/me/performance` già applica: `review_shared_at` oppure `review_acknowledged_at` non nulli (ADR-0036 §5). Si applica alle prove della persona (`/v1/me/evidence`), all'ultimo voto dell'analisi personale (`/v1/me/analytics`) e all'elenco delle valutazioni quando il soggetto è chi chiede. Anche le singole risposte 360 escono dalle prove della persona.

G1-9. Le risposte nominative di clima non si leggono da un capo: a lui solo l'aggregato della sua squadra sopra una soglia minima di risposte. Il valore della soglia e chi altro può leggere le nominative li fisso dall'indagine su ADR-0036 §5; se ADR-0036 non ne parla, scrivo la soglia come costante dichiarata e la segnalo a Enzo nell'esito, senza fermarmi.

G1-10. `getKpiAchievement` filtra solo per tenant e la risposta dice perimetro TEAM. Se i target non hanno un legame con un'unità o una posizione, a un capo la risposta è «nessun KPI della tua unità» con il motivo, non quelli della banca. Lo stesso per il verso «più basso è meglio», oggi ignorato.

G1-11. `/v1/me/mentor-matches` toglie `mentorLevel`; resta la ragione dell'abbinamento senza il livello dell'altra persona.

G1-12, G1-13, G1-14: la simulazione si scrive dopo l'indagine, qui sotto.

G1-15. La regola: un punto che ragiona si chiude solo quando dichiara la domanda canonica a cui risponde e per chi, ha i suoi casi di prova che possono fallire, e ha superato il confronto cieco su quella domanda. Va in un file di regole che si carica su `apps/api/**` e `apps/web/**`.

G1-16. Anteprima con `anteprima.sh registro nuova` e `anteprima.sh pubblica` sulla VM, dal ramo del thread. Serve Enzo per guardarla; la password comune di RTL sta sulla VM (memoria del progetto).

G1-17. Stessa raccolta del giro 0 (`giro0/strumenti/raccogli.mjs`) sull'anteprima, solo per le persone e le domande toccate; stessi giudici, due passate. L'esito dice quante domande toccate hanno ancora un errore di vincolo o di riservatezza.

## Indagine

Fatta l'8/12 alle 05:15 UTC, solo lettura del codice (nessuna query). Esiti e scelte, voce per voce.

Consumatori delle rotte spente. Oltre alle pagine elencate, leggono le stesse tabelle: `/v1/me/development` (rischio dentro lo sviluppo, mostrato in `me/analytics`), `/v1/me/risk` (porta anche la prontezza calcolata), il cockpit, la salute delle unità, la lente del quadro (che rimanda a `/insights`), il risolutore delle prove `/v1/evidence/for-score` (`evidence/repository.ts:235-247`), il faldone (`faldone/classi.ts:131,177-181,429-460`), il cancello della maturità (`capability-maturity/repository.ts:63-68`), le notifiche del divario (inviate dentro il ricalcolo, `insights/service.ts:580`), gli strumenti degli agenti (`mcp-tools.ts:306-307,317`, `istruzioni.ts:59`, e le operazioni generiche dell'atlante `docs/kb/atlas/agent-operations.json`), tre script di prova in `apps/api/scripts/`. Scelta: tutti entrano nella G1-3; gli script di prova vecchi restano e rispondono 410. `/v1/me/predictions` e `/v1/me/skill-gap-scores` non hanno pagine, solo l'operazione degli agenti. `/me/matching` chiama anche posizioni e ruoli compatibili: si spegne solo la scheda delle occupazioni; posizioni e ruoli restano al thread «Il mio spazio» (PR #782) e al giro 3.

Segnalazioni (G1-12). Il canale pubblico non sa a quale banca appartiene la segnalazione: il servizio scrive sempre il tenant vuoto (`whistleblowing/service.ts:48`), e il custode, un ruolo del tenant (WHISTLEBLOWING_CUSTODIAN, in RTL Andrea Martino), legge le segnalazioni di tutti (`repository.ts:87`), mentre il quadro conta per tenant e trova sempre zero. Scelta: il collegamento pubblico porta il codice della banca (`tenant_code` di `sys_tenancies`), il servizio lo risolve e lo scrive; il custode legge solo il proprio tenant; il quadro torna a contare. Le segnalazioni già scritte senza tenant si contano prima di toccare e si dichiarano nell'esito: non si attribuiscono a una banca a mano. Nessuna migrazione: la colonna esiste già. Le scadenze del D.Lgs. 24/2023 (avviso entro 7 giorni, riscontro entro 3 mesi) entrano nel giro 4, «in regola».

Ferie (G1-13). L'approvatore è il titolare della posizione a cui riporta la posizione della persona (`time-off/repository.ts:345-362`, albero delle posizioni); per leggere la persona serve stare sopra di lei nell'albero delle unità (`lib/scope/org.ts:155-187`). Scelta minima, che non decide quale albero vince (giro 3): se il capo per riporto può leggere la persona resta lui; se no, l'approvatore è il capo d'unità più vicino salendo (`capoPiuVicino`, oggi in `agent-signals/repository.ts:143-164`, da portare in `lib/scope/org.ts`). Prova: le 35 coppie misurate (RT-01) scendono a zero.

KPI (G1-10). I target hanno una posizione o una persona (`sys_kpi_targets`, migrazione 000015), non un'unità; il calcolo ignora le posizioni della squadra, che lo stesso file usa altrove (`analytics/repository.ts:75`), e ignora il verso (`kpi_definition_polarity`). Scelta: a un capo solo i target delle posizioni della sua squadra e delle sue persone; il verso «più basso è meglio» si rispetta; se non ce n'è nessuno la risposta lo dice.

Sondaggi (G1-9). Le risposte nominative le legge chi ha `surveys:read` nel proprio sottoalbero, quindi anche un capo; nessun sondaggio è anonimo. Il modulo del clima ha già una soglia, `K_ANONIMATO_MINIMO = 5` (`engagement/repository.ts:106`), e ADR-0036 §5 non parla di sondaggi. Scelta: le rotte delle risposte singole restano solo ai mandati HR (con il loro perimetro); un capo usa i risultati aggregati con la stessa soglia di 5. La soglia è già una costante del repo, non una scelta nuova.

Valutazioni (G1-8). Escono tre fughe: le valutazioni di competenza del capo nelle prove della persona (`evidence/repository.ts:93-105`), le singole risposte 360 (`:106-118`), l'ultimo voto dell'analisi personale (`me/repository.ts:676-677`); in più `performance-reviews` restituisce a chi chiede le proprie valutazioni non comunicate (`repository.ts:86,116`, rinvio dichiarato in `service.ts:9-11`). Il criterio è quello di `me/repository.ts:466`.

Mentore (G1-11). Il livello sta solo nel contratto (`packages/shared/src/schemas/me.ts:1141`) e nell'operazione degli agenti; nessuna pagina lo mostra. Si toglie dal contratto e dalla query.

Consigliere (G1-7). Confermato: il GET cancella e riscrive, e lo fa anche quando lo chiama un agente. Legge la salute delle unità, che contiene il rischio di uscita: con la G1-3 quel pezzo esce.

Tendenza (G1-6). Le cinque serie confrontano date di caricamento. Scelta: persone sulla data di assunzione e di cessazione, posizioni e unità sulla data di validità; i percorsi formativi sono un catalogo e perdono la tendenza; i divari formativi la tengono solo se la data di rilevazione non coincide con l'importazione (si misura prima).

Regola chiamata agente (G1-14). Sette testi della pagina dicono «agente» dove decide una regola SQL o una somiglianza: classificazione dei processi del tenant, segnali del welfare, segnali degli agenti, proposte di delega, cockpit, abbinamento del recruiting, previsioni (che si spengono). Si riscrivono dicendo che cosa li produce, in italiano e in inglese. Il testo dell'allineamento resta finché non si verifica se lo produce un modello. «Non so» ed età del dato, in questo giro, si applicano ai punti che la G1 tocca e lascia accesi (KPI, consigliere, tendenza, risultati del clima): ognuno dice la data del dato e, sotto la soglia di dati, che non si sa. L'estensione a tutti i punti accesi va con i contesti del giro 3.

Barra laterale e pagina spenta (G1-5). Le voci di una persona vengono da `/v1/me/interfaces` (`me/service.ts:133-215`, filtro `visible` intorno a :202): lì si tolgono le rotte spente. Nessuna pagina oggi sa mostrare un 410: serve uno stato nuovo accanto a `StatoNegato`, `StatoErrore` e `StatoVuoto` (`components/stato-pagina.tsx`), con le sue chiavi nelle due lingue.

## Fuori da questo ciclo

Registro delle scoperte che non si eseguono qui, da proporre a Enzo una volta sola:

1. Le didascalie della dimostrazione (`apps/web/src/locales/*/demo.json`, quadri s05 e s08) e una riga della pagina d'ingresso (`landing.json`) descrivono ancora rischio di uscita, prontezza e abbinamento ESCO come funzioni accese.
2. Il DPO (perimetro del tenant mascherato) legge ancora le risposte nominative dei sondaggi: la G1-9 ha chiuso il capo, non il DPO, perché ADR-0036 §5 non dice niente dei sondaggi.
3. Il perimetro TEAM vuoto che restituiva i dati di tutta la banca è corretto solo per i KPI (G1-10): le altre viste di analisi con lo stesso schema vanno misurate una per una.
4. «Non so» ed età del dato su tutti i punti accesi, oltre ai quattro di questo giro (giro 3, con i contesti).

## Scelte dichiarate in questo giro

- Il faldone dell'utente continua a elencare i punteggi conservati: è l'inventario dei dati della persona, non un giudizio mostrato come fatto.
- L'atlante delle operazioni degli agenti non si rigenera per le rotte spente: rispondono 410 e il motivo è nella risposta.
- La tendenza delle persone nella Panoramica conta le persone presenti a fine settimana alla data di validità, e può differire dal contatore, che conta le utenze.
- Le segnalazioni già registrate hanno tutte la loro azienda (misura in sola lettura dell'8/12, `SELECT (whistleblowing_report_tenant_id IS NULL), count(*) FROM sys.sys_whistleblowing_reports GROUP BY 1`): il nuovo perimetro non ne nasconde nessuna.
- Una tendenza che parte da zero non ha una percentuale: la pagina mostra la serie senza la variazione.
