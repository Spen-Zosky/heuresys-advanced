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
2. `verifica_2b.sql` - dodici guardie in sola lettura (W1-W12), ognuna deve contare 0.

Ritorno: `2b_ritorno.sql`, dal giornale (onda '2b'); non tocca 2a e 2a0.

Provata il 13/12/2026 in locale sullo stesso schema ridotto (fotografia `dati/valutazioni.psv`, `obiettivi.psv`, `talento.psv`, `sessioni.psv`; mentoring e avanzamento degli OKR simulati, perché non sono nella fotografia): prima della corsa W1 570, W2 146, W3 40, W4 20, W5 37, W6 153, W7 620, W8 254, W9 420, W10 44, W11 15, W12 35 (2.354 rilievi in tutto; il messaggio del commit 48bd5e6 dice 1.802 per un errore di somma); dopo la prima corsa tutte a 0 con 2.915 righe di giornale; seconda corsa identica (impronta md5 delle otto tabelle e del giornale uguali); ritorno allo stato iniziale esatto. Provata anche la catena intera 2a0, 2a, 2b: V1-V10 e W1-W12 a 0, poi i due ritorni e l'impronta di partenza.

Sulla copia fresca, dopo i passi dell'onda 2a:

```
$P -At -f verifica_2b.sql > ~/giro2b-prima.txt
$P -f 2b_valutazioni_obiettivi.sql > ~/giro2b-corsa1.txt 2>&1
$P -At -f verifica_2b.sql > ~/giro2b-dopo.txt            # atteso: ogni riga a 0
$P -f 2b_valutazioni_obiettivi.sql > ~/giro2b-corsa2.txt 2>&1   # atteso: stesso numero di righe del giornale della corsa 1
```

## Rifare la fotografia

`dati/*.psv` è la produzione letta in sola lettura il 13/12/2026 con le query di `fotografia/` (separatore `|`, senza intestazione). Se la produzione cambia (posizioni nuove, incarichi nuovi) lo script si ferma con il messaggio «rifare la fotografia»: si rilanciano le query, si sostituiscono i file e si rigenera con `python3 genera_2a.py` e `python3 genera_2b.py`.

## Prova su copia

Su una copia fresca della produzione: 2a0, 2a, verifica; poi ancora 2a0 e 2a, che devono dire «persone riportate 0» e non aggiungere righe al giornale; poi la custodia storia36 (`bash db/scripts/storia36.sh custodia`) sulla copia. In produzione solo dopo un backup verificato da meno di 24 ore e al turno del governatore.

### Passi della prova su copia (sulla VM; la produzione non si scrive)

Provata il 13/12/2026 in locale su uno schema ridotto caricato dalla fotografia: prima corsa 48 persone riportate, 46 buste rifatte, giornale 142 + 1.001 righe, verifica tutta a 0; seconda corsa identica alla prima (impronta md5 delle tabelle toccate uguale, giornale invariato); ritorno dal giornale allo stato iniziale esatto (impronta uguale).

```
cd ~/heuresys-advanced && git fetch origin claude/giro2-ragionamento-1797176566261
git worktree add --detach .claude/worktrees/giro2-2a FETCH_HEAD
cd .claude/worktrees/giro2-2a
COPIA=heuresys_prova_giro2a_20261213
# copia fresca della produzione, stesso metodo di ci-rehearsal.sh --from-prod (pg_dump -Fc + pg_restore come postgres)
sed "s/^POSTGRES_DB=.*/POSTGRES_DB=$COPIA/" ~/heuresys-advanced/.env > .env   # resta nel worktree, gitignorato
P="sudo -n -u postgres psql -X -d $COPIA"
cd db/scripts/rtl-giro2
$P -At -f verifica_2a.sql > ~/giro2a-prima.txt
$P -f 2a0_nessuno_scende.sql > ~/giro2a-corsa1.txt 2>&1
$P -f 2a_carriera_fasce.sql >> ~/giro2a-corsa1.txt 2>&1
$P -At -f verifica_2a.sql > ~/giro2a-dopo.txt          # atteso: ogni riga a 0, V10 non sopra la riga di prima
$P -f 2a0_nessuno_scende.sql > ~/giro2a-corsa2.txt 2>&1  # atteso: «persone riportate 0, buste di novembre rifatte 0»
$P -f 2a_carriera_fasce.sql >> ~/giro2a-corsa2.txt 2>&1  # atteso: stesso numero di righe del giornale della corsa 1
cd ../../.. && bash db/scripts/storia36.sh custodia > ~/giro2a-custodia.txt 2>&1   # sulla copia, per il .env del worktree
```

Alla fine: copia eliminata (`sudo -u postgres dropdb $COPIA`) e worktree chiuso con il rito di CLAUDE.md.
