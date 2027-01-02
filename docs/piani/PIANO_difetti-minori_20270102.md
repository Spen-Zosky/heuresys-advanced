# Piano: i difetti minori emersi dai quattro giri (2027-01-02)

Stato: **approvato da Enzo il 2027-01-02 alle 12:43 ora di Roma** («per il serve me ti do 3 sì»: il primo sì è il nuovo ciclo con i difetti minori), thread «Correggere i difetti minori emersi».

Metro ADR-0063: asse 10; criterio 4.

## 1. Che cosa non si chiude con questo piano

- I 140 requisiti formativi su 28 posizioni spente e il progetto PROVA-MYE26B6U restano dove sono: qui non si cancella niente.
- Le traduzioni (PR 523) e le librerie (PR 883) sono di un altro thread; se sono verdi nello stesso momento escono nella stessa ondata.

## 2. Le voci

«Fatta» vuol dire prova rossa prima, verde dopo, e codice in produzione.

| id | voce | dove | chi | fatta vuol dire | stato |
|---|---|---|---|---|---|
| M1 | Chi è importato con un'assunzione futura prende posizione e accessi da quel giorno, non dalla firma; la posizione risulta presa per le altre importazioni | `effects/tenant-import-run.ts`, `effects/position-assignment.ts`, `tenant-import-runs/validation.ts` | Claude | `tenant-import-assunzione-futura.integration.test.ts` | in corso |
| M2 | Se una chiusura programmata finisce prima perché l'utenza viene disattivata, lo sanno chi l'ha chiesta e chi l'ha approvata | `incarichi-programmati.ts`, `lib/notifications/messaggi.ts`, testi it/en | Claude | `incarichi-alla-data.integration.test.ts` | in corso |
| M3 | Il controllo C12b dello storico conta i giorni a Roma | `db/scripts/verify-storia36.sql` | Claude | `in-forza-a-roma.integration.test.ts`, custodia verde | in corso |
| M4 | La copia dei rami su Drive si ferma sempre se contiene un riferimento fuori elenco | `scripts/pacchetti-git-drive.sh` e la sua copia installata sulla VM | Claude | `scripts/test/run-shell-tests.sh`, sezione B3 | in corso |
| M5 | `migrate.ps1` si ferma se il registro delle migrazioni non si legge, come `migrate.sh` | `db/scripts/migrate.ps1` | Claude | stessa batteria, sezione `migrate.ps1` (dove c'è PowerShell) | in corso |
| M6 | Nella prova completa su copia del giro 2 tutti i ritorni arrivano in fondo; le onde non si rifanno più, perché la 2a0 è misurata su novembre 2026 e ora ci sono le buste di dicembre: la prova lo dice ed esce verde sui ritorni | `db/scripts/rtl-giro2/` | Claude | `prova-su-copia.sh` esce 0 | in corso |
| M7 | I tre utenti di sola lettura non vedono più email e lordo dalla vista di controllo delle buste paga | `db/migrations/000338`, `deploy/postgres/ruoli.sql` | Claude | `has_table_privilege` falso per i tre, vero per l'applicazione | in corso |

## 3. Simulazione

- **M1**: nessuna migrazione. L'incarico futuro è una richiesta già approvata con la decisione in attesa, lo stesso meccanismo delle assegnazioni programmate: lo apre il rito orario, si vede sulla posizione e si può annullare. In produzione non c'è nessuna corsa di importazione, quindi nessun dato da sistemare.
- **M7**: si emenda la 000338, che gira a ogni rilascio. Toglie un permesso di lettura e non tocca righe; l'inverso è `GRANT SELECT` ai tre ruoli. L'applicazione e il cockpit leggono la vista con un altro ruolo.
- **M6**: gira solo su una copia usa-e-getta della produzione; gli script delle onde non si lanciano in produzione.
- **Rilascio**: la catena si prova con `ci-rehearsal.sh --from-prod`, due passate, con backup verificato prima. Ritorno: la copia precedente del rilascio.

## 4. Fuori da questo ciclo

- La piattaforma vede le decisioni in attesa di un'azienda cliente ma non può proporne l'annullamento: la proposta cerca nella sua azienda e risponde «non trovata» (`user-position-assignments/service.ts`). C'era già; con le importazioni firmate dalla piattaforma capita più spesso.
- Una posizione occupata da un segnaposto si libera alla firma dell'importazione anche se la persona comincia più avanti: fino a quel giorno risulta senza titolare. Il segnaposto non è una persona vera, quindi il dato è giusto.
- I tre ruoli di sola lettura leggono ancora la retribuzione annua dai contratti (`sys_user_contracts`, `sys_user_employment`): la 000338 non li ha mai compresi.
- La prova di `migrate.ps1` gira solo dove c'è PowerShell su Linux: sui runner della CI oggi si salta.

## 5. Revisione

Revisione indipendente del 2027-01-02 sul commit 45af04af3: otto rilievi. Corretti: l'ora della decisione uguale a quella della domanda (avrebbe acceso il controllo G4 dello storico), chi aspetta l'assunzione contato fra le persone senza posizione (000393, qualità dei dati, segnale di posizione scoperta), la firma senza il nome di chi ha deciso, le prove incomplete, l'atlante. Gli altri sono al punto 4.
