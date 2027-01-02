---
dominio: frontend
natura: piano
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Il mio spazio misurato dal codice pagina per pagina e scheda per scheda contro la regola di Enzo del 7/12 (solo i dati del dominio e del perimetro della persona collegata); correzioni di dato fatte e le due scelte di Enzo (1B, 2B) costruite.
---

# Il mio spazio: solo i dati della persona collegata

Regola di Enzo, 2026-12-07 19:11 UTC: «in quel gruppo e nei suoi sottogruppi i dati da gestire e presentare sono solo quelli che riguardano il dominio e il perimetro dell'utente loggato, altrimenti non ha senso chiamarlo IL MIO SPAZIO». Ora è il criterio PC-11 di `.claude/skills/collaudo-frontend/CRITERI.md`.

Metodo: partenza dai verdetti del gruppo 6 del collaudo B (`docs/piani/collaudo-frontend_20261207/REGISTRO.tsv`, righe con gruppo IL MIO SPAZIO e criteri PC e RS), poi per ognuna delle 28 voci (righe 105-132 di `PERIMETRO.tsv`) e per ogni scheda: le chiamate che la pagina fa (`grep -rnoE "/v1/[^\"'?]*"` sotto `apps/web/src/app/(authenticated)/me/`), il filtro della rotta e del repository, i componenti condivisi montati (quadro degli insight, rubrica, ricerca semantica). Permessi del ruolo base misurati in produzione il 2026-12-07 in sola lettura: USER ha `position:read`, `skill:read`, `learning:read`, `matching:read`, `me:content:read`, `team:read:self`.

Esiti: DENTRO = tutto ciò che la pagina mostra e gestisce riguarda la persona; FUORI = c'è un dato fuori dal suo perimetro; CORRETTO = la correzione di dato o di filtro è in questa PR; SCELTA = cambia l'aspetto, bozze a Enzo prima di costruire.

## Che cosa c'è in ogni pagina

