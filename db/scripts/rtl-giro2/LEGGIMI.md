# Giro 2 del ragionamento: la banca coerente

Piano: `docs/piani/ragionamento-piattaforma_20261208/GIRO2.md`. Decisione 3 di Enzo dell'8/12/2026: i dati di RTL Bank si rigenerano da un modello unico della banca, nel generatore e non riga per riga (ADR-0035). Restano nomi, struttura, accessi, cedolini e presenze, con un'eccezione decisa da Enzo il 13/12/2026: le buste di novembre 2026 di chi l'allineamento A1 aveva fatto scendere di paga.

Gli script seguono il modello di `db/scripts/rtl-allinea/`: ogni blocco è idempotente, scrive prima il giornale `staging.rtl_giro2_undo` (una riga per campo cambiato, con il valore di prima), ha guardie prima e dopo, e ha il suo ritorno.

## Onda 2a: carriera, fasce e livelli

Ordine:

1. `2a0_nessuno_scende.sql` - chi l'allineamento A1 dell'11/11 ha fatto scendere di livello torna a livello e retribuzione di prima (giornale di A1); la busta di novembre 2026 di chi cambia paga si rifà uguale a quella di ottobre.
2. `2a_carriera_fasce.sql` - generato da `genera_2a.py`: fascia e natura di ognuna delle 321 posizioni (anche le storiche), eccezioni dichiarate nel contratto di chi non sta in ciò che la posizione attende, movimento ed evento di carriera di ogni passaggio di incarico, incarichi riportati alla data di assunzione, evento HIRE alla data di assunzione.
3. `verifica_2a.sql` - guardie di merito in sola lettura: ogni riga deve contare 0 (la V10 non deve crescere rispetto a prima).

Ritorno: `2a_ritorno.sql`, dal giornale.

Le regole R1-R5 sono scritte in testa a `genera_2a.py`. Il modello che ne esce, `modello/banca_2a.json`, è la risposta giusta dell'onda: il giro 3 la usa per giudicare i motori di crescita e successione.

## Onda 2b: valutazioni, calibrazione, talento, obiettivi

Ordine, dopo l'onda 2a (le due onde toccano tabelle diverse e si possono provare e ritornare separatamente):

1. `2b_valutazioni_obiettivi.sql` - generato da `genera_2b.py` (regole B1-B5 in testa): cicli annuali 2023-2025 e semestrale 2026 chiusi e ogni valutazione nel suo ciclo; le 40 discussioni di calibrazione restano nelle quattro sessioni del 2024 e sull'annuale 2024 della stessa persona, con la data della sessione, il voto di partenza della valutazione e lo stesso scarto; ogni sessione nel ciclo del suo anno, quelle passate non più «programmate», correzioni contate dalle discussioni; nine box con una regola sola; talento dall'annuale 2025; obiettivi con pesi a 1,00 per persona e anno, gli scaduti chiusi alla scadenza con il raggiungimento coerente col voto «obiettivi», quelli del 2026 appesi al capo; mentoring scaduti chiusi; OKR con un titolare e quelli del 2024 chiusi. Non cambia voti complessivi, voti «obiettivi» e «competenze», testi e persone.
2. `verifica_2b.sql` - tredici guardie in sola lettura (W1-W13), ognuna deve contare 0. La W13 è la custodia storia36 C2e: un obiettivo chiuso ha la data di chiusura e l'ultimo check-in con il suo raggiungimento. Dal 13/12/2026 C2e non pretende più 100 per un obiettivo COMPLETED (invariante legacy): il raggiungimento è quello misurato dal voto «obiettivi», e l'onda porta l'ultimo check-in degli obiettivi chiusi (1.494 su 7.567, provato in locale sui check-in veri) a quel raggiungimento e allo stato COMPLETED.

Ritorno: `2b_ritorno.sql`, dal giornale (onda '2b'); non tocca 2a e 2a0.

