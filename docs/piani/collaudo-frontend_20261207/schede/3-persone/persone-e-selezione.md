---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per GESTIONE DELLE PERSONE › Persone e Selezione (Persone, Panoramica della selezione, Richieste di assunzione, Annunci, Candidati, Colloqui, Offerte, Candidature interne, Mobilità interna, Abbinamento interno), con la tavola delle pagine sorelle e il confronto con il mercato.
---

# GESTIONE DELLE PERSONE › Persone e Selezione — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue: `data-table-panel.tsx`, `stato-pagina.tsx`, `schede-pagina.tsx`, `quadro-insight.tsx` e `nome-persona.tsx` sono in `apps/web/src/components/`; `lib/recruiting.ts`, `lib/quadro-aree.ts` e `lib/menu-albero.ts` in `apps/web/src/`; `scope/recruiting.ts`, `scope/resolver.ts` e `scope/mask.ts` in `apps/api/src/lib/`; i testi in `apps/web/src/locales/<lingua>/`.

Il metro del gruppo: chi apre «Persone» cerca chi lavora, dove e da quando; chi apre la Selezione deve vedere dove si blocca il lavoro (richieste ferme, candidature ferme, offerte senza risposta) e quanto ci mette a coprire un posto. In RTL ogni assunzione dei 36 mesi viene da una selezione e ogni cambio di posizione da una selezione interna, salvo il riordino del 2025-03-01 (`db/seeds/storia36/14_selezione.sql:13-27`): la storia c'è, e queste pagine non la mostrano.

Un fatto vale per tutte le pagine della Selezione. L'area «selezione» del quadro degli insight (`lib/quadro-aree.ts:48`, che vale anche per le sottopagine, `lib/quadro-aree.ts:81`) ha una sola lente, le selezioni aperte e quelle oltre 60 giorni (`quadro/lenti.ts:404-422`). La lente conta senza dire quali, e per chi guida una catena non gira (`quadro/lenti.ts:409`, `$2::uuid[] IS NULL`). Il quadro scrive comunque «Nessuna anomalia: N verifiche fatte» (`quadro-insight.tsx:94-101`). Il cockpit dei ruoli calcola già cinque indicatori della selezione con le soglie (età delle richieste, posti scoperti da oltre 90 giorni, tempo di copertura, accettazione delle offerte, candidature in corso: `db/migrations/000528_le_fondamenta_del_cockpit_dei_ruoli_ghost.sql:575-599, 766-770`, `cockpit/repository.ts:591-595`). Nessuna pagina della Selezione li usa.

## Persone — /users

Chi la usa: chi ha `user:read` (`users/routes.ts:31-41`; la voce è `requires_admin`, `db/migrations/000050_sys_ui_interfaces_registry.sql:85`). Il server restringe alla catena di chi guarda (`users/service.ts:83-97`). Che cosa dovrebbe decidere: chi lavora nel mio perimetro, chi entra, chi esce, chi è senza posizione.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | titolo «Utenti», «N persone» | `users/page.tsx:131-140` | tenant, catena o sé | DataTablePanel |
| Filtri | tipo di utenza (persone, utenze di servizio, titolari segnaposto, tutte), tenant per chi vede tutto | `users/page.tsx:156-190` | — | due select |
| Elenco | «Cognome, Nome» con il tipo, posizione e unità, sede, tenant, stato | `users/page.tsx:71-129`, `users/repository.ts:107-125, 147` | come sopra | tabella paginata dal server |

