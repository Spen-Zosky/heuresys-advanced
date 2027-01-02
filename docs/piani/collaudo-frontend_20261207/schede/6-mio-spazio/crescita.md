---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per IL MIO SPAZIO › La mia crescita (Competenze, Formazione, Carriera, dieci pagine), con le tavole delle sorelle, il confronto fra il divario della persona e quello di /insights/skill-gap, il filo spezzato fra abbinamento, obiettivo e carriera, e il confronto con il mercato.
---

# IL MIO SPAZIO › La mia crescita: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue. I verdetti stanno in `verdetti/6-mio-spazio/`: `me-skills.json`, `me-certifications.json`, `me-gaps.json`, `me-skills-self-assessment.json`, `me-learning.json`, `me-learning-catalogue.json`, `me-career.json`, `me-positions.json`, `me-matching.json`, `me-career-target.json`.

**Il metro del lotto.** Qui la persona guarda la propria crescita. Ognuno vede i propri dati (I17), e le rotte `/v1/me/*` leggono con l'attore di sé (`modules/me/routes.ts:193-196`). Le dieci pagine valgono se rispondono a tre domande:
- dove sono (che cosa so fare, con quali prove, in quale posizione);
- dove posso andare (posizioni, ruoli, percorsi);
- che cosa mi manca (divari, corsi che li chiudono, il passo dopo).

**La risposta, in breve: no.** Ognuna delle tre domande ha una pagina, ma le pagine non si parlano.
- **Dove sono.** Il possesso delle competenze si scrive solo dall'importazione del tenant (`approvals/effects/tenant-import-run.ts:219`), e l'autovalutazione non lo cambia.
- **Che cosa mi manca.** Il divario mostrato è una fotografia importata, non la misura che l'HR vede.
- **Dove posso andare.** L'abbinamento dà un numero di somiglianza senza le mancanze. L'obiettivo dichiarato non si rilegge nell'area personale: lo vede solo il fascicolo aperto da chi gestisce.

**Il quadro degli agenti, uguale per tutte e dieci.** `PageHeader` monta il quadro sotto il titolo (`components/intestazione-pagina.tsx:43`). `lib/quadro-aree.ts:51` dà a ogni pagina `/me/*` l'area «personale», che ha due sole lenti, gli obiettivi e la formazione (`modules/quadro/lenti.ts:623-662`). Ne seguono tre difetti, ripetuti su ogni pagina:
- **Una verifica dichiarata che non è della pagina.** Senza segnali il quadro scrive «Nessuna anomalia: N verifiche fatte su questa pagina» (`locales/it/common.json:2677-2678`). Ma su competenze, certificazioni, divari e carriera nessuna di quelle verifiche riguarda il tema della pagina. È la classe nuova `quadro-per-prefisso-non-per-pagina`, in AG-10.
- **Un rimando sbagliato.** L'azione «I miei obiettivi» porta a /me/performance (`modules/quadro/lenti.ts:641`), che mostra valutazioni. Gli obiettivi stanno nella scheda Obiettivi di La mia carriera (`career/_components/goals-tab.tsx:23`).
- **Un conteggio che dice più del vero.** La lente della formazione dice «scadono entro 30 giorni» contando anche le voci già scadute (`modules/quadro/lenti.ts:648`), e chiama «percorsi» le assegnazioni (`modules/quadro/lenti.ts:657`).

In /me/matching il quadro compare tre volte, perché la pagina ha tre `PageHeader` senza `senzaQuadro` (`me/matching/page.tsx:137`, `:166`, `:194`).

## Competenze › Le mie competenze (/me/skills)

**Chi la usa:** ogni persona (`skill:read:self`, `db/migrations/000005_auth_foundation.sql:540`; rotte `modules/me/routes.ts:199` e `:207`).

**Che cosa ci decide:** quali competenze ha, a che livello, con quali prove; su quale lavorare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | titolo e descrizione | `me/skills/page.tsx:52-56` | — | PageHeader |
| Le mie competenze | competenza, livello, anni, fonte, verificata | `me/skills/page.tsx:78-105`, GET /v1/me/skills/possession | sé | EntityTable |
| Storico evidenze | competenza, livello, fonte, punteggio, data | `me/skills/page.tsx:111-140`, GET /v1/me/skills | sé | EntityTable in una carta |

