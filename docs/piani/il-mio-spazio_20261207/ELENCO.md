---
dominio: frontend
natura: piano
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Il mio spazio misurato dal codice pagina per pagina e scheda per scheda contro la regola di Enzo del 7/12 (solo i dati del dominio e del perimetro della persona collegata); correzioni di dato fatte, due scelte visive in bozza.
---

# Il mio spazio: solo i dati della persona collegata

Regola di Enzo, 2026-12-07 19:11 UTC: «in quel gruppo e nei suoi sottogruppi i dati da gestire e presentare sono solo quelli che riguardano il dominio e il perimetro dell'utente loggato, altrimenti non ha senso chiamarlo IL MIO SPAZIO». Ora è il criterio PC-10 di `.claude/skills/collaudo-frontend/CRITERI.md`.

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
| 123 | Autovalutazione delle competenze | /me/skills/self-assessment | catalogo `/v1/skills`: per un mandato di piattaforma di tutti i clienti | FUORI | CORRETTO: il catalogo della propria azienda per tutti. Resta la SCELTA 2 (che cosa si offre per primo) |
| 124 | La mia formazione | /me/learning | percorsi propri | DENTRO | nessuna |
| 125 | Catalogo dei percorsi | /me/learning/catalogue | `/v1/learning-paths`: per un mandato di piattaforma di tutti i clienti | FUORI | CORRETTO come la 123. Resta la SCELTA 2 |
| 126 | La mia carriera | /me/career | Percorsi dalla propria posizione, Obiettivi propri, Rischio proprio (`me/repository.ts:555`) | DENTRO | il rischio di uscita mostrato alla persona e chiuso nel faldone è una questione di riservatezza (RS-09 del collaudo B): al thread della riservatezza |
| 127 | Le mie posizioni | /me/positions | posizioni proprie | DENTRO | nessuna |
| 128 | Occupazioni compatibili | /me/matching | tre liste di compatibilità con la persona; posizioni e ruoli per un mandato di piattaforma di tutti i clienti e dell'intero catalogo; in testa una ricerca libera nell'intero catalogo ESCO (`me/matching/page.tsx:135`) | FUORI | CORRETTO: posizioni e ruoli della propria azienda per tutti (`apps/api/src/modules/semantic-matching/service.ts`). La ricerca libera è la SCELTA 1 |
| 129 | Obiettivo di carriera | /me/career/target | scelta della posizione da `/v1/positions`: per un mandato di piattaforma di tutti i clienti | FUORI | CORRETTO: le posizioni della propria azienda per tutti. Resta la SCELTA 2 |
| 130 | Le mie valutazioni | /me/performance | valutazioni comunicate | DENTRO | nessuna |
| 131 | I miei indicatori | /me/kpis | indicatori della posizione e bersagli propri | DENTRO | nessuna |
| 132 | Le mie analisi | /me/analytics | dati propri; il voto non ancora comunicato è la voce P1.2 della PR #780 | DENTRO | nessuna qui |

## Le scelte per Enzo (cambiano l'aspetto)

Bozze in scala di grigi, con lo stato di oggi accanto: `/mnt/project-files/il-mio-spazio/bozze/` (rigenerabili con `gen.py` e `shot.js`).

SCELTA 1, Occupazioni compatibili: 1A togliere la ricerca libera nel catalogo (raccomandata); 1B tenere la ricerca ma solo dentro le proprie compatibilità; 1C un rimando al catalogo delle professioni fuori da Il mio spazio. Con la stessa scelta le occupazioni si limitano al settore dell'azienda (PC-09 del collaudo B).

SCELTA 2, elenchi da cui si sceglie (Obiettivo di carriera, Catalogo dei percorsi, Autovalutazione): 2A in testa «Per te» (percorsi e compatibilità; lacune e posizione; competenze della posizione) e il resto del catalogo della propria azienda chiuso a un clic (raccomandata); 2B solo ciò che riguarda la persona; 2C l'elenco intero dell'azienda con le voci della persona in testa.

## Che cosa è cambiato nel codice

- `GET /v1/me/team`: squadre in vigore, membri attivi, `etichetta` e `posizione` per membro; la pagina non chiama più `/v1/me/rubrica`. Prova in `apps/api/test/teams.integration.test.ts`.
- `GET /v1/matching/me/positions` e `/v1/matching/me/job-roles`: il tenant della persona anche per un mandato di piattaforma.
- `GET /v1/skills` e `/v1/learning-paths`: accettano `tenantId` come già `/v1/positions` (lo usa solo il mandato di piattaforma; per gli altri è ignorato). Le tre pagine personali passano il tenant della persona.
