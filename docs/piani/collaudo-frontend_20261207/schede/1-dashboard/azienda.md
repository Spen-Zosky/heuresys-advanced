---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per il sottogruppo DASHBOARD › Azienda (Gestione del tenant, Panoramica azienda, Piattaforma), con la tavola delle pagine sorelle.
---

# DASHBOARD › Azienda — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le tre voci aprono la stessa pagina, `apps/web/src/app/(authenticated)/dashboard/[famiglia]/page.tsx`, che chiede al catalogo dei cruscotti (`/v1/dashboard/catalog`) la famiglia con la propria rotta e disegna ogni vista con `apps/web/src/app/(authenticated)/dashboard/_components/vista-cruscotto.tsx`, un componente per forma (contatori, andamento, elenco). I dati vengono da `apps/api/src/modules/dashboard/blocchi.ts`, un fornitore per vista; il perimetro lo decide `apps/api/src/modules/dashboard/service.ts:196-211`.

File citati nei verdetti con il nome breve: `vista-cruscotto.tsx`, `dashboard/[famiglia]/page.tsx`, `dashboard/blocchi.ts`, `dashboard/service.ts`, `locales/it/admin.json` (in `apps/web/src`), `000316_modello_dei_cruscotti.sql` (in `db/migrations`), `@heuresys/ui 1.7.2 dist/index.mjs` (pacchetto pubblicato su npm, letto il 2026-12-07).

## Panoramica azienda — /dashboard/company

Chi la usa: HRMS_MANAGER, CEO e TENANT_ADMIN (`000316_modello_dei_cruscotti.sql:156-158`, `000494`). Che cosa dovrebbe decidere: come sta l'organico dell'azienda e dove intervenire. Titolo a video «Dashboard Azienda».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Organico complessivo | persone in servizio, rapporti conclusi (di sempre), posizioni attive, unità | `blocchi.ts:158-196` | tenant, o la catena di chi guarda se non ha il livello TENANT | quattro contatori senza unità né confronto |
| Andamento dell'organico | persone in servizio a fine mese, 24 mesi | `blocchi.ts:201-231` | come sopra | linea di 120×32 px con primo e ultimo mese grezzi |
| Copertura delle competenze | le 15 competenze più diffuse, livello prevalente, persone | `blocchi.ts:233-262` | come sopra | tabella |
| Andamento delle valutazioni | numero di valutazioni chiuse per trimestre | `blocchi.ts:264-289` | come sopra | linea di 120×32 px |

Giudizio in breve: è la sintesi HR dell'azienda, ma risponde solo a «quanti». Le due misure con il nome più promettente ingannano (la copertura è la diffusione, l'andamento delle valutazioni è un conteggio), nessun numero ha confronto, periodo o scomposizione, i grafici sono statici, non c'è un segnale degli agenti. La Panoramica (A-016) disegna le stesse quattro viste (`dashboard/page.tsx:192-203`): due voci per lo stesso contesto.

## Gestione del tenant — /dashboard/tenant

Chi la usa: TENANT_ADMIN e PLATFORM_ADMIN (`000316_modello_dei_cruscotti.sql:180-181`). Titolo «Dashboard Gestione del tenant».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Configurazione del tenant | nome, stato, settore, dimensione | `blocchi.ts:688-711` | il tenant di chi guarda (anche per PLATFORM_ADMIN) | tabella di una riga, tre dati in una cella composta dal server |
| Blueprint adottati | nome e stato dei modelli di impianto (al più 30) | `blocchi.ts:713-726` | tenant | tabella |
| Utenti del tenant | utenze per stato, comprese quelle di servizio | `blocchi.ts:728-741` | tenant | contatori etichettati con lo stato |

Giudizio in breve: è amministrazione tecnica, non una sintesi aziendale, e sta nel gruppo sbagliato. Per un mandato di piattaforma mostra solo il tenant di piattaforma (`service.ts:209`), contro R5. Conta le utenze e non le persone.

## Piattaforma — /dashboard/platform

Chi la usa: PLATFORM_ADMIN (`000316_modello_dei_cruscotti.sql:178`). Titolo «Dashboard Piattaforma».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Salute del sistema | aziende attive, persone attive, unità, posizioni, competenze a catalogo | `blocchi.ts:632-651` | tutti i tenant sommati | cinque contatori |
| Credenziali e accessi | credenziali correnti, da ruotare, algoritmi in uso | `blocchi.ts:653-667` | piattaforma | tre contatori |
| Job e corse pianificate | ultime 15 corse di importazione, con stato grezzo e data composti dal server | `blocchi.ts:669-686` | piattaforma | tabella |

Giudizio in breve: il titolo «Salute del sistema» promette lo stato della piattaforma e mostra conteggi di oggetti di business; le «corse pianificate» sono corse passate. Lo stato vero sta in «Stato del sistema» (`/system-health`, Configurazione › Piattaforma): due pagine per lo stesso tema.

## Le pagine sorelle insieme (B5)

| | Panoramica azienda | Gestione del tenant | Piattaforma |
|---|---|---|---|
| natura | sintesi HR | amministrazione tecnica | stato tecnico della piattaforma |
| perimetro | tenant o catena, non detto | tenant di chi guarda | tutti i tenant sommati |
| ossatura | contatori, linea, tabella, linea | tabella, tabella, contatori | contatori, contatori, tabella |
| titolo contro voce | «Dashboard Azienda» / «Panoramica azienda» | «Dashboard Gestione del tenant» / «Gestione del tenant» | «Dashboard Piattaforma» / «Piattaforma» |
| nome delle persone | Persone in servizio | Utenti (per stato) | Persone attive |

PC-03 e NV-08: il sottogruppo non è armonico, perché mette insieme una sintesi aziendale e due cruscotti tecnici. ET-05: tre nomi e tre definizioni per le persone. NV-03: in tutte e tre il titolo aggiunge «Dashboard» al nome della voce. SP-04 e SP-05 sono rispettati (stessa intestazione, stesse carte), perché le tre pagine sono lo stesso componente.

## Confronto con il mercato (B6)

- Panoramica azienda: Workday People Analytics individua i fattori principali, i rischi e le opportunità e scrive la storia del dato, con confronti esterni e aree come composizione dell'organizzazione e uscite (https://www.workday.com/en-ca/products/analytics-reporting/augmented-analytics.html, letta il 2026-12-07). Noi mostriamo quattro conteggi.
- Gestione del tenant: SAP SuccessFactors dà all'amministratore il Check Tool, con controlli periodici di salute, gravità e correzione proposta (https://learning.sap.com/courses/sap-successfactors-platform-administration/validating-the-configuration-with-check-tool, dal risultato di ricerca del 2026-12-07). Noi mostriamo lo stato delle utenze.
- Piattaforma: pagina interna del fornitore, senza equivalente esposto al cliente.