**Giudizio in breve:**
- **Il possesso non ha un flusso del prodotto (MK-06, media).** La tabella principale si scrive solo dall'importazione (`approvals/effects/tenant-import-run.ts:219`). Nessuna autovalutazione confermata, valutazione del responsabile o corso completato la aggiorna.
- **Il vuoto promette ciò che non succede (ET-10, media).** Il vuoto dice «appariranno qui una volta dichiarate» (`locales/it/ess.json:757`), ma la dichiarazione finisce solo nello storico.
- **Nessun confronto con la posizione (VA-02, media).** I requisiti per posizione esistono (`000096_derive_position_skill_requirements.sql:102`) e qui non si vedono: la persona non sa quali competenze le chiede il suo lavoro.
- **L'aiuto spiega un'altra cosa (ET-11, media).** Su «Livello» l'aiuto descrive il livello d'inquadramento del contratto collettivo (`locales/it/common.json:2369-2372`).
- **Nessun collegamento all'autovalutazione.** Dalla competenza non si va a dichiararne il livello, che si raggiunge solo dal menu.

## Competenze › Le mie certificazioni (/me/certifications)

**Chi la usa:** ogni persona (`certification:read:self` e `certification:upload:self`, `db/migrations/000005_auth_foundation.sql:547`; rotte `modules/me/routes.ts:578` e `:583`).

**Che cosa ci decide:** quali certificazioni ha, quali scadono, aggiungerne una.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuova certificazione | nome, ente, date, credenziale, collegamento al documento | `me/certifications/page.tsx:174-294`, POST /v1/me/certifications | sé | modulo a sei campi, in testa |
| Elenco | nome, ente, rilascio, scadenza, stato, credenziale | `me/certifications/page.tsx:89-107` e `:297-313`, GET /v1/me/certifications | sé | EntityTable |

**Giudizio in breve:**
- **Il modulo viene prima di ciò che si possiede (SP-02, media).** Il primo schermo è il modulo d'inserimento; l'elenco sta sotto (`me/certifications/page.tsx:296`).
- **Scritto e mai riletto (IN-11, media).** Il collegamento al documento si chiede (`me/certifications/page.tsx:253-268`) ma non compare né in tabella né nella scheda della riga (`me/certifications/page.tsx:89-107`).
- **Date incoerenti accettate.** Il contratto non controlla che la scadenza venga dopo il rilascio (`packages/shared/src/schemas/me.ts:1009-1010`). È la classe nuova `date-incoerenti-accettate`.
- **Obbligo senza norma (VA-16, media).** In una banca molte certificazioni sono abilitazioni di legge, ma la pagina non distingue le obbligatorie dalle volontarie.
- **Errori e lingua.**
  - L'errore dell'API arriva grezzo (`me/certifications/page.tsx:140`).
  - Gli stati sono al maschile, «Scaduto», «Valido» (`locales/it/ess.json:214-216`).
  - Il modulo si mostra anche a chi non ha il permesso di scrivere (READ_ONLY).

## Competenze › I miei divari di competenze (/me/gaps)

**Chi la usa:** ogni persona (`gap_analysis:read:self`, `db/migrations/000005_auth_foundation.sql:545`; rotta `modules/me/routes.ts:268`).

**Che cosa ci decide:** dove è più lontana da ciò che le si chiede, e che cosa fare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Divari | competenza, severità, punteggio, rilevato | `me/gaps/page.tsx:27-67`, GET /v1/me/gaps (`modules/me/repository.ts:1299`, tabella `sys_learning_gaps`) | sé | DataTablePanel |

**Giudizio in breve:**
- **Non è il divario di /insights/skill-gap (ET-12, grave).** Le misure sono due:
  - /insights/skill-gap legge `/v1/insights/skill-gap` (`insights/skill-gap/page.tsx:53`), cioè il punteggio calcolato per persona e posizione, che il ricalcolo scrive in `sys_skill_gap_scores` (`modules/insights/repository.ts:612`);
  - /me/gaps legge le lacune di `sys_learning_gaps`, una fotografia importata (`learning-gaps/repository.ts:42-46`, i nomi stanno in `metadata.legacy`) o righe scritte a mano dall'HR (`learning-gaps/repository.ts:243-245`).

  La lettura del punteggio vivo per la persona esiste (`modules/me/routes.ts:488`, `modules/me/repository.ts:2009`), ma nessuna pagina la chiama. Il glossario definisce il divario come distanza dal livello che la posizione chiede (`locales/it/common.json:2365-2367`), e qui quella distanza non si vede.