Provata il 13/12/2026 in locale sullo stesso schema ridotto (fotografia `dati/valutazioni.psv`, `obiettivi.psv`, `talento.psv`, `sessioni.psv`; mentoring e avanzamento degli OKR simulati, perché non sono nella fotografia): prima della corsa W1 570, W2 146, W3 40, W4 20, W5 37, W6 153, W7 620, W8 254, W9 420, W10 44, W11 15, W12 35 (2.354 rilievi in tutto; il messaggio del commit 48bd5e6 dice 1.802 per un errore di somma); dopo la prima corsa tutte a 0 con 2.915 righe di giornale; seconda corsa identica (impronta md5 delle otto tabelle e del giornale uguali); ritorno allo stato iniziale esatto. Provata anche la catena intera 2a0, 2a, 2b: V1-V10 e W1-W12 a 0, poi i due ritorni e l'impronta di partenza.

## Onda 2c: mansioni, requisiti delle posizioni, competenze delle persone

Prima di questa onda deve essere in produzione l'emendamento della migrazione `000096_derive_position_skill_requirements.sql` (PR a parte, perché tocca una migrazione): dove esiste `staging.rtl_giro2_requisiti` la 000096 non cancella e non rideriva più i requisiti di RTL a ogni deploy. Lo script controlla l'impronta della 000096 registrata in `sys.sys_schema_migrations` e si ferma se non è quella emendata.

1. `2c_requisiti_competenze.sql` - generato da `genera_2c.py` (regole C1-C4 in testa): dieci mansioni di responsabilità nuove del tenant (per i titoli «Responsabile ...» legati a mansioni da operatore, come il Resp. Ufficio Sportello sul cassiere), con nome e descrizione in inglese perché senza la 000255 ferma la catena delle migrazioni, e 29 posizioni rilegate alla mansione giusta; per ogni titolo di posizione da 5 a 8 competenze essenziali e fino a 4 utili, scelte tra quelle già dichiarate dal catalogo bancario, derivate dai titolari o presenti nel profilo dei titolari, con livello atteso entro il tetto della seniority (1.964 requisiti al posto di 2.880); le competenze delle persone allineate ai requisiti della loro posizione, con scarti dichiarati per chi è nel ruolo da meno di 12 mesi, per chi è nel riquadro 1 della nine box e per i titolari di lunga data nel riquadro 3 (1.252 righe, 467 nuove, verificate dal valutatore del semestrale 2026 o dal capo); 157 verifiche senza autore o data corrette. Non cambia persone, posizioni, evidenze, competenze del catalogo.
2. `verifica_2c.sql` - dieci guardie in sola lettura (Y1-Y10), ognuna deve contare 0. Y10 conta le mansioni di RTL che hanno nome o descrizione in italiano ma non in inglese.

Ritorno: `2c_ritorno.sql`, dal giornale (onda '2c'), storia dei requisiti compresa; poi toglie `staging.rtl_giro2_requisiti`, e al deploy successivo la 000096 torna a derivare.

In produzione l'onda è stata scritta il 13/12/2026 dalla versione di prima, che non scriveva le traduzioni inglesi: le 20 righe le ha aggiunte il 14/12/2026 `2c_traduzioni_en_20261214.sql` (ritorno `2c_traduzioni_en_20261214_ritorno.sql`), e non stanno nel giornale. Per questo `2c_ritorno.sql` toglie le traduzioni di ogni mansione che cancella, nel giornale o no, e alla fine controlla che nessuna traduzione di mansione resti senza la sua mansione. I due ritorni si possono lanciare in qualsiasi ordine, uno dopo l'altro e senza un deploy in mezzo; il più semplice è `2c_ritorno.sql` da solo, che rende superfluo l'altro.

