---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per SICUREZZA E CONFORMITÀ (Ruoli e permessi, Autenticazione a più fattori, Registro di provenienza, Registro delle righe generate, Privacy, Segnalazioni di illeciti), con la tavola delle pagine sorelle e il confronto con il mercato.
---

# SICUREZZA E CONFORMITÀ — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/` e le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue:
- `data-table-panel.tsx`, `stato-pagina.tsx`, `schede-pagina.tsx` e `person-picker.tsx` sono in `apps/web/src/components/`;
- `lib/quadro-aree.ts` è in `apps/web/src/`;
- `lib/secondo-fattore-tenant.ts`, `lib/scope/` e `config/env.ts` sono in `apps/api/src/`;
- gli schemi `schemas/*.ts` sono in `packages/shared/src/`;
- i testi sono in `apps/web/src/locales/<lingua>/`.

Il gruppo ha tre sottogruppi:

| Sottogruppo | Voci |
|---|---|
| Accessi | Ruoli e permessi, Autenticazione a più fattori |
| Registri | Registro di provenienza, Registro delle righe generate |
| Privacy e segnalazioni | Privacy, Segnalazioni di illeciti |

**La voce di /admin/gdpr.** Il dizionario della barra non ha una chiave `admin_gdpr` (`shell.json:73-79`), quindi la barra usa l'etichetta del registro delle interfacce (`app/(authenticated)/layout.tsx:544-546`). Quell'etichetta è «Privacy», e viene da `db/migrations/000555_le_voci_di_menu_delle_pagine_gia_esistenti_della_sidebar_v7.sql:64`.

Il metro del gruppo è semplice. Chi apre queste pagine deve rispondere a quattro domande:
- chi può fare che cosa, e dove si eccede;
- chi entra con la sola password, e per decisione di chi;
- da dove viene un dato (ADR-0041, invariante I23);
- quali richieste e quali segnalazioni corrono verso un termine di legge.

Fatti che valgono per tutto il gruppo:
- **Il quadro degli insight copre solo una parte del gruppo.**
  - /admin e le sue sottopagine ricadono nell'area «accessi» (`lib/quadro-aree.ts:53`), che ha due lenti: utenze senza ruolo e utenze senza secondo fattore (`quadro/lenti.ts:445-481`). Anche /admin/gdpr ricade lì, quindi non ha nessuna lente sulla privacy.
  - /whistleblowing-console ha l'area «segnalazioni» (`lib/quadro-aree.ts:69`).
  - /provenance e /generated-origins non hanno nessuna area.
- **L'Amministratore tenant è un mandato tecnico** (ADR-0067). L'ADR stesso lascia aperti i suoi permessi RBAC di contenuto (`docs/architecture/adr/0067_amministratore_tenant_fuori_dai_mandati_hr.md:35`), e due pagine li mostrano all'opera:
  - la privacy, perché esporta e cancella i dati personali;
  - la matrice dei ruoli, che li presenta senza segnalarli.
- **Il secondo fattore di RTL è spento dal 1/12 per decisione di Enzo.** Non è un difetto e nessun verdetto lo tratta come tale. I verdetti giudicano un'altra cosa: la pagina non dice né lo stato effettivo né chi l'ha deciso.

## Ruoli e permessi — /admin/roles

**Chi la usa.** Chi ha `role_matrix:read`, cioè TENANT_ADMIN, SECURITY_ADMIN e PLATFORM_ADMIN. La voce lo chiede in `db/migrations/000467_le_voci_di_menu_chiedono_il_permesso_della_loro_pagina.sql:1-24`, la rotta in `auth/routes.ts:388`. La coda degli atti di mandato si vede solo con `role:assign` (`_components/mandate-acts-queue.tsx:32`).

**Che cosa dovrebbe decidere.** Che cosa può fare ogni ruolo, chi lo tiene, dove un ruolo eccede il modello dei ruoli, quali atti di mandato approvare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Atti di mandato | persona, atto, ruolo, motivo, revisione, chi propone e quando | `mandate-acts-queue.tsx:88-114` | azienda di chi guarda | tabella a mano, Approva e Rifiuta |
| Matrice | un permesso per riga («Area · azione»), una colonna per ruolo, spunta o puntino | `admin/roles/page.tsx:107-153`; `auth/repository.ts:726-733` | catalogo della piattaforma | tabella a mano text-xs, scorrimento orizzontale |
| Deleghe | delegante, delegato, oggetto, periodo, comandi, stato | `deleghe-amministrazione.tsx:147-162` | azienda, fino a 200 | modulo aperto e tabella comune |