| n | Voce | Rotta | Schede e chiamate | Esito | Correzione |
|---|---|---|---|---|---|
| 105 | La mia panoramica | /me | Riepilogo, Prestazione, Presenze, Cronologia: solo `/v1/me/*` sull'utente; il quadro degli insight apre solo le quattro lenti personali (`apps/web/src/lib/quadro-aree.ts:17`, `apps/api/src/modules/quadro/lenti.ts:606`, `:625`, `:646`, `:666`) | DENTRO | nessuna (i doppioni di scheda sono del thread della navigazione) |
| 106 | La mia posizione | /me/org-chart | rimando all'organigramma di tutto il cliente (`me/org-chart/page.tsx:9`) | FUORI | pagina nuova nel thread «Rifare la pagina La mia posizione» (bozza C scelta da Enzo): non toccata qui |
| 107 | Il mio team | /me/team | `/v1/me/team` più la rubrica di tutto il cliente scaricata per scrivere i nomi; elencava anche i membri non più attivi e le squadre sciolte | FUORI | CORRETTO: nome «Cognome, Nome» e posizione arrivano con la squadra, la pagina non scarica più la rubrica; solo squadre in vigore e membri attivi (`apps/api/src/modules/teams/repository.ts`, `packages/shared/src/schemas/teams.ts`) |
| 108 | Le mie deleghe | /me/delegations | candidati della propria catena, richieste del delegante per conto suo (ADR-0051) | DENTRO | resta aperto un punto di riservatezza del collaudo B (malattia nel titolo di una richiesta vista per delega): al thread della riservatezza |
| 109 | Le mie approvazioni | /me/approvals | le richieste create dalla persona (`me/repository.ts:714`) | DENTRO | nessuna |
| 110 | Le mie ferie e permessi | /me/time-off | saldi e richieste proprie | DENTRO | nessuna |
| 111 | Le mie richieste | /me/requests | richieste proprie | DENTRO | nessuna |
| 112 | Le mie notifiche | /me/notifications | preferenze proprie | DENTRO | nessuna |
| 113 | Posta in arrivo | /me/inbox | notifiche proprie e decisioni che spettano alla persona (`me/inbox/page.tsx:109`, `:121`) | DENTRO | nessuna: le richieste di altri sono il suo lavoro da fare |
| 114 | I miei sondaggi | /me/surveys | sondaggi assegnati | DENTRO | nessuna |
| 115 | Dati personali | /me/profile | Panoramica, Organizzazione, Contratti, Buste paga, Esperienze, Documenti: tutte sull'utente | DENTRO | nessuna |
| 116 | I miei documenti | /me/documents | documenti propri | DENTRO | nessuna |
| 117 | Manuale del dipendente | /me/handbook | contenuti pubblicati per il pubblico della persona (`apps/api/src/modules/content/service.ts:177-181`) | DENTRO | nessuna |
| 118 | Il mio faldone | /me/faldone | il faldone della persona | DENTRO | nessuna |
| 119 | Sicurezza dell'account | /me/security | fattori, sessioni, consensi, esportazione propri | DENTRO | nessuna |
| 120 | Le mie competenze | /me/skills | competenze proprie | DENTRO | nessuna |
| 121 | Le mie certificazioni | /me/certifications | certificazioni proprie | DENTRO | nessuna |
| 122 | I miei divari di competenze | /me/gaps | lacune proprie | DENTRO | nessuna |
| 123 | Autovalutazione delle competenze | /me/skills/self-assessment | ricerca nel catalogo `/v1/skills`: per un mandato di piattaforma di tutti i clienti, per gli altri tutta la tassonomia | FUORI | CORRETTO (scelta 2B): solo le competenze che la propria posizione chiede, prima le più critiche, e quelle che la persona ha già (`GET /v1/me/skills/candidates`); nessuna ricerca nel resto |
| 124 | La mia formazione | /me/learning | percorsi propri | DENTRO | nessuna |
| 125 | Catalogo dei percorsi | /me/learning/catalogue | `/v1/learning-paths`: per un mandato di piattaforma di tutti i clienti, per gli altri tutto il catalogo | FUORI | CORRETTO (scelta 2B): solo i percorsi richiesti dalla propria posizione (obbligatori o consigliati) e quelli che sviluppano le competenze che chiede, con il perché (`GET /v1/me/learning/catalogue`); la conferma d'iscrizione scrive il nome del percorso e non il suo identificativo |
| 126 | La mia carriera | /me/career | Percorsi dalla propria posizione, Obiettivi propri, Rischio proprio (`me/repository.ts:555`) | DENTRO | il rischio di uscita mostrato alla persona e chiuso nel faldone è una questione di riservatezza (RS-09 del collaudo B): al thread della riservatezza |
| 127 | Le mie posizioni | /me/positions | posizioni proprie | DENTRO | nessuna |
| 128 | Occupazioni compatibili | /me/matching | tre liste di compatibilità con la persona; posizioni e ruoli per un mandato di piattaforma di tutti i clienti e dell'intero catalogo; in testa una ricerca libera nell'intero catalogo ESCO (`me/matching/page.tsx:135`) | FUORI | CORRETTO: posizioni e ruoli della propria azienda per tutti (`apps/api/src/modules/semantic-matching/service.ts`). Scelta 1B: la ricerca resta ma cerca solo fra le occupazioni, posizioni e ruoli compatibili già in pagina, senza chiamate al fornitore di embedding |
| 129 | Obiettivo di carriera | /me/career/target | scelta della posizione da `/v1/positions`: per un mandato di piattaforma di tutti i clienti, per gli altri tutte le posizioni | FUORI | CORRETTO (scelta 2B, poi PC-12 con A + R2): solo le posizioni che per la persona sono una crescita (superiore, successione, passi successivi, compatibili di fascia più alta), con motivo, salto di fascia, distanza e primo passo (`GET /v1/me/career/target-candidates`) |
| 130 | Le mie valutazioni | /me/performance | valutazioni comunicate | DENTRO | nessuna |
| 131 | I miei indicatori | /me/kpis | indicatori della posizione e bersagli propri | DENTRO | nessuna |
| 132 | Le mie analisi | /me/analytics | dati propri; il voto non ancora comunicato è la voce P1.2 della PR #780 | DENTRO | nessuna qui |

## Le scelte di Enzo (cambiano l'aspetto)

Bozze in scala di grigi, con lo stato di oggi accanto: `/mnt/project-files/il-mio-spazio/bozze/` (rigenerabili con `gen.py` e `shot.js`).

SCELTA 1, Occupazioni compatibili: proposte 1A togliere la ricerca libera nel catalogo, 1B tenerla ma solo dentro le proprie compatibilità, 1C un rimando al catalogo delle professioni fuori da Il mio spazio. Enzo ha scelto 1B il 2026-12-07 alle 19:23 UTC.

