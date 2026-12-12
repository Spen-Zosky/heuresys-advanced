---
name: collaudo-frontend
description: Punto d'ingresso di ogni collaudo, QA o verifica del frontend di heuresys-advanced («Fai QA web», «collaudo», «QA del frontend», «controlla le pagine», «giudica i dati delle pagine», «la pagina è povera»). Prima di partire chiede quale processo seguire - A tecnico con Playwright, B dal codice con giudizio di ogni dato secondo CRITERI.md, C entrambi - e alla fine aggiunge alla lista ogni classe di difetto nuova e ogni rilievo di Enzo.
---

# Collaudo del frontend di heuresys-advanced

## Perché esiste

Il 2026-12-07 Enzo ha detto che i collaudi fatti finora cercavano errori tecnici con Playwright e mancavano il punto: pagine povere, dati banali o incoerenti, perimetri mescolati, etichette che non parlano, grafici statici, comandi finti, finestre che ripetono ciò che si vedeva già. Un collaudo di Heuresys deve giudicare il valore di ogni dato, non solo se la pagina si apre. Questa skill tiene insieme i due modi di guardare e una lista di criteri che cresce a ogni collaudo.

Sede: la skill sta nel repo, e non solo nell'ecosistema, perché la lista dei criteri riguarda il prodotto Heuresys e deve viaggiare con il codice che giudica, compresi i thread nel cloud che non hanno `~/.claude` della VM. Lo strumento del processo A resta quello dell'ecosistema (`~/.claude/tools/qa-web/` e la skill `qa-web`, valide per tutti i progetti): qui non si duplica, si usa.

## Passo 0, sempre: quale processo

Prima di leggere o aprire qualunque pagina, chi avvia la skill (tu o un agente) chiede quale processo seguire, con queste parole:

> Quale collaudo faccio?
> A. Tecnico, con Playwright: errori, console, chiamate fallite, 403, comandi che non fanno niente, formati, lingua, accessibilità, su tutte le pagine e i ruoli.
> B. Dal codice: leggo il codice di ogni pagina e giudico ogni dato secondo la lista dei criteri (perimetro, verità, valore, rappresentazione, etichette, tabelle, spazio, interazione, agenti, mercato).
> C. Entrambi: prima B, poi A, con un solo registro.
> E su quale perimetro: tutto il frontend, un gruppo della barra laterale (per esempio DASHBOARD), o alcune pagine?

In una sessione presidiata si chiede con lo strumento di domanda a scelta (o con un messaggio) e si aspetta la risposta: non c'è un processo predefinito. Un agente o una sessione non presidiata parte solo se il suo mandato nomina già il processo (A, B o C) e il perimetro; se non li nomina, non comincia e restituisce la domanda a chi l'ha lanciato. Il perimetro non detto vale «tutto il frontend, tutte le persone di ogni ruolo».

## Prima di cominciare, qualunque processo

1. Leggi per intero `CRITERI.md` in questa cartella: è la lista che si applica, sempre aggiornata. Non si lavora su una lista ricordata.
2. Leggi le regole che i criteri citano: `docs/kb/xtras/INTERFACCE_INTELLIGENTI.md` (R1-R7), `.claude/rules/interfacce-intelligenti.md`, `.claude/rules/attese-bloccanti.md`, `.claude/rules/frontend-live-data.md`, e le istruzioni del progetto sulle interfacce e le lingue.
3. Se esiste la memoria del progetto, leggi `comando-fai-qa-web`, `qa-web-giudizio-agenti-lotti`, `regole-tabelle-intelligenti`, `interfaccia-sistematica` e il documento approvato più recente sul tema delle pagine da collaudare (per la barra laterale oggi è la v7).
4. Controlla che la lista sia in ordine: `python3 scripts/qa-web/check_criteri.py` deve uscire 0.

## Processo A — collaudo tecnico con Playwright

