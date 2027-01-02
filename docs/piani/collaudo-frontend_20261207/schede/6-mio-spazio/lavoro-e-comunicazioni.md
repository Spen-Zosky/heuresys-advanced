---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per IL MIO SPAZIO › La mia panoramica, Il mio lavoro (La mia posizione, Il mio team, Le mie deleghe, Le mie approvazioni, Le mie ferie e permessi, Le mie richieste) e Comunicazioni (Le mie notifiche, Posta in arrivo, I miei sondaggi), con le risposte alle domande di Enzo, le sovrapposizioni trovate, le tavole delle pagine sorelle e il confronto con il mercato.
---

# IL MIO SPAZIO › La mia panoramica, Il mio lavoro, Comunicazioni: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`, le migrazioni in `db/migrations/`. Nei verdetti i file si citano con il percorso più corto che li distingue:
- `components/*.tsx`, `lib/menu-albero.ts` e `lib/quadro-aree.ts` stanno in `apps/web/src/`;
- `quadro/lenti.ts` e `lib/notifications/*.ts` stanno in `apps/api/src/`;
- i testi stanno in `apps/web/src/locales/it/`;
- i contratti condivisi stanno in `packages/shared/src/schemas/`;
- `dist/index.mjs` è la build di `@heuresys/ui` 1.7.2, il pacchetto dei componenti.

I verdetti sono in `verdetti/6-mio-spazio/`, un file per pagina: `me.json`, `me-org-chart.json`, `me-team.json`, `me-delegations.json`, `me-approvals.json`, `me-time-off.json`, `me-requests.json`, `me-notifications.json`, `me-inbox.json`, `me-surveys.json`.

**Il metro del lotto.** Qui ogni persona del tenant guarda i propri dati (I17), e un capo anche ciò che deve decidere per gli altri. Le domande che contano sono quattro:
- quanti giorni di ferie mi restano;
- che cosa ho chiesto, chi lo tiene e da quando;
- che cosa devo approvare io, ed entro quando;
- che cosa scade.

Workday raccoglie le cose da fare in una posta unica, e SAP SuccessFactors le mette nella Home con la scadenza (B6). Le nostre pagine spargono queste risposte su più voci, con calcoli diversi.

## Le risposte alle domande di Enzo

- **Saldo ferie.** Cinque calcoli, e nessuna pagina mostra quello che il server usa per accettare una richiesta:
  - la panoramica mostra «usati/totale» senza residuo (`me/_components/attendance-tab.tsx:36`);
  - Le mie ferie e permessi calcola spettanza + riporto − goduti, senza rettifiche (`me/time-off/page.tsx:89`);
  - il server controlla anche le rettifiche (`time-off/repository.ts:384`);
  - il riquadro degli agenti somma ferie e permessi con le rettifiche (`quadro/lenti.ts:608-613`);
  - le analisi personali contano le sole ferie (`me/repository.ts:679-684`).
- **Richieste in attesa.** Una richiesta di ferie nasce solo come richiesta d'approvazione (`time-off/service.ts:10-12`) e diventa una riga delle ferie solo se approvata (`approvals/effects/time-off-request.ts:95`). Per questo:
  - Le mie ferie e permessi non la mostra finché aspetta;
  - la vedono Le mie approvazioni e Le mie richieste;
  - la lente «mie-richieste» del riquadro la cerca nella tabella sbagliata (`quadro/lenti.ts:668-669`), non la trova mai e conta comunque come verifica fatta (`quadro/service.ts:96`).
- **Approvazioni da dare.** Nessuna voce del gruppo le contiene. «Le mie approvazioni» mostra le richieste fatte dalla persona (`me/repository.ts:714`). Le decisioni da dare stanno in due posti, con due calcoli:
  - in una carta della Posta in arrivo, ricavata dagli avvisi non letti fra gli ultimi 50 (`me/inbox/page.tsx:128-130`);
  - nella casella per conto d'altri di Le mie deleghe (`me/delegations/page.tsx:232-261`).
- **Scadenze.** Nessuna pagina ne mostra una:
  - il passo d'approvazione ha i suoi tempi, che fanno partire i promemoria (`approvals/sla.ts:105-116`), e non si vedono;
  - il sondaggio non ha scadenza nemmeno nel contratto (`schemas/me.ts:456-470`).