- **Il rimando promette la misura che la pagina non ha (IN-12, grave).** Il ricalcolo del divario avvisa la persona con un rimando a /me/gaps (`modules/insights/service.ts:129`) e il testo «gap di competenze per la tua posizione» (`lib/notifications/messaggi.ts:56`). La pagina, però, non ha né quella misura né la posizione.
- **«Aperti» non filtra niente (ET-10, grave).** Il conteggio dice «aperti» (`locales/it/ess.json:237`), ma la tabella non ha una colonna di stato (`000016_learning_model.sql:176-189`) e la query non filtra (`modules/me/repository.ts:1296-1300`).
- **Nessun rimedio (VA-12, media).** I piani di chiusura hanno una rotta (`modules/me/routes.ts:273`) che nessuna pagina legge, e dalla lacuna non si arriva ai corsi.
- **Una lacuna dell'HR appare «senza nome».** La query non legge i livelli richiesto e attuale (`000016_learning_model.sql:182-183`).

## Competenze › Autovalutazione delle competenze (/me/skills/self-assessment)

**Chi la usa:** chi ha `skill:self_assess` (`db/migrations/000005_auth_foundation.sql:540`, ruolo USER; non READ_ONLY); rotta `modules/me/routes.ts:212`.

**Che cosa ci decide:** dichiarare il proprio livello su una competenza.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Nuova dichiarazione | ricerca, competenza, livello, punteggio, commento | `me/skills/self-assessment/page.tsx:82-180`, POST /v1/me/skills/self-assessments (`me/skills/self-assessment/page.tsx:59`) | sé | modulo in una carta, `max-w-3xl` |

**Giudizio in breve:**
- **Un livello offerto che il database rifiuta sempre (IN-03, grave).**
  - «Principiante avanzato» (`me/skills/self-assessment/page.tsx:31`) non è fra i valori del vincolo (`000006_user_profiles_and_evidence.sql:240`), e il contratto accetta qualunque testo (`packages/shared/src/schemas/me.ts:448`): quell'invio finisce sempre in errore.
  - BASIC e MASTER, che il vincolo ammette, non si offrono.
  - Il punteggio accetta valori oltre 100 nel modulo e il server li rifiuta.
- **Una promessa senza flusso (ET-10, media).** «La valutazione sarà revisionata dal tuo manager» (`locales/it/ess.json:776`), ma la scrittura produce solo un'evidenza (`modules/me/repository.ts:888-893`) che nessun modulo rivede. Il possesso non cambia (MK-06 e IN-11, media).
- **Tre nomi e due scale.** Novizio o Principiante, «Auto-valutazione» o «Autovalutazione», «skill» nel testo italiano, più un punteggio 0-100 accanto al livello.

## Formazione › La mia formazione (/me/learning)

**Chi la usa:** ogni persona (`learning:read:self`, `db/migrations/000005_auth_foundation.sql:542`; rotta `modules/me/routes.ts:255`).

**Che cosa ci decide:** che cosa deve fare, entro quando, che cosa è obbligatorio.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Assegnazioni | titolo, obbligatorio, iscrizione, scadenza, stato | `me/learning/page.tsx:24-50`, GET /v1/me/learning | sé | DataTablePanel |

**Giudizio in breve:**
- **Nessuna sintesi (PC-04, media).** Mancano gli obbligatori da fare, gli scaduti e le ore dell'anno; c'è solo la tabella.
- **Obbligo senza norma (VA-16, media).** «Obbligatorio SÌ/NO» (`locales/it/ess.json:374-375`) senza norma, ore né periodicità.
- **Stati senza nome.** Il vincolo ha OVERDUE, WAIVED e CANCELLED (`000016_learning_model.sql:157`), ma le etichette coprono solo i primi tre stati (`locales/it/common.json:509-513`).
- **Dalla riga non si arriva al corso.** Nessuna erogazione, nessun rimando al catalogo.

## Formazione › Catalogo dei percorsi (/me/learning/catalogue)

