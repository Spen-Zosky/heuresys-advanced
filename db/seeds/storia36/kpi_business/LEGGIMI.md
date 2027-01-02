---
dominio: dati-db
natura: riferimento
stato: vivo
aggiornato_il: 2026-12-13
sintesi: Come entra in RTL la storia mensile dei KPI di business (scelta C di Enzo del 2026-12-08) - generatore deterministico, caricamento attraverso l'import mensile, prova su copia, annullamento.
---

# Storia mensile dei KPI di business di RTL

Scelta C di Enzo del 2026-12-08: prima l'import mensile delle misure (script `kpi:importa`, modulo `apps/api/src/modules/kpi-measurements/`, senza rotta HTTP: le misure sono una tabella «importato» e il mandato K vuole che nessuna rotta di scrittura la tocchi), poi la storia di RTL caricata attraverso l'import, così l'import che useranno i tenant veri è collaudato con dati completi.

## Che cosa genera

`genera_misure.py` scrive i lotti mensili da dicembre 2023 a novembre 2026 per gli obiettivi KPI di business che RTL ha assegnato alle posizioni: un profilo per indicatore (partenza, arrivo, cadenza, stagionalità, rumore), scritto nel file e leggibile con `--elenco`. Deterministico e stabile nel tempo: la traiettoria è ancorata al calendario (dicembre 2023, 35 mesi) e il rumore di ogni mese è seminato con indicatore e mese, quindi allungare la storia o chiederne un pezzo non cambia nessun valore già generato (misurato il 2026-12-11: con la versione precedente allungare la finestra a giugno 2027 cambiava 1.334 valori passati su 1.800, ora nessuno). Un indicatore di banca misurato da più posizioni (l'LCR) ha una sola serie. Da quella modifica il generatore è alla versione `v2`, che compare nell'origine di ogni misura: i valori sono diversi da quelli di `v1` (1.532 su 1.800), e una storia caricata con l'una si distingue da quella caricata con l'altra.

Non genera gli indicatori che si ricavano da dati che il tenant ha già o avrà (successione, progetti, buste paga, formazione antirapina): sono elencati in `ESCLUSI` e diventano calcolatori. Non insegue gli obiettivi non plausibili: li nomina nella colonna `nota` del profilo, perché si correggano a parte.

## Come si carica

Prima l'anteprima, che non scrive niente, poi la scrittura con la conferma della persona che importa (`--chi`, con il permesso `kpi:update`; il mandato di piattaforma dichiara il tenant). `--chi` è l'utenza della persona che ha dato il via al carico, non quella di chi esegue il comando: lo strumento le attribuisce ogni misura scritta e non può chiederle conferma da sé (revisione di #785, nota N6). Per la storia di RTL il via è di Enzo, quindi si usa la sua utenza di piattaforma con `--tenant RTL_BANK`.

```
python3 db/seeds/storia36/kpi_business/genera_misure.py > lotti.json
pnpm --filter @heuresys/api kpi:importa -- --chi <email> --tenant RTL_BANK --file lotti.json
pnpm --filter @heuresys/api kpi:importa -- --chi <email> --tenant RTL_BANK --file lotti.json --applica
bash db/scripts/storia36.sh custodia
```

La data di registrazione segue il fatto. L'import registra ogni misura con l'istante in cui la scrive, giusto per il mese appena chiuso; per i mesi passati ogni lotto del generatore porta `recordedAt`, pochi giorni lavorativi dopo la fine del suo mese in ora d'ufficio, deterministico (stessa regola di C12 della storia). Il lotto il cui giorno di registrazione non è ancora arrivato esce senza `recordedAt` e prende l'istante dell'import. Senza questo, 1.800 registrazioni nello stesso giorno rendono rosso il controllo C12a della custodia (misurato sulla copia della produzione l'8/12: l'88% delle 2.048 misure in un giorno, soglia 40%). Non si usa `12_registration_dates.sql` per rimediare: ridata anche altre sette tabelle (sulla copia dell'8/12 ha spostato 31.849 righe e reso rosso C4f).

L'anteprima segnala `SENZA_OBIETTIVO` sulle righe dei mesi da dicembre 2023 a dicembre 2025 (25 mesi per 50 righe, 1.250 avvisi): gli obiettivi di RTL esistono solo per il 2026. È un avviso, non uno scarto: la misura entra, e il confronto con l'obiettivo si fa solo dove l'obiettivo c'è.

Il comando esce con 2 se una riga è scartata e la elenca con il motivo. Ripeterlo non duplica: l'id della misura dipende da tenant, indicatore, posizione e mese, e una misura uguale risulta `UGUALE`.

Sulla produzione si carica solo dopo la prova sulla catena intera su una copia fresca della produzione con la custodia storia36 verde (regola di Enzo del 2026-11-28) e con un backup verificato da meno di 24 ore.

## Come si annulla

Ogni misura scritta porta nei metadati il lotto (`lotto`), l'origine e chi l'ha importata; una misura aggiornata conserva il valore precedente (`valore_precedente`). Le misure della storia si riconoscono da `kpi_measurement_source = 'IMPORT_MENSILE'` e dall'origine `storia RTL 36 mesi, misure di business (v1)`: annullarle è cancellare quelle righe, con l'elenco contato prima.

## Dopo il caricamento

L'avanzamento mensile (il mese appena chiuso) è il passo successivo: aggiungere il mese a `storia36.sh avanzamento` chiamando lo stesso generatore con `--da` e `--a` uguali.
