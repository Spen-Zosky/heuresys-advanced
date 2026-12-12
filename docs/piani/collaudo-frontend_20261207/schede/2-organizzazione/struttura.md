---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Schede del processo B per il sottogruppo ORGANIZZAZIONE › Struttura (Organigramma, Livelli gerarchici, Posizioni, Mansioni, Filiali e sedi, Team, Modelli operativi), con la tavola delle pagine sorelle e il confronto con il mercato.
---

# ORGANIZZAZIONE › Struttura — schede delle pagine (processo B)

Base di codice: anteprima A-017, ramo `claude/project-thread-1qxxzy`, commit `6a65465`. Le pagine stanno in `apps/web/src/app/(authenticated)/`, le API in `apps/api/src/modules/`. Nei verdetti i file si citano con il percorso più corto che li distingue: `organigramma/*.tsx` sono i componenti di `apps/web/src/components/organigramma/`, `data-table-panel.tsx`, `scheda-rapida.tsx`, `stato-pagina.tsx` e `schede-pagina.tsx` sono in `apps/web/src/components/`, `lib/glossario.ts` e `lib/navigazione-area.ts` in `apps/web/src/`, i testi in `apps/web/src/locales/<lingua>/`.

Il metro del sottogruppo: il modello di Heuresys è centrato sulla posizione (proprietario e titolare distinti). Il valore della struttura sta quindi nelle posizioni scoperte, nelle catene di riporto, nell'ampiezza del controllo e nei livelli; un organigramma si adatta, si ingrandisce, si sposta, si apre con il doppio clic e ha il Direttore Generale in cima.

## Organigramma — /organization/org-chart

Chi la usa: ogni persona del tenant (permesso di base `user_profile:read:self`, `me/routes.ts:505-510`), e il mandato di piattaforma con la casella «Cliente». Che cosa dovrebbe decidere: com'è fatta l'azienda e dove la struttura non regge.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Testata | cliente, «N unità, M persone», data e ora del calcolo, Aggiorna | `organigramma/vista.tsx:160-170` | tenant intero | riga di testo |
| Avvisi | unità senza responsabile, riporti fuori cliente | `organigramma/vista.tsx:94-97, 172` | tenant | una riga di testo non cliccabile |
| Blocchi | sette disegni: completo, DG e staff, sede centrale, divisioni, direzioni, uffici, filiali | `organigramma/vista.tsx:127-155`, `organigramma/blocchi.tsx` | tenant | SVG navigabile, fino a 70vh ciascuno |
| Nodi | albero a pallini dimensionati sugli addetti | `organigramma/nodi.tsx` | tenant | albero navigabile |
| Scheda dell'unità (doppio clic) | catena, tipo, responsabile, addetti diretti e totali, organico previsto, posizioni con le scoperte, sotto-organigramma, persone | `scheda-rapida.tsx:177-247` | tenant | finestra a cascata |