Giudizio in breve:
- È la vecchia pagina di amministrazione delle utenze messa sotto la voce «Persone». Il filtro parla di tipi di utenza, il titolo dice «Utenti» e il quadro apre solo le lenti di accesso (`lib/quadro-aree.ts:58`).
- «N persone» comprende gli ex dipendenti. La pagina non chiede mai lo stato (`users/page.tsx:62-69`) e chi esce resta con l'utenza DEACTIVATED (`db/seeds/storia36/15_uscite.sql:25`). È il rilievo più serio sul dato.
- Tre lenti delle persone mandano a /users: persone senza posizione, contratti in scadenza e fuori CCNL (`quadro/lenti.ts:230, 246, 598`). Qui però non compaiono, e l'elenco non ha un filtro che mostri quelle persone.
- Mancano la ricerca per nome e il filtro di stato, che l'API offre (`users/repository.ts:107-118`). Mancano data di ingresso, contratto e responsabile.
- Buona la base: paginazione del server, «Cognome, Nome», stato colorato, perimetro di catena.

## Panoramica della selezione — /recruiting

Chi la usa: la Direzione HR, il recruiter e il capo che assume (voce con `requisition:read`, `db/migrations/000406_il_recruiting_ha_una_voce_di_menu.sql:44-45`). Il perimetro è il tenant per i mandati HR e il RECRUITER, il sotto-albero per il capo che assume (`scope/recruiting.ts:23-27, 37-53`). Che cosa dovrebbe decidere: dove si blocca la selezione e che cosa sbloccare.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | richieste aperte (OPEN e APPROVED), annunci pubblicati, candidature | `recruiting/page.tsx:128-157`; i primi due contati nel browser su al più 200 righe (`lib/recruiting.ts:103, 112`) | perimetro di selezione | tre numeri senza confronto |
| Tavola | candidature in sette stadi, compresi Assunto, Respinto e Ritirato | `recruiting/page.tsx:169-193`, `lib/recruiting.ts:41-43, 130` | come sopra | tavola a colonne con trascinamento |

Giudizio in breve:
- Tre contatori senza tempi, confronto né tendenza: «Candidature» è il totale di sempre, «Richieste aperte» comprende le approvate. La lente del quadro sulla stessa pagina conta «aperte» le sole OPEN.
- Il trascinamento scrive subito, anche su «Assunto». Su «Respinto» fallisce sempre, perché il server vuole il motivo (`candidate-applications/service.ts:147-151`) e la pagina manda il solo stadio (`recruiting/page.tsx:50-53`).
- La tavola tiene al più 200 candidature, accumula quelle chiuse dei 36 mesi e tace se ne mancano.
- Se cade la chiamata delle richieste, il riquadro vale 0 (`recruiting/page.tsx:126-128`).
- È la pagina dove gli indicatori del cockpit della selezione renderebbero di più.

## Richieste di assunzione — /recruiting/requisitions

Chi la usa: come la panoramica; scrive chi ha `requisition:manage` (`recruiting/requisitions/page.tsx:51`). Che cosa dovrebbe decidere: quali richieste approvare, quali sono ferme.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Modulo | codice scritto a mano, posizione come «titolo (codice)», posti, motivo, inizio previsto, note | `recruiting/requisitions/page.tsx:91-152` | — | modulo aperto fra titolo ed elenco |
| Elenco | posizione con il codice della richiesta, posti, motivo, stato con la select accanto | `recruiting/requisitions/page.tsx:154-206` | perimetro di selezione (`job-requisitions/service.ts:57-66`) | tabella a mano, al più 200 righe |

Giudizio in breve:
- Un registro, non una coda. Apertura, inizio previsto, chiusura e note arrivano dall'API e non si vedono (`job-requisitions/repository.ts:39-57`). Nessuna colonna dice da quanti giorni la richiesta è aperta né chi deve approvarla.
- L'approvazione è una voce della select, scritta senza conferma e senza vedere la richiesta intera.
- Il modulo di creazione occupa il primo schermo; il codice si inventa a mano (segnaposto «REQ-2026-001»).
- Il titolo «Richieste di personale» non è il nome della voce. Gli errori di scrittura sono il messaggio del server con l'accento apostrofato («esiste gia'», `job-requisitions/service.ts:92-94`).

## Annunci — /recruiting/postings

