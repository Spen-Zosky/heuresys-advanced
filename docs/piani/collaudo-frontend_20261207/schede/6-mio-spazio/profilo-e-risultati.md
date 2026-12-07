---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per IL MIO SPAZIO › Il mio profilo (Dati personali, I miei documenti, Manuale del dipendente, Il mio faldone, Sicurezza dell'account) e I miei risultati (Le mie valutazioni, I miei indicatori, Le mie analisi), con le tavole delle sorelle, il faldone contro la regola dalla A alla Z, il secondo fattore di RTL e il confronto con Workday e SAP SuccessFactors.
---

# IL MIO SPAZIO › Il mio profilo e I miei risultati: schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue. I verdetti stanno in `verdetti/6-mio-spazio/` (`me-profile.json`, `me-documents.json`, `me-handbook.json`, `me-faldone.json`, `me-security.json`, `me-performance.json`, `me-kpis.json`, `me-analytics.json`).

**Il metro del lotto.** Qui la persona guarda sé stessa: ognuno vede i propri dati (I17), e le classi sensibili non si mascherano a chi ne è il soggetto. Valgono però due regole che limitano ciò che la persona vede di sé:
- una valutazione non comunicata non esiste per lei (ADR-0036 §5, `docs/architecture/adr/0036_hierarchical_and_functional_domains.md:67`: `shared_at` oppure `acknowledged_at`);
- i propri punteggi calcolati (capacità, rischio di uscita) si mostrano con il linguaggio dell'allenatore, mai come «rischio fuga» (ADR-0031, `docs/architecture/adr/0031_ess_self_view_computed_intelligence.md:20-23`).

Per chi apre queste pagine il valore sta in quattro risposte: i miei dati sono completi e giusti, e come li correggo; dove sono i miei documenti e come li apro; come sto andando rispetto a ciò che mi si chiede; che cosa mi dice l'organizzazione ghost su di me.

**Il quadro degli agenti, uguale per tutte e otto.** `PageHeader` monta il quadro sotto il titolo (`components/intestazione-pagina.tsx:43`), e `lib/quadro-aree.ts:51` dà a ogni pagina `/me/*` l'area «personale», che fa girare le lenti degli obiettivi e della formazione (`modules/quadro/lenti.ts:622-661`). Ne seguono due difetti che si ripetono in ogni pagina:
- i segnali non parlano della pagina: su Sicurezza dell'account, sul Manuale o sui Documenti il quadro conta obiettivi e corsi (classe nuova `segnali-non-pertinenti-alla-pagina`);
- l'azione «I miei obiettivi» porta a /me/performance (`modules/quadro/lenti.ts:640`), che mostra valutazioni e non obiettivi; gli obiettivi della persona stanno nella scheda «obiettivi» di La mia carriera (`me/career/page.tsx:16`).

## Dati personali (/me/profile)

**Chi la usa:** ogni persona del tenant (`user_profile:read:self`, `db/migrations/000005_auth_foundation.sql:535`).

**Che cosa ci decide:** se i propri dati sono giusti, che cosa aggiornare, dove trovare contratto e cedolini.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | nome, indirizzo di posta, rimando al faldone | `me/profile/page.tsx:237-253`, GET /v1/me/profile | sé | PageHeader con distintivo |
| Panoramica | anagrafica, documento d'identità con la sola data di scadenza | `_components/overview-tab.tsx:38-50`, GET /v1/me/profile/full | sé | carte di campi |
| Organizzazione | unità, dipartimento, responsabile, retribuzione, ultimo accesso | `_components/organization-tab.tsx:22-66` | sé | carte di campi |
| Contratti | contratti con CCNL, livello e ore | `_components/contracts-tab.tsx:33-58` | sé | carte, tutte, senza pagine |
| Cedolini | tutti i cedolini | `_components/pay-slips-tab.tsx:31-46` | sé | carte, tutte, senza pagine |
| Esperienze | esperienze di lavoro | `me/profile/page.tsx:218-220` | sé | carte |
| Documenti | i file della persona, con data | `_components/documents-tab.tsx:45-57`, GET /v1/me/documents | sé | tabella |
| Impostazioni | sei campi scrivibili, aspetto | `me/profile/page.tsx:140-166` e `259-263` | sé | modulo |

**Giudizio in breve:**
- **Completa nei contenuti, muta sui segnali.** Contratto, cedolini e documenti ci sono tutti, ma nessuno dice che il documento d'identità scade o che manca l'IBAN o il contatto d'emergenza.
- **Dati che non tornano.** «Ultimo accesso» è sempre «—», perché la rotta lo scrive `null` (`modules/me/repository.ts:378`); «Unità organizzativa» e «Dipartimento» leggono lo stesso valore (`modules/me/repository.ts:357-358`); la retribuzione non dice se è annua o mensile.
- **Correzione impossibile.** Si scrivono sei campi; indirizzo, IBAN, contatto d'emergenza e titoli di studio sono in sola lettura, senza un passo per chiederne la correzione (classe nuova `dato-personale-senza-richiesta-di-correzione`).
- **Una lingua che non cambia la lingua.** Il campo «Lingua» scrive `user_locale` (`modules/me/repository.ts:162`), mentre l'interfaccia legge la preferenza `user_preference_locale` (`components/preferences-applier.tsx:59`).

## I miei documenti (/me/documents)

**Chi la usa:** ogni persona (`document:read:self`, `db/migrations/000005_auth_foundation.sql:548`).

**Che cosa ci decide:** dove sono il proprio contratto o certificato, e scaricarlo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | tipo, titolo, nome del file, MIME | `me/documents/page.tsx:33-47`, GET /v1/me/documents | sé (`modules/me/repository.ts:2143`) | DataTablePanel |

**Giudizio in breve:**
- **Il documento non si apre (grave).** La rotta espone il solo elenco (`modules/me/routes.ts:590-593`) e la pagina mostra il nome del file (`me/documents/page.tsx:41-42`): niente apertura, niente scaricamento, niente caricamento, anche se il ruolo USER ha `document:upload:self`.
- **Doppione meno ricco.** La scheda «Documenti» del profilo chiama la stessa rotta e mostra in più la data (`_components/documents-tab.tsx:53`); qui la data, che l'API restituisce (`modules/me/repository.ts:2141`), manca.

## Manuale del dipendente (/me/handbook)

**Chi la usa:** ogni persona (`me:content:read`, `db/migrations/000472_a4_sentinella_del_pavimento_area_personale.sql:33-34`).

**Che cosa ci decide:** quali regole e comunicazioni valgono per lei.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | titolo, tipo, data di pubblicazione | `me/handbook/page.tsx:31-41`, GET /v1/me/content | contenuti pubblicati e in vigore del tenant | DataTablePanel paginato dal server, ricerca per titolo |
| Dettaglio | testo e allegati | `me/handbook/[id]/page.tsx` | il contenuto | pagina |

**Giudizio in breve:**
- **Funziona come biblioteca.** Si cerca, si apre, si legge.
- **Nessuna novità.** Un regolamento cambiato o un annuncio nuovo non si distingue dagli altri, e non c'è filtro per tipo.
- **Posto nel menu.** Sta in «Il mio profilo › La mia documentazione» (`lib/menu-albero.ts:360`), ma è documentazione dell'azienda, non un dato della persona. La descrizione dice «tenant» e «Knowledge base, policy» (`locales/it/ess.json:30`).

## Il mio faldone (/me/faldone)

**Da dove viene l'etichetta.** «Il mio faldone» non ha una chiave `shell:nav.voci.me_faldone`: `locales/it/shell.json:99-100` passa da `me_profile` a `me_documents`. L'etichetta viene dal registro delle voci, `db/migrations/000555_le_voci_di_menu_delle_pagine_gia_esistenti_della_sidebar_v7.sql:82`, e resta in italiano anche nell'interfaccia inglese. Alla pagina si arriva anche dal rimando in testa al profilo (`me/profile/page.tsx:243`).

**Chi la usa:** ogni persona (rotte con `user_profile:read:self`, `modules/faldone/routes.ts:45-69`).

**Che cosa ci decide:** che cosa l'azienda sa di lei, dalla A alla Z, e se è giusto.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | «Faldone di …», generato il | `components/faldone-vista.tsx:225` e `248` | sé | titolo |
| Totali | righe, sezioni, voci di catalogo, sezioni con campi non visibili | `components/faldone-vista.tsx:241-250`, `modules/faldone/service.ts:316-324` | sé | carte |
| Capitoli | ogni tabella che la riguarda, per capitolo, con classe e legame | `components/faldone-vista.tsx:207-220`, `modules/faldone/classi.ts:40-60` | sé, con le regole di `modules/faldone/service.ts:150-160` | schede di capitolo e tabelle da 25 righe |

**Contro la regola dalla A alla Z di Enzo.** Nei contenuti la regola è rispettata: il catalogo dichiara ogni tabella che riguarda la persona e la mette in un capitolo (`modules/faldone/classi.ts:40-60`), le valutazioni compaiono solo se comunicate (`modules/faldone/service.ts:188-199`), e le classi chiuse si dichiarano con {omissis} (`components/faldone-vista.tsx:50`). Nella forma no:
- **l'ordine A-Z è perso.** L'API ordina i capitoli in ordine logico (Anagrafica, Rapporto di lavoro, Retribuzione…, `modules/faldone/service.ts:286-292`) e la pagina li riordina alfabeticamente (`components/faldone-vista.tsx:207-208`). Classe nuova `ordine-dell-api-disfatto-dalla-pagina`;
- **le intestazioni sono nomi di colonna** tradotti parola per parola nell'ordine inglese (`lib/faldone-parole.ts:255-268`): da `review_overall_rating` esce «Valutazione complessivo giudizio». Classe nuova `etichetta-dal-nome-di-colonna`;
- **in testa ci sono totali tecnici** («voci di catalogo» è la somma delle colonne, `modules/faldone/service.ts:316`), e un valore strutturato si mostra come JSON grezzo troncato (`components/faldone-vista.tsx:60-62`).

**Riservatezza contraddittoria.** Il faldone chiude alla persona il rischio di uscita («dato di talento riservato: non si comunica alla persona», `modules/faldone/service.ts:155`; `modules/faldone/classi.ts:177`). Lo stesso punteggio Le mie analisi lo mostra come «Indice di stabilità del percorso» (`me/analytics/page.tsx:123-131`) e La mia carriera come «Rischio di abbandono» (`locales/it/ess.json:131`, scheda `me/career/page.tsx:18`). Classe nuova `regola-di-riservatezza-contraddittoria`: la regola la decide Enzo, e va resa una sola.

## Sicurezza dell'account (/me/security)

**Chi la usa:** ogni persona (`me:sessions:manage`, `db/migrations/000472_a4_sentinella_del_pavimento_area_personale.sql:35`).

**Che cosa ci decide:** se il proprio accesso è protetto; quali sessioni chiudere; quali codici di recupero conservare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Fattori | fattori iscritti, verifica, rimozione | `me/security/page.tsx:450-500` | sé | carta |
| Iscrizione | autenticatore, codice per posta, SMS e telefono | `me/security/page.tsx:502-868` | sé | carte con modulo |
| Sessioni | sessioni aperte, revoca, «Disconnetti tutte le altre» | `me/security/page.tsx:870-926` | sé | carta |
| Codici di recupero | generazione | `me/security/page.tsx:927` | sé | carta |
| Notifiche e consensi | preferenze, consensi, esportazione | `me/security/page.tsx:928-929`, `security/privacy-notifiche.tsx` | sé | carte |

**Il secondo fattore di RTL.** Per RTL il secondo fattore al login è spento per decisione di Enzo dall'1/12: questo **non è un difetto**. Il difetto è che la pagina non lo dice. L'interruttore del tenant lo legge solo il login (`lib/secondo-fattore-tenant.ts:41`), e la pagina invita ad aggiungere un autenticatore «per attivare la protezione a due fattori» (`locales/it/ess.json:637`). Così promette una protezione che, per RTL, al login non scatta. Classe nuova `regola-del-tenant-non-dichiarata`. Proposta: una riga di stato in testa che dica «La tua azienda oggi non chiede il secondo fattore all'accesso; puoi comunque iscriverne uno».

**Giudizio in breve:**
- **Sei blocchi impilati senza sintesi.** La larghezza è 3xl (`me/security/page.tsx:424`).
- **Scritture al clic.** Revoca delle sessioni, consensi e notifiche partono senza conferma.
- **Due contesti in più.** Notifiche (doppione di Le mie notifiche, `me/notifications/page.tsx:27`) e privacy stanno dentro la sicurezza.

## Le mie valutazioni (/me/performance)

**Chi la usa:** ogni persona (`assessment:read:self`, `db/migrations/000005_auth_foundation.sql:544`).

**Che cosa ci decide:** come è stata giudicata, e se il giudizio migliora.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | periodo, tipo, giudizio complessivo, obiettivi, competenze, potenziale, stato | `me/performance/page.tsx:48-73`, GET /v1/me/performance | sé, solo comunicate (`modules/me/repository.ts:471`) | DataTablePanel, voti ritirati con MaskedCell |

**Giudizio in breve:**
- **ADR-0036 §5 rispettato qui.** Il filtro delle comunicate sta nella query (`modules/me/repository.ts:471`), e il vuoto spiega che le altre arriveranno dopo il colloquio (`locales/it/ess.json:883`).
- **Numeri senza scala e senza storia.** «3,50» con due decimali, senza dire su quale scala né se è meglio della volta prima. Nessun andamento.
- **Lo stato parla inglese.** Il dominio `status` (`me/performance/page.tsx:71`) non esiste fra le etichette; `perfReviewStatus` (`locales/it/common.json:340`) sì. Così «COMPLETED» resta com'è e IN_PROGRESS diventa «In progress» (`lib/enum-labels.ts:28-32`).
- **Aiuti per omonimia.** La colonna «Obiettivi», che è un voto, riceve dal glossario la definizione degli obiettivi (`locales/it/common.json:2455`).
- **Né presa visione né apertura.** La valutazione non si apre per intero e non si conferma di averla letta. Classe nuova `valutazione-senza-presa-visione`. I riquadri di prestazione e potenziale arrivano e non si mostrano, mentre la pagina /me li mostra (`me/_components/performance-tab.tsx:38-39`).

## I miei indicatori (/me/kpis)

**Chi la usa:** ogni persona (`kpi:read:self`, `db/migrations/000005_auth_foundation.sql:541`).

**Che cosa ci decide:** come sta andando sui propri indicatori, rispetto all'obiettivo e al periodo.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | KPI, codice, direzione, peso, obiettivo assegnato con soglie e periodo, ultima misura con «obiettivo» e data | `me/kpis/page.tsx:43-84`, GET /v1/me/kpis | sé: requisiti della posizione unione bersagli (`modules/me/repository.ts:1573-1584`) | DataTablePanel |

**Giudizio in breve (grave):**
- **Non risponde alla domanda.** Misura e obiettivo stanno affiancati, ma nessuna colonna dice se l'indicatore è in linea, e la direzione (`me/kpis/page.tsx:48`) non entra in nessun calcolo.
- **Due «obiettivi» per riga, di periodi diversi.** Il bersaglio assegnato è quello del periodo più recente (`modules/me/repository.ts:1611`); quello accanto alla misura è registrato con l'ultima misura (`modules/me/repository.ts:1602`). Il periodo della misura esiste nel dato (`db/migrations/000006_user_profiles_and_evidence.sql:302-303`) e la rotta non lo restituisce.
- **Unità e nomi.** L'ultima misura è senza unità (`me/kpis/page.tsx:77`). Il titolo dice «I miei KPI» (`locales/it/ess.json:348`), la voce «I miei indicatori», il conteggio «N obiettivi» (`locales/it/ess.json:350`).
- **Nessun segnale.** Un indicatore sotto la soglia minima non si segnala; il quadro parla d'altro.

## Le mie analisi (/me/analytics)

**Chi la usa:** ogni persona (`user_profile:read:self`, `modules/me/routes.ts:326-329`; `insight:read:self` per lo sviluppo, `modules/me/routes.ts:429-432` e `db/migrations/000214_insight_read_self_permission.sql:38-44`).

**Che cosa ci decide:** dovrebbe dire come sta andando nel complesso e che cosa può fare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | obiettivi (conteggio), competenze (conteggio), valutazione recente, giorni di ferie residui | `me/analytics/page.tsx:43-48`, `modules/me/repository.ts:666-697` | sé | quattro carte |
| Presenze per mese | ore ordinarie e straordinarie | `me/analytics/page.tsx:30-40` e `78-89` | sé, tutta la storia | barre impilate con tabella accessibile |
| Il mio sviluppo | indice di capacità; indice di stabilità con i fattori | `me/analytics/page.tsx:96-156`, GET /v1/me/development (`modules/me/repository.ts:2234-2300`) | sé (ADR-0031) | due carte, tabella dei fattori |

**Giudizio in breve:**
- **Valutazione non comunicata visibile (grave).** «Valutazione recente» legge l'ultima valutazione senza il filtro delle comunicate (`modules/me/repository.ts:675-677`), e il servizio la passa com'è (`modules/me/service.ts:283`). Un voto scritto e non ancora detto arriva alla persona prima del colloquio, contro ADR-0036 §5 che la pagina sorella rispetta (`modules/me/repository.ts:471`).
- **Misure diverse dai calcoli del quadro.** «Obiettivi» conta anche quelli chiusi e annullati (`modules/me/repository.ts:673`); il quadro sulla stessa pagina conta gli aperti (`modules/quadro/lenti.ts:626-630`). Le ferie contano le sole ferie dell'anno (`modules/me/repository.ts:678-684`), il quadro ferie e permessi (`modules/quadro/lenti.ts:608-613`).
- **Un indice che si legge al contrario.** «Indice di stabilità del percorso» (`locales/it/ess.json:830`) è il punteggio di rischio di uscita: più è basso, più il percorso è stabile (`locales/it/ess.json:831`). Il linguaggio dell'allenatore di ADR-0031 c'è, ma il verso inganna. La fascia alta si dice solo con il colore del distintivo (`me/analytics/page.tsx:128`).
- **Errore letto come vuoto.** Se /v1/me/development fallisce, la sezione dice «Nessun punteggio calcolato per te al momento.» (`me/analytics/page.tsx:101-104`).
- **Utile?** Solo in parte. Le presenze per mese e i fattori del punteggio sono la parte buona. I conteggi di obiettivi e competenze non servono a decidere niente, nessun riquadro apre la sua pagina, e mancano confronti (ore contro orario, voto contro il precedente, ferie contro la spettanza).

## Le pagine sorelle insieme (B5): Il mio profilo

| | Dati personali | I miei documenti | Manuale | Il mio faldone | Sicurezza |
|---|---|---|---|---|---|
| natura | scheda della persona | elenco | biblioteca | estratto di tutto | impostazioni |
| ossatura | schede di carte e modulo | DataTablePanel | DataTablePanel | capitoli di tabelle | carte impilate |
| larghezza | **5xl** (`me/profile/page.tsx:237`) | 7xl | 7xl | **nessun limite** (`components/faldone-vista.tsx:223`) | **3xl** (`me/security/page.tsx:424`) |
| sintesi con eccezioni | no | no | no | totali tecnici | no |
| quadro pertinente | no | no | no | no | no |
| titolo contro voce | uguale | uguale | uguale | «Faldone di …» | uguale |
| correzione o azione | sei campi | nessuna | lettura | nessuna | fattori, sessioni, consensi |

**PC-03:** il sottogruppo non è armonico (classe nuova `sottogruppo-mio-profilo-disomogeneo`). Ha cinque ossature, quattro larghezze e nessuna sintesi comune.

**Lo stesso dato in più copie:**
- **I documenti stanno in tre posti.** Sono la scheda «Documenti» del profilo e /me/documents, con la stessa rotta ma colonne diverse, e il capitolo Anagrafica del faldone (`modules/faldone/classi.ts:74`). In nessuno si aprono.
- **«Documenti» vuol dire tre cose.** Sono i file della persona, i contenuti del manuale e i documenti d'identità della Panoramica.

## Le pagine sorelle insieme (B5): I miei risultati

| | Le mie valutazioni | I miei indicatori | Le mie analisi |
|---|---|---|---|
| natura | elenco di giudizi | elenco di misure | cruscotto |
| ossatura | DataTablePanel | DataTablePanel | carte, grafico, tabella dei fattori |
| larghezza | 7xl | 7xl | 7xl |
| sintesi con eccezioni | no | no | conteggi |
| andamento | no | no | solo le ore |
| scala dichiarata | no | soglie sì, raggiungimento no | no |
| filtro delle comunicate | sì | — | **no** |
| titolo contro voce | uguale | **«I miei KPI»** | uguale |
| quadro pertinente | no | no | no |

**PC-03:** il sottogruppo non è armonico (classe nuova `sottogruppo-miei-risultati-disomogeneo`). Due tabulati e un cruscotto, e gli obiettivi personali, il primo dei risultati, stanno fuori, in La mia carriera (`me/career/page.tsx:16`).

**Lo stesso dato in più copie:**
- **Il voto della valutazione sta in quattro posti.** Si legge in /me/performance (solo comunicate), in Le mie analisi (senza filtro), nella pagina /me (`me/_components/performance-tab.tsx:35`, «Voto complessivo», `locales/it/ess.json:79`) e nel faldone (solo comunicate, `modules/faldone/service.ts:188-199`). Porta tre nomi: «Giudizio complessivo», «Voto complessivo», «Valutazione recente».
- **Il rischio di uscita ha tre trattamenti.** Le mie analisi lo mostra come stabilità, La mia carriera come «Rischio di abbandono», il faldone lo nasconde.
- **«Obiettivi» ha tre significati.** È un voto in Le mie valutazioni (`locales/it/ess.json:889`), un conteggio in Le mie analisi (`locales/it/ess.json:820`) e un valore-traguardo in I miei indicatori (`locales/it/ess.json:357`).

## Confronto con il mercato (B6)

Tre ricerche del 2026-12-07. Cito solo ciò che ho letto.

**Dati personali e cedolini.** In Workday la persona cambia da sé indirizzo e contatti d'emergenza dal proprio profilo, e nella scheda Documents vede, scarica e aggiunge i propri documenti (guida dell'Università di Waterloo: https://uwaterloo.ca/workday/sites/default/files/uploads/documents/employee_self_service_guide.pdf). L'elenco dei cedolini ha data, lordo, netto e il comando per vedere e stampare (scheda Harris: https://harriscompany.com/wp-content/uploads/How-to-find-pay-stubs.pdf). Noi elenchiamo i documenti senza aprirli, e indirizzo e IBAN non hanno un passo per la correzione.

**Profilo completo.** SAP SuccessFactors raccoglie nel Full Profile tutti i dati della persona per categorie, con una data «As of» per leggerli com'erano (https://help.sap.com/docs/successfactors-platform/configuring-people-profile/full-profile-of-latest-people-profile). Il faldone è più completo, perché comprende tutte le tabelle. Però è più difficile da leggere: capitoli in ordine alfabetico, intestazioni dai nomi di colonna, e nessuna data di riferimento.

**Valutazioni.** SAP SuccessFactors ha nel profilo le schede Performance Goals, Performance History e Trend Information, con l'andamento di voto, potenziale, competenze e obiettivi (https://help.sap.com/docs/successfactors-performance-and-goals/implementing-and-managing-performance-management/performance-and-goals). Workday permette di aprire le valutazioni concluse e salvarle in PDF (https://workdaytraining.geisinger.org/PDFContent/J143_ReviewViewCompletedReviewEmployees.pdf), e chiede alla persona la presa visione con accordo o disaccordo (https://it.tamus.edu/workdayservices/training/job_aid/complete-performance-review-staff-employee/). Workday lascia anche decidere che la persona veda la valutazione solo a processo concluso, con «View Completed Only» (https://doc.workday.com/admin-guide/en-us/human-capital-management/talent/employee-reviews/employee-review-process/thh1532439326282.html). È la stessa idea di ADR-0036 §5, che Le mie analisi scavalca.

**Indicatori.** Nei testi letti gli obiettivi di SAP hanno stato e scadenza (scheda Performance Goals, stessa fonte). I nostri indicatori hanno l'obiettivo ma non lo stato.

**Manuale del dipendente** (ricerca aggiunta alla chiusura, 2026-12-07). In Workday Help ogni articolo ha categoria, pubblico per ruolo e sede, parole chiave, fino a tre articoli correlati e la domanda alla persona se le è stato utile, e lo si trova anche dall'assistente (https://doc.workday.com/admin-guide/en-us/human-capital-management/hcm-innovation-services/workday-help/knowledge-management/pcp1603232719464.html e https://doc.workday.com/admin-guide/en-us/human-capital-management/hcm-innovation-services/workday-help/knowledge-management/gcw1596141664140.html). Il nostro manuale è un elenco con titolo, tipo e data, senza filtro per tipo, novità, correlati né giudizio di utilità.

**Sicurezza dell'account** (ricerca aggiunta alla chiusura, 2026-12-07). SAP dice alla persona che la sua scelta sul secondo fattore può essere scavalcata dall'amministratore (https://support.sap.com/en/my-support/mfa.html); Workday mostra le sessioni aperte, manda avvisi di sicurezza per posta e chiede due modi di recupero (https://doc.workday.com/user-guide/en-us/workday-central-login-wcl-/future-faq--security-settings.html). Noi abbiamo più canali e le sessioni con il dispositivo in chiaro, ma non diciamo la regola dell'azienda.

**Il punto originale.** Nessuno dei testi letti mostra alla persona i propri punteggi calcolati con i fattori, come fa Il mio sviluppo (ADR-0031). È un vantaggio a patto di sistemare tre cose: il verso dell'indice, la fascia detta in parole e una regola di riservatezza uguale in tutte le pagine.

## Fuori dal perimetro, annotato

- /me/career intitola «Rischio di abbandono» (`locales/it/ess.json:131`) lo stesso punteggio che ADR-0031 vuole detto con il linguaggio dell'allenatore.
- /me/notifications duplica le preferenze di notifica di Sicurezza dell'account.