**Chi la usa:** chi ha `learning:read` per leggere (`learning-paths/routes.ts:26`) e `learning:enroll:self` per iscriversi (`modules/me/routes.ts:260`; `db/migrations/000005_auth_foundation.sql:542`).

**Che cosa ci decide:** quale percorso seguire, e iscriversi.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Ricerca | testo | `me/learning/catalogue/page.tsx:115-121` | — | campo |
| Catalogo | percorso, codice, ambito, iscrizione | `me/learning/catalogue/page.tsx:50-88`, GET /v1/learning-paths | percorsi globali e del tenant (`learning-paths/repository.ts:54-56`) | EntityTable |
| Esito | conferma dell'iscrizione | `me/learning/catalogue/page.tsx:147-151` | sé | riga in fondo |

**Giudizio in breve:**
- **Un catalogo di tutte le industrie (PC-09, media).** I percorsi non sono fra i cataloghi con il profilo del cliente (`lib/scope/gate.ts:71-76`): la persona di una banca sfoglia tutto.
- **Non sa niente della persona.** Non mette in evidenza divari, posizione né obiettivo, e `targetOutcome`, che l'API dà, non si vede.
- **Un identificativo a video (ET-03, media).** La conferma dice «Iscrizione confermata per {{path}}» (`locales/it/ess.json:403`) con l'identificativo del percorso (`me/learning/catalogue/page.tsx:43`, `:149`).
- **Un clic iscrive (IN-08, media).** Senza riepilogo né annullamento. Durante l'attesa tutti i pulsanti diventano «…» (`me/learning/catalogue/page.tsx:85-88`).
- **Titolo diverso dalla voce.** Il titolo è «Catalogo percorsi», la voce «Catalogo dei percorsi».

## Carriera › La mia carriera (/me/career)

**Chi la usa:** ogni persona (`goal:read:self` e `career_succession:read:self`; rotte `modules/me/routes.ts:305`, `:316`, `:321`).

**Che cosa ci decide:** dove è, dove vuole andare, con quale piano.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Obiettivi | obiettivi di prestazione con peso e avanzamento | `career/_components/goals-tab.tsx:21-24`, GET /v1/me/goals | sé | carte |
| Percorsi | piani di carriera e tappe | `career/_components/paths-tab.tsx:16`, GET /v1/me/career-paths | sé | carte |
| Rischio e successione | rischio di uscita (valore, fascia, modello, data), prontezza alla successione | `career/_components/risk-tab.tsx:33-57` | sé | carte |

Le tre schede sono in `me/career/page.tsx:15-18`, con la scheda attiva nell'indirizzo (`components/profile-tabs.tsx:23-41`).

**Giudizio in breve:**
- **«Obiettivi» non sono gli obiettivi di carriera (ET-12, grave).** La scheda mostra gli obiettivi di prestazione (`locales/it/ess.json:111`). L'obiettivo di carriera, la posizione desiderata, la pagina non lo legge: /v1/me/career (`modules/me/routes.ts:289-292`) non ha chiamanti, e i piani lo escludono apposta (`career/_components/paths-tab.tsx:60-65`). È IN-11 grave, classe nuova `scritto-e-mai-riletto`.
- **La conferma porta qui, e qui l'obiettivo non c'è (IN-12, grave).** Il rimando è in `modules/me/service.ts:477`.
- **Il proprio rischio in forma di giudizio (VA-02, media).** ADR-0031 (`docs/architecture/adr/0031_ess_self_view_computed_intelligence.md:21-23`) vuole i punteggi propri visibili in forma da allenatore, con le evidenze, «mai il framing rischio fuga». Qui la scheda dice «Rischio di abbandono» (`locales/it/ess.json:131`), dà un valore con due decimali (`career/_components/risk-tab.tsx:36`) e non mostra i fattori.
- **Nessuna sintesi.** Non dice dove sono, dove voglio andare e che cosa mi manca. Dalla tappa di un percorso non si arriva ai corsi né all'obiettivo.

## Carriera › Le mie posizioni (/me/positions)

**Chi la usa:** ogni persona (`user_position_assignment:read:self`, `db/migrations/000005_auth_foundation.sql:536`; rotta `modules/me/routes.ts:194`).