Provata il 13/12/2026 in locale sullo schema ridotto (fotografia `dati/ruoli.psv`, `requisiti.psv`, `competenze.psv`): prima Y1 167, Y2 146, Y3 25, Y4 0, Y5 2.880, Y6 154, Y7 146, Y8 341, Y9 0; dopo la prima corsa tutte a 0 con 4.623 righe di giornale; seconda corsa identica; ritorno allo stato iniziale esatto, storia compresa. Il 14/12/2026 l'onda ha imparato a scrivere anche le traduzioni inglesi delle mansioni nuove: 20 righe, nel giornale come `sys_reference_translations`/`ins`, e una traduzione già presente non si tocca. Provata in locale: Y10 a 0, giornale di 4.643 righe, seconda corsa identica, ritorno esatto di mansioni e traduzioni; e con le traduzioni scritte prima dallo script del 14/12, il ritorno toglie anche quelle. La 000096 emendata è provata su uno schema minimo con due tenant: col segno dell'onda non tocca i requisiti di RTL e continua a derivare quelli dell'altro tenant; tolto il segno torna a derivare anche per RTL.

## Onda 2d: la vigilanza nel dato e la formazione obbligatoria per ruolo

1. `2d_vigilanza_formazione.sql` - generato da `genera_2d.py` (regole D1-D4 in testa, con la matrice dei 14 obblighi: norma, validità, modulo, moduli equivalenti, a chi si applica). Ogni posizione attiva dice in `position_metadata.giro2_regolamentare` la funzione di controllo dell'unità (12 posizioni), se è personale più rilevante (11), se ha requisiti di idoneità (6), l'indipendenza e gli obblighi formativi. Le 3.061 assegnazioni di oggi, tutte «obbligatorie», diventano formazione di sviluppo; obbligatorio resta solo ciò che la norma chiede al ruolo: un percorso per obbligo (OBB-*), un requisito formativo per posizione e obbligo (i 819 requisiti obbligatori di prima non lo sono più), un'assegnazione per persona e obbligo (1.090). Lo stato viene dai completamenti veri entro la validità; chi è nel ruolo da meno di sei mesi ha sei mesi dall'ingresso (risalendo gli incarichi contigui che portavano lo stesso obbligo, così il riordino del 4/8/2026 non conta come ruolo nuovo); il resto ha un completamento nuovo sul modulo dell'obbligo (362). Esito: 97 obblighi aperti, 14 scaduti. Non cambia persone, posizioni (salvo il segno), moduli, completamenti esistenti.
2. `verifica_2d.sql` - sei guardie in sola lettura (Z1-Z6), ognuna deve contare 0.

Ritorno: `2d_ritorno.sql`, dal giornale (onda '2d').

Provata il 13/12/2026 in locale sullo schema ridotto (fotografia `dati/unita.psv`, `moduli.psv`, `formazione.psv`, `evidenze.psv`, `percorsi.psv`): prima Z1 0, Z2 2.295, Z3 0, Z4 167, Z5 12, Z6 791 (sullo schema ridotto); dopo la prima corsa tutte a 0 con 6.677 righe di giornale; seconda corsa identica; ritorno allo stato iniziale esatto.

## Onda 2e: la voce della persona, la successione, la carriera e le uscite

Dopo l'onda 2b (legge le caselle della nine box e lo stato delle valutazioni di 2b) e dopo 2a (fasce).

1. `2e_voce_successione_uscite.sql` - generato da `genera_2e.py` (regole E1-E5 in testa). Le 569 valutazioni chiuse hanno punti di forza, aree di miglioramento, commento del capo, piano di sviluppo e aspirazioni che vengono dai fatti della persona (competenze del ruolo di allora sopra o sotto il livello, voti, potenziale, obblighi formativi aperti, obiettivo di carriera, piano di successione), in italiano: prima piano e aspirazioni erano vuoti in 570 su 570 e i commenti venivano da 12 testi. Le 116 raccomandazioni di compenso dicono il perché (aumento, importo, esito, valutazione su cui poggiano). 20 obiettivi di carriera approvati o in attesa che non sono una crescita diventano respinti, con la ragione. 18 candidati alla successione cambiano prontezza secondo i gradini di fascia e il talento dell'annuale 2025, con una valutazione di prontezza nuova del 10/12/2026. Le 16 uscite hanno un giudizio PROPOSTO (categoria, rimpianta solo se c'è una valutazione da cui dirlo, ragione): lo conferma una persona dalla piattaforma, come vuole ADR-0063 D3. Non cambia voti, caselle, date e stati delle valutazioni, esiti e importi dei compensi, persone, pool e candidati.
2. `verifica_2e.sql` - sette guardie in sola lettura (X1-X7), ognuna deve contare 0.