Chi la usa: come le richieste. Che cosa dovrebbe decidere: quali annunci pubblicare, quali scadono, quali non attirano candidature.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Modulo | richiesta come «codice · posizione», codice a mano, titolo, descrizione, visibilità (predefinita «Interno»), sede, scadenza | `recruiting/postings/page.tsx:100-152` | — | modulo aperto |
| Elenco | titolo con il codice, «Richiesta» (che mostra la posizione), visibilità, stato con la select | `recruiting/postings/page.tsx:154-208` | perimetro di selezione | tabella a mano, al più 200 righe |

Giudizio in breve:
- Sta sotto «Selezione esterna», ma elenca anche gli annunci interni, e il modulo propone «Interno» come scelta predefinita (`recruiting/postings/page.tsx:49`).
- Scegliere «Pubblicato» manda subito l'annuncio pubblico sulla vetrina (`public-job-postings/repository.ts:46-47`), senza conferma.
- La colonna «Richiesta» mostra il titolo della posizione. Pubblicazione, scadenza e sede arrivano e non si vedono (`schemas/job-postings.ts:41-43`). Non si vede quante candidature ha ricevuto un annuncio.

## Candidati — /recruiting/candidates

Chi la usa: chi ha `candidate:read`; scrive chi ha `candidate:write`. Che cosa dovrebbe decidere: chi è pronto per il passo dopo, chi aspetta da troppo, chi va cancellato per il consenso scaduto.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Schede | attivi, assunti, altri, nuovo | `recruiting/candidates/page.tsx:198-253`; conteggi nel browser (`:203`) | perimetro di selezione (`candidates/service.ts:67-76`) | schede nell'indirizzo |
| Carte | «Cognome, Nome», comando di posta, telefono, stato, provenienza, consenso, candidature come «stadio · data», scelta dell'annuncio | `recruiting/candidates/page.tsx:109-187` | come sopra | carte su due colonne, al più 200 |

Giudizio in breve:
- Le carte sono una rubrica. Non dicono lo stadio più avanzato né i giorni di attesa, e il collegamento della candidatura non nomina l'annuncio.
- La scadenza della conservazione (GDPR) arriva e non si vede (`schemas/candidates.ts:62`).
- La descrizione dice «persone che non sono (ancora) in azienda», ma l'elenco comprende i candidati di provenienza «Interna».
- Lo stadio APPLIED si chiama «Candidato», quindi sulla carta di un candidato si legge «Candidato · data».
- Buono: schede nell'indirizzo, modulo del nuovo in una scheda, posta dietro un comando.

## Colloqui — /recruiting/interviews

Chi la usa: chi ha `interview:feedback` (`recruiting/interviews/page.tsx:32`; voce in `db/migrations/000543_le_voci_di_colloqui_offerte_previsioni_e_livelli_gerarchici.sql:61`). Che cosa dovrebbe decidere: quali colloqui ho questa settimana, quali aspettano la valutazione.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Filtri e conteggio | tipo, stato, «n colloqui su N» | `recruiting/interviews/page.tsx:59-77` | perimetro di selezione (`interviews/service.ts:53-62`) | select nello stato della pagina |
| Elenco | candidato, annuncio, tipo, data e ora, durata, sede, stato | `recruiting/interviews/page.tsx:82-116` | come sopra | tabella a mano, al più 200 |

Giudizio in breve:
- Mancano intervistatore ed esito (`schemas/interviews.ts:51-63`): la coda delle valutazioni non esiste.
- L'ordine per data decrescente mette in cima i colloqui programmati più lontani e in fondo quelli di domani.
- Se la candidatura non è fra le 200 lette, il nome diventa «Apri la candidatura».
- «Prima valutazione» è insieme un tipo di colloquio e uno stadio.

## Offerte — /recruiting/offers