**Che cosa ci decide:** dove è stata assegnata e quando.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Incarichi | titolo, codice (nella scheda), tipo, inizio, fine, stato | `me/positions/page.tsx:36-52`, GET /v1/me/positions (`modules/me/repository.ts:749-759`) | sé (`modules/me/repository.ts:758`) | DataTablePanel |

**Giudizio in breve:**
- **Corretta e povera.** La storia c'è, ordinata con la principale in testa (`modules/me/repository.ts:759`). Mancano però l'unità e il responsabile, perché la query legge solo la posizione.
- **Il tipo che inganna.** Tutto ciò che non è principale diventa «Alternativa» (`me/positions/page.tsx:44`), anche l'incarico ad interim o facente funzione (`000012_user_position_assignments.sql:34`). Il dominio chiama lo stesso tipo «Secondaria» (`locales/it/common.json:507`).
- **Stati senza nome.** PROPOSED e CANCELLED (`000012_user_position_assignments.sql:40`) non hanno etichetta (`locales/it/common.json:501-504`); resta da vedere se la rete di leggibilità li traduce.
- **Pagina isolata.** La posizione non si apre, e dalla storia non si va ai percorsi.

## Carriera › Occupazioni compatibili (/me/matching)

**Chi la usa:** chi ha `matching:read` (`semantic-matching/routes.ts:45`), dato anche al ruolo USER (`db/migrations/000060_pgvector_substrate.sql:131`).

**Che cosa ci decide:** dove può andare con le competenze che ha.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Ricerca semantica | testo libero su occupazioni e competenze | `components/semantic-search-panel.tsx:103-177` | occupazioni globali, competenze del tenant | riquadro sopra il titolo (`me/matching/page.tsx:135`) |
| Occupazioni compatibili | occupazione, codice ISCO, affinità | `me/matching/page.tsx:60-84`, `:137-162` | tutta ESCO (`semantic-matching/repository.ts:169`) | PageHeader ed EntityTable |
| Posizioni compatibili | posizione, «Affinità ruolo» | `me/matching/page.tsx:86-103`, `:166-190` | posizioni attive del tenant (`semantic-matching/repository.ts:246`) | PageHeader ed EntityTable |
| Ruoli compatibili | ruolo, anzianità, affinità | `me/matching/page.tsx:105-126`, `:194-218` | ruoli del profilo del cliente (`semantic-matching/service.ts:130-133`) | PageHeader ed EntityTable |

**Giudizio in breve:**
- **Il numero non è ciò che l'aiuto dice (ET-02, ET-10, grave).**
  - Che cosa dice l'aiuto: «Affinità ruolo» è «quanto le competenze della persona coprono quelle del ruolo» (`locales/it/common.json:2231`), e per «Affinità» «più alto vuol dire meno strada da fare» (`locales/it/common.json:2227`).
  - Che cosa misura il numero: la somiglianza del coseno fra il vettore del ruolo e la media dei vettori delle competenze con evidenza, con il livello ignorato (`semantic-matching/repository.ts:143-146` e `:243`).
  - Perché conta: non è una copertura, e non dice che cosa manca.
- **Il totale è il taglio (VD-10, media).** «10 occupazioni» è il numero di righe lette (`semantic-matching/routes.ts:49`), cioè il limite predefinito (`packages/shared/src/schemas/semantic-matching.ts:9`). Per le posizioni e i ruoli il conteggio dice comunque «occupazioni».
- **Le posizioni ripetono i ruoli (VA-11, media).** Una posizione prende l'affinità del suo ruolo. Le posizioni sono tutte quelle attive, occupate o no, compresa la propria.
- **Occupazioni di ogni settore (PC-09, media).** La ricerca è su tutta ESCO, senza il perimetro d'industria del tenant (I21).
- **Tre perimetri taciuti, tre titoli di pagina (SP-04, AC-05, media).**
  - Le tre sezioni hanno perimetri diversi, che la pagina non dichiara.
  - Il riquadro di ricerca, con un h2 (`components/semantic-search-panel.tsx:108`), viene prima dell'h1.
  - Gli h1 sono tre, e il quadro si ripete.
