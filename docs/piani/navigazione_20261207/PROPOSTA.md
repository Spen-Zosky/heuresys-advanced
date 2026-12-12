---
dominio: frontend-ux
natura: piano
stato: approvato
aggiornato_il: 2026-12-07
sintesi: Proposta per una navigazione coerente fra pagine del frontend advanced - misura dal codice di schede e collegamenti che cambiano contesto, tre strategie con l'effetto sull'intero sistema, raccomandazione ibrida (schede generate dal sottogruppo della barra, ispezione nello stesso contesto con pannello, filo e pulsante di ritorno), costo, rischio ed esempi su tre pagine di RTL; da decidere.
---

# Navigazione coerente fra pagine: proposta

Richiesta di Enzo del 2026-12-07 (thread «Proporre una navigazione coerente fra pagine»): le schede e i collegamenti di molte pagine portano in pagine di altri gruppi o sottogruppi, la voce accesa della barra si sposta e non c'è niente che riporti al punto di partenza; inoltre le stesse pagine si raggiungono a volte dalla scheda e a volte dalla barra, senza una regola. Serve una strategia unica, giudicata sull'intero sistema. Questo documento è una proposta: niente è stato cambiato nel codice dell'interfaccia.

**Decisione di Enzo del 2026-12-07 alle 17:22 UTC (18:22 Roma): adottata la strategia A + C, «Schede dal sottogruppo + pannello».** Resta da decidere la sorte delle tre schede senza voce (sezione «Che cosa serve da Enzo»).

## La raccomandazione, in breve

Una regola sola, in due parti, che lascia intatta la barra v7 approvata il 2 dicembre.

1. **Le schede sono il sottogruppo.** In ogni pagina che sta in un sottogruppo della barra con almeno due voci, la riga di schede in alto mostra esattamente le voci di quel sottogruppo: stessi nomi, stesso ordine, tutte e sole quelle che il ruolo vede. Le schede si generano dalla struttura della barra, nessuno le scrive a mano. Una scheda non porta mai fuori dal sottogruppo, quindi la voce accesa si sposta solo fra sorelle e il contesto resta quello.
2. **Ciò che sta altrove si ispeziona dove si è.** Un collegamento nel contenuto verso una pagina di un altro sottogruppo o gruppo (una posizione da una richiesta di assunzione, un progetto da un processo, un avviso del quadro) apre un pannello laterale con la sintesi e la catena, come fa già oggi la scheda rapida per persone, posizioni e unità. Se dal pannello si sceglie «Apri la pagina», la pagina nuova mostra in testa il filo (Gruppo › Sottogruppo › Pagina) e il pulsante «← Torna a <pagina di partenza>», che riporta lì con la scheda e i filtri di prima.

Costo: circa una settimana di un thread, in due onde uniche senza migrazioni (salvo una, piccola, se Enzo vuole come voci le tre schede che oggi non ne hanno). Rischio basso-medio, concentrato nei componenti comuni (barra delle schede, intestazione, guardia di pagina): si prova su tre pagine in anteprima prima di estenderlo.

## Che cosa succede oggi (misurato dal codice)

Misura del 2026-12-07 sul commit c8af3fc4 di main, con `python3 scripts/qa-web/misura_navigazione.py` (uscita in `collegamenti.tsv` di questa cartella) e letture mirate del codice.