Ritorno: `2e_ritorno.sql`, dal giornale (onda '2e'); si ferma se un giudizio sulle uscite è già stato confermato da una persona.

Provata il 13/12/2026 in locale sullo schema ridotto (fotografia `dati/testi_valutazioni.psv`, `raccomandazioni_compenso.psv`, `obiettivi_carriera.psv`, `successione.psv`, `uscite.psv`) dopo 2a0 e 2a: prima X1 569, X2 533, X3 116, X4 20, X5 4, X6 0, X7 16; dopo la prima corsa tutte a 0 con 757 righe di giornale; seconda corsa identica; ritorno allo stato iniziale esatto.

## Onda 2f: la selezione degli assunti che l'onda 2a rende coerenti

1. `2f_selezione_assunti.sql` - l'onda 2a riporta all'assunzione il primo incarico di chi ne aveva uno di anni prima. Quelle persone (3 nella prova su copia del 13/12) diventano assunzioni della finestra, e la custodia C13a pretende la selezione da cui sono entrate. La scrive il seed della storia `db/seeds/storia36/14_selezione.sql`, incluso con `\ir_senza_transazione` (lo strumento lo espande togliendo il BEGIN e il COMMIT del seed, così seed e giornale stanno in una transazione sola; psql a mano si ferma su quella riga), con le sue post-condizioni C13a-C13d. Nel giornale (onda '2f') finiscono le righe nuove della storia (metadato storia36 = C13) delle sette tabelle della selezione, dei posti nuovi e dei loro requisiti, e consenso, stato e assunto dei candidati della storia che il seed aggiorna. Revisione Opus del 13/12: REVISIONE_PR820_20261213.md nella cartella del progetto.
2. `verifica_2f.sql` - una guardia (F1, la C13a contata), che deve contare 0.

Ritorno: `2f_ritorno.sql`, dal giornale (onda '2f'): toglie le righe nuove dalle foglie alla requisizione. Resta la riga del registro `staging.storia36_runs`. Non provata in locale: lo schema ridotto non ha le tabelle della storia, la prova è quella su copia.

## Rifare la fotografia

`dati/*.psv` è la produzione letta in sola lettura il 13/12/2026 con le query di `fotografia/` (separatore `|`, senza intestazione). Se la produzione cambia (posizioni nuove, incarichi nuovi) lo script si ferma con il messaggio «rifare la fotografia»: si rilanciano le query, si sostituiscono i file e si rigenera con `python3 genera_2a.py`, `python3 genera_2b.py`, `python3 genera_2c.py`, `python3 genera_2d.py` e `python3 genera_2e.py`. Finché la PR #821 non è su main, il ramo ha la 000096 vecchia e `genera_2c.py` va lanciato con il file emendato: `G2_000096=<000096 di #821> python3 genera_2c.py` (altrimenti la guardia dell'impronta si rovescia); dopo l'unione di #821 vale il file del repo.

## Prova su copia e scrittura in produzione: `prova-su-copia.sh`

Uno strumento solo, sul modello di `db/scripts/ci-rehearsal.sh` (stessi meccanismi: postgres via `sudo -n -u postgres`, copia con `pg_dump`/`pg_restore`, credenziali dal `.env` della macchina e da `deploy/postgres/env-proprietario.sh`, mai stampate). Gira sulla VM, da un worktree che contiene sia gli script di #820 sia la 000096 di #821 (finché #821 non è su main: il merge dei due rami nel worktree di prova).