Giudizio in breve:
- **Il dato non è vero.** La matrice legge le concessioni senza filtrare i ritiri (`auth/repository.ts:726-733`), mentre l'autorizzazione li esclude (`auth/cache-loader.ts:69-70`). Così un permesso ritirato resta «concesso» a video. Due esempi: gdpr:erase alla Responsabile HRMS (000423) e i ritiri a TENANT_ADMIN (000495). È il rilievo più serio del sottogruppo.
- **Non risponde alla sua domanda.** Nessuna frase dice che cosa fa un ruolo, e nessun segnale mostra dove un ruolo eccede. Per esempio, l'Amministratore tenant tiene ancora gdpr:read, gdpr:export e gdpr:erase (`000210_tenant_admin_permission_allowlist.sql:115-118`).
- **La matrice non regge la lettura.** Ha circa 23 colonne in orizzontale, senza pagine, ricerca né scelta dei ruoli. Le deleghe stanno sotto tutte le righe. Le tre sezioni dovrebbero essere tre schede.
- Le parole non tornano:
  - «permessi» qui sono diritti d'accesso, mentre nel glossario sono ore di assenza (`common.json:2439`);
  - il ruolo della Direzione HR compare con la sigla «HRMS»;
  - il diniego nomina solo la piattaforma, ma la pagina la aprono anche ruoli del tenant (`admin.json:830`).
- Approva un atto e Registra una delega partono senza conferma. Solo la revoca chiede conferma.
- Buono: la coda dice chi propone, quando, e la data di revisione (`mandate-acts-queue.tsx:110-114`). Buoni anche i nomi accessibili delle celle e i codici tecnici tenuti negli attributi `data-`.

## Autenticazione a più fattori — /admin/mfa-policy

**Chi la usa.** PLATFORM_ADMIN e TENANT_ADMIN (`db/migrations/000104_mfa_policy_permissions_seed.sql:22`), e SECURITY_ADMIN (`db/migrations/000425_r7_security_admin.sql:41-52`).

**Che cosa dovrebbe decidere.** Se il secondo fattore è richiesto, per quali ruoli e in quale azienda, e chi ne è esentato e fino a quando.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | «N attive su M tenant» | `mfa-policy/page.tsx:295-305` | aziende lette fino a 200 | distintivo |
| Regole per azienda | nome dell'azienda, Attiva/Disattiva, ruoli in ambito con il codice grezzo | `mfa-policy/page.tsx:84-160`, `mfa-policy/page.tsx:336-346` | tutte per la piattaforma, la propria per il tenant | elenco a righe con comandi in riga |
| Esenzioni | «Cognome, Nome», stato, motivo, scadenza, autore | `mfa-policy/page.tsx:216-249`; `mfa-policy/repository.ts:123-127` | tutte le aziende per la piattaforma, senza colonna Azienda | elenco a righe, Spegni |

Giudizio in breve:
- **Mostra la configurazione, non ciò che vale.** Al login il secondo fattore si chiede solo se sono accesi tre interruttori insieme (`auth/service.ts:474`):
  - quello globale, spento in produzione (`config/env.ts:230-236`);
  - quello per azienda di ADR-0050 D9 (`lib/secondo-fattore-tenant.ts:32-50`);
  - la regola dell'azienda.

  La pagina legge solo la regola. Promette «dovranno configurarne uno al prossimo accesso» (`admin.json:1788`) e non dice chi ha deciso né quando, perché lo schema non porta l'autore (`schemas/mfa-policy.ts:15-23`).
- **Il segnale non conosce la decisione.** La lente delle persone senza secondo fattore rimanda qui e dice «va attivato» (`quadro/lenti.ts:463-481`). Non cita la decisione, e la pagina di arrivo non mostra quelle persone.
- **I ruoli sono scritti a mano.** La pagina ne elenca 8 con il codice grezzo (`mfa-policy/page.tsx:15-25`), mentre il server ne conosce di più (`schemas/role-codes.ts:11-40`). Se l'elenco delle aziende non si legge, l'etichetta diventa l'identificativo dell'azienda (`mfa-policy/page.tsx:288-293`). Può succedere al SECURITY_ADMIN, che non ha tenant:read: va misurato.
- «Disattiva» si legge come un comando. Per un solo concetto ci sono tre nomi: più fattori, due passaggi, secondo fattore. A video restano «Policy» e «tenant». La larghezza è `max-w-4xl` contro `max-w-7xl` delle sorelle.
- Salva, cioè l'obbligo per un'intera azienda, e Spegni partono senza conferma.
- Buono: le due schede nell'indirizzo, le esenzioni con motivo, autore e scadenza, e di default solo quelle attive.

