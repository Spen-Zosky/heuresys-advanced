---
dominio: qualita-verifica
natura: piano
stato: vivo
aggiornato_il: 2026-12-14
sintesi: Piano del giro 3 del ripensamento del ragionamento, crescita e successione - una verità per prontezza e capo, ADR del punto di vista, crescita.ts su soggetto e posizione, viste di crescita e successione, Capo HR ghost con agenda, i 14 punti fuori ciclo del giro 2 e il confronto cieco su D01, D02, D07.
---

# Giro 3: crescita e successione

Il giro parte con il via di Enzo del 13/12/2026 alle 15:35 UTC. Quel via chiede di completare tutto e di portarlo in produzione, con le eccezioni utili ad abbattere i tempi. Il 14/12/2026 alle 18:06 UTC Enzo ha scelto «Sì, tutti nel giro 3» per i punti fuori ciclo del giro 2 (`/mnt/project-files/ragionamento-piattaforma/FUORI_CICLO_giro2_20261213.md`). Il perimetro viene da `PROPOSTA.md` (sezione 7, riga del giro 3) e da `GIRO1.md` (righe 46-53). Comprende:
- le 4 domande del giro 1 rimaste in errore: tre sull'indipendenza delle funzioni di controllo e una sugli obblighi MiFID e IVASS;
- i permessi dei capi diretti;
- la verità unica del capo.

## Che cosa vuol dire finito

1. La prontezza ha una verità sola: quella dichiarata dall'HR nella tavola di successione (`sys_successor_candidates`). Nessuna rotta e nessuna pagina mostrano come giudizio una prontezza calcolata o importata dal sistema vecchio.
2. Il capo di una persona ha una definizione sola, scritta in un ADR del punto di vista, approvato da Enzo. Anche chi guarda che cosa (persona, capo diretto, HR, vertice, Consiglio, funzioni di controllo) è scritto in quell'ADR. Le rotte seguono l'ADR.
3. `crescita.ts` è una funzione su soggetto e posizione, usabile dalla persona, dal capo, dall'HR, dagli scenari e dagli agenti. Rispetta tre vincoli:
   - la crescita;
   - l'indipendenza delle funzioni di controllo;
   - gli obblighi di legge del ruolo.
4. Le viste «La tua prossima tappa», «Chi mi succede» e la successione per HR, Direzione e Consiglio rispondono alla stessa domanda dagli stessi fatti. Ognuna passa dall'anteprima e dalla bozza scelta da Enzo.
5. I 14 punti fuori ciclo del giro 2 sono chiusi. Per ciascuno c'è il commit o la misura che lo dimostra.
6. Il confronto cieco su D01, D02 e D07 supera la soglia di `PROPOSTA.md` (sezione 6):
   - zero errori di fatto, di vincolo e di riservatezza;
   - piattaforma pari o migliore in almeno l'85% dei confronti sulle persone estratte;
   - nessuna domanda persa per più di due persone su dieci.

   Il giudizio si fa prima contro la risposta giusta del modello della banca, poi fra le due risposte. Sulle 4 domande del giro 1 l'errore va a zero.

## Le onde

| Onda | Contenuto | Tocca il database | Va con |
|---|---|---|---|
| 3a | Correzioni senza migrazioni: prontezza importata ancora accesa, profilo letto per solo codice (I5), test del capo senza unità | no | onda delle piccole |
| 3b | Migrazioni: 000115 e 000400 con le voci proprie, marcatore `once` letto oltre la riga 20 | sì, da sola, con G5 | governatore |
| 3c | Script del giro 2 più robusti, custodia e generatori della storia coerenti con il giro 2 | script e seed | governatore |
| 3d | Dati: ciclo 2026, obiettivi chiusi non raggiunti, retribuzioni fuori fascia, classi aperte del punto 13 | scritture con giornale | governatore, backup verificato |
| 3e | ADR del punto di vista, capo unico, permessi dei capi diretti | dopo il sì di Enzo | anteprima |
| 3f | `crescita.ts` su soggetto e posizione, vincoli di indipendenza e obblighi, contesti | codice | anteprima |
| 3g | Viste di crescita e successione, Capo HR ghost con agenda | codice | bozze a Enzo, anteprima |
| 3h | Confronto cieco su D01, D02, D07 e sulle 4 domande del giro 1 | sola lettura | esito a Enzo |

## Voci