- **«Anzianità» con l'aiuto sbagliato (ET-11, ET-12, media).** La colonna è il livello del ruolo, ENTRY…EXECUTIVE (`db/migrations/000010_job_role_model.sql:40`). L'aiuto per parola spiega invece il tempo in azienda (`locales/it/common.json:2427`).
- **Da verificare dal vivo.**
  - La ricerca libera è spenta per difetto (`apps/api/src/config/env.ts:201`); da spenta, il riquadro risponde «disabilitata su questo ambiente».
  - Il profilo si ricalcola solo con il lavoro settimanale dei vettori (`deploy/systemd/heuresys-advanced-reindex.service:14`), che senza la chiave del servizio di vettori sulla VM non fa niente (`deploy/systemd/heuresys-advanced-reindex.service:8-12`).

## Carriera › Obiettivo di carriera (/me/career/target)

**Chi la usa:** chi ha `career:request_target:self` (`db/migrations/000005_auth_foundation.sql:546`, ruolo USER; non READ_ONLY, `db/migrations/000005_auth_foundation.sql:575`); rotta `modules/me/routes.ts:294-296`.

**Che cosa ci decide:** dichiarare la posizione a cui punta, con l'orizzonte.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Ritorno e testata | «← La mia carriera», titolo, descrizione | `me/career/target/page.tsx:65-78` | — | collegamento e PageHeader |
| Nuova posizione target | ricerca, posizione «titolo (codice)», orizzonte | `me/career/target/page.tsx:80-164`; tendina da GET /v1/positions (`me/career/target/page.tsx:37-42`), invio POST /v1/me/career/target-positions (`me/career/target/page.tsx:50`) | posizioni del tenant (`modules/positions/service.ts:136-140`) | modulo in una carta, `max-w-3xl` |

**Giudizio in breve:**
- **Scritto e mai riletto (IN-11, grave).**
  - La lettura con stato e note di revisione esiste (`modules/me/routes.ts:289-292`), ma l'unica chiamata della pagina è l'invio.
  - La mia carriera esclude l'obiettivo (`career/_components/paths-tab.tsx:63-64`).
  - Lo legge solo il fascicolo della persona aperto da chi gestisce (`modules/users/service.ts:202`, `users/[userId]/page.tsx:291`).
  - L'esito della revisione non torna alla persona.
- **La conferma sbaglia indirizzo e risorsa (IN-12, grave).**
  - La notifica rimanda a /me/career (`modules/me/service.ts:477`).
  - Come risorsa nomina la posizione invece dell'obiettivo (`modules/me/service.ts:476`).
  - Per questo la vista di coerenza della posta la conta come orfana (`000027_ess_inbox_and_audit.sql:145-146`).
- **«Revisionata dal tuo manager» (ET-10, AG-09, media).** L'atto di revisione chiede `career_succession:update` (`user-target-positions/routes.ts:65-66`), e nessuna pagina lo chiama. L'unica che legge gli obiettivi è quella dei candidati interni del reclutamento (`recruiting/internal-candidates/page.tsx:47`). L'obiettivo alimenta quindi la selezione, non un colloquio con il responsabile.
- **Una scelta alla cieca (VA-02, media).** La tendina offre tutte le posizioni del tenant con il codice, senza affinità, requisiti né apertura. Le posizioni compatibili, che l'API calcola, qui non si usano.
- **Obiettivi doppi.** Non c'è un vincolo di unicità (`000018_career_succession_model.sql:84-98`), e il modulo non si svuota dopo l'invio. Un secondo invio registra lo stesso obiettivo due volte.

## Le pagine sorelle insieme (B5): Competenze

| | Le mie competenze | Le mie certificazioni | I miei divari | Autovalutazione |
|---|---|---|---|---|
| natura | inventario e storico | elenco e modulo | elenco di lacune | modulo |
| ossatura | due EntityTable, la seconda in carta | modulo sopra la tabella | DataTablePanel | modulo in carta |
| larghezza | 7xl | 7xl | pannello | **3xl** |
| scala dei livelli | sei livelli a parole | — | **numeri** | **sei livelli, uno rifiutato dal database** |
| chi scrive il dato | **solo l'importazione** | la persona | importazione o HR | la persona, solo nello storico |
| sintesi | no | no | no | — |
| quadro pertinente | no | no | no | no |
| titolo contro voce | uguale | uguale | uguale | uguale |

**PC-03:** il sottogruppo non è armonico (classe `sottogruppo-competenze-disomogeneo`). Ha quattro ossature e tre scale di livello. Le pagine non si collegano: l'autovalutazione non cambia il possesso, il divario non nomina la posizione, e dalla competenza non si arriva né alla dichiarazione né ai corsi.

