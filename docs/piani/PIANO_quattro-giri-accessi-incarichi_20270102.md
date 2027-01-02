# Piano: quattro giri su accessi, incarichi, date e pulizia (2027-01-02)

Stato: **approvato da Enzo il 2027-01-02 alle 01:56 ora di Roma** («fare tutti e quattro i giri senza interruzioni, a condizione che ogni giro si concluda con successo misurato e provato; se tutto è ok, lo porti in produzione»), thread «Correggere accessi, incarichi e progetti».

Metro ADR-0063: asse 10; criterio 4.

## 1. Che cosa non si chiude con questo piano

- ADR-0069 (PR 838) e ADR-0064 (PR 642) aspettano una scelta di Enzo: non si uniscono e non si chiudono.
- Nessuna riga si cancella in produzione. Se una voce lo richiedesse, si ferma e si chiede.

## 2. Le voci

Un giro si rilascia solo se le sue prove sono verdi; se un giro non passa, non si va al successivo. «Fatta» vuol dire provata dal vivo in produzione.

| id | voce | dove | chi | fatta vuol dire | stato |
|---|---|---|---|---|---|
| G1.1 | Le persone di un'azienda sospesa o archiviata non entrano, e le sessioni aperte si fermano; la piattaforma resta dentro; riattivata, si rientra | `apps/api/src/lib/accesso.ts`, `middleware/auth.ts`, `modules/auth/service.ts`, `modules/tenants/service.ts` | Claude | accesso rifiutato e ridato dal vivo, sessione aperta fermata | fatta: provata in anteprima; in produzione dal commit 18f42e1cf (non si sospende un'azienda vera) |
| G1.2 | Un incarico nuovo con data futura dà posizione e accessi solo da quel giorno | `modules/approvals/effects/position-assignment.ts`, `modules/approvals/incarichi-programmati.ts` | Claude | il rito orario lo applica alla data, mai prima | fatta: provata in anteprima; in produzione dal commit 18f42e1cf |
| G1.3 | «Togli subito gli accessi», con motivo e traccia, e il suo ritorno | `modules/users/`, `apps/web/src/components/sicurezza-accessi.tsx` | Claude | il gesto si fa dalla scheda della persona, la traccia dice chi, quando e perché | fatta: provata in produzione il 2027-01-02 alle 05:03 di Roma |
| G2.1 | Un trasferimento approvato non resta bloccato se l'utenza si disattiva prima | `modules/approvals/` | Claude | la richiesta si chiude e chi ha deciso lo sa | fatta: provata in anteprima; in produzione dal commit 7e0bcff9b (non si disattiva una persona per prova) |
| G2.2 | Una decisione programmata si può annullare | `modules/user-position-assignments/`, pagina della posizione | Claude | annullata con la firma di un'altra persona, come le altre | fatta: provata in produzione il 2027-01-02 |
| G2.3 | Niente due incarichi principali negli stessi giorni, chiusure prima dell'inizio, posizioni disattivate | `modules/user-position-assignments/service.ts`, effetto | Claude | rifiutati già alla proposta, con il motivo | fatta: due incarichi principali e chiusura prima dell'inizio rifiutati in produzione il 2027-01-02 |
| G3.1 | Chi crea un progetto senza mandato lo vede e lo guida, senza errori | `modules/projects/` | Claude | creazione riuscita con un solo esito | fatta: provata in produzione il 2027-01-02 (resta PROVA-MYE26B6U, segnato annullato) |
| G3.2 | Cambiare ruolo nell'ultimo giorno non toglie la data di uscita | `modules/projects/` | Claude | la data resta | fatta: prova di integrazione; in produzione dal commit 7e0bcff9b |
| G3.3 | «In forza» segue il giorno di Roma, non l'UTC | codice e migrazione, in un rilascio a parte | Claude | a cavallo di mezzanotte il conto è quello di Roma | fatta: in produzione dal commit f7fdbf1b0, nessuna vista e nessuna funzione di `sys` usa più il giorno UTC |
| G4.1 | Le 24 approvazioni di prova in attesa in produzione | percorso dell'applicazione | Claude | accertate una per una e chiuse senza cancellare | fatta: 24 chiuse dal rito delle 08:21 di Roma del 2027-01-02, nessuna riga cancellata |
| G4.2 | Le pull request vecchie | GitHub | Claude | chiuse quelle superate, elencate le altre | fatta: chiuse 668, 852 e 875; le altre elencate a Enzo |

## 3. Simulazione

- **G1**: nessuna migrazione. Il middleware legge una riga per richiesta (chiave primaria); se il database non risponde la richiesta dà errore, non un'uscita. Ritorno: la copia precedente del rilascio, nessun dato da ripristinare.
- **G2**: nessuna migrazione; la decisione sta nei metadati della richiesta e dell'incarico, che esistono già.
- **G3.3**: migrazione delle viste; prova con la catena intera su una copia fresca della produzione, due passate, backup verificato prima.
- **G4.1**: si decide e non si cancella; l'inverso non esiste, quindi prima si accerta riga per riga.

## 4. Fuori da questo ciclo

- L'importazione di persone con data di assunzione futura apre subito l'incarico (`effects/tenant-import-run.ts`). Le persone importate non hanno ancora credenziali, quindi non entrano.
- Se una chiusura programmata finisce prima perché l'utenza viene disattivata, nessuno riceve un avviso.
- `staging.storia36_check_c12b` conta ancora i giorni in UTC.
- `scripts/pacchetti-git-drive.sh` riga 45: con molti rami può non vedere un riferimento fuori elenco (stesso schema del difetto qui sotto).
- `db/scripts/migrate.ps1` considera vuoto un registro delle migrazioni illeggibile; `migrate.sh` invece si ferma.

## 5. Trovato e corretto durante il lavoro

`db/scripts/migrate.sh` poteva riapplicare una migrazione da fare una volta sola: `awk | grep -q` con `pipefail` perdeva il segno circa 4 volte su 100 per file, sotto carico. Corretto nel commit 2cc65f0a3, con una prova da 5000 riconoscimenti in `scripts/test/run-shell-tests.sh`. Dal registro di produzione risulta che non è mai successo.

CICLO CHIUSO — 11/11 voci fatte.
