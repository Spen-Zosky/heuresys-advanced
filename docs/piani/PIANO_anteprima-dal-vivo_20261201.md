# Piano: l'anteprima dal vivo (ADR-0068), 2026-12-01

Stato: FATTO (voci AN-1..AN-9). Richiesta di Enzo del 2026-12-01 (thread «Flusso anteprima dal vivo prima di CI»): scrivere e attuare il flusso «si prova prima in anteprima, PR e CI alla fine», con il registro delle voci.

Metro ADR-0063: asse nessuno (infrastruttura di consegna, non una funzione HR); criterio 7 (qualità misurata: ogni modifica si vede dal vivo prima del rilascio, e il registro dice dove si trova).

ADR-0068 accettato da Enzo il 2026-12-01 alle 16:54 ora di Roma. Non si chiudono in questa sessione i quattro punti del §4 dell'ADR.

| id | cosa | chi | fatta quando | stato |
|---|---|---|---|---|
| AN-1 | ADR-0068 e questo piano | Claude | file nel ramo `claude/project-thread-sq6xus` | FATTO |
| AN-2 | `scripts/anteprima.sh`, `scripts/anteprima/registro.py`, `deploy/anteprima/*.service` | Claude | `bash -n`, prova del registro su una cartella di prova | FATTO |
| AN-3 | installazione sulla VM: `.env` e chiavi proprie, tre unità, pagina del registro | Claude | `systemctl is-active heuresys-anteprima-registro` attivo, pagina su :3024 | FATTO 2026-12-01 (strumento 4d75cb3, pagina 200) |
| AN-4 | database `heuresys_advanced_anteprima` dal backup verificato | Claude | `anteprima.sh stato` mostra il database con il commento COPIA anteprima | FATTO 2026-12-01 (173 s, 712 MB, dump 20261201T144304Z) |
| AN-5 | prima pubblicazione (questo ramo) e prova dal vivo | Claude | `/readyz` e `/login` rispondono su 8023/3023; login con una persona di RTL; tempi misurati | FATTO 2026-12-01: readyz 200, /login 200, 364 s; Enzo l'ha provata dal browser e ha approvato alle 16:54 |
| AN-6 | seconda pubblicazione con web invariato, per misurare la via veloce | Claude | tempo misurato nel registro | FATTO 2026-12-01 (39 s) |
| AN-7 | prova del ritorno indietro: `torna` | Claude | la copia di prima torna in servizio e risponde | FATTO 2026-12-01 (5 s) |
| AN-9 | la copia collega alla sorgente solo db/, apps/, docs/, graphify-out/ (elenco di ammessi), mai copie di `.env` né credenziali di prova | Claude | elenco dei collegamenti rimasti dopo la pubblicazione | FATTO 2026-12-01 (55e1cbe: 206 tolti, 14 rimasti in db/, apps/, docs/, graphify-out/, zero .env, zero ENOENT nel journal) |
| AN-8 | PR del ramo in bozza, regole in `CLAUDE.md` | Claude | PR aperta, link nel thread | FATTO 2026-12-01 (PR #731 fuori bozza) |

## Simulazione delle voci che cambiano la VM

**AN-3.** Deve già essere vero: la VM raggiungibile, `sudo -n` per `systemctl` e `install` in `/etc/systemd/system` (lo usa già `vm-deploy.sh`), porte 8023, 3023, 3024 libere (`ss -ltnp` del 2026-12-01, nessuna delle tre). Lo strumento: `bash <(git -C ~/heuresys-advanced show FETCH_HEAD:scripts/anteprima.sh) installa --da FETCH_HEAD` dopo `git -C ~/heuresys-advanced fetch origin claude/project-thread-sq6xus`; da quando è su `main`, `bash scripts/anteprima.sh installa --da origin/main`. Tocca solo `~/heuresys-servizio/anteprima/`, `~/rilasci/advanced-anteprima/` e i tre file `heuresys-anteprima-*.service`. Si disfa con `systemctl disable --now` delle tre unità e la rimozione dei tre file. Nessun intervento di Enzo. Prima del primo avvio si avvisa il thread governatore dei rilasci, perché non coincida con un deploy armato.

**AN-4.** Deve già essere vero: `backup-verificato.sh heuresys_advanced` verde. Scrive solo su `heuresys_advanced_anteprima`; la guardia cancella soltanto un database con quel nome e con il commento `COPIA anteprima`. Circa 1,2 GB di disco. Si disfa togliendo quel database (copia creata dalla sessione).

**AN-5.** La build pesa sulla CPU della VM: si lancia a priorità bassa e mai mentre un deploy della produzione è in volo (lo dice il governatore dei rilasci).

## Registro fuori ciclo

- Sulla VM restano database di prova di altre sessioni (`heuresys_rehearsal_*`, `prova_trasf_20261129`, circa 3,5 GB) e 43 GB in `~/_da_eliminare`: segnalati al thread dei rilasci.
- Prima pubblicazione: 220 collegamenti della copia verso la cartella del repo, fra cui copie di `.env`; tolti dal commit che segue (AN-9).
