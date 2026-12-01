# ADR-0068 — L'anteprima dal vivo: si prova prima, la CI alla fine

- **Status**: ACCETTATO il 2026-12-01 da Enzo Spenuso, alle 15:54 UTC (16:54 ora di Roma), nel progetto «ENZO: heuresys ecosystem»: «sì», dopo aver provato l'anteprima sulla VM. Enzo aveva chiesto di scriverlo e di attuarlo nel thread «Flusso anteprima dal vivo prima di CI» alle 14:27 UTC.
- **Date**: 2026-12-01
- **Redatto da**: Claude Code, thread «Flusso anteprima dal vivo prima di CI» del progetto «ENZO: heuresys ecosystem».
- **Richiesta**: Enzo Spenuso, 2026-12-01: verificare e sperimentare dal vivo ogni correzione o integrazione subito, senza passare da PR e CI a ogni modifica; CI e coda dei rilasci alla fine, solo quando approva un blocco di cose già verificate. Alle 15:34 ha aggiunto: un registro, governato e aggiornato di continuo, che tiene traccia di ogni azione messa in anteprima, del suo stato (in test, approvato) e, una volta approvata, della catena di passi che la formalizza fino all'etichetta «applicato».
- **Piano di attuazione**: [`docs/piani/PIANO_anteprima-dal-vivo_20261201.md`](../../piani/PIANO_anteprima-dal-vivo_20261201.md).
- **Builds on**: ADR-0026 (un solo ambiente di produzione, dimostrazione dal vivo), ADR-0028 (il rilascio parte da `refs/heads/prod` a CI verde), ADR-0035 (ritirare non è cancellare), ADR-0052 (copia ripristinabile), D1 del piano dei turni del 2026-11-10 (la produzione gira da una copia rilasciata), regola «CI una sola volta» del 2026-11-19.
- **Metro ADR-0063**: asse nessuno (infrastruttura di consegna, non una funzione HR); criterio 7 (qualità misurata: ogni modifica si vede dal vivo prima del rilascio, e il registro dice dove si trova)
- **Non tocca**: la produzione (`heuresys_advanced`, `~/heuresys-servizio/advanced-produzione`, le unità `heuresys-advanced-*`, i timer), `refs/heads/prod`, `scripts/rilascia.sh`, la guardia G5, la CI e i runner, gli invarianti I1-I23.

> **In parole semplici.**
> 1. Sulla VM c'è una seconda Heuresys, l'anteprima, sempre accesa, con un suo database copiato dall'ultimo backup della produzione.
> 2. Quando un thread ha pronta una modifica, la spinge sul suo ramo e la mette in anteprima con un comando; in pochi minuti Enzo la prova lì, con le persone di RTL.
> 3. Nessuna PR e nessuna CI per provare. Se la modifica non va, il thread la corregge e la ripubblica; se Enzo non la vuole, il ramo non si unisce e la produzione non ne sa niente.
> 4. Quando Enzo approva un blocco, i thread aprono le PR, la CI gira una volta, e il blocco passa dalla coda dei rilasci come oggi.
> 5. Un registro, che Enzo apre in una pagina, dice per ogni modifica se è in test, approvata o già applicata, e a che punto è la sua strada verso la produzione.

## §1 — Contesto

Oggi ogni modifica, anche una virgola di interfaccia, si vede solo dopo PR, CI (decine di minuti sui runner Z420 e VM), unione, armamento e rollout di `deploy-watch`. Un rilascio intero dura 5-5,5 minuti sulla VM (misurato dagli ultimi rilasci del 2026-12-01: `next build` calda 2,4-2,5 minuti più 44 secondi di TypeScript, `pnpm install` circa 10 secondi, istantanea prima del deploy circa 20 secondi), ma la catena che lo precede si misura in ore, e un errore visto da Enzo riparte da capo. Inoltre una modifica sbagliata che arriva in produzione si ripara con un'altra modifica che rifà la stessa catena.