```
cd ~/heuresys-advanced/.claude/worktrees/<worktree con #820 e #821>
bash db/scripts/rtl-giro2/prova-su-copia.sh                # prova completa su una copia fresca, poi la copia si elimina
bash db/scripts/rtl-giro2/prova-su-copia.sh --keep         # idem, la copia resta per guardarla
```

La prova fa da sola: copia fresca della produzione (`heuresys_rehearsal_giro2_<ora>_<pid>`), catena delle migrazioni dell'albero di lavoro sulla copia (porta la 000096 emendata, come farà il deploy), guardie prima, onde 2a0, 2a, 2b, 2c, 2d, 2e, 2f, guardie dopo (ogni riga a 0, la V10 non sopra il prima), seconda corsa con il giornale che non deve cambiare, custodia storia36 sulla copia (rapporto nel registro della corsa, non fra quelli della produzione), ritorno onda per onda (2f, 2e, 2d, 2c, 2b, 2a) con le guardie di ogni onda lette subito dopo il suo ritorno, che tornano ai numeri di prima di quell'onda, e il giornale vuoto alla fine. Dal worktree il `.env` si legge dal checkout principale. Esce 0 se tutto è verde. Le uscite stanno in `~/.local/state/heuresys-giro2/<ora>-prova/`.

Provata il 13/12/2026 in locale sullo schema ridotto (con una catena finta che registra la 000096): guardie prima 767 + 2.354 + 3.859 rilievi, dopo tutte a 0, giornale 8.681 righe identico alla seconda corsa, ritorno uguale al prima e giornale vuoto; la custodia lì non gira (schema ridotto), sulla VM sì.

In produzione, dopo #821 rilasciata e la prova su copia verde (la prenotazione `migrazione-advanced` del governo la prende lo script da sé, a nome di `GIRO2_CHI`, e la rilascia all'uscita; se è occupata non scrive):

```
cd ~/heuresys-advanced && bash db/scripts/rtl-giro2/prova-su-copia.sh --produzione
```

Scrive `POSTGRES_DB` del `.env` solo se `~/.claude/tools/backup-verificato.sh` di quel database risponde 0 e, con l'onda 2c, se la 000096 registrata è quella emendata. Per ogni onda guardie prima, corsa, guardie dopo; al primo rosso si ferma e dice quale ritorno usare. Niente ritorno automatico in produzione. `--onde 2a0,2a` per farne solo alcune. Provato in locale: rifiuta una 000096 non emendata, poi scrive le quattro onde con le guardie a 0; una seconda corsa lascia il giornale com'era.


## Rinforzi del giro 3 (voce G3-6, 14/12/2026)

Dai rilievi della revisione di #820 rimasti fuori dal giro 2.

