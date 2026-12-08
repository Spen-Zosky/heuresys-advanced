---
dominio: dati-db
natura: riferimento
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Come entra in RTL la storia mensile dei KPI di business (scelta C di Enzo del 2026-12-08) - generatore deterministico, caricamento attraverso l'import mensile, prova su copia, annullamento.
---

# Storia mensile dei KPI di business di RTL

Scelta C di Enzo del 2026-12-08: prima l'import mensile delle misure (rotta `POST /v1/kpi-definitions/measurements/import` e script `kpi:importa`), poi la storia di RTL caricata attraverso l'import, così l'import che useranno i tenant veri è collaudato con dati completi.

## Che cosa genera

`genera_misure.py` scrive i lotti mensili da dicembre 2023 a novembre 2026 per gli obiettivi KPI di business che RTL ha assegnato alle posizioni: un profilo per indicatore (partenza, arrivo, cadenza, stagionalità, rumore), scritto nel file e leggibile con `--elenco`. Deterministico: il rumore è seminato con il codice dell'indicatore. Un indicatore di banca misurato da più posizioni (l'LCR) ha una sola serie.

Non genera gli indicatori che si ricavano da dati che il tenant ha già o avrà (successione, progetti, buste paga, formazione antirapina): sono elencati in `ESCLUSI` e diventano calcolatori. Non insegue gli obiettivi non plausibili: li nomina nella colonna `nota` del profilo, perché si correggano a parte.

## Come si carica

Prima l'anteprima, che non scrive niente, poi la scrittura con la conferma della persona che importa (`--chi`, con il permesso `kpi:update`; il mandato di piattaforma dichiara il tenant):

```
python3 db/seeds/storia36/kpi_business/genera_misure.py > lotti.json
pnpm --filter @heuresys/api kpi:importa -- --chi <email> --tenant RTL_BANK --file lotti.json
pnpm --filter @heuresys/api kpi:importa -- --chi <email> --tenant RTL_BANK --file lotti.json --applica
psql -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -X -f db/seeds/storia36/12_registration_dates.sql
bash db/scripts/storia36.sh custodia
```

Il terzo passo non è facoltativo. L'import registra ogni misura nuova con l'istante in cui la scrive, che per un mese appena chiuso è giusto; per la storia di 36 mesi invece metterebbe 1.800 registrazioni nello stesso giorno, e il controllo C12a della custodia diventa rosso (misurato sulla copia della produzione l'8/12: l'88% delle 2.048 misure in un giorno, soglia 40%). `12_registration_dates.sql` è il seed della storia che possiede la regola «la registrazione segue il fatto»: porta ogni misura di RTL a pochi giorni lavorativi dopo la fine del suo mese, in modo deterministico, e sulle righe già a posto non scrive niente.

L'anteprima segnala `SENZA_OBIETTIVO` sulle righe dei mesi da dicembre 2023 a dicembre 2025 (25 mesi per 50 righe, 1.250 avvisi): gli obiettivi di RTL esistono solo per il 2026. È un avviso, non uno scarto: la misura entra, e il confronto con l'obiettivo si fa solo dove l'obiettivo c'è.

Il comando esce con 2 se una riga è scartata e la elenca con il motivo. Ripeterlo non duplica: l'id della misura dipende da tenant, indicatore, posizione e mese, e una misura uguale risulta `UGUALE`.

Sulla produzione si carica solo dopo la prova sulla catena intera su una copia fresca della produzione con la custodia storia36 verde (regola di Enzo del 2026-11-28) e con un backup verificato da meno di 24 ore.

## Come si annulla

Ogni misura scritta porta nei metadati il lotto (`lotto`), l'origine e chi l'ha importata; una misura aggiornata conserva il valore precedente (`valore_precedente`). Le misure della storia si riconoscono da `kpi_measurement_source = 'IMPORT_MENSILE'` e dall'origine `storia RTL 36 mesi, misure di business (v1)`: annullarle è cancellare quelle righe, con l'elenco contato prima.

## Dopo il caricamento

L'avanzamento mensile (il mese appena chiuso) è il passo successivo: aggiungere il mese a `storia36.sh avanzamento` chiamando lo stesso generatore con `--da` e `--a` uguali.