- **Pagine e voci.** 147 pagine autenticate; 131 voci nella barra v7, in 38 sottogruppi.
- **Schede che sono pagine.** La barra di schede comune (`components/section-tabs.tsx`) ha 10 gruppi con 35 schede. 22 schede hanno anche una voce propria nella barra: il doppio binario c'è già, ma solo lì. 3 schede non hanno una voce (`/tassonomie`, `/gaps`, `/kpis`). 4 gruppi di schede attraversano sottogruppi diversi, e 2 di questi attraversano gruppi diversi: le schede di «Ruoli e permessi» portano in «Agenti e assistenti», quelle del «Registro di provenienza» in «Organizzazione › Configurazione».
- **Nessuna regola fra schede e sottogruppi.** Dei 38 sottogruppi, 3 hanno tutte le voci in una barra di schede, 11 solo alcune, 24 nessuna. I nomi delle schede non sono quelli delle voci («Carriera» contro «Carriera e successione», «Capacità dell'agente» contro «Capacità degli agenti»), perché vivono in due file di lingua diversi.
- **Collegamenti nel contenuto.** Nel codice delle pagine, 29 collegamenti statici da 25 pagine spostano la voce accesa: 9 verso una sorella, 14 verso un altro sottogruppo, 6 verso un altro gruppo (per esempio Richieste di assunzione → Posizioni, Processo → Progetto, Tenant → Persone). A questi si aggiungono i collegamenti costruiti mentre la pagina gira: gli avvisi del quadro degli agenti, montato in 117 pagine, con 30 rimandi in `apps/api/src/modules/quadro/lenti.ts` che portano all'elenco intero di un'altra voce; il «Apri la pagina» della scheda rapida (persona, posizione); l'assistente, che apre pagine con `router.push`.
- **Nessun ritorno.** Nel codice non c'è un pulsante che riporti al punto di partenza né un filo della posizione: le pagine di dettaglio hanno un collegamento fisso al proprio elenco, non a dove si era. La voce accesa segue la pagina d'arrivo (prefisso più lungo, `app/(authenticated)/layout.tsx:470-481`), il ramo d'arrivo si apre da sé e la barra scorre fin lì.
- **Due livelli di schede che si somigliano.** 26 pagine usano anche le schede interne (`SchedePagina`, sezioni della stessa pagina): con la barra comune sopra, la pagina ha due righe di schede quasi uguali con significati diversi (si vede in `/mnt/project-files/sidebar-proposta/v7/schermate-anteprima-20261206/10_compensation-intelligence.jpg`).

## Le strategie e il loro effetto sull'intero sistema

- **A. Doppio binario coerente.** La barra resta com'è; ogni pagina di un sottogruppo ha le schede delle sorelle, generate dalla struttura. È la prima delle due strade indicate da Enzo, applicata al sottogruppo (nella v7 i sottogruppi non hanno una pagina propria: il «genitore» è il sottogruppo).
- **B. Solo genitori nella barra.** La barra mostra una riga per sottogruppo; le pagine figlie si raggiungono solo dalle schede. È la seconda strada indicata da Enzo.
- **C. Ispezione nello stesso contesto.** Per i collegamenti nel contenuto: pannello, filo, pulsante di ritorno. Non sostituisce A o B: risolve l'altra metà del problema, i salti fuori dal sottogruppo.
- **Raccomandata: A + C.**

| Aspetto | A. Doppio binario coerente | B. Solo genitori | C. Ispezione nel contesto | A + C (raccomandata) |
|---|---|---|---|---|
| Barra v7 approvata | Invariata: 131 voci, stessa struttura | Cambia tutta: da 131 voci a circa 38 righe, serve una versione 8 da approvare | Invariata | Invariata |
| Editor «Modifica» della barra | Le schede seguono la struttura pubblicata da sole | Serve il livello «scheda» nell'editor | Nessun effetto | Le schede seguono la struttura |
| Ruoli e perimetri | Schede costruite dalle voci visibili per il ruolo: una scheda c'è solo se c'è la voce | Il «genitore» deve esistere anche per chi vede una sola figlia: serve la regola «prima scheda visibile» | Il pannello legge dalla rubrica del perimetro, come la scheda rapida | Come A e C |
| Pagine in 403 | Zero per costruzione; si ritira l'elenco parallelo dei permessi delle schede (`permessoDellaScheda`), che può divergere (rilievo S-02 del 15/11) | Rischio sui genitori vuoti per alcuni ruoli | Un collegamento verso una pagina che il ruolo non apre resta testo, non un clic in un 403 | Zero per costruzione |
| Assistente e agenti | Nessun effetto | Le pagine idonee restano; cambia l'ingresso | L'assistente e gli avvisi del quadro aprono il pannello o la pagina con il ritorno; il filo dà all'agente il contesto (gruppo e sottogruppo) | Come C |
| Collegamenti profondi e preferiti | Indirizzi invariati | Indirizzi invariati, ma la barra non ha più la voce da accendere | Indirizzi invariati; il ritorno viaggia nell'indirizzo (`?da=`), senza `da` resta il filo | Indirizzi invariati |
| Telefono | Le schede sono la navigazione a portata di dito, senza aprire la barra | Barra più corta | Il pannello va a tutta larghezza sotto i 640 px | Come A e C |
| Lingue | Una fonte sola: le etichette della barra (`shell:nav.voci`); si ritirano le chiavi `shell:tabs.*` | Idem | Due chiavi nuove (filo, «Torna a») in italiano e inglese | Una fonte sola |
| Collaudo | Criterio NV-10 verificabile dal codice; `check_pagine_raggiungibili.py` cambia la porta 2 | Idem, più il ridisegno | Criteri NV-07 e NV-09 | NV-07, NV-09, NV-10, NV-11 |
| Ricerca Ctrl+K | Invariata | Va estesa alle schede | Invariata | Invariata |
| Doppioni dell'onda 4b | Le fusioni «una pagina con schede» dentro un sottogruppo (scelte 5, 7, 8) diventano «un sottogruppo con le sue schede», senza migrazioni | Le assorbe tutte, ma con la barra nuova | Nessun effetto | Come A |
| Costo | 1-2 giorni | Circa 2 settimane, più l'approvazione di una barra nuova | 2-3 giorni | Circa 1 settimana con anteprime e collaudo |
| Rischio | Basso: componente comune, provato su tre pagine | Alto: cambia ciò che Enzo ha approvato, tocca registro e permessi | Medio-basso: il ritorno perde i filtri dove lo stato non è nell'indirizzo (lo risolve la voce P6 del piano del collaudo) | Basso-medio |

Perché non B adesso: risolve il doppio binario togliendo righe alla barra, ma rimette in discussione la v7 appena approvata e già in produzione, obbliga a inventare una pagina «genitore» per 38 sottogruppi che oggi non l'hanno, e non risolve i salti fuori dal sottogruppo, che sono la parte più grave del rilievo. Con A + C il doppio binario resta, ma diventa una regola: la barra dice dove si è, le schede muovono fra sorelle, e le due cose coincidono sempre. Se fra qualche mese la barra sembrerà lunga, B si può aggiungere sopra A senza rifare niente, perché le schede esisteranno già.

## Come si integra con la barra v7 e con il piano del collaudo

- **Barra v7**: nessuna voce cambia posto. I 4 gruppi di schede che oggi attraversano sottogruppi si riallineano al sottogruppo: «Ruoli e permessi» avrà per schede «Ruoli e permessi» e «Autenticazione a più fattori»; «Capacità degli agenti» e «Richieste dell'agente» restano schede del loro sottogruppo, «Controllo degli agenti». Dove la scheda di oggi aveva un senso di lavoro (vedere le capacità degli agenti accanto ai permessi delle persone), diventa un rimando nel contenuto che apre il pannello.
- **Selezione**: oggi 6 schede su due sottogruppi; domani «Panoramica della selezione» e «Richieste di assunzione» da una parte, «Annunci, Candidati, Colloqui, Offerte» dall'altra (Selezione esterna), «Candidature interne, Mobilità interna, Abbinamento interno» per la Selezione interna, che oggi non ne ha.
- **Onda 4b (13 scelte)**: la regola non decide le scelte, le rende più semplici. Le scelte 5, 7 e 8 («una pagina con schede», con pagine che stanno già nello stesso sottogruppo) si realizzano tenendo le pagine come voci di quel sottogruppo: niente rinvii, niente migrazioni. La scelta 4 (Cambi e Mobilità interna) unisce due sottogruppi diversi, «Ciclo di vita» e «Selezione interna»: resta una scelta di Enzo, come le altre (cockpit, stato della piattaforma, proposte retributive, il mio spazio, cataloghi, processi, progetti); quando una fusione toglie una voce, la scheda sparisce con lei.
- **Onda 5 (sintesi in testa)**: il rimando «all'elenco già filtrato» della voce P5.1 passa dal pannello o dalla pagina con il ritorno.
- **Onda P6 (componenti comuni)**: lo stato delle tabelle nell'indirizzo è ciò che fa tornare il pulsante con i filtri di prima: le due cose vanno nella stessa onda.

## Esempi su tre pagine di RTL

Schermate in `/mnt/project-files/navigazione/schermate/`. Sono bozze in scala di grigi: struttura, nomi delle voci e delle schede vengono dal codice e dalla barra v7; i valori nelle tabelle sono illustrativi.

1. **Ruoli e permessi** (Sicurezza e conformità › Accessi), con il login del Responsabile HRMS.
   - `1a_oggi_ruoli.png`: due schede su tre portano in un altro gruppo; la sorella «Autenticazione a più fattori» non è una scheda.
   - `1b_oggi_dopo_clic.png`: dopo il clic la voce accesa è in «Agenti e assistenti», e niente riporta indietro.
   - `1c_proposta_ruoli.png`: le schede sono il sottogruppo «Accessi»; le capacità degli agenti sono un rimando che apre il pannello; il filo in alto.
2. **Carriera e successione** (Gestione delle persone › Prestazioni e talento › Sviluppo).
   - `2a_oggi_carriera.png`: tre schede su quattro voci, con nomi diversi dalla barra.
   - `2b_proposta_carriera.png`: le quattro schede sono le quattro voci di «Sviluppo»; la voce accesa si muove solo fra sorelle.
   - `2c_variante_solo_genitori.png`: la stessa pagina con la strategia B, per confronto.
3. **Richieste di assunzione → Posizione** (da Gestione delle persone › Selezione a Organizzazione › Struttura).
   - `3a_oggi_richieste_posizione.png`: il clic sul nome della posizione porta in un altro gruppo, senza ritorno.
   - `3b_proposta_pannello.png`: la posizione si apre in un pannello sopra l'elenco, che resta com'era.
   - `3c_proposta_pagina_ritorno.png`: se si apre la pagina piena, filo e pulsante «← Torna a Richieste di assunzione».

## Che cosa serve da Enzo

- **La scelta della strategia**: A + C (raccomandata), oppure A sola, B, o un'altra combinazione.
- **Le tre schede senza voce** (`/tassonomie`, `/gaps`, `/kpis`): diventano voci del loro sottogruppo (una migrazione del registro), oppure sezioni interne della pagina madre. Proposta: sezioni interne, perché sono viste dello stesso dato.
- Dopo il sì: un thread costruisce la parte A su tre pagine (gli esempi qui sopra) e la mostra in anteprima dal vivo; con l'approvazione si estende a tutte e si passa alla parte C, con la stessa sequenza.

## Che cosa non si chiude con questo documento

L'implementazione, l'anteprima dal vivo e il collaudo delle pagine toccate: partono solo con la scelta di Enzo. Questo documento chiude la proposta e aggiunge i rilievi di Enzo ai criteri del collaudo (`.claude/skills/collaudo-frontend/CRITERI.md`, NV-07 affinato, NV-09, NV-10 e NV-11 nuovi).

## Come si rimisura

- `python3 scripts/qa-web/misura_navigazione.py`: collegamenti e schede rispetto alla barra (righe di `collegamenti.tsv`; la struttura della barra è `struttura_v7.json` di questa cartella, copia dell'esportazione approvata del 2026-12-02).
- `grep -rln "SchedePagina" "apps/web/src/app/(authenticated)" --include=page.tsx`: pagine con schede interne.
- `grep -rl "IntestazionePagina\|PageHeader" "apps/web/src/app/(authenticated)" --include=page.tsx`: pagine con il quadro degli agenti.
- `grep -c 'href:' apps/api/src/modules/quadro/lenti.ts`: rimandi degli avvisi del quadro.