## Registro di provenienza — /provenance

**Chi la usa.** Chi ha `provenance:read`:
- PLATFORM_ADMIN e TENANT_ADMIN (`db/migrations/000171_provenance_permission_seed_and_ui.sql:13-20`);
- PLATFORM_OPERATOR (`000422_r9_platform_operator_e_sales.sql:67`);
- DATA_STEWARD (`000449_r6b_data_steward.sql:13`).

Il DPO non lo ha, eppure la pagina si presenta come audit dell'art. 22 (`admin.json:1861`).

**Che cosa dovrebbe decidere.** Da dove viene un dato, se è nativo, importato o ibrido (ADR-0041), quanto è affidabile e che cosa è in conflitto da risolvere.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | righe, confidenza media, % approvate, % assistite, in conflitto | `provenance/page.tsx:81-91` | azienda di chi guarda; tutte per la piattaforma | cinque riquadri |
| Per tabella | tabella in parole, totale, confidenza media, valide, conflitti più respinte | `provenance/page.tsx:93-99` | come sopra | tabella comune |
| Righe | tabella di destinazione, tabella d'origine, confidenza, marcatori, stato | `provenance/page.tsx:42-58`, `provenance/repository.ts:74-80` | come sopra | tabella paginata dal server, filtro per stato |

Giudizio in breve:
- **È un tabulato tecnico, non una risposta.** La domanda dell'invariante I23 è se un dato è nativo, importato o ibrido. Il glossario la definisce (`common.json:2415`), ma la pagina non la usa.
- **I campi che servono arrivano e si perdono.** Sistema d'origine, corsa d'importazione, data e chi ha approvato arrivano dall'API e non si mostrano (`schemas/provenance.ts:14-33`). Dei filtri dell'API la pagina offre solo lo stato (`schemas/provenance.ts:36-45`).
- **«In conflitto» ha due conti.** Il riquadro conta i soli conflitti (`provenance/page.tsx:89`), la colonna somma conflitti e respinte (`provenance/page.tsx:98`).
- Le parole tecniche restano:
  - termini inglesi nella descrizione (Lineage, record, mapping, AI-Act);
  - «Conf. media» abbreviato;
  - lo stato della singola riga al plurale («Valide»).
- Mancano la tendenza, il segnale degli agenti e la colonna Azienda per la piattaforma.
- Buono: la paginazione dal server, i nomi delle tabelle in parole (`provenance/page.tsx:34-40`) e lo stato in coda.

## Registro delle righe generate — /generated-origins

**Chi la usa.** Gli stessi di /provenance, perché la voce chiede `provenance:read` (`db/migrations/000322_voce_di_menu_del_registro_origini.sql:51`).

**Che cosa dovrebbe decidere.** Quanto di un'azienda è ancora inventato (`schemas/generated-origins.ts:5-7`), quali righe confermare o sostituire, e da quale versione di quale fascicolo vengono.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Avviso | «il registro è vuoto, e questo non è un guasto» | `generated-origins/page.tsx:149-159` | — | testo |
| Riquadri | righe, generate, confermate, sostituite, tabelle | `generated-origins/page.tsx:101-118` | azienda di chi guarda; tutte per la piattaforma | cinque riquadri |
| Per tabella | nome tecnico della tabella, totale, generate, confermate, sostituite | `generated-origins/page.tsx:120-136` | come sopra | tabella comune |
| Righe | tabella, identificativo della riga, ragione, data, stato | `generated-origins/page.tsx:50-81` | come sopra | tabella paginata dal server, filtro per stato |

Giudizio in breve:
- **Non mantiene ciò che promette.** La descrizione promette «da quale versione di quale fascicolo» (`admin.json:2255`). La versione arriva in ogni riga (`schemas/generated-origins.ts:36`) e la pagina non la mostra. Scarta anche la corsa che ha sostituito la riga e la data del cambio di stato.
- **I numeri non dicono quanto.** Sono conteggi assoluti, senza la quota sulle righe vere di ogni tabella.
- **La riga resta un codice.** Il nome della tabella è tecnico e la riga è un identificativo (`generated-origins/page.tsx:54-59`): la persona o la posizione generata non si legge e non si apre.
- Buono:
  - lo zero dichiarato «non un guasto»;
  - la paginazione dal server;
  - un flusso vero che alimenta il registro (`approvals/effects/tenant-blueprint-application.ts:154-160`, `approvals/effects/tenant-import-run.ts:263-272`).