**Il divario è la stessa misura di /insights/skill-gap?** No. /insights/skill-gap legge il punteggio calcolato per persona e posizione (`sys_skill_gap_scores`). /me/gaps legge le lacune importate o scritte dall'HR (`sys_learning_gaps`). La stessa persona ha quindi due «divari» che possono dire cose diverse, e la notifica del primo porta alla pagina del secondo. La proposta è una sola misura, quella calcolata, con la posizione di riferimento e il piano di chiusura.

## Le pagine sorelle insieme (B5): Formazione

| | La mia formazione | Catalogo dei percorsi |
|---|---|---|
| natura | assegnazioni | catalogo con iscrizione |
| ossatura | DataTablePanel | ricerca ed EntityTable |
| perimetro | sé | percorsi globali e del tenant |
| collegamento all'altra | **nessuno** | sa solo se sono già iscritto |
| legame con divari e obiettivo | no | no |
| titolo contro voce | uguale | **«Catalogo percorsi»** |

**PC-03:** il sottogruppo non è armonico (classe `sottogruppo-formazione-disomogeneo`). La formazione non porta al catalogo. Il catalogo non sa che cosa serve alla persona: né i divari, né la posizione, né l'obiettivo di carriera. La lente del quadro chiama «percorsi» le assegnazioni, che il catalogo chiama a sua volta percorsi.

## Le pagine sorelle insieme (B5): Carriera

| | La mia carriera | Le mie posizioni | Occupazioni compatibili | Obiettivo di carriera |
|---|---|---|---|---|
| domanda | dove voglio andare (dichiarata) | dove sono stato | dove posso andare | dove punto |
| ossatura | tre schede di carte | DataTablePanel | ricerca e tre tabelle con tre PageHeader | modulo |
| larghezza | 7xl, `space-y-8` | pannello | 7xl | **3xl** |
| legge l'obiettivo dichiarato | **no** | no | no | **no, lo scrive soltanto** |
| porta alla sorella | no | no | **no** | ritorno a La mia carriera |
| ciò che manca per arrivarci | no | — | **no** | no |
| titolo contro voce | uguale | uguale | uguale | uguale |

**Coerenti o doppioni?** Non sono doppioni, ma non sono nemmeno un percorso. Le quattro pagine rispondono a quattro pezzi della stessa domanda e non si passano il filo:
- l'abbinamento non porta all'obiettivo;
- l'obiettivo non usa l'abbinamento e non si rilegge;
- La mia carriera mostra obiettivi di prestazione al posto della carriera;
- la storia degli incarichi sta in una voce a sé.

Dentro Occupazioni compatibili c'è invece un doppione vero: «Posizioni compatibili» ripete «Ruoli compatibili» posizione per posizione.

**PC-03** (classe `rami-sorelli-disarmonici`): la proposta è una pagina «Dove posso andare». Mette insieme ruoli a portata con le mancanze, posizioni aperte, obiettivo dichiarato con stato e revisore, e percorsi di formazione. La storia degli incarichi diventa una sua scheda.

**Che cosa propongono gli agenti.** Sulle dieci pagine l'unica voce degli agenti è il quadro, con le due lenti di obiettivi e formazione, uguale ovunque. Nessun agente dice:
- quale competenza manca per un ruolo;
- quale corso chiude un divario;
- quale posizione è a portata.

Il calcolo di somiglianza c'è ma resta un numero senza frase. Le pagine sono idonee al pannello dell'agente (`lib/agente/pagine-idonee.generated.ts:64`, `:76`, `:79`, `:84`); che cosa risponde l'assistente si verifica con il processo A.

## Confronto con il mercato (B6)

Il giudice di questo lotto aveva perso il testo delle sue ricerche. Le ho rifatte io il 2026-12-07 (due ricerche, documentazione ufficiale di Workday e di SAP) e cito solo ciò che ho letto.