Si segue la skill `qa-web` dell'ecosistema, con il profilo `qa-web.json` della radice e l'adattatore `scripts/qa-web/adattatore.mjs` del repo. Strumento: `node ~/.claude/tools/qa-web/qa-web.mjs` con i comandi `avvia`, `esegui`, `giudica`, `stato`, `rapporto`; si lancia sulla VM o sul gemello, dove lo strumento è installato. In produzione il browser non scrive (lo strumento blocca tutto ciò che non è lettura, salvo l'accesso); se un giro fa scrivere il server per il solo fatto di leggere, ci si ferma e si porta il giro su una copia, come dice `qa-web`. Dove lo strumento non c'è (un thread nel cloud), il giro alternativo è `apps/web/tests/giro/giro.mjs` sul banco di `scripts/banco-verifica.sh`, mai sulla produzione.

Due aggiunte al metodo di `qa-web`, valide in questo repo:

- ogni riga DIFETTO del registro del giro porta anche l'identificativo del criterio di `CRITERI.md` che la copre (colonna `criterio`); una riga che nessun criterio copre fa nascere un criterio nuovo (sezione «Autoapprendimento»);
- il giudizio delle schermate segue le lezioni già pagate: lotti di 50 immagini o meno, un dettaglio che si vede solo nell'immagine per ogni verdetto, un lotto sospetto si rifà per intero.

## Processo B — collaudo dal codice, giudizio di ogni dato

Il lavoro è leggere e giudicare, non cliccare. Per ogni pagina ci si chiede: che dato sto trattando, che valore ha in questo contesto, come lo presento e se è il modo più adatto, se si capisce, se serve a decidere o a prevedere, se è coerente con le pagine sorelle. La lista dei criteri rende queste domande verificabili.

**B1. Il perimetro in pagine.** Ricava i gruppi, i sottogruppi e le voci dalla barra laterale: la struttura pubblicata in `sys.sys_ui_structure_versions` (`ui_structure_version_status = 'PUBLISHED'`, nodi in `sys.sys_ui_structure_nodes`, lettura sola) e, se non ce n'è una, quella del codice in `apps/web/src/lib/menu-albero.ts`, con i nomi in `apps/web/src/locales/<lingua>/shell.json`. Scrivi l'elenco nel registro: gruppo, sottogruppo, voce, rotta, file della pagina (`apps/web/src/app/(authenticated)/<rotta>/page.tsx`). Le pagine con parametro si giudicano dal loro componente, con un esempio di dato vero.

**B2. La catena di ogni pagina.** Per ogni pagina segui il dato dalla vista alla fonte: `page.tsx`, i suoi componenti, gli hook `useQuery` e gli indirizzi `/v1/*`, la rotta in `apps/api/src/modules/<modulo>/routes.ts`, il repository con la sua query, le etichette nei file `locales/it` e `locales/en`. Scrivi una scheda per pagina: chi la usa e che cosa ci decide, le sezioni, per ogni sezione il dato, la fonte, il perimetro e la forma (numero, grafico, tabella, testo).

**B3. Il giudizio.** Applica ogni criterio di `CRITERI.md` a ogni sezione della pagina. Ogni verdetto è OK, DIFETTO o NON-APPLICABILE, e porta l'evidenza: il file e la riga visti, oppure la misura fatta. NON-APPLICABILE porta il perché. Un criterio non si salta: se non sai rispondere guardando il codice, la risposta è «da verificare sul dato» e la si porta al passo B4, non OK.

**B4. La verità del dato.** I criteri che chiedono un numero (VD-01, VD-04, VD-05, VD-10, PC-05, PC-06) si verificano sul dato vero di RTL: in lettura con le chiamate `/v1/*` del banco o della produzione, oppure sul database in sola lettura secondo la memoria `lettura-db-produzione-da-thread` (`PGOPTIONS=-c default_transaction_read_only=on`). Se il dato non si raggiunge, il verdetto resta «non verificato» e lo si scrive: non si dichiara OK un numero che non si è visto. Quando le pagine stanno per cambiare con un piano di correzione, le misure si possono rimandare al collaudo con il browser sulle pagine corrette, per non misurarle due volte (scelta del 2026-12-07): il verdetto diventa NON-VERIFICATO con `misura`, `via` (pagina aperta o dato) e `motivo`, e lo strumento del registro le riporta perché il collaudo che segue le ritrovi.

**B5. Le pagine sorelle insieme.** Alla fine di ogni sottogruppo metti le sue pagine una accanto all'altra in una tavola pagina per sezione e giudica PC-03, PC-04, SP-04, SP-05, ET-05, NV-02, NV-03, NV-08: ossatura, ordine delle sezioni, nomi delle misure, titoli, perimetro.

**B6. Il confronto col mercato.** Per ogni pagina scrivi una riga MK-01: che cosa mostra la pagina equivalente di Workday, SAP SuccessFactors o Oracle HCM che noi non mostriamo. Se serve leggere il mercato, cerca sul web e cita la fonte con la data.

**B7. Dal difetto alla classe.** Un difetto è una classe (memoria `interfaccia-sistematica`): per ogni DIFETTO cerca la causa comune nel codice (componente, formattatore, calcolatore, query) e tutte le pagine dove si ripete, e la correzione proposta va lì, non nella sola pagina vista.

**Lotti e modello.** Si lavora un gruppo della barra alla volta; dentro il gruppo, una pagina alla volta fino al verdetto di ogni criterio. Il giudizio è il cuore del processo B: lo fa Opus con lo sforzo più alto che chi lancia può dare (il coordinatore ha proposto xhigh il 2026-12-07), mai un modello minore. Un subagent si usa solo per un gruppo intero e indipendente, e ogni suo verdetto deve citare file e riga: un verdetto senza evidenza si scarta e si rifà.

## Processo C — entrambi

Prima B, poi A. B costa poco, non tocca la produzione e trova i difetti di giudizio; segna anche i comandi sospetti di essere finti (IN-01, IN-02) e i numeri da misurare. A li prova dal vivo insieme a tutto il resto. Il registro è uno solo, con la colonna `processo` (A o B) e la chiave criterio più rotta più sezione, così lo stesso difetto visto due volte resta una riga.

## Registro, rapporto, piano

Tutto sta in `docs/piani/collaudo-frontend_<AAAAMMGG>/` nel repo, mai in una cartella temporanea:

- `REGISTRO.tsv` con le colonne `id`, `data`, `processo`, `gruppo`, `sottogruppo`, `rotta`, `sezione`, `criterio`, `verdetto`, `evidenza` (file:riga o misura), `gravità` (bloccante, grave, media, lieve), `classe`, `proposta`. Una riga per criterio per sezione: nessuna riga senza verdetto alla chiusura.
- `RAPPORTO.md` con i metadati dei documenti vivi (`dominio: qualita-verifica`, `natura: esito`, `stato`, `aggiornato_il`, `sintesi`): esito in apertura, cifre per gruppo e per famiglia di criteri, le classi di difetto con le pagine colpite, il confronto col mercato, i criteri aggiunti alla lista.
- `PIANO.md` (natura `piano`): per ogni classe la causa nel codice, la correzione, il rischio, l'ordine, la prova di «fatta». Niente si corregge prima del sì di Enzo sul piano.

La chiusura è binaria e si legge dal registro: «COLLAUDO CHIUSO — N/N righe con verdetto, K classi di difetto, M criteri aggiunti» oppure «COLLAUDO NON CHIUSO — manca X, serve Y».

## Autoapprendimento, obbligatorio

A ogni collaudo, anche interrotto, e a ogni rilievo di Enzo anche fuori da un collaudo:

1. ogni DIFETTO che nessun criterio copre diventa un criterio nuovo in `CRITERI.md`, nella famiglia giusta, con domanda verificabile, esempio con la pagina, segnale nel codice se c'è, origine con la data;
2. ogni rilievo di Enzo diventa un criterio, o corregge quello che già lo copre, nella stessa sessione in cui arriva;
3. un criterio che ha dato falsi rilievi si riscrive, non si cancella; si ritira solo con il sì di Enzo;
4. si aggiornano la riga «Criteri attivi» e il registro delle aggiunte, poi `python3 scripts/qa-web/check_criteri.py` deve uscire 0;
5. le modifiche alla lista vanno nella PR del rapporto o in una PR propria; nel messaggio finale si dice quanti criteri sono stati aggiunti o corretti.

## Divieti

- Non partire senza la risposta al passo 0.
- Non sostituire il giudizio del processo B con schermate o con il solo esito di Playwright.
- Non campionare: «tutte le pagine» vuol dire tutte le voci del perimetro e tutti i criteri per ciascuna.
- Non dichiarare OK un dato che non si è visto, e non dichiarare chiuso un collaudo con righe senza verdetto.
- Non correggere prima del sì di Enzo sul piano; il rilascio segue le regole del repo.