## Privacy — /admin/gdpr

**Chi la usa.** Chi ha `gdpr:read` (`db/migrations/000555_le_voci_di_menu_delle_pagine_gia_esistenti_della_sidebar_v7.sql:64`):
- PLATFORM_ADMIN, TENANT_ADMIN e HRMS_MANAGER (`db/migrations/000186_gdpr_tooling.sql:120-126`), con gdpr:erase ritirato alla Responsabile HRMS (000423);
- il DPO (`000423_r2_dpo_nucleo_gdpr.sql:47-53`).

La corsa di conservazione è della sola piattaforma (000471).

**Che cosa dovrebbe decidere.** Quali richieste degli interessati sono aperte e quando scadono, perché il GDPR dà un mese (art. 12). Poi: esportare o cancellare i dati di una persona, applicare i termini di conservazione, sapere quali dati si trattano e su quale base.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| I dati di una persona | selettore della persona, Esporta, Prova la cancellazione, esito per tabella con nomi fisici, conferma scritta | `admin/gdpr/page.tsx:33-98` | persone della propria azienda (`gdpr/service.ts:47-53`) | modulo aperto in testa |
| Conservazione | prova e applicazione, righe per tabella con nomi fisici | `admin/gdpr/page.tsx:100-140` | solo piattaforma | modulo |
| Registro delle richieste | tipo, data, stato; ultime 50 | `admin/gdpr/page.tsx:151-170`; `gdpr/repository.ts:388-396` | azienda di chi guarda | elenco a mano |
| Mappa dei dati | per classe: titolo della tabella, riferimento, strategia, giorni | `admin/gdpr/page.tsx:171-201` | piattaforma | elenco a mano, nomi tecnici a richiesta |

Giudizio in breve:
- **Le scadenze di legge non esistono nel modello.** Il «registro delle richieste» contiene operazioni eseguite (esportazione, cancellazione, conservazione) e non richieste degli interessati (`schemas/gdpr.ts:190-201`). Senza data di ricezione e scadenza, la pagina non può dire quali richieste aspettano né quali sono in ritardo.
- **La conservazione si scrive e non si rilegge.** La corsa si registra senza azienda (`gdpr/service.ts:196`), mentre il registro legge solo l'azienda di chi guarda (`gdpr/repository.ts:393`). La pagina promette che «ogni corsa resta nel registro» (`admin/gdpr/page.tsx:11`) e non è vero.
- **Un mandato tecnico tratta dati personali.** L'Amministratore tenant esporta e cancella i dati personali di chiunque nella sua azienda (000186, 000210), contro ADR-0067.
- **Gli errori parlano male.**
  - Un errore del registro diventa «Nessuna richiesta registrata» (`admin/gdpr/page.tsx:167`).
  - Il rifiuto di cancellare una persona ancora attiva diventa «Operazione non riuscita. Riprova.».
  - La mappa non ha stati di caricamento né d'errore.
- Il registro non dice chi ha esportato i dati di chi. La mappa scarta la base giuridica (`schemas/gdpr.ts:49`). Il titolo «Dati personali (GDPR)» non è la voce «Privacy».
- Buono:
  - la cancellazione passa sempre da una prova, con le righe per tabella e la parola scritta (`admin/gdpr/page.tsx:76-92`);
  - i comandi compaiono secondo il permesso;
  - i nomi fisici della mappa si vedono solo a richiesta.

## Segnalazioni di illeciti — /whistleblowing-console

**Chi la usa.** Il solo WHISTLEBLOWING_CUSTODIAN (`db/migrations/000181_whistleblowing.sql:11-17`, `000181_whistleblowing.sql:53-58`). Nessun mandato tecnico o HR la legge, e l'assistente ne è escluso (`apps/agent-gateway/src/concetti-esclusi.ts:49-50`).