**Workday Career Hub** (https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/career-hub/jdh1616622985217.html, aggiornata il 2026-09-18; https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/career-hub/concept--career-path-builder.html, aggiornata il 2026-10-16; https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/career-hub/yse1588712338246.html).
- Una sola casa per la crescita della persona, con quattro pagine che si passano il filo: «Suggestions for You» (lavori, progetti, mentori, formazione), «Plan» (ciò che la persona ha salvato, i corsi come cose da fare, gli obiettivi individuali), «Explore» (percorsi di carriera, competenze richieste dagli annunci interni), «Browse Opportunities».
- Le opportunità sono abbinate sulle competenze, e per ogni opportunità Workday propone la formazione che chiude le lacune; quando la persona apre l'analisi di abbinamento di un lavoro, le si consigliano i corsi per le sue lacune su quel lavoro.
- Il Career Path Builder costruisce un percorso di passi verso un ruolo obiettivo; per ogni passo mostra competenze, formazione e opportunità, e ordina le proposte per forza dell'abbinamento sulle competenze o per frequenza delle transizioni reali.
- Il responsabile può suggerire un'opportunità, che arriva nella casa della persona con l'etichetta «Manager Suggested».

**SAP SuccessFactors Growth Portfolio e Career Worksheet** (https://help.sap.com/docs/successfactors-platform/using-talent-intelligence-hub/viewing-growth-portfolio; https://help.sap.com/docs/successfactors-succession-and-development/implementing-and-managing-career-development-planning/recommended-roles-in-latest-career-worksheet; https://help.sap.com/docs/successfactors-opportunity-marketplace/implementing-opportunity-marketplace/opportunity-recommendations-in-growth-portfolio-and-latest-career-worksheet; https://learning.sap.com/learning-journeys/configure-sap-successfactors-career-development-planning-and-mentoring/using-the-latest-career-worksheet).
- Il Growth Portfolio mostra per ogni competenza il livello che la persona valuta, l'interesse, e una storia («Timeline») della fonte che l'ha aggiunta o ne ha cambiato il livello (profilo del ruolo, formazione, valutazione continua, obiettivi di sviluppo).
- Dalla competenza si apre «Advance My Proficiency»: la formazione per salire al livello successivo, prima di quella del livello attuale; poi gli obiettivi di sviluppo legati alla competenza e le opportunità per crescere su di essa.
- Il ruolo raccomandato dice perché è raccomandato: competenze che combaciano, stessa famiglia, passo successivo del percorso, posizioni aperte, ruolo ambito nella squadra. La scheda del ruolo dà la percentuale di prontezza e le opportunità per arrivarci; la vista della squadra mostra le cinque competenze con il divario maggiore rispetto alle attese.

**Che cosa ne segue.**
- **Il filo.** Nel mercato competenza, divario, corso e ruolo obiettivo sono un percorso unico: dalla competenza si va al corso per salire di livello, dal ruolo alle lacune e da lì ai corsi. Da noi sono dieci pagine che non si collegano: dalla competenza non si va all'autovalutazione né ai corsi, dal divario non si va ai rimedi (la rotta dei piani c'è e nessuno la legge), l'obiettivo di carriera non torna alla persona.
- **Il perché.** SAP dice perché un ruolo è raccomandato e quanto si è pronti; la nostra «Affinità» è una somiglianza fra vettori senza le competenze che mancano.
- **La storia del dato.** SAP mostra da dove viene il livello di ogni competenza; da noi il possesso si scrive solo dall'importazione e l'autovalutazione non lo cambia.
- **Il punto originale.** Il calcolo di somiglianza su ESCO e il punteggio di divario per posizione esistono; diventano un vantaggio quando arrivano alla persona con le mancanze, la prontezza e il passo dopo, proposti da un agente.

## Fuori dal perimetro, annotato

- L'atto di revisione degli obiettivi di carriera non ha una pagina (`user-target-positions/routes.ts:65-66`): riguarda il reclutamento o i responsabili, non il mio spazio.
- La vista `sys.v_inbox_resource_consistency` (`000027_ess_inbox_and_audit.sql:132`) conta come orfana ogni notifica di conferma dell'obiettivo. Chi la usa come controllo di salute ha un falso rosso per ogni obiettivo dichiarato.
- Il testo della notifica del ricalcolo del divario (`lib/notifications/messaggi.ts:56`) va corretto con la pagina di /insights, che ne è la sorgente.
- La lente «I miei obiettivi» rimanda a /me/performance per tutte le pagine `/me/*` (`modules/quadro/lenti.ts:641`): lo annota anche la scheda del profilo e dei risultati.