Chi la usa: chi ha `offer:manage` (`job-offers/routes.ts:32`), cioè mandati HR, RECRUITER, piattaforma e TENANT_ADMIN (`db/migrations/000427_r10_permessi_recruiting_granulari.sql:94-99`, `db/migrations/000210_tenant_admin_permission_allowlist.sql:297`). Che cosa dovrebbe decidere: quali offerte aspettano risposta e da quanto, quante sono accettate.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Filtro e conteggio | stato, «n offerte su N» | `recruiting/offers/page.tsx:59-70` | tenant intero, senza catena (`job-offers/service.ts:83-92`) | select |
| Elenco | candidato, annuncio, importo lordo annuo, contratto, inizio, inviata, risposta, stato | `recruiting/offers/page.tsx:75-115` | come sopra | tabella a mano, ordine per cognome |

Giudizio in breve:
- Il rilievo di riservatezza del gruppo. L'importo si maschera solo sotto il mandato di piattaforma (`job-offers/service.ts:76-79`, `scope/mask.ts:82-91`) e la voce non ha classe di dato (`db/migrations/000543_le_voci_di_colloqui_offerte_previsioni_e_livelli_gerarchici.sql:84-90`). Il TENANT_ADMIN, mandato tecnico senza ruolo sui contenuti HR (ADR-0067), legge quindi gli importi offerti in tutto il tenant.
- Le offerte in attesa non vengono prima e non dicono da quanti giorni aspettano. Il tasso di accettazione, che il cockpit calcola, non c'è.

## Candidature interne — /recruiting/internal-candidates

Chi la usa: chi ha `career_succession:read` (voce in `db/migrations/000545_le_voci_del_ciclo_di_vita_della_selezione_interna_e_dell_organico.sql:52`, classe EVALUATION). Che cosa dovrebbe decidere: quali obiettivi di carriera rivedere, chi è pronto per una posizione scoperta.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Posizioni obiettivo | persona, posizione obiettivo, unità, titolare attuale («Vacante»), orizzonte, revisore, stato | `recruiting/internal-candidates/page.tsx:93-127` | perimetro organizzativo (`user-target-positions/service.ts:53-54`) | tabella a mano, al più 200 |
| Candidature agli annunci | candidature dei candidati di provenienza interna | `recruiting/internal-candidates/page.tsx:135-213` | perimetro di selezione | due letture da 200 unite nel browser |

Giudizio in breve:
- Il nome copre due cose: gli obiettivi di carriera e le candidature agli annunci. Il conteggio della prima scheda dice «candidature» e conta obiettivi.
- L'unione nel browser scarta in silenzio le candidature dei candidati non letti (`recruiting/internal-candidates/page.tsx:168`).
- Da quando un obiettivo aspetta la revisione non si vede (`schemas/user-target-positions.ts:47`).
- Manca la somiglianza del profilo, che l'Abbinamento interno calcola.
- «Vacante» qui, «Scoperta» in Posizioni.

## Mobilità interna — /recruiting/internal-mobility

Chi la usa: chi ha `user:list` (`lifecycle/routes.ts:26-27`; voce in `db/migrations/000545_le_voci_del_ciclo_di_vita_della_selezione_interna_e_dell_organico.sql:53`). Che cosa dovrebbe decidere: quanto la selezione interna copre i posti, e fra quali unità si muovono le persone.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Finestra e filtro | 3-36 mesi con le date dell'API, unità di arrivo, «n passaggi» | `recruiting/internal-mobility/page.tsx:42-56`, `lifecycle/_comune.tsx:36-50` | tenant, sotto-albero o sé (`lifecycle/service.ts:18-25`) | select |
| Elenco | persona, posizione e unità di partenza, posizione e unità di arrivo, data, incarico attuale o concluso | `lifecycle/_comune.tsx:53-92` | come sopra | tabella senza pagine |