Misure della VM del 2026-12-01 alle 15:30 ora di Roma (sola lettura): 4 core, 23 GiB di RAM di cui 14 disponibili, disco 193 GB con 27 GB liberi; copia in servizio della produzione 4,0 GB (`node_modules` 1,9 GB, `.next` 2,0 GB); `heuresys_advanced` 1.143 MB; ultimo backup programmato `pg_dump_snapshots/scheduled/20261201T121648Z` 151 MB, leggibile da `pg_restore --list`; porte occupate rilevate con `ss -ltnp`, fra cui 8013, 3013, 8790; UFW con ingresso predefinito DROP (aperte al pubblico solo 22, 80, 443), il traffico Tailscale passa prima di UFW. I comandi che rifanno queste misure sono nel §5.

Un precedente esiste già sulla stessa VM per un altro repo (l'anteprima di mod-platform, porta 4111, database `mod_piattaforma_anteprima`): la forma qui è la stessa, adattata alle regole di questo repo.

## §2 — Decisioni

**D1 — Un'anteprima sola, sempre accesa, accanto alla produzione.** Tre unità systemd proprie, `heuresys-anteprima-api` (porta 8023), `heuresys-anteprima-web` (3023) e `heuresys-anteprima-registro` (3024). I modelli stanno in `deploy/anteprima/`, non in `deploy/systemd/`, perché `vm-deploy.sh` installa e accende tutto ciò che trova lì. Web e registro ascoltano sull'indirizzo Tailscale della VM, l'API su tutte le interfacce come in produzione (UFW la chiude al pubblico): Enzo la apre da ogni sua macchina collegata a Tailscale (`http://<ip-tailscale>:3023`), dal pubblico non si vede. Niente timer: i lavori pianificati girano solo in produzione. Processi a priorità bassa (`Nice=10`, I/O in classe idle, `MemoryHigh` 1,5 GB): se la VM è sotto carico, la produzione passa prima.

**D2 — Il codice è una copia del ramo, mai la cartella del repo.** `scripts/anteprima.sh pubblica <ramo>` prende il ramo da `origin`, ne estrae lo sha con `scripts/rilascio-copia.sh prepara` (lo stesso gesto della produzione) in `~/rilasci/advanced-anteprima/<data>/albero`, ricollega `.env`, `.secrets`, `.data` e `pg_dump_snapshots` a quelli dell'anteprima, installa le dipendenze, applica le migrazioni (D3), costruisce, sposta il collegamento `~/heuresys-servizio/advanced-anteprima` e riavvia, poi prova `/readyz` e `/login`. Se la prova fallisce torna da solo alla copia di prima. Si conservano due copie, quella in servizio e quella prima, per tornare indietro (D4); le altre si cancellano da sé, come in produzione (regola della VM del 2026-10-30).

Tempi misurati sulla VM il 2026-12-01: ricreazione del database dal backup 173 secondi; prima pubblicazione, con `next build` senza cache, 364 secondi; pubblicazione con il web invariato (riusa la build di prima) 39 secondi; ritorno alla copia di prima (`torna`) 5 secondi. Una modifica del web con la cache calda si attende sui 3-4 minuti, come la build dei rilasci. «Circa un minuto» per ogni modifica, come chiesto, non è raggiungibile con la build di produzione del web; una modalità di sviluppo (`next dev`) lo sarebbe, ma mostrerebbe a Enzo un'applicazione diversa da quella che andrà in produzione e peserebbe sulla RAM della VM. La scelta è la fedeltà; il §4 la tiene aperta.

**D3 — Il database è una copia usa e getta, rinfrescata dal backup.** `heuresys_advanced_anteprima`, sullo stesso cluster della produzione, nasce con `anteprima.sh db-rinfresca` dall'ultimo dump programmato della produzione, solo se `backup-verificato.sh heuresys_advanced` lo dichiara verificato da meno di 24 ore. Porta il commento `COPIA anteprima di heuresys_advanced dal dump …: non e' la produzione`, che la guardia G5 già riconosce come copia, e i permessi di connessione della produzione. Le migrazioni di un ramo si applicano solo lì, con `db/scripts/migrate-if-pending.sh` della copia, dopo tre controlli che fermano tutto se uno manca: il nome è quello fisso, il commento dice `COPIA anteprima`, il `.env` della copia punta a quel database. Prima di applicare migrazioni nuove si prende un'istantanea (`pg_dump -Fc`, circa 150 MB, una sola alla volta). Un database solo, non uno per ramo: il disco della VM è stretto (thread governatore dei rilasci, 2026-12-01).

**D4 — Tornare indietro ha tre gradi.** (a) Il codice: `anteprima.sh torna` rimette in servizio la copia di prima. (b) Il database: `anteprima.sh torna --db` lo ripristina dall'istantanea presa prima delle ultime migrazioni. (c) Da capo: `anteprima.sh db-rinfresca` lo ricrea dal backup della produzione. Il passo inverso di una migrazione (`*-inversa.sql`, dove esiste) resta il modo di provare che una migrazione si disfa, ma in anteprima non serve per ripulire: si butta la copia. La produzione non si tocca in nessuno dei tre.

**D5 — L'anteprima è isolata in ogni punto che scrive o esce dalla macchina.** Un `.env` proprio (`~/heuresys-servizio/anteprima/.env`), nato da quello della produzione con: database, porta e origine dell'anteprima; `COOKIE_SECURE=false` (Tailscale è in chiaro, ma cifrato dal tunnel); chiavi JWT e `COOKIE_SECRET` propri, così un gettone dell'anteprima non vale in produzione e viceversa; niente posta (`SMTP_*`, `MAIL_FROM`), niente SMS, niente `VOYAGE_API_KEY` (costerebbe denaro), niente avanzamento della storia di 36 mesi; i file caricati in `~/heuresys-servizio/anteprima/dati/media`; il gateway degli agenti della produzione (8790) non è raggiungibile dal web dell'anteprima (`AGENT_GATEWAY_PROXY_BASE_URL` su una porta vuota). `MFA_ENCRYPTION_KEY` resta quella della produzione, perché il database copiato ha i segreti cifrati con lei. L'assistente in anteprima, quindi, non risponde: dargli un gateway proprio è il primo passo fuori da questo ADR (§4).

**D6 — Il registro dell'anteprima è la fonte unica dello stato di ogni modifica.** Una voce (`A-001`, `A-002`, …) per ogni modifica messa in anteprima, con titolo, thread, ramo, commit, stato e catena di formalizzazione. Gli stati sono un insieme chiuso:

| stato | che cosa vuol dire | chi lo scrive |
|---|---|---|
| `in-test` | in anteprima, Enzo la prova | `anteprima.sh pubblica --voce` |
| `approvato` | Enzo l'ha approvata: parte la formalizzazione | il thread, citando dove e quando Enzo l'ha detto |
| `applicato` | in produzione: il commit unito è antenato di quello in servizio | `anteprima.sh stato`, che lo misura |
| `scartato` | Enzo non la vuole: il ramo non si unisce | il thread, citando Enzo |
| `sospeso` | ferma, con la ragione nella nota | il thread |

La catena di una voce approvata ha cinque passi, in ordine: `pr` (numero della PR), `ci` (verde, con la corsa), `unione` (sha su `main`), `armato` (sha armato con `rilascia.sh`), `applicato`. L'ultimo non si scrive mai a mano. Il registro non accetta passi su una voce che non è approvata.

Sede e forma: sulla VM, in `~/heuresys-servizio/anteprima/registro/`, accanto all'anteprima che descrive e fuori dal repo (un registro che vive su `main` andrebbe committato a ogni passo, anche durante un rilascio armato, quando `main` è congelata). La fonte è un giornale a sola aggiunta, `eventi.ndjson`, con ora e autore di ogni evento; ne derivano, a ogni scrittura e sotto blocco, la tabella `registro.tsv` e la pagina che Enzo apre su `http://<ip-tailscale>:3024/`, in scala di grigi, con lo stato nell'ultima colonna e l'ora di Roma. Si scrive solo con `anteprima.sh registro …` (`scripts/anteprima/registro.py`). È un file di stato nuovo, ed è un'eccezione dichiarata alla regola «non si creano altri file di stato» di `CLAUDE.md`, come `cruscotto/stato.json`: copre soltanto il ciclo anteprima → produzione, e per ciò che è già in `main` valgono i file di stato del repo.

Chi lo aggiorna e quando: il thread che apre la modifica crea la voce prima di pubblicarla; ogni pubblicazione la segna `in-test`; il thread che riceve la decisione di Enzo scrive `approvato` o `scartato` nello stesso turno; a ogni passo della catena il thread che lo compie lo scrive subito dopo averlo verificato; dopo ogni rilascio, il thread che rilascia lancia `anteprima.sh stato`, che segna applicate le voci arrivate in produzione. Il coordinatore, a ogni controllo, legge il registro e richiama i thread con voci approvate ferme.

**D7 — Il flusso di lavoro.**

1. Il thread lavora sul suo ramo, lo spinge su `origin` **senza aprire la PR** (un ramo senza PR non fa partire nessun workflow: tutti i `on:` sono `push` su `main` o `pull_request`, verificato su `.github/workflows/*.yml` il 2026-12-01).
2. `anteprima.sh registro nuova --titolo "…" --thread "…" --ramo <ramo>`, poi `anteprima.sh pubblica <ramo> --chi "<thread>" --voce A-NNN`. Il thread dice a Enzo che cosa provare e dove, con il link alla pagina e quello al registro.
3. Enzo prova. Correzioni: il thread spinge e ripubblica. L'anteprima è una sola: un thread che pubblica sopra il ramo di un altro deve dirlo (`--sostituisci`), altrimenti si ferma. Per provare più modifiche insieme si pubblica un ramo di blocco (`anteprima/blocco-AAAAMMGG`, `main` più i rami delle voci), e tutte le voci vanno in `--voce`.
4. Enzo approva un blocco: le voci passano ad `approvato`. Ogni thread porta il suo ramo, aggiornato su `main`, in una PR; la CI gira una volta («CI una sola volta» vale come oggi); l'unione e il rilascio seguono le regole in vigore (`rilascia.sh`, G5, «rilascio-libero», ordine fissato dal governatore dei rilasci). Le migrazioni del blocco, già provate sulla copia, passano comunque dalla prova della catena su una copia fresca della produzione (G5): la prova in anteprima non la sostituisce.
5. Dopo il rilascio verificato, `anteprima.sh stato` segna le voci `applicato`.
6. Una voce non approvata non si unisce: il suo ramo resta com'è, la produzione resta all'ultima versione rilasciata. Per ripulire l'anteprima si ripubblica un ramo precedente (o `main`), o si usa `torna`, o `db-rinfresca`.

## §3 — Conseguenze

- Enzo vede una modifica in minuti invece che in ore, e la CI gira solo su ciò che ha approvato: meno corse sui runner, meno code.
- La produzione cambia solo dal rilascio, come oggi. L'anteprima non arma, non unisce, non tocca la coda.
- Spazio: circa 2-4 GB per copia del codice (`.next` reale, `node_modules` in buona parte condivisi con lo store di pnpm), due copie, più circa 1,2 GB di database e 150 MB di istantanea. Con 27 GB liberi regge, ma è da tenere d'occhio: il primo controllo di `anteprima.sh stato` lo misura.
- Una modifica vista in anteprima con dati di poche ore prima può comportarsi diversamente in produzione se nel frattempo i dati sono cambiati: per questo la G5 resta, e `db-rinfresca` si rilancia quando serve (all'inizio di un blocco, di regola).
- Due thread non possono mostrare due cose diverse nello stesso momento. È il prezzo di un'anteprima sola; si paga con i rami di blocco.

## §4 — Fuori da questo ADR

- Un gateway degli agenti proprio dell'anteprima, così l'assistente risponde anche lì sui dati della copia.
- Un nome pubblico (`anteprima.heuresys.com`) con HTTPS e password su nginx: serve un record DNS presso Porkbun, che oggi manda quel nome al parcheggio.
- Una modalità veloce con `next dev` per le sole modifiche del web, se la fedeltà di D2 si rivela troppo lenta.
- Il rinfresco programmato del database dell'anteprima.

## §5 — Come si misura

| che cosa | comando (sulla VM) |
|---|---|
| stato dell'anteprima, voci applicate | `bash ~/heuresys-servizio/anteprima/bin/anteprima.sh stato` |
| registro | `bash ~/heuresys-servizio/anteprima/bin/anteprima.sh registro mostra --tutte` |
| spazio | `df -h / && du -sh ~/rilasci/advanced-anteprima` |
| database | `sudo -u postgres psql -Atc "select pg_size_pretty(pg_database_size('heuresys_advanced_anteprima'))"` |
| porte | `ss -ltnp \| grep -E ':(8023\|3023\|3024)\b'` |
| nessun workflow sui rami senza PR | `grep -A3 '^on:' .github/workflows/*.yml` |

Il piano di attuazione, con le voci e la loro dimostrazione, è `docs/piani/PIANO_anteprima-dal-vivo_20261201.md`.
