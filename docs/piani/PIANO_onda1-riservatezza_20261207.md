# Piano: onda 1 del collaudo B, riservatezza (7/12/2026)

Metro ADR-0063: asse 1 (governo e sicurezza: ciò che persone e agenti leggono passa dagli stessi permessi e perimetri); criterio 7 (qualità misurata: ogni divieto ha la sua prova automatica)

Stato: IN CORSO. Mandato: scelta di Enzo «Sì, dall'onda 1» sulla carta «Avvio le correzioni del frontend secondo il piano?» (7/12/2026, 16:55 Roma). Fonte delle voci: `docs/piani/collaudo-frontend_20261207/PIANO.md` (voci P1.1-P1.7) e le righe di causa M10 del registro del collaudo. Il rilascio di advanced è in pausa per decisione di Enzo (7/12, 01:29 Roma): qui si preparano PR, CI e prova G5; il rilascio in produzione aspetta il suo sì.

## Voci

| id | cosa | file | chi la completa | fatta quando | stato |
|---|---|---|---|---|---|
| P1.1 | Le segnalazioni di illeciti nascono con l'azienda del canale e il custode legge solo quelle del proprio tenant | `apps/api/src/modules/whistleblowing/*`, `packages/shared/src/schemas/whistleblowing.ts`, `apps/web/src/app/whistleblowing/page.tsx`, locali `landing.json` | Claude | prova di integrazione e prova di pagina verdi in CI | fatto nel codice, CI da vedere |
| P1.1-dati | Attribuire l'azienda alle segnalazioni già nate senza | produzione, sola lettura | Claude, tramite il governatore | misura in produzione | chiusa senza scrittura: 0 segnalazioni senza azienda su 2 (misura del governatore, 7/12 17:11 Roma) |
| P1.2 | /me/analytics mostra il voto dell'ultima valutazione comunicata (ADR-0036 §5) | `apps/api/src/modules/me/repository.ts` | Claude | prova in `me-performance-reviews` verde | fatto nel codice, CI da vedere |
| P1.3 | TENANT_ADMIN perde 41 permessi sui contenuti HR (ADR-0067), ritirati con data | `db/migrations/000560_*.sql`; emendate 000210 (commento), 000420 (eccezioni G-D2), 000423 e 000427 (post-condizioni) | Claude | catena verde in CI e prova G5 `ci-rehearsal --from-prod` verde | fatto nel codice, CI e G5 da vedere |
| P1.3b | TENANT_ADMIN perde anche i 19 permessi sui dati HR delle persone (gruppo A dell'elenco del 7/12; Enzo 17:46 Roma «ritira anche quelli») e i 32 sui cataloghi HR (gruppo B; Enzo 18:18 Roma «Gruppo A e gruppo B»); restano user:read, dashboard:view e dashboard_tenant:view, che servono al lavoro tecnico | `db/migrations/000563_*.sql`; emendate 000210 (commento), 000420 (51 eccezioni G-D2, conto 94), 000426 (skill_alias:manage), 000427 (job-requisition) | Claude | catena verde in CI e prova G5 `ci-rehearsal --from-prod` verde | fatto nel codice, CI e G5 da vedere |
| P1.4 | La matrice dei ruoli (/admin/roles) mostra solo le concessioni attive | `apps/api/src/modules/auth/repository.ts` | Claude | `tenant-admin-contenuti-hr.integration.test.ts` verde | fatto nel codice, CI da vedere |
| P1.5 | Analisi: un perimetro di squadra vuoto non apre il tenant; il livello TENANT senza mandato HR non legge importi | `apps/api/src/modules/analytics/*`, `apps/api/src/modules/insights/*`, `packages/shared/src/schemas/analytics.ts` | Claude | prova PROCESS_OWNER in `analytics.integration.test.ts` verde | fatto nel codice, CI da vedere |
| P1.6 | Le proprie valutazioni non comunicate non si leggono da /v1/performance-reviews | `apps/api/src/modules/performance-reviews/*` | Claude | prova in `performance-reviews.integration.test.ts` verde | fatto nel codice, CI da vedere |
| P1.7 | Livelli gerarchici: ognuno legge la propria catena, il resto si conta | `apps/api/src/modules/hierarchy-levels/service.ts`, schema condiviso, pagina e locali `hr.json` | Claude | prova in `hierarchy-levels.integration.test.ts` verde | fatto nel codice, CI da vedere |
| T | Prove allineate: le prove che usavano l'amministratore del tenant come mandato HR passano a `responsabile-hr@collaudo.invalid` (API) e a `hrManager` (pagine); `gdpr` prova il 403 dell'amministratore e l'esportazione del DPO | `apps/api/test/*`, `apps/web/tests/e2e/*`, `db/scripts/ruoli-dei-test.json` | Claude | CI verde | in corso |
| R | Rilascio in produzione | `scripts/rilascia.sh` | Enzo dà il via, poi il thread | DEPLOYATO e verifica dal vivo | aspetta Enzo |

## Simulazione

- P1.3b: stessa forma di 000560 (numero 000563 dal governatore: 000561 era già prenotato da un altro thread). Le post-condizioni della catena che contano le concessioni senza guardare `revoked_at` (000256, 000270, 000309, 000316, 000174) restano vere perché la riga ritirata resta; quella che conta solo le attive (000427 su job-requisition) accetta le due ritirate da 000563. Anche 000426 (skill_alias:manage di TENANT_ADMIN) conta solo le attive e accetta il ritiro di 000563. Ritorno indietro: `WHERE revoked_by_migration = '000563'` più le 51 righe P1.3b di 000420.
- P1.3: la catena si riapplica a ogni deploy. 000210 rigira con `INSERT ... ON CONFLICT DO NOTHING` (la riga revocata esiste, non si riapre) e cancella solo ciò che sta fuori dall'elenco: i 41 codici restano nell'elenco apposta, così la riga resta con la sua data di ritiro. 000420 conta le eccezioni ammesse alla guardia G-D2 (ora 43). 000423 e 000427 accettano le concessioni ritirate da 000560. Su un database nuovo 000560 trova le concessioni create dalla catena e le ritira. Ritorno indietro: `UPDATE ... SET revoked_at = NULL, revoked_by_migration = NULL WHERE revoked_by_migration = '000560'` più il ritiro delle righe di 000420 (scritto nel file).
- HRMS_MANAGER ha 40 dei 41 permessi (misura in produzione): l'unico che non ha è `gdpr:erase`, che dal 18/9 (000423) spetta al DPO. Le prove dell'esportazione usano il DPO.
- Le prove di integrazione non girano su questa macchina (la catena da zero si ferma a 000049): girano in CI, e la prova G5 la fa il governatore sulla VM.

## Che cosa non si chiude in questa sessione

- Il rilascio in produzione: aspetta il sì di Enzo.
- La prova dal vivo sulle pagine con il browser (voce P7 del piano del collaudo).

## Fuori da questo ciclo (da proporre una volta)

- ~~TENANT_ADMIN tiene ancora permessi sui contenuti HR~~: portata dentro il ciclo da Enzo il 7/12 (voce P1.3b, migrazione 000563).
- Il cruscotto (`dashboard`) usa lo stesso schema del perimetro di squadra vuoto corretto in P1.5.
- Le valutazioni non comunicate lette dal mandato HR (eccezioni di 000396): scelta aperta.
- RS-09 del collaudo B (segnalato dal thread di Il mio spazio, PR #782): /me/career scheda Rischio e /me/analytics mostrano alla persona il proprio rischio di uscita, che il faldone tratta come talento riservato (`apps/api/src/modules/me/repository.ts` contro `apps/api/src/modules/faldone/service.ts`).
- RS-03 del collaudo B (NON-VERIFICATO, stessa fonte): nella casella «per conto di» delle deleghe il delegato vede il tipo delle richieste di assenza dei colleghi, malattia compresa.