- I ritorni hanno guardie generate da `guardie_ritorno.py` (rigenerare con `python3 guardie_ritorno.py` dopo ogni modifica di un ritorno; `--check` lo controlla, e `prova-su-copia.sh` non parte se il blocco non è quello generato). Ogni ritorno si ferma, senza toccare niente, se una riga ha un valore diverso da quello che l'onda ha scritto (guardie D: il ritorno cancellerebbe il lavoro di altri), se righe di altri riferiscono con una cascata le righe da togliere (guardie R), o se c'è ancora l'onda che si appoggia alla sua (2f prima di 2a, 2e prima di 2b). Provate in locale sul ritorno di 2a: verde sul dato intatto; rosso su un contratto cambiato dopo l'onda, su una riga di 2f nel giornale e su una tabella che riferisce a cascata un profilo di fascia da togliere.
- `prova-su-copia.sh` prende un'impronta md5 di ogni tabella che i ritorni toccano prima delle onde e dopo il ritorno, e le pretende identiche. L'impronta lascia fuori le colonne `*updated_at` e `*updated_by`: il giornale non le conserva e il ritorno non le rimette (rilievo N3, dichiarato e non corretto, perché il giornale della produzione è già scritto). Controlla l'uscita di `git status` e, con `\ir_senza_transazione`, che il file incluso perda esattamente un BEGIN e un COMMIT.
- Le guardie D confrontano il valore attuale con il «dopo» del giornale convertito al tipo della colonna (`pg_temp.rtl_giro2_diversi`): il giornale conserva il valore passato all'UPDATE, e la colonna lo arrotonda. Senza la conversione la D8 di 2b scattava su 32 valutazioni che nessuno aveva toccato, con il «pre-calibrazione» a due decimali in una colonna `numeric(3,1)` (prova su copia del governatore, 14/12/2026). Provata in locale: verde sul valore arrotondato, rossa su un valore cambiato davvero; la versione di prima era rossa anche sull'arrotondamento.
- Su una copia della produzione che ha già le onde, `prova-su-copia.sh` le toglie prima con i ritorni committati (passo 2b): il «prima» delle impronte è lo stato senza onde, e i ritorni si provano anche sui dati di oggi. Dal 1/1/2027, con le buste di dicembre, la prova finisce lì ed esce «VERDE SUI RITORNI»: la 2a0 è misurata su novembre 2026 e si rifiuta di scrivere su buste più recenti. Le guardie R non contano i vettori di ricerca delle mansioni (`sys_job_role_embeddings`), che la piattaforma ricalcola dal testo.
- 2a0 legge solo il contratto in vigore, si ferma con due contratti o due impieghi per persona, e si ferma se chi deve riportare ha già buste dopo novembre 2026 (rifà solo novembre).
- `verifica_2b.sql` legge il giorno del modello (13/12/2026) e non l'orologio; W13 conta anche gli obiettivi chiusi senza check-in, come la custodia C2e.
- 2f misura prima la custodia C13a e dopo il seed la pretende verde; si ferma se compare una selezione conclusa nuova fuori dal perimetro del seed (C13). La prima versione confrontava il numero delle selezioni del seed (5, quello che il seed dichiara) con quello che C13a contava prima (3), e si fermava a torto (prova su copia del 14/12). Il seed della selezione porta il candidato allo stato dichiarato anche se è stato aggiornato (la condizione «mai modificato» provata nel giro 3 rendeva 2f non rieseguibile dopo il suo ritorno: C13c rossa nella prova su copia del 14/12), e copia il profilo del posto modello solo in un posto che non ne ha nessuna parte.
- Le onde in produzione girano come postgres, che è proprietario di `staging.rtl_giro2_undo` e `staging.rtl_giro2_requisiti`: i ritorni si lanciano come postgres (`sudo -n -u postgres psql -d <database> -f <ritorno>`), non con il ruolo dell'applicazione (rilievo 15).
- Restano dichiarati e non corretti: righe C13 scritte da un'altra corsa del seed mentre gira 2f finirebbero nel giornale di 2f (rilievo N2; la prenotazione del governo ora tiene lontane le altre scritture pianificate); la custodia con la C2e nuova misurata prima delle onde (rilievo 17) non si può più fare, perché le onde sono in produzione dal 13/12 e la custodia è verde.

## Onda 3d del giro 3 (voce G3-8, 14/12/2026)

`3d_dati_giro3.sql`, `verifica_3d.sql` (guardie K1-K8) e `3d_ritorno.sql`: check-in degli obiettivi chiusi ridatati entro la chiusura, obiettivi di carriera doppi ritirati, titolo del contratto uguale al posto occupato, ciclo annuale 2026 aperto nell'autovalutazione con una valutazione per persona, unità dei KPI. Regole e misure in `docs/piani/ragionamento-piattaforma_20261208/giro3/ONDA3D.md`. Usa lo stesso giornale (onda `3d`) e gli stessi strumenti del giro 2: `prova-su-copia.sh` la fa girare dopo 2f e la riporta indietro prima di tutte; ogni ritorno del giro 2 si ferma finché il giornale ha righe di 3d. Va in produzione insieme al ramo che porta la custodia C2e(v) e la correzione del seed `02_performance`: prima che l'onda scriva, C2e(v) è rossa sui 378 obiettivi.