**Che cosa dovrebbe decidere.** Quali segnalazioni aspettano l'avviso di ricevimento (7 giorni) o il riscontro (3 mesi, D.Lgs. 24/2023), a chi assegnarle e che cosa rispondere a chi ha segnalato.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | «N segnalazioni» | `whistleblowing-console/page.tsx:164-173` | tutte le segnalazioni della piattaforma | distintivo |
| Elenco | codice di tracciamento, categoria, oggetto, data d'invio, stato | `whistleblowing-console/page.tsx:109-131`; `whistleblowing/repository.ts:85-88` | nessun filtro di azienda | tabella comune, 25 righe per pagina |
| Dettaglio | oggetto, testo, contatto; stato, messaggio pubblico, note interne | `whistleblowing-console/page.tsx:200-304` | la segnalazione scelta | carta sotto la tabella con il modulo |

Giudizio in breve:
- **Il canale non ha l'azienda.**
  - Una segnalazione dal canale pubblico nasce senza azienda (`whistleblowing/service.ts:49`).
  - L'elenco le legge tutte, senza filtro (`whistleblowing/service.ts:66-69`).
  - Quindi il custode di un'azienda legge le segnalazioni di ogni azienda della piattaforma.

  L'isolamento dai mandati regge, quello fra aziende (invariante I5) no.
- **Il quadro non vede ciò che l'elenco mostra.** La lente delle segnalazioni aperte filtra per l'azienda di chi guarda (`whistleblowing/repository.ts:131-144`, `quadro/service.ts:47`) e non conta mai quelle del canale pubblico. Può scrivere «Nessuna segnalazione aperta» mentre l'elenco ne mostra.
- **I termini di legge mancano.** Nel modello non c'è né l'avviso di ricevimento né la scadenza (`schemas/whistleblowing.ts:73-86`). La lente misura 30 giorni e non ha azione. Il custode non vede che cosa è in ritardo, e nemmeno l'assegnatario o la storia dei passi.
- Il codice di tracciamento è la prima colonna. Il dettaglio si apre sotto la tabella. Salva manda il messaggio pubblico al segnalante senza conferma.
- Buono:
  - l'isolamento dai mandati;
  - il cancello lato client con un diniego leggibile;
  - la sola lettura per chi non gestisce;
  - lo stato in coda;
  - la tabella comune con pagine.

## Le pagine sorelle insieme (B5)

| | Ruoli e permessi | Autenticazione a più fattori | Registro di provenienza | Registro delle righe generate | Privacy | Segnalazioni di illeciti |
|---|---|---|---|---|---|---|
| sottogruppo | Accessi | Accessi | Registri | Registri | Privacy e segnalazioni | Privacy e segnalazioni |
| natura | matrice con coda e deleghe | regole ed esenzioni | sintesi e registro | sintesi e registro | comandi, registro, mappa | coda con dettaglio |
| componente | tabella a mano text-xs, tabella comune per le deleghe | elenchi a righe | tabella comune | tabella comune | elenchi a mano | tabella comune |
| larghezza | `max-w-7xl` | `max-w-4xl` | `max-w-7xl` | `max-w-7xl` | `max-w-7xl` | `max-w-7xl` |
| pagine | no (matrice intera, deleghe ≤200) | no | server | server | no (ultime 50) | 25 per pagina nel browser |
| filtri | nessuno | attive o tutte | stato | stato | nessuno | nessuno |
| filtri nell'indirizzo | — | solo la scheda | no | no | — | no |
| schede | no | sì | no | no | no | no |
| sintesi in testa | conteggio | conteggio | cinque riquadri | cinque riquadri | no | conteggio |
| nomi delle tabelle | — | — | in parole | tecnici | tecnici negli esiti | — |
| titolo contro voce | uguale | uguale | uguale | uguale | «Dati personali (GDPR)» / «Privacy» | uguale |
| chi ha fatto che cosa | no | solo per le esenzioni | no | no | no | no |
| colonna Azienda per la piattaforma | — | no | no | no | — | — |
| scritture senza conferma | Approva, Registra | Salva, Spegni | — | — | Esporta | Salva |

**PC-03, Accessi.** Le due sorelle non si somigliano:
- tre stili di tabella nella prima pagina, elenchi a righe nella seconda;
- due larghezze;
- schede solo nella seconda.

**PC-03, Registri.** Le due pagine hanno la stessa ossatura: riquadri, sintesi per tabella, righe paginate, filtro per stato. Le distingue il nome delle tabelle, in parole nella prima e tecnico nella seconda. È il sottogruppo più armonico del gruppo.