Giudizio in breve:
- La pagina più onesta del sottogruppo: dichiara la domanda e il periodo, con stato colorato e perimetro giusto.
- Però conta tutti i cambi d'unità (`recruiting/internal-mobility/page.tsx:27`), compreso il riordino del 2025-03-01, mentre la descrizione parla di posti coperti dalla selezione interna. Nessuna colonna dice l'origine del passaggio.
- Nessun confronto con le assunzioni esterne e nessun flusso per unità. A 36 mesi la tabella non ha pagine.

## Abbinamento interno — /recruiting/matching

Chi la usa: chi ha `matching:read`, dato anche a USER (`db/migrations/000060_pgvector_substrate.sql:131-145`; voce con classe SKILL, `db/migrations/000544_le_voci_di_filiali_team_scenari_percorsi_notifiche_agenti_e_abbinamento.sql:59`). Che cosa dovrebbe decidere: a quali posizioni candidare una persona dell'azienda.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Ricerca | persone attive della rubrica | `recruiting/matching/page.tsx:37-74` | tenant intero (`rubrica/repository.ts:5-9`) | campo con proposte |
| Risultati | prime 20 posizioni e prime 20 mansioni per somiglianza | `recruiting/matching/page.tsx:86-188` | catena: fuori catena 404 (`semantic-matching/service.ts:114-121`) | due schede con titolo e percentuale |

Giudizio in breve:
- L'idea è giusta e la pagina è pulita.
- La ricerca propone tutto il tenant, ma un capo che sceglie qualcuno fuori dalla sua catena riceve un errore.
- La percentuale è una somiglianza di vettori senza spiegazione. Posizioni dello stesso ruolo hanno lo stesso punteggio, e compaiono anche le occupate (`semantic-matching/repository.ts:224-225, 242-249`).
- La descrizione promette «l'agente propone, la scelta resta tua», ma dal risultato non parte niente: nessun collegamento alla posizione, nessuna proposta da confermare.

## Le pagine sorelle insieme (B5)

| | Persone | Panoramica | Richieste | Annunci | Candidati | Colloqui | Offerte | Candidature interne | Mobilità interna | Abbinamento |
|---|---|---|---|---|---|---|---|---|---|---|
| natura | elenco di utenze | contatori e tavola | registro con modulo | registro con modulo | carte con schede | elenco | elenco | due elenchi in schede | consuntivo con finestra | ricerca e classifica |
| componente | DataTablePanel | a mano | tabella a mano | tabella a mano | carte a mano | tabella a mano | tabella a mano | tabelle a mano | tabella comune del ciclo di vita | tabella a mano |
| pagine | server | no (≤200) | no (≤200) | no (≤200) | no (≤200) | no (≤200) | no (≤200) | no (≤200) | no (tutto) | prime 20 |
| ricerca o filtri | tipo, tenant | nessuno | nessuno | nessuno | schede per stato | tipo, stato | stato | stato, orizzonte | unità di arrivo | ricerca persona |
| filtri nell'indirizzo | no | — | — | — | sì (scheda) | no | no | solo la scheda | no | no |
| sintesi in testa | conteggio | tre numeri | no | no | conteggi delle schede | conteggio | conteggio | conteggio | conteggio | no |
| colore dello stato | sì | — | no | no | no | no | no | in parte | sì | — |
| spaziatura | `space-y-6` | `space-y-8` | `space-y-8` | `space-y-8` | `space-y-8` | `space-y-6` | `space-y-6` | `space-y-6` | `space-y-6` | `space-y-6` |
| titolo contro voce | «Utenti» / «Persone» | «Selezione del personale» / «Panoramica della selezione» | «Richieste di personale» / «Richieste di assunzione» | uguale | uguale | uguale | uguale | uguale | uguale | uguale |
| posto senza titolare | — | — | — | — | — | — | — | «Vacante» | — | — |
| interni sotto «Selezione esterna» | — | — | — | sì | sì | sì | sì | — | — | — |