| Id | Cosa | Chi | Fatta quando | Stato |
|---|---|---|---|---|
| G3-1 | Spegnere la prontezza e la successione importate dal sistema vecchio. Sono `GET /v1/talent-review/readiness` e `/succession`: leggono `sys_readiness_scores` e `sys_succession_scores`, scritte da `db/seeds/reconciliation/22-23` con valori di comodo, e non stanno in `GIUDIZI_SPENTI`. Al loro posto entra la prontezza dichiarata. Si toccano `packages/shared/src/schemas/giudizi-spenti.ts`, `apps/api/src/modules/talent-review/*` e `apps/web/src/app/(authenticated)/talent-review/page.tsx` | Claude | le rotte rispondono con la dichiarata o 410, e c'è il test | fatta: le due rotte in `PRONTEZZA_CALCOLATA` (410, `giudizi-spenti.integration.test.ts`), schede della pagina con lo stato spento |
| G3-2 | Profilo letto per solo codice (fuori ciclo 14c, I5). Il termine `job_role_code = ANY(codici)` vale solo per le voci di catalogo (`job_role_tenant_id IS NULL`). Si toccano `apps/api/src/lib/scope/profilo.ts`, `modules/job-roles/repository.ts:62-79,124-134` e `modules/semantic-matching/repository.ts:303-316`. Serve un test a due clienti | Claude | test a due tenant rosso prima e verde dopo | fatta: `job_role_tenant_id IS NULL` sul termine del profilo in tre letture, test G3-2 in `job-roles.integration.test.ts` |
| G3-3 | Test di integrazione degli insights per un capo senza unità (fuori ciclo 7) | Claude | test nel repo | chiusa senza test: i quattro filtri di `insights/repository.ts` (righe 88, 346, 649, 704) si applicano già con `scope.teamOnly`, quindi un perimetro vuoto conta zero; e le sette rotte degli insights rispondono 410 (giudizi spenti), un test non avrebbe niente da chiamare |
| G3-4 | Marcatore `@migrate: once` oltre la riga 20 (fuori ciclo 14d). Riguarda 13 migrazioni, dalla 000370 alla 000413. `db/scripts/migrate.sh:112-118` legge la testata intera, cioè le righe di commento prima della prima istruzione. Va provato con la G5 a due passate | Claude, governatore | ci-rehearsal --from-prod verde | da fare |
| G3-5 | Voci proprie dei clienti nelle migrazioni (fuori ciclo 14a, 14b). La 000115 pretende famiglia e seniorità solo sulle voci di catalogo. La 000400 esenta le voci proprie come la 000398 | Claude, governatore | catena intera su copia della produzione verde | da fare |
| G3-6 | Script del giro 2 (fuori ciclo 2, 3, 5, 6, 8, 9). Tre cose:<br>- i ritorni hanno una guardia sul «dopo» e un ordine imposto;<br>- la prova su copia prende un'impronta md5 per tabella;<br>- `--produzione` prenota con il governo e controlla `git status`.<br>Si correggono anche i rilievi minori del rapporto `REVISIONE_PR820_20261213.md` | Claude | prova locale con ritorno esatto | da fare |
| G3-7 | Custodia e generatori della storia (fuori ciclo 1, 4). La custodia settimanale porta la guardia W9 (voto «obiettivi» contro raggiungimento pesato) e lo stato dell'ultimo check-in. `storia36.sh avanzamento` rilancia `04_learning.sql`, che iscrive come obbligatorie le edizioni nuove: deve leggere gli obblighi per ruolo della 2d. Lo stesso controllo vale per ogni seed della lista `derived` e per `13_avanzamento.sql` | Claude, governatore | due avanzamenti su copia senza scarti rispetto al modello | da fare |
| G3-8 | Dati, onda 3d (fuori ciclo 10, 11, 12, 13). Comprende:<br>- il ciclo RTL-2026-ANNUAL;<br>- uno stato per l'obiettivo «chiuso e non raggiunto» oppure la regola Q23 emendata;<br>- le 6 RAL fuori fascia e i 21 lordi annui da spiegare;<br>- le classi del punto 13 (mansione del contratto, KPI di unità, lacune, requisiti senza rilevazione, certificazioni scadute, obiettivi duplicati, peso economico, straordinari, talento).<br>Si fa sul modello del giro 2, in `db/scripts/rtl-giro3/` | Claude, governatore | guardie a zero, seconda corsa identica, ritorno esatto, poi produzione | da fare |
| G3-9 | ADR del punto di vista. Stabilisce:<br>- chi guarda: posizione, catena, mandato, perimetro;<br>- quale albero dà il capo (oggi sono sei modi diversi, mappati in `giro3/CAPO.md`);<br>- i permessi dei capi diretti (oggi 403 su 14 rotte su 18);<br>- il Consiglio e le funzioni di controllo come osservatori.<br>Va a Enzo con una raccomandazione | Claude, Enzo | ADR accettato da Enzo | da fare |
| G3-10 | Applicare l'ADR: il capo unico in `apps/api/src/lib/scope/org.ts`, i permessi in una migrazione dei ruoli e le rotte per persona per il capo diretto | Claude, governatore | anteprima e test | dopo G3-9 |
| G3-11 | `crescita.ts` riscritto come funzione `crescita(soggetto, posizione)`. Porta i vincoli di indipendenza (`organization_unit_control_function`, `position_metadata->'giro2_regolamentare'`) e gli obblighi del ruolo (`sys_position_learning_requirements`). I chiamanti sono `me/repository.ts` e `semantic-matching/repository.ts` | Claude | test e rimisura delle 4 domande del giro 1 | da fare |
| G3-12 | Contesti di persona, business e sistema: una libreria comune in `apps/api/src/modules/contesti/`, con l'età e la quantità del dato | Claude | usati da G3-11 e G3-13 | da fare |
| G3-13 | Viste. Comprende:<br>- «La tua prossima tappa» (`me/career/target`);<br>- «Chi mi succede» per il capo;<br>- la successione per HR, Direzione e Consiglio (`career-succession`).<br>Prima le bozze a Enzo, poi l'anteprima | Claude, Enzo sceglie | anteprima approvata | da fare |
| G3-14 | Capo HR ghost con agenda sulle domande D01, D02 e D07: al massimo tre cose alla settimana, con l'esito registrato | Claude | dimostrazione dal vivo | da fare |
| G3-15 | Confronto cieco su D01, D02 e D07 per le 20 persone del giro 0, più le 4 domande del giro 1. Il giudizio si fa contro il modello della banca | Claude | `giro3/ESITO.md` | da fare |

## Che cosa non si chiude in questa sessione

Il giro è stimato in 4-5 sessioni. Tre punti dipendono da Enzo:
- G3-9, l'ADR;
- la bozza delle viste in G3-13;
- l'approvazione dell'anteprima.

Il governatore decide quando rilasciare le onde 3b, 3c e 3d. Le scoperte fuori perimetro vanno in un registro a parte e si propongono a Enzo una volta sola.