- **Numeri coerenti fra le pagine.** No, in quattro casi:
  - il saldo ferie, come sopra;
  - le richieste da approvare: avvisi nella posta, passi aperti nella delega (`delegations/repository.ts:306`);
  - i non letti, contati sulle righe caricate contro il totale del server (`me/inbox/page.tsx:132-134`, `me/repository.ts:1436-1437`);
  - il «Completato» dei sondaggi, che l'elenco e la pagina del sondaggio calcolano in due modi (`me/repository.ts:1007`, `me/surveys/[surveyId]/page.tsx:33`).
- **Chi tiene la richiesta e da quando.** Solo Le mie richieste dice chi deve decidere (`me-requests/repository.ts:61-69`). Nessuna pagina dice da quanti giorni la richiesta aspetta né entro quando va decisa.
- **Notifiche, posta e richieste sono distinte?** Nei compiti sì, nei nomi no:
  - «Le mie notifiche» sono le sole preferenze, e lo stesso riquadro sta anche in Sicurezza (`me/notifications/page.tsx:17`);
  - «Notifiche» è anche il titolo del flusso nella posta (`ess.json:302`, `ess.json:1078`);
  - «approvazioni» vuol dire le proprie richieste in una voce e le decisioni da dare nella posta (`ess.json:860`, `ess.json:342`).
- **Gli agenti dicono qualcosa di utile?** Poco, e in un caso falso:
  - il riquadro dà la soglia fissa di 20 giorni di ferie (`quadro/lenti.ts:615`), uguale a gennaio e a novembre;
  - la lente delle richieste non può trovare niente e si dichiara fatta;
  - le segnalazioni degli agenti arrivano nella posta come avvisi di sistema (`agent-signals/service.ts:208`) e non si aprono;
  - la sola proposta d'agente con conferma è quella della delega (`delegations/service.ts:318-323`), e chi decide per conto d'altri decide al buio.

## Le sovrapposizioni trovate