PC-03: il sottogruppo non ha un'ossatura comune.
- Persone usa la tabella comune con paginazione del server. Otto pagine della Selezione usano tabelle o carte a mano, troncate a 200 righe senza avviso, senza ordinamento né aiuto del glossario. Mobilità interna usa la tabella del ciclo di vita.
- Le spaziature sono due.
- Tre titoli non sono il nome della voce.

PC-01 e NV-08: «Selezione esterna» non applica il suo perimetro. Annunci, candidati, colloqui e offerte comprendono quelli interni, mentre «Selezione interna» ne mostra una parte unendo nel browser.

ET-05 ed ET-12, nomi che non tornano:
- «Candidato» è la persona e lo stadio APPLIED.
- «Prima valutazione» è uno stadio e un tipo di colloquio.
- «Candidature interne» sono anche obiettivi di carriera.
- La posizione senza titolare è «Vacante» qui e «Scoperta» in Posizioni.

Nessuna pagina mostra la storia dei 36 mesi, salvo la finestra di Mobilità interna.

## Confronto con il mercato (B6)

Tre ricerche per sottogruppo; si cita solo ciò che si è letto.

- **Persone.** In Workday «Find Workers» cerca per nome e filtra con faccette su sede, profilo della mansione e organizzazione gerarchica. Ogni faccetta mostra quanti lavoratori ci sono (https://doc.workday.com/admin-guide/en-us/human-capital-management/worker-information/find-and-compare-workers/dan1370796675883.html, dal risultato di ricerca del 2026-12-07). La nostra «Persone» non ha la ricerca per nome e filtra per tipo di utenza.
- **Panoramica e richieste.**
  - La dashboard di selezione di Workday mostra la pipeline dei candidati per stadio, apribile al clic, e i giorni di apertura di ogni richiesta (University of Louisville, https://service.louisville.edu/TDClient/277/Portal/KB/PrintArticle?ID=20696, dal risultato di ricerca del 2026-12-07).
  - Workday definisce il tempo di copertura come media dei giorni di calendario, con fasce (https://doc.workday.com/admin-guide/en-us/human-capital-management/recruiting/job-requisitions-for-recruiting/xye1509473812930.html, dal risultato di ricerca del 2026-12-07).
  - SAP SuccessFactors mette nella dashboard delle richieste l'età media in giorni e i conteggi degli annunci interni ed esterni (KBA 3291461, https://userapps.support.sap.com/sap/support/knowledge/en/3291461, dal risultato di ricerca del 2026-12-07). Misura anche i giorni nello stato (KBA 3494642, dal risultato di ricerca del 2026-12-07).
  - Noi abbiamo tavola e contatori: età, tempo di copertura e giorni nello stadio non si vedono, anche se il cockpit ne calcola tre.
- **Candidati e colloqui.** Workday misura il tempo che ogni candidato passa in ogni stadio (rapporto «Candidate Time Per Stage», guida dello Stato del Nebraska, https://das.nebraska.gov/personnel/docs/NE_DAS_Personnel_Workday_User_Guides-WorkdayReportsForRecruitingAndOnboarding.pdf, dal risultato di ricerca del 2026-12-07). I nostri candidati sono carte anagrafiche, e i colloqui non hanno intervistatore né esito.
- **Selezione interna.** SAP SuccessFactors Opportunity Marketplace raccomanda opportunità secondo competenze e interessi. Chi possiede un incarico ordina chi si candida per corrispondenza (https://blogs.sap.com/t5/human-capital-management-blogs-by-members/sf-successfactors-opportunity-marketplace-internal-mobility-development-and/ba-p/13603819, dal risultato di ricerca del 2026-12-07). Il nostro Abbinamento interno calcola la somiglianza, ma non la porta né agli obiettivi di carriera né a un'azione.
- **Offerte.** Non ho letto una pagina di mercato dedicata. Il confronto si regge sui giorni nello stato di SAP e sull'accettazione delle offerte, che il nostro cockpit già calcola.
