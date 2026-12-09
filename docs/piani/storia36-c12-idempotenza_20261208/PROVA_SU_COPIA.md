---
dominio: dati-db
natura: piano
stato: vivo
aggiornato_il: 2026-12-09
sintesi: Causa e prova su copia fresca della produzione della correzione che rende di nuovo idempotente il seed storia36 12_registration_dates.sql - ancora e tetto fissi invece del mese corrente, perimetro alle sole righe esistenti quando C12 fu applicato; esito atteso, passi, diagnosi in sola lettura.
---

# storia36 C12: il seed delle date torna idempotente

## La causa

Sulla copia fresca della produzione dell'8/12/2026 `db/seeds/storia36/12_registration_dates.sql` ha ridatato 31.849 righe di otto tabelle, e la custodia è diventata rossa su C4f(ii). Sulla produzione di oggi avrebbe dovuto scriverne zero. Due difetti nel file, entrambi visibili dal codice:

1. L'orologio. Le sezioni 5b (assessment), 7 (auto-valutazioni), 8 (lacune formative) e 11 (competenze) distribuiscono le date a ritroso da `date_trunc('month', now())`, e la funzione `staging.storia36_stamp` taglia alla fine del mese corrente. Il valore «giusto» cambia ogni mese, e il confronto `IS DISTINCT FROM` riscrive tutto: 1.560 risultati di assessment, 270 lacune e le altre. Le lacune spostate in avanti cadono dopo la formazione che le chiudeva, e C4f(ii) diventa rosso.
2. Il perimetro. Gli UPDATE prendono ogni riga di RTL della tabella, anche quelle scritte dopo C12 da chi le data con regole proprie: la sanatoria B9 (2.436 righe, 9/9), la sanatoria storica `000399` (9.410 righe, 10/9), gli straordinari dell'avanzamento (`STORIA36::ADV::OVERTIME::`), l'import mensile dei KPI. Da qui le 12.610 richieste e 12.610 approvazioni di straordinario.

## La correzione (stesso file, nessuna migrazione)

- Ancora e tetto sono costanti dichiarate nel seed: `c_ancora` (il mese in cui C12 fu applicato, oggi `2026-07-01`) e `c_limite` (fine di quel mese meno sei ore, il tetto di allora). La funzione nuova `staging.storia36_stamp_al` riceve il tetto come argomento e non legge l'orologio; la forma storica a quattro argomenti resta, delegando alla nuova.
- Perimetro: C12 data solo le righe con `created_at <= c_confine` (oggi `2026-07-31 00:00+02`). Le sezioni 9 e 10 misurano «sessanta» e «novanta giorni fa» dallo stesso confine, non da `current_date`.
- I due valori vengono dalla storia del lavoro (C12 applicato in S1036, 29-30/7/2026) e si confermano con la diagnosi qui sotto prima della corsa vera: se la corsa a vuoto non scrive zero, la diagnosi dice quale mese e quale confine riproducono la produzione.

## La prova in sola lettura (9/12/2026)

La corsa vera e la corsa a vuoto con `ROLLBACK` creano la funzione `staging.storia36_stamp_al`, cioè DDL con il ruolo proprietario, che la guardia della VM riserva a Enzo. Per questo c'è `corsa-a-vuoto.sql`: conta, sezione per sezione, le righe che il seed del ramo scriverebbe, senza creare niente e senza scrivere, quindi gira anche con un ruolo di sola lettura sulla produzione. Usa la funzione storica `staging.storia36_stamp` chiusa da `least(…, c_limite)`, che dà lo stesso valore riga per riga. Provata in locale: con due righe spostate apposta conta 1 e 1, esattamente come la corsa a vuoto del seed vero.

Atteso: tutte e 17 le righe a 0. La guardia G5 del rilascio non sostituisce questa prova: riapplica la catena delle migrazioni, e i seed storia36 non ne fanno parte.

## Esito atteso della prova completa su copia (definizione di fatto)

1. Diagnosi in sola lettura sulla copia (`diagnosi.sql`): la riga del mese `2026-07-01` della sezione 2 ha tutte le righe coincidenti in tutte e quattro le colonne; la sezione 1 mostra l'ultima corsa di C12 non oltre luglio 2026.
2. Corsa a vuoto del seed di `main` (con `ROLLBACK` al posto di `COMMIT`): migliaia di righe ridatate, come il 31.849 del governatore senza le 1.800 misure dell'import. È il rosso di prima, visto sulla stessa copia.
3. Corsa a vuoto del seed del ramo: tutte le righe `storia36 C12: … %` a 0.
4. Corsa vera del seed del ramo due volte: 0 e 0 (anche `rows_written` delle due righe nuove di `staging.storia36_runs`).
5. Custodia storia36 sulla copia: le tre batterie VERDE, C4f compreso.
6. Copia del database e worktree eliminati alla fine.

## Passi (sulla VM; la produzione non si scrive)

```
cd ~/heuresys-advanced && git fetch origin claude/project-thread-4apurg
git worktree add --detach .claude/worktrees/c12-idempotenza FETCH_HEAD
cd .claude/worktrees/c12-idempotenza
# copia fresca della produzione, stesso metodo di ci-rehearsal.sh --from-prod (pg_dump -Fc + pg_restore):
#   database heuresys_prova_c12_20261208
COPIA=heuresys_prova_c12_20261208
sed "s/^POSTGRES_DB=.*/POSTGRES_DB=$COPIA/" ~/heuresys-advanced/.env > .env    # resta nel worktree, gitignorato
set -a; . ./.env; set +a; . deploy/postgres/env-proprietario.sh
P="psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER -d $COPIA -X -v ON_ERROR_STOP=1"

# 1. diagnosi in sola lettura
$P -A -f docs/piani/storia36-c12-idempotenza_20261208/diagnosi.sql > c12-diagnosi.txt
# 2. il rosso di prima: seed di main a vuoto
git show origin/main:db/seeds/storia36/12_registration_dates.sql | sed 's/^COMMIT;$/ROLLBACK;/' > c12-main-a-vuoto.sql
$P -f c12-main-a-vuoto.sql 2>&1 | grep 'storia36 C12' > c12-main-a-vuoto.txt
# 3. il ramo a vuoto (se una riga non e' 0, fermarsi qui e mandare c12-diagnosi.txt)
sed 's/^COMMIT;$/ROLLBACK;/' db/seeds/storia36/12_registration_dates.sql > c12-ramo-a-vuoto.sql
$P -f c12-ramo-a-vuoto.sql 2>&1 | grep 'storia36 C12' > c12-ramo-a-vuoto.txt
# 4. il ramo davvero, due volte
$P -f db/seeds/storia36/12_registration_dates.sql 2>&1 | grep 'storia36 C12' > c12-ramo-corsa1.txt
$P -f db/seeds/storia36/12_registration_dates.sql 2>&1 | grep 'storia36 C12' > c12-ramo-corsa2.txt
$P -Atc "SELECT executed_at, rows_written FROM staging.storia36_runs WHERE cluster_code='C12' ORDER BY 1 DESC LIMIT 2"
# 5. custodia sulla copia, con il rapporto fuori dalla cartella della produzione
STORIA36_REPORT_DURABLE_DIR="$PWD/custodia-copia" bash db/scripts/storia36.sh custodia
# 6. pulizia: dropdb della copia (se la guardia lo nega, riga in memoria db-di-prova-da-cancellare);
#    i file ignorati del worktree in _da_eliminare/<AAAAMMGG>_worktree-chiusi/, poi git worktree remove
```

I file `c12-*.txt` e il riepilogo della custodia sono l'evidenza da riportare nella PR.