Giudizio in breve: il disegno è curato (adattamento, zoom, spostamento, doppio clic, esportazione, vertice al DG) e la scheda dell'unità è la cosa migliore del gruppo. Ma il disegno è muto: l'API calcola per ogni unità le posizioni e le scoperte (`modules/organigramma/comporre.ts:87`) e le posizioni senza riporto, e la pagina le scarta (`components/organigramma/dati.ts:23-31`, `vista.tsx:94-97`; il conteggio arriva solo nella scheda dell'unità, `scheda-rapida.tsx:194-195`). All'apertura il completo si adatta fino alla scala 0,1 con testi da 9,5-11,5 px, cioè illeggibile, mentre i diagrammi di processo si fermano a 0,7 (`lib/navigazione-area.ts:15, 20`). Sette disegni impilati fanno una pagina di cinque o più schermate.

## Livelli gerarchici — /organization/hierarchy-levels

Chi la usa: chi ha `organization_unit:read`, cioè molti ruoli (`000005_auth_foundation.sql:445, 467, 494, 514`). Che cosa dovrebbe decidere: dove un responsabile ha un inquadramento contrattuale più basso di chi guida.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Riquadri | livelli nella scala, unità controllate, avvisi, persone non valutabili | `organization/hierarchy-levels/page.tsx:72-95` | tenant | quattro numeri senza confronto |
| Avvisi | unità, responsabile e livello, persona e livello, motivazione, stato | `page.tsx:97-137`, `hierarchy-levels/logic.ts:101-150` | tenant | tabella a mano di sette colonne, senza pagine |
| Scala dei livelli | ordine, livello, minimo annuo | `page.tsx:139-170` | contratto del tenant | tabella a mano |
| Non valutabili | persona, unità, motivo | `page.tsx:172-201` | tenant | tabella a mano |

Giudizio in breve: un controllo originale e utile, senza equivalente letto nei prodotti di mercato. Il riquadro «Avvisi» conta coppie responsabile-persona su tutta la catena, quindi la stessa persona torna più volte; la colonna Stato vale sempre «Da verificare»; la motivazione è una frase italiana scritta nel server; non c'è proposta né andamento. Mostra il livello contrattuale di ogni persona a chiunque abbia il permesso, senza filtro di catena (da verificare la classe del dato).

## Posizioni — /positions

Chi la usa: chi ha `position:read`. Che cosa dovrebbe decidere: quali posti sono vuoti, quali critici, chi li governa.

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | posizione, titolare o «Scoperta», unità, sede, criticità, stato (più Tenant per la piattaforma) | `positions/page.tsx:72-135`, `positions/repository.ts:120-174` | tenant intero per tutti i ruoli (`positions/service.ts:136-155`) | DataTablePanel, 25 righe, pagine del server |
| Filtri | stato; tenant per la piattaforma | `positions/page.tsx:164-198` | | caselle |

Giudizio in breve: la pagina più importante del modello centrato sulla posizione è un tabulato. Nessuna sintesi, nessun filtro «scoperte», nessuna data di vacanza, nessun «riporta a», nessun proprietario, l'ordine è alfabetico. L'API offre già ricerca, criticità, unità, ruolo e riporto (`schemas/positions.ts:61-75`) e la pagina non li usa. Il clic sulla riga apre una scheda che ripete le colonne. Nella modifica della posizione il proprietario si chiama «Titolare» (`locales/it/admin.json` positions.detail.edit.owner), contro l'invariante I1.

## Mansioni — /job-catalog

Chi la usa: HR e chi ha i permessi del catalogo. Titolo a video «Catalogo Mansioni».

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Famiglie professionali | nome, descrizione, modifica; modulo di creazione sempre aperto | `job-catalog/_components/job-families-panel.tsx` | piattaforma, senza tenant (`job-families/repository.ts:3`) | tabella fino a 200, modulo in linea |
| Ruoli professionali | nome, famiglia, «Livello» (seniority) | `job-catalog/_components/job-roles-panel.tsx` | catalogo comune più ruoli del tenant (`job-roles/repository.ts:70-75`) | tabella con ricerca e filtro di famiglia |

Giudizio in breve: un'amministrazione di catalogo dentro la struttura del tenant. Non dice quali ruoli usa RTL né quante posizioni o persone stanno su ciascuno, non distingue il comune da quello del tenant, mostra le famiglie di tutte le industrie (contro I21). La voce si chiama «Mansioni» ma il glossario definisce la mansione come il lavoro del contratto: le sezioni parlano di ruoli professionali. La colonna «Livello» riceve l'aiuto dell'inquadramento contrattuale. Le modifiche partono senza conferma, e su una famiglia comune valgono per tutti i tenant.

## Filiali e sedi — /organization/branches

Chi la usa: chi ha `branch:list` (capo filiale ghost e Direzione Rete secondo `page.tsx:26-27`).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | filiale (apre la scheda dell'unità), responsabile, indirizzo, CAP, città, stato | `organization/branches/page.tsx:81-116`, `branches/service.ts:5-37` | tenant | tabella a mano, fino a 200, filtro città |

Giudizio in breve: una rubrica di indirizzi. Per una banca con 67 persone in filiale mancano organico, posizioni, scoperte e risultati per filiale; tre colonne sono l'indirizzo. Si salva grazie alla scheda dell'unità che si apre dal nome.

## Team — /organization/teams

Chi la usa: chi ha `team:list`; chi guida o fa parte di un team vede i suoi, i mandati HR tutti (`page.tsx:27-28`).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Elenco | team, unità, guida, persone, stato | `organization/teams/page.tsx:85-137` | perimetro dichiarato | tabella a mano, fino a 200 |
| Componenti (clic sul nome) | persone con guida o componente | `page.tsx:140-167` | | riga che si espande |

Giudizio in breve: pulita e onesta sul perimetro, ma povera: non dice a che cosa serve un team, né chi sta in più team, né da quali unità vengono le persone.

## Modelli operativi — /organization/operating-models

Chi la usa: in teoria chi governa il tenant; in pratica scrive solo chi scrive in piattaforma (`tassonomie/cataloghi-impresa.tsx:103`).

| sezione | dato | fonte | perimetro | forma |
|---|---|---|---|---|
| Catalogo | nome, descrizione, «Correggi» | `tassonomie/cataloghi-impresa.tsx:92-141`, `operating-models/repository.ts:28-30` | piattaforma | tabella e modulo in fondo |

Giudizio in breve: la pagina è lo stesso riquadro del catalogo delle tassonomie (`operating-models/page.tsx:5-11`). Non dice quale modello ha adottato RTL, che pure sta nel profilo d'impresa del tenant (`enterprise-typing-profiles/repository.ts:18-41`). A un cliente non dice niente della sua banca; il salvataggio sovrascrive per codice senza conferma.

## Le pagine sorelle insieme (B5)

| | Organigramma | Livelli gerarchici | Posizioni | Mansioni | Filiali e sedi | Team | Modelli operativi |
|---|---|---|---|---|---|---|---|
| natura | disegno calcolato | controllo di regole | elenco | catalogo (piattaforma + tenant) | elenco | elenco | catalogo di piattaforma |
| ossatura | testata, sette disegni | quattro riquadri, tre schede | DataTablePanel | due EntityTable impilate con moduli | tabella a mano | tabella a mano | tabella senza stile comune |
| sintesi in testa | conteggi e una riga di avvisi | sì | no | no | no | no | no |
| posizioni scoperte | calcolate e scartate | no | «Scoperta» in colonna, senza filtro | no | no | no | no |
| larghezza | 96rem | 7xl | 7xl | 7xl | 7xl | 7xl | 6xl |
| «livello» significa | (non usato) | inquadramento del contratto | (non usato) | seniority | (non usato) | (non usato) | (non usato) |
| capo dell'unità si chiama | Responsabile | Responsabile | (non mostrato) | — | Responsabile | Guida | — |
| titolo contro voce | uguale | uguale | uguale | «Catalogo Mansioni» / «Mansioni» | uguale | uguale | uguale |

PC-03 e NV-08: il sottogruppo non è armonico, perché mette accanto la struttura del tenant (organigramma, posizioni, filiali, team) e due cataloghi di piattaforma (mansioni, modelli operativi); nessuna ossatura comune (sintesi con segnali, poi dettaglio). ET-05: «livello» ha tre significati fra Livelli gerarchici, Mansioni e Rete organizzativa; il capo è «Responsabile» o «Guida». SP-05: tre larghezze diverse. Tabelle: due pagine usano la tabella comune, quattro una tabella a mano senza pagine, ordinamento né aiuto del glossario.

## Confronto con il mercato (B6)

- Organigramma: il datasheet di Workday Organization Management mette nell'organigramma la visualizzazione dell'ampiezza del controllo e metriche come l'organico (https://www.workday.com/content/dam/web/uk/documents/datasheets/organization-management-in-workday-datasheet.pdf, dal risultato di ricerca del 2026-12-07). SAP SuccessFactors tiene la gerarchia delle posizioni separata da quella dei riporti e mostra le posizioni scoperte nell'organigramma per posizioni (KBA 2085961, https://userapps.support.sap.com/sap/support/knowledge/en/2085961, dal risultato di ricerca del 2026-12-07). Noi abbiamo le scoperte calcolate e non le disegniamo.
- Posizioni: in Workday un rapporto delle posizioni scoperte si filtra per organizzazione e porta la data dell'ultima copertura (Washington State University, https://modernization.wsu.edu/?p=19910, dal risultato di ricerca del 2026-12-07); i rapporti sull'ampiezza del controllo si limitano alla catena del responsabile (Geisinger, https://workdaytraining.geisinger.org/PDFContent/J110_RPTSpanOfControl.pdf, dal risultato di ricerca del 2026-12-07). Noi non filtriamo le scoperte e non le datiamo.
- Livelli gerarchici: non ho letto un equivalente diretto; è un punto originale di Heuresys, da far vedere con la proposta e l'andamento.
- Mansioni, Filiali e sedi, Team, Modelli operativi: nei prodotti letti il catalogo dei mestieri, le sedi e le squadre sono legati alle posizioni e all'organico (datasheet Workday citato sopra). Qui sono elenchi anagrafici.
