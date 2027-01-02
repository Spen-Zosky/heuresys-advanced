---
dominio: agenti-ia
natura: piano
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Piano di costruzione dei cockpit del Backstage dopo l'approvazione dei prototipi da parte di Enzo (8/12/2026 04:31 Roma) - perimetro nei calcolatori, KPI di business dell'unità, modelli e squadre nel database, pagina, ruoli di Heuresys.
---

# Costruzione dei cockpit del Backstage

Enzo, 2026-12-08 alle 04:31 Roma: «cockpit: vanno bene». I prototipi di `prototipo/cockpit-backstage.html` sono approvati; questo file scende dalle voci V5, V6, V7 e V9 di `PIANO.md` ai file e ai comandi. Il carico delle misure (V8c) lo coordina il governatore con il rilascio.

## Scelte tecniche (di Claude, routine)

- **Perimetro.** Un cockpit di unità guarda il sottoalbero attivo dell'unità di origine del ruolo ghost (`sys_ghost_units.ghost_unit_source_unit_id`); il Capo filiale guarda le filiali che serve (`sys.v_ghost_filiali_servite`). Il perimetro è un elenco di unità; `null` vuol dire tutto il tenant, ed è il caso del cockpit HR, che resta com'è.
- **I calcolatori ricevono il perimetro** (`Calculator = (q, tenant, scope)`). Una persona sta nel perimetro se la sua assegnazione attiva è su una posizione di un'unità del perimetro; una posizione se la sua unità è nel perimetro. I calcolatori che non hanno senso su un'unità (scenari, mandati, catalogo dei processi del tenant) restano solo del cockpit HR e non entrano negli altri modelli.
- **I KPI di business dell'unità non si copiano nel catalogo della piattaforma**: sono gli obiettivi del tenant assegnati alle posizioni del perimetro (`sys_kpi_targets`), con l'ultima misura (`sys_kpi_measurements`, l'import di V8a). Il modello dice le squadre; il tenant dice quale obiettivo va in quale squadra e quali sono parametri di volo, in una tabella di aggancio per cockpit del tenant. Un obiettivo senza aggancio va nella squadra «Obiettivi dell'unità». Così il modello resta riusabile in un'altra banca o in un altro settore.
- **Squadre e strumenti per modello** in due tabelle nuove: le squadre del modello (con l'inglese nelle traduzioni) e lo strumento nel modello (squadra, ordine, parametro di volo). Uno strumento delle persone (posizioni coperte, successione, lacune critiche, formazione obbligatoria) è lo stesso in tutti i modelli: niente copie. Il cockpit HR continua a leggere la sua colonna `squad`.

## Voci

| id | cosa | file e comandi | fatta quando | stato |
|---|---|---|---|---|
| C1 | Perimetro e calcolatori con perimetro | `apps/api/src/modules/cockpit/repository.ts` (`loadScope`, firma dei calcolatori, filtro sulle persone e sulle posizioni), prova d'integrazione nuova | `GET /v1/cockpit/oggi?ghost=DIV-CRED` restituisce gli strumenti delle persone sul solo perimetro dei Crediti; la prova è rossa prima e verde dopo; il cockpit HR non cambia (stessa risposta) | fatta, commit 8a4837e |
| C2 | KPI di business dell'unità | `repository.ts` (`loadUnitKpis`), contratto in `packages/shared/src/schemas/cockpit.ts` | per ogni obiettivo del perimetro: valore, obiettivo, minimo, spia, data della misura; «misura mancante» se non c'è | fatta, commit 8a4837e |
| C3 | Migrazione: squadre, strumenti per modello, aggancio dei KPI, 14 modelli, 14 cockpit RTL in `PROTOTIPO`; il servizio legge il catalogo dal modello | `db/migrations/000564_i_modelli_dei_cockpit_delle_unita.sql` (numero dal governatore), registri 000062 e 000429, emendamento della post-condizione di 000548, `deploy/postgres/ruolo-agenti.sql`, allowlist in `db/scripts/verify-storia36-dossier.sql`; `repository.ts` (`loadCatalog` per modello, `loadSquads`, agganci in `loadUnitKpis`), contratto `squads` e `squad` testuale | catena intera su copia fresca della produzione (`ci-rehearsal.sh --from-prod`) | scritta; provata due volte su un database ridotto (000528, 000548, 000564: idempotente, guardie rosse dove devono); manca la catena su copia della produzione |
| C4 | Pagina: il cockpit di ogni ruolo dal Backstage | `apps/web/src/app/(authenticated)/organization/backstage/_components/cockpit*.tsx` | anteprima :3023, login di una persona vera (HRMS_MANAGER e PLATFORM_ADMIN), tutte le 15 unità, italiano e inglese | scritta: colonna «Cockpit» con «Apri» nell’elenco dei ruoli, intestazione del ruolo con modello, unità e stato, squadre del modello, obiettivi di business nelle squadre, nei parametri di volo e negli allarmi, scheda dell’obiettivo con la storia di 12 mesi; tipi, lint e parità delle lingue verdi; manca l’anteprima |
| C5 | «Come lo vede»: la persona che tiene il ruolo vede il suo perimetro | stessa pagina, scelta della persona | il responsabile di una filiale vede solo la sua filiale | scritta: `?persona=` su `/v1/cockpit/oggi` (solo con `ghost`), chi tiene il ruolo è chi dirige un’unità in testa al perimetro (`loadHolders`), il perimetro si restringe alla sua catena (`holderScope`); casella «Come lo vede» nell’intestazione; prova d’integrazione sul Capo filiale contro un conteggio fatto nella prova; tipi, lint e parità verdi; manca la corsa d’integrazione in CI e l’anteprima |
| C6 | Ruoli di Heuresys (3) | stessa migrazione o una successiva | stessi modelli agganciati | scritta in 000564 (§7b): HS-CORP Vertice, HS-MGMT Finanza e amministrazione, HS-PROD IT e digitale, in prototipo, senza agganci (Heuresys non ha obiettivi di business, misurato l’8/12 con q23); provata sul database ridotto, due passate (3 nati, poi 0) |

## Scelte della voce C3 (di Claude, routine)

- Il modello dice che cosa guarda (`cockpit_model_scope`: TENANT per il cockpit HR, UNITA per gli altri) e quali obiettivi mostra (`cockpit_model_kpi_mode`): PERIMETRO mostra tutti gli obiettivi del perimetro e mette quelli non agganciati in «Obiettivi dell'unità»; AGGANCIATI mostra solo gli agganciati, per vertice e direzione generale, il cui perimetro contiene gli obiettivi di tutte le divisioni.
- Chi tiene i modelli: MANAGER per le unità, BRANCH_MANAGER per le filiali, CEO per direzione generale e vertice, la stessa regola di 000495.
- Il rischio di uscita non entra in nessun modello di unità: Enzo l'ha spento per tutti l'8/12 alle 03:28 UTC.
- I due strumenti nuovi (processi posseduti, straordinari pro capite) servono a più modelli: la colonna del modello resta vuota e l'appartenenza sta nella tabella dei legami; la post-condizione di 000548 è emendata per accettarlo.
- Per Heuresys (voce C6, un’azienda di software) i modelli scelti sono quelli il cui mestiere vale fuori da una banca: Vertice, Finanza e amministrazione, IT e digitale. Il Vertice porta comunque la squadra «Capitale, liquidità e rischi», pensata per una banca: un modello di vertice per un’azienda non bancaria è una scelta di prodotto, fuori da questo ciclo.
- Gli agganci di RTL vengono dal prototipo approvato e dagli obiettivi 2026 misurati in produzione l'8/12 (52 obiettivi su 15 ruoli); nascono una volta con il cockpit e poi li decide la persona.

## Simulazione

- C1 prima di tutto deve essere vero che il ruolo ghost ha l'unità di origine: misurato l'8/12 in produzione, 17 ruoli su 18 ce l'hanno, il Capo filiale no (usa le filiali servite).
- C3 tocca il database: numero di migrazione dal governatore (`governo.py prenota numero`), prova sulla catena intera, va da sola nel rilascio (regola dell'onda unica).
- Chi porta il risultato in produzione: il governatore, con `rilascia.sh`, dopo la CI verde.

## Che cosa non si chiude in questa sessione

C4 e C5 vogliono l'anteprima sulla VM e la prova con persone vere; C6 viene dopo C4. Il ciclo resta aperto finché il cockpit di ogni unità non è visto dal vivo.