**PC-03, Privacy e segnalazioni.** Le due pagine sono diverse fra loro: elenchi a mano senza pagine contro la tabella comune. Le accomuna un vuoto: nessuna delle due porta nel modello la scadenza di legge che la governa, cioè un mese per gli interessati e 7 giorni o 3 mesi per le segnalazioni.

Tre rilievi attraversano il gruppo:
- **Ciò che si mostra non è ciò che vale.** La matrice mostra concessioni già ritirate. La regola del secondo fattore si mostra come vigente senza esserlo. La lente delle segnalazioni dice «nessuna aperta» mentre l'elenco ne ha.
- **Non si vede chi ha fatto che cosa**, salvo le esenzioni del secondo fattore. Sono pagine di sicurezza e di conformità, dove l'autore e la data sono il dato principale.
- **Le scritture partono senza conferma** in quattro pagine su sei.

## Confronto con il mercato (B6)

Tre ricerche per il gruppo, fatte il 2026-12-07. Si cita solo ciò che si è letto.

**Accessi.** SAP SuccessFactors, Role-Based Permissions.
- La KBA 2321200, pubblicata il 2026-08-26, descrive gli strumenti per capire un permesso (https://userapps.support.sap.com/sap/support/knowledge/en/2321200):
  - User Role Search e RBP Troubleshooting mostrano quale ruolo concede un permesso su una persona bersaglio;
  - si possono confrontare due utenti;
  - il rapporto «Permission to User» e il Check Tool completano l'analisi.
- Lo strumento di diagnosi ha «Compare Roles» (https://help.sap.com/docs/successfactors-platform/using-role-based-permissions/role-based-permissions-troubleshooting-tool).
- Il corso SAP Learning sulla sicurezza RBP cita i rapporti User to Role e Permission Roles, il «RBP Role Change Report» su chi ha cambiato i ruoli, e la storia delle modifiche (https://learning.sap.com/courses/sap-successfactors-platform-administration/managing-security-using-sap-successfactors-role-based-permissions-rbp_da7298d2-af03-40f1-af0c-e60f9370f80b).
- Per il secondo fattore non ho letto una pagina di mercato dedicata. Il confronto si regge sul General Audit di SAP, che registra accessi ed esportazioni, e sulla storia dei ruoli.
- La nostra matrice non risponde a «chi può fare X su Y e perché», non confronta e non ha storia. La pagina del secondo fattore non mostra né lo stato effettivo né gli accessi.

**Registri.** SAP SuccessFactors, Data Protection and Privacy.
- Il Change Audit dice chi ha cambiato che cosa e quando, anche per importazioni e API (https://help.sap.com/docs/successfactors-platform/implementing-and-managing-data-protection-and-privacy/change-audit).
- I nostri due registri non mostrano né chi né quando:
  - la provenienza scarta la corsa d'importazione e l'approvatore;
  - le righe generate scartano la versione del fascicolo e la corsa che le ha sostituite.

**Privacy.** SAP SuccessFactors Data Protection and Privacy (https://help.sap.com/docs/successfactors-platform/implementing-and-managing-data-protection-and-privacy) ha:
- Data Purge, Data Blocking, Change Audit, Read Audit, General Audit, Information Report e Consent Agreements;
- tempi di conservazione per paese o persona giuridica e per stato dell'utente (Data Retention Time Management, …/data-retention-time-management);
- una richiesta di cancellazione che va in approvazione, con rapporto di anteprima, approva o rifiuta, numero minimo di approvatori e blocchi legali (…/data-purge-use-cases);
- un rapporto per persona, col nome, in PDF e CSV (…/downloading-information-report).

La nostra pagina ha l'anteprima della cancellazione, che è buona. Mancano le richieste come oggetto con scadenza, l'approvazione, la conservazione per paese e il nome della persona nel registro.

**Segnalazioni.** Tre prodotti dedicati:
- **preeco** traccia da sé i termini di 7 giorni e 3 mesi, avvisa 14 giorni prima, mette in evidenza le segnalazioni non assegnate e ha una colonna della scadenza (https://www.preeco.de/en/products/preeco-whistleblower/preeco-whistleblower-report-management).
- **GlobalSuite** manda l'avviso automatico, dà allarmi prima della scadenza, tiene «uno spazio per azienda nello stesso canale» e una traccia completa (https://www.globalsuitesolutions.com/whistleblowing-channel/).
- **EthicsPortal** ha assegnazione, priorità e una traccia di sola aggiunta (https://ethicsportal.eu/product).

La nostra console non ha scadenze, assegnazione visibile, storia dei passi né spazio per azienda.