| coppia | doppione o compito distinto | giudizio |
|---|---|---|
| Le mie approvazioni contro Le mie richieste | **doppione** | Mostrano le stesse richieste della persona: tutte quelle che ha creato (`me/repository.ts:714`), oppure quelle di tipo richiesta e ferie (`me-requests/repository.ts:72-73`). Le colonne sono diverse, e le due pagine si rimandano l'una all'altra (`ess.json:1069`). |
| Le mie notifiche contro Sicurezza | **doppione** | Lo stesso riquadro delle preferenze è montato in due voci (`me/notifications/page.tsx:8`, `:17`). |
| La mia panoramica (schede Prestazione e Presenze) contro I miei risultati e Le mie ferie e permessi | **doppione con un altro calcolo** | La scheda Prestazione legge la stessa rotta della pagina dei risultati (`me/_components/performance-tab.tsx:18`). La scheda Presenze ripete i saldi con un altro calcolo (`attendance-tab.tsx:36` contro `me/time-off/page.tsx:89`). |
| Posta in arrivo (carta delle approvazioni) contro Le mie deleghe (casella per conto d'altri) | **compito distinto, forma diversa** | Nella posta si decide per sé, nelle deleghe per conto d'altri. In entrambe la decisione è un titolo e due pulsanti (`me/inbox/page.tsx:190-198`, `me/delegations/page.tsx:239-255`). |
| La mia posizione contro Organigramma | **rimando** | La voce rimanda all'organigramma del cliente (`me/org-chart/page.tsx:9`). Il commento dice che la voce è tolta (`:5-6`), ma il registro la tiene (`000484_la_barra_laterale_per_funzione.sql:137`). |

## La mia panoramica (/me)

**Chi la usa:** ogni persona autenticata. La voce non chiede permessi (`000050_sys_ui_interfaces_registry.sql:63`). Le chiamate sono tutte `self` (`me/routes.ts:329`).

**Che cosa ci decide:** dovrebbe dire che cosa fare oggi: ferie, richieste aperte, approvazioni, scadenze. Oggi dice chi sono, la mia posizione e due conteggi.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Intestazione | titolo «La mia area», rimando al faldone | `me/page.tsx:32-40` | sé | PageHeader con il riquadro degli agenti (personale e assenze) |
| Riepilogo | saluto, email, ruoli; posizione; percorsi assegnati; divari aperti | `summary-tab.tsx:22-31`, `:35-71` | sé | carte con numeri |
| Prestazione | valutazioni, riquadri, periodo | `performance-tab.tsx:35-40` | sé | carte |
| Presenze | saldi per anno (usati/totale), ultime 30 timbrature, straordinari | `attendance-tab.tsx:36-77`; `me/repository.ts:493-504` | sé | elenchi |
| Storia | la propria storia | `me/page.tsx:27` | sé | TimelinePanel |

**Giudizio in breve:**
- **Il saldo ferie ha cinque calcoli (grave).** Questa pagina mostra «usati/totale» senza residuo (VD-01).
- **La lente delle richieste in attesa guarda la tabella sbagliata (grave)** e conta come verifica fatta (IN-11, AG-10).
- Il primo schermo è anagrafica: niente ferie, richieste o approvazioni (VA-01, SP-02).
- «Percorsi formativi assegnati» conta anche gli annullati e gli esonerati (`summary-tab.tsx:29-30`).
- Un errore di chiamata diventa 0 o «—» (`summary-tab.tsx:30-31`).
- Due schede sono doppioni di altre voci (PC-08).
- La pagina si chiama «La mia panoramica» nella barra e «La mia area» nel titolo.

## La mia posizione (/me/org-chart)

**Chi la usa:** chiunque. La voce non chiede permessi (`000168_me_f5_personal_area.sql:48`). La pagina d'arrivo chiede `organization_unit:read`, che anche USER ha (`000005_auth_foundation.sql:538`).

**Che cosa ci decide:** dovrebbe dire qual è la mia posizione: chi è il mio responsabile, chi mi riporta, chi è il proprietario della posizione (I1). È un **rimando** (`me/org-chart/page.tsx:9`), giudicato sulla pagina d'arrivo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Rimando | nessuno | `me/org-chart/page.tsx:9` | — | redirect |
| Organigramma (arrivo) | unità e persone del cliente, con la propria unità in risalto | `organization/org-chart/page.tsx:48-55`, `:95` | tenant, secondo le regole di `/v1/me/organigramma` (non lette) | disegno a blocchi o a nodi |

**Giudizio in breve:**
- **La voce promette la posizione e dà l'organigramma del cliente.** Il titolo d'arrivo è «Organigramma» (ET-01, NV-03, IN-12).
- La voce è ritirata nel codice ma non nel registro, e la barra la mette in Il mio lavoro per ripiego (`lib/menu-albero.ts:223-228`).
- Nel disegno a blocchi i testi stanno sotto la soglia (`blocchi.tsx:158`, `:164`).
- Quali nomi veda chi non ha mandato HR resta DA-VERIFICARE.

## Il mio team (/me/team)

**Chi la usa:** chiunque appartenga a una squadra. Il permesso `team:read:self` è dato a ogni ruolo (`000054_r1b_teams_and_roles.sql:131-137`).

**Che cosa ci decide:** per un capo, chi c'è, chi è assente e chi aspetta una sua decisione. Per gli altri, con chi lavoro.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Squadre | nome, numero di membri attivi | `teams/repository.ts:47-48` | squadre di cui si è membri | carte |
| Membri | nome, posizione, ruolo nella squadra, compresi gli inattivi | `teams/repository.ts:298-315`; `page.tsx:61-85` | squadra | elenco in carta |

**Giudizio in breve:**
- **Il contatore dice i soli attivi, l'elenco mostra anche gli inattivi.** Le due cifre non tornano.
- Né assenze né richieste. Per ADR-0051 le squadre non sono la catena (`0051_attivita_delegate_lungo_la_catena.md:40`): un capo non trova qui i suoi riporti (VA-01).
- Per scrivere i nomi la pagina carica la rubrica di tutto il tenant (`rubrica/repository.ts:40`): RS-03 DA-VERIFICARE.

## Le mie deleghe (/me/delegations)

**Chi la usa:** chi ha `approval:read:self`, cioè PLATFORM_ADMIN, TENANT_ADMIN, READ_ONLY e USER (`000168_me_f5_personal_area.sql:34-35`). La voce non chiede permessi (`000468_le_attivita_delegate_lungo_la_catena.sql:97`).

**Che cosa ci decide:** a chi affidare le proprie approvazioni quando si è assenti. Per il delegato, che cosa decidere per conto d'altri (ADR-0051).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Proposte dell'agente | assenza, richieste aperte, delegato suggerito | `page.tsx:148-175`; `delegations/service.ts:300-331` | sé | carta con «Usa la proposta» |
| Delega una tua attività | delegato, periodo, nota | `page.tsx:177-230` | candidati della catena | modulo aperto |
| Da decidere per conto d'altri | titolo, delegante, richiedente, data, Approva/Respingi | `page.tsx:232-261`; `delegations/repository.ts:306-345` | passi del delegante | elenco con pulsanti |
| Deleghe date e ricevute | persona, periodo, stato, Revoca | `page.tsx:263-311` | sé | elenchi |

**Giudizio in breve:**
- **Si decide per conto d'altri al buio (grave).** La riga ha titolo, delegante, richiedente e data. Mancano date, giorni, saldo e motivo (AG-09).
- Approva, Respingi e Revoca partono con un clic (IN-08).
- La proposta dell'agente è il punto forte del gruppo: dice perché nasce e la persona la conferma (AG-02, AG-03). Però:
  - è composta in italiano dal server, anche per chi legge in inglese;
  - porta date ISO (`delegations/repository.ts:355`).
- Un errore della casella si legge come «niente da decidere» (ST-05).
- RS-01 e RS-03 DA-VERIFICARE. Il delegato vede il tipo d'assenza dei colleghi, malattia compresa, nel titolo della richiesta (`time-off/service.ts:125`).

## Le mie approvazioni (/me/approvals)

**Chi la usa:** chi ha `approval:read:self` (`me/routes.ts:333`). La voce non chiede permessi (`000168_me_f5_personal_area.sql:49`).

**Che cosa ci decide:** il nome promette «che cosa devo approvare». La pagina mostra le richieste che la persona ha fatto.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Conteggi | totale, in attesa, approvate, respinte | `page.tsx:27-31`; `me/repository.ts:723-730` | richieste create dalla persona | carte |
| Richieste | titolo, priorità, creata il, stato | `page.tsx:65-88`; `me/repository.ts:701-731` | sé (`created_by`, `:714`) | EntityTable, 25 righe |

**Giudizio in breve:**
- **Etichetta che inganna (grave).** Nessuna approvazione da dare (VA-01, ET-01, MK-01).
- **Doppione di Le mie richieste (grave)**, con altre colonne (PC-03, PC-08).
- **Non dice chi deve decidere né da quando (grave).** La query non legge i passi (VA-15).
- La priorità è sempre «Media» (`time-off/service.ts:128`).
- Il titolo delle ferie è «Time off VACATION 2026-… → … (Ng)»: inglese, codice e date ISO (`time-off/service.ts:125`).

## Le mie ferie e permessi (/me/time-off)

**Chi la usa:** chi ha `leave:read:self`. Voce e rotta chiedono lo stesso permesso (`000203_me_time_off_interface.sql:19-20`, `me/routes.ts:157`). Per chiedere serve `leave:request:self` (`me/routes.ts:165`).

**Che cosa ci decide:** quanti giorni ho e quando chiederli.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Saldi | per tipo: spettanza, riporto, goduti, «giorni disponibili»; anni chiusi in tendina | `page.tsx:126-154`, `:89` | sé | carte |
| Nuova richiesta | tipo (11), dal, al, motivo | `page.tsx:157-216` | sé | modulo aperto |
| Anni precedenti | richieste registrate (dall'ESS entrano solo le approvate): tipo, periodo, giorni, stato | `page.tsx:218-237`; `page.tsx:107-115` | sé | EntityTable |

**Giudizio in breve:**
- **«Giorni disponibili» non è il disponibile che il server controlla (grave).** Mancano le rettifiche (`time-off/repository.ts:384`); i giorni in attesa non si scalano (VD-01, ET-10).
- **La richiesta inviata sparisce finché non è approvata (grave)** (IN-11).
- I giorni si contano dal lunedì al venerdì, senza festività (`time-off/service.ts:31-41`).
- «Anni precedenti» contiene anche l'anno in corso (`ess.json:279`).
- Si offrono 11 tipi, ma il server rifiuta quelli senza saldo (IN-03).
- Un errore dei saldi si legge «Nessun saldo ferie disponibile» (`page.tsx:129-132`).
- Il segnale «Sono tanti» usa la soglia fissa di 20 giorni (`quadro/lenti.ts:615`).

## Le mie richieste (/me/requests)

**Chi la usa:** chi ha `user_profile:read:self` (`page.tsx:44`). La voce è nel registro (`000551_la_voce_delle_mie_richieste.sql:39`).

**Che cosa ci decide:** che cosa ho chiesto e chi lo tiene.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | tipo, descrizione, inviata il, chi decide, stato | `page.tsx:118-151`; `me-requests/repository.ts:53-87` | richieste create dalla persona (`:71-72`) | tabella a mano |
| Nuova richiesta | tipo, testo; chi la decide | `page.tsx:156-220` | sé | modulo |

**Giudizio in breve:**
- **È la pagina migliore del sottogruppo.** Dice chi decide, in «Cognome Nome» (`me-requests/repository.ts:61-69`), e il modulo spiega a chi va la richiesta (`page.tsx:167`).
- **Doppione di Le mie approvazioni (grave)** (PC-03).
- Non dice da quanti giorni la richiesta aspetta né la scadenza (VA-15).
- Tabella a mano senza pagine (TB-05).
- Lo stato si distingue solo con il testo, senza colore di significato (RA-07).

## Le mie notifiche (/me/notifications)

**Chi la usa:** chi ha `notification:read:self`, di sicuro USER e READ_ONLY (`000005_auth_foundation.sql:549`, `:578`); gli altri ruoli non li ho misurati. Voce e rotte chiedono lo stesso permesso (`000544_le_voci_di_filiali_team_scenari_percorsi_notifiche_agenti_e_abbinamento.sql:63`, `me/routes.ts:413`, `:418`).

**Che cosa ci decide:** come ricevere ogni tipo d'avviso.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Come ricevi gli avvisi | nove tipi; nell'applicazione sì o no; per email sì o no | `me/security/privacy-notifiche.tsx:19-73`; `schemas/notifications.ts:13-23` | sé | tabella di caselle che salvano subito |
| Rimando | «Le notifiche che hai ricevuto sono nella Posta in arrivo» | `page.tsx:28-33` | — | testo con collegamento |

**Giudizio in breve:**
- **La voce promette le notifiche e dà le preferenze.** Il titolo è «Notifiche» come il flusso della posta (ET-01, NV-03, ET-12).
- **Una casella spegne un dovere senza dirlo.** Spegnere «Richieste di approvazione» ferma l'avviso alla fonte (`lib/notifications/emit.ts:10-11`), e la decisione sparisce dalla posta, che la ricava dagli avvisi (`me/inbox/page.tsx:128-130`). Spegnere «Avvisi di sistema» spegne i segnali degli agenti (`agent-signals/service.ts:208`) (IN-08).
- La colonna «Per email» si sceglie tipo per tipo, ma il server manda un riepilogo unico dei non letti, e solo con SMTP configurato (`lib/notifications/digest.ts:4-8`) (ET-10). MK-06 è DA-VERIFICARE.
- Lo stesso riquadro sta in Sicurezza (PC-08).

## Posta in arrivo (/me/inbox)

**Chi la usa:** chi ha `notification:read:self` (`me/routes.ts:338`). La voce non chiede permessi (`000050_sys_ui_interfaces_registry.sql:67`): NV-04 è DA-VERIFICARE sui ruoli che non hanno il permesso. Per decidere serve `approval:decide` (`page.tsx:126`).

**Che cosa ci decide:** che cosa mi è arrivato e che cosa devo approvare adesso.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Contatori | «N notifiche» (totale del server, archiviati compresi), «M non lette» (sulle righe caricate) | `page.tsx:156-172`; `me/repository.ts:1436-1437` | sé | badge |
| Approvazioni in attesa | titolo; Approva, Rifiuta | `page.tsx:179-205`, `:128-130` | avvisi non letti dei passi, fra gli ultimi 50 | lista con pulsanti |
| Notifiche | oggetto, testo, «2 giorni fa · Media · Non letta» | `page.tsx:136-146`, `:220`; `dist/index.mjs:9373-9396` | ultimi 50 avvisi della persona (`schemas/me.ts:783`) | AuditFeed in un riquadro di 420 px |

**Giudizio in breve:**
- **Si approva dalla riga con il solo titolo (grave).** Il dettaglio esiste (`approvals/[id]/page.tsx:117`, `:190`) e l'avviso ne porta l'indirizzo (`approvals/service.ts:215`), ma la riga non ci porta (AG-09).
- **La coda non dice chi chiede, da quando, entro quando (grave)** (VA-15).
- **Sotto le notifiche di un dipendente si legge «RBAC changes · auth events · migrations · last 24h».** È il sottotitolo di vetrina del componente (`dist/index.mjs:9376`), che la pagina non sostituisce (`page.tsx:220`) (ET-04, VD-09, MK-02, MK-03).
- Gli ultimi 50 avvisi senza dirlo; i non letti contati su quelle righe (TB-05, VD-10).
- Le righe del flusso non si aprono e non si segnano lette. La rotta per segnarle c'è (`me/routes.ts:342-345`). Le segnalazioni degli agenti portano l'indirizzo della fonte (`agent-signals/service.ts:211`) e non lo usano (VA-12, AG-02).
- La decisione che fallisce non si dice (`page.tsx:119-123`).

## I miei sondaggi (/me/surveys)

**Chi la usa:** chi ha `surveys:respond:self`. Voce e rotte chiedono lo stesso permesso (`000136_surveys_ui_interfaces.sql:18`, `me/routes.ts:224`).

**Che cosa ci decide:** quali sondaggi compilare. Nella pagina del sondaggio, la risposta.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | titolo, numero di domande, Completato o Da compilare, Compila o Rivedi | `page.tsx:47-74`; `me/repository.ts:954-1009` | assegnati attivi e già risposti | carta con lista |
| Sondaggio | domande con voto 0-10 o testo; le proprie risposte | `surveys/[surveyId]/page.tsx:101-162` | sé | modulo |

**Giudizio in breve:**
- **Il voto si chiede sempre da 0 a 10 (grave).** La domanda porta la sua scala, 5 o 10 (`000497_un_solo_modello_di_sondaggio.sql:22-23`), che non arriva alla pagina. Il server controlla solo il tipo (`me/service.ts:88-93`): un 8 su cinque si salva. Le domande a scelta diventano un testo libero (RA-01, VD-04).
- **Un clic chiude il sondaggio per sempre.** Non c'è conferma e le obbligatorie non si controllano (`me/service.ts:366-368`; `ess.json:24`) (IN-08).
- Chi risponde non sa se il sondaggio è anonimo, e non vede né la data d'assegnazione né una scadenza (VD-02, VA-13, VA-15). Le risposte si salvano con la persona (`me/repository.ts:1146`): RS-02 DA-VERIFICARE sulle pagine di HR.
- Nessuna rotta assegna un sondaggio: le assegnazioni nascono solo dai seed (`db/seeds/survey-assignments-demo.sql:13`) (MK-06).
- Gli errori d'invio sono i messaggi inglesi del server (`surveys/[surveyId]/page.tsx:54`).

## Le pagine sorelle insieme (B5): Il mio lavoro

| | La mia posizione | Il mio team | Le mie deleghe | Le mie approvazioni | Le mie ferie e permessi | Le mie richieste |
|---|---|---|---|---|---|---|
| natura | rimando fuori gruppo | elenco per squadra | cinque blocchi | registro | saldi, modulo, storico | registro con modulo |
| ossatura | organigramma del cliente | carte | carte in colonna | carte di conteggio ed EntityTable | carte, modulo aperto, EntityTable | due schede: tabella a mano e modulo |
| chi tiene la richiesta | — | — | delegante e richiedente | **no** | **no** | **sì**, Cognome Nome |
| da quando, entro quando | — | — | data, nessuna scadenza | no | no | data d'invio, nessuna scadenza |
| richiesta in attesa visibile | — | — | sì, quelle da decidere | sì | **no** | sì |
| proposta d'agente | no | no | **sì**, con conferma | no | no | no |
| si scrive con conferma | — | — | no | — | no | sì, il modulo spiega a chi va |
| larghezza | max-w-[96rem] | max-w-5xl | max-w-5xl | max-w-5xl | max-w-5xl | max-w-6xl |

**PC-03:** Il mio lavoro non è armonico:
- sei voci con sei ossature;
- la stessa richiesta vive in tre pagine;
- le decisioni da dare non hanno una voce;
- una voce porta fuori dal gruppo.

L'ossatura da estendere è quella di Le mie richieste (chi decide, stato, modulo che spiega), con in più l'attesa in giorni e la scadenza del passo.

## Le pagine sorelle insieme (B5): Comunicazioni

| | Le mie notifiche | Posta in arrivo | I miei sondaggi |
|---|---|---|---|
| natura | preferenze | flusso e decisioni | elenco da compilare |
| ossatura | tabella di caselle | contatori, carta delle decisioni, AuditFeed | carta con lista |
| che cosa è nuovo | — | non lette, contate sulle righe caricate | Da compilare |
| scadenza | — | no | no, nemmeno nel contratto |
| si apre la riga | — | solo le decisioni, e senza dettaglio | sì |
| segnali d'agente | tipo «Avvisi di sistema» spegnibile | sì, come avvisi di sistema, non cliccabili | no |
| stati | testo semplice, senza riprova | StatoErrore e StatoVuoto | StatoErrore e StatoVuoto |
| larghezza | max-w-4xl | max-w-5xl | max-w-4xl, sondaggio max-w-3xl |

**PC-03:** Comunicazioni non è armonico:
- tre forme diverse, e nessuna dice in testa che cosa è nuovo e che cosa scade;
- «Notifiche» nomina sia le preferenze sia il flusso;
- la voce delle notifiche non mostra notifiche.

## Confronto con il mercato (B6)

Tre letture del 2026-12-07, le sole che cito.

**Workday, posta e lavoro del capo.** Guida di Cornell University all'uso di Workday per il capo: https://hr.cornell.edu/sites/default/files/2023-01/introduction_to_navigation_and_manager_self_service.pdf (letta il 2026-12-07).
- I worklet «My Team: View information about your direct reports and team» e «Team Time Off: Manage time off and leave actions for your direct reports».
- La posta: «The Inbox is the centralized location where you receive actionable tasks», compresa l'approvazione delle ferie.
- Nell'approvazione delle ferie il capo vede «View Balances» e «Previous Time Off Requests», e sceglie fra Approve, Send Back e, sotto More, Deny o Cancel.
- Nella scheda Job del profilo c'è il titolo della posizione.

Noi:
- abbiamo una posta, ma le approvazioni vi arrivano dagli avvisi e si decidono con il solo titolo;
- non diamo il saldo né lo storico di chi chiede, e non c'è «rimanda»;
- «Il mio team» elenca le squadre, non i riporti né le loro assenze;
- «La mia posizione» non dà la posizione.

**SAP SuccessFactors, ferie in attesa.** KBA 3201581: https://userapps.support.sap.com/sap/support/knowledge/en/3201581 (letta il 2026-12-07).
- Una richiesta di ferie in attesa toglie già i giorni dal conto, prima dell'approvazione.
- La persona vede il saldo già scalato nel Time off workbench: con 10 giorni disponibili e 8 in attesa, ne può chiedere ancora 2.
- Se la richiesta è respinta, i movimenti si tolgono.

Noi non mostriamo la richiesta in attesa nella pagina delle ferie, e il «disponibile» non la sottrae.

**SAP SuccessFactors, cose da fare con la scadenza.** KBA 3620352: https://userapps.support.sap.com/sap/support/knowledge/en/3620352 (letta il 2026-12-07). Una carta «To-Do» per i moduli di valutazione attivi compare nella sezione «For you today» della Home, con la scadenza presa dal passo del percorso. Noi non abbiamo una carta delle cose da fare nella panoramica: né le approvazioni, né i sondaggi, né le scadenze.

**Che cosa abbiamo noi che loro non mostrano in queste letture.** Due cose:
- la proposta dell'agente che prepara la delega delle approvazioni prima di un'assenza, con la conferma della persona;
- le segnalazioni degli agenti nella posta, con i numeri del perché.

Sono le due tracce dell'organizzazione ghost in questo gruppo. Vanno rese apribili e affiancate alla decisione.