SCELTA 2, elenchi da cui si sceglie (Obiettivo di carriera, Catalogo dei percorsi, Autovalutazione): proposte 2A «Per te» in testa e il resto dell'azienda a un clic, 2B solo ciò che riguarda la persona, 2C l'elenco intero con le voci della persona in testa. Enzo ha scelto 2B il 2026-12-07 alle 19:23 UTC.

SCELTA 3, solo crescita (regola di Enzo del 2026-12-07 alle 20:51 e 20:54 UTC, criterio PC-12): «muovere, spostare, proporre carriere allo user loggato ha senso solo se c'è una corrispondente crescita professionale e retributiva». Bozze in `/mnt/project-files/carriera-crescita/bozze/`: impaginazione A tabella, B schede, C scala; retribuzione R1 solo fascia, R2 fascia e aumento percentuale sul punto medio, R3 importi. Enzo ha scelto A e R2 il 2026-12-07 alle 21:03 UTC.

Fuori da questo ciclo: limitare le occupazioni ESCO compatibili al settore dell'azienda (PC-09 del collaudo B) non è stato fatto qui.

## Che cosa è cambiato nel codice

- `GET /v1/me/team`: squadre in vigore, membri attivi, `etichetta` e `posizione` per membro; la pagina non chiama più `/v1/me/rubrica`. Prova in `apps/api/test/teams.integration.test.ts`.
- `GET /v1/matching/me/positions` e `/v1/matching/me/job-roles`: il tenant della persona anche per un mandato di piattaforma.
- Tre letture nuove, tutte sulla posizione primaria attiva della persona e sulla sua azienda (anche per un mandato di piattaforma): `GET /v1/me/career/target-candidates` (`career_succession:read:self`), `GET /v1/me/learning/catalogue` (`learning:read:self`), `GET /v1/me/skills/candidates` (`skill:read:self`). Contratti in `packages/shared/src/schemas/me.ts`, query in `apps/api/src/modules/me/repository.ts`, prova in `apps/api/test/me-elenchi-per-te.integration.test.ts`. Permessi misurati in produzione il 2026-12-07: USER li ha tutti e tre.
- Occupazioni compatibili: la ricerca filtra le tre liste già caricate (prova `apps/web/tests/e2e/me-matching-ricerca.spec.ts`); il pannello di ricerca semantica resta solo nel catalogo delle competenze.
- Il parametro `tenantId` aggiunto a `/v1/skills` e `/v1/learning-paths` nel primo commit è stato tolto: con la scelta 2B nessuna pagina personale lo usa più.
- Solo crescita (PC-12): la definizione è una sola, in `apps/api/src/lib/carriera/crescita.ts` (fascia della posizione da `sys_position_compensation_profiles` e `sys_compensation_bands`, livello del ruolo, chi guida una struttura). Crescita = punto medio della fascia di arrivo più alto; stessa fascia solo con un ruolo di livello più alto e solo per chi non guida una struttura; se una fascia manca decide il livello del ruolo. Chi guida una divisione, una direzione, la Direzione Generale o ne è staff con ruolo LEAD o EXECUTIVE riceve solo il ruolo superiore, i piani di successione e i passi verso l'alto. Le compatibili non superano di oltre il 60% il punto medio della propria fascia.
- `GET /v1/me/career/target-candidates`: fonti nell'ordine superiore, successione, passi successivi al proprio, compatibili; per ognuna motivo, fascia di arrivo, aumento percentuale sul punto medio (mai gli importi), copertura delle competenze e primo passo. La pagina Obiettivo di carriera ha le colonne Salto di fascia, Distanza e Primo passo (scelta A + R2).
- `GET /v1/me/career-paths`: dei percorsi si mostrano solo i passi di crescita dopo il proprio, verso posizioni attive; un percorso senza passi di crescita non compare.
- `GET /v1/matching/me/positions` e `/v1/matching/me/job-roles`: solo posizioni di crescita, e ruoli che nell'azienda portano a una posizione di crescita. Le viste di chi amministra (`/v1/matching/users/:userId/...`) restano la compatibilità pura. Le occupazioni ESCO non hanno fascia né livello: restano una lettura del profilo.
- Misura in sola lettura sulla produzione del 2026-12-07 (Analista Crediti, Responsabile di Direzione di staff, capo divisione): nessuna proposta sotto la propria fascia; alla Responsabile di Direzione restano Direttore Generale e Responsabile della Divisione Finanza e Amministrazione.
