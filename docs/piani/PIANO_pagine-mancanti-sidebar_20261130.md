---
dominio: interfaccia
natura: piano
stato: attivo
aggiornato_il: 2026-11-30
sintesi: Le 24 pagine che la barra laterale approvata da Enzo nomina e che non esistono ancora, divise in quattro gruppi per valore e per ciò che il backend ha già; un gruppo per PR, chiuso dal rilascio e dalla prova dal vivo.
---

# Piano: le pagine mancanti della barra laterale (2026-11-30)

Metro ADR-0063: asse 10, 2, 6, 7; criterio 1, 4

Mandato di Enzo del 2026-11-30 nel thread «Costruire le pagine mancanti della sidebar»: «parti con le 9 e poi decidi tu come procedere con le altre, perché comunque dobbiamo farle tutte»; «naturalmente andranno portate tutte in produzione e deployate». Elenco di riferimento: `da_creare` di `struttura_default_enzo_v6.json` (cartella del progetto `sidebar-proposta/v6/`), 25 rotte; `/agents/cockpit` è del thread del cockpit, quindi qui sono 24.

Delle «9 da ricollegare» il thread della barra ne ha ricollegate 5 a pagine esistenti; le altre 4 (Colloqui, Offerte, Previsioni, Livelli gerarchici) non hanno una pagina e aprono questo piano (gruppo 1).

## Che cosa vuol dire «fatta»

Una pagina è fatta quando: (1) legge solo da `/v1/*` reali (nessun dato finto); (2) ha la voce nel registro `sys.sys_ui_interfaces` con il permesso che le rotte già esigono, così la guardia di pagina e la barra la mostrano solo a chi può usarla (nessun comando visibile che porti a 403); (3) è completa in italiano e in inglese, numeri it-IT, persone «Cognome, Nome», stato in ultima colonna, niente sigle a video; (4) la CI è verde e la PR è unita; (5) è in produzione (rilascio del thread «Stimare le probabilità degli scenari») e una prova dal vivo l'ha aperta; (6) il thread della barra è avvisato, e toglie `hidden` dalla voce.

Piattaforma agentica (ADR-0063): ogni pagina interroga `/v1/*` ed è una vista d'insieme senza parametri, quindi supera le prove P1-P4 di `docs/kb/tools/check_idoneita_agente.py` ed entra fra le pagine dove l'assistente legge con i permessi di chi guarda; le scritture restano dietro la conferma della persona.

## I gruppi, in ordine

| gruppo | pagine | perché in quest'ordine | backend |
|---|---|---|---|
| 1 | `/recruiting/interviews` Colloqui, `/recruiting/offers` Offerte, `/analytics/predictions` Previsioni, `/organization/hierarchy-levels` Livelli gerarchici | le 4 rimaste delle 9 (scelta di Enzo) | API esistenti: `/v1/interviews`, `/v1/job-offers`, `/v1/predictions`, `/v1/hierarchy-levels/check`; nessuna tabella nuova |
| 2 | `/organization/branches` Filiali e sedi, `/organization/teams` Team, `/scenarios` Scenari what-if, `/learning/paths` Percorsi formativi, `/me/notifications` Notifiche, `/agents/conversations`, `/agents/signals`, `/agents/tokens`, `/recruiting/matching` | API già pronte: valore alto a costo basso, e il gruppo agenti porta l'organizzazione ghost a vista | `/v1/branches`, `/v1/teams`, `/v1/scenari`, `/v1/learning-paths`, `/v1/notifications`, `/v1/agent-conversations`, `/v1/agent-signals`, `/v1/semantic-matching`; `agent-tokens` ha solo la POST: serve una lettura (mini-milestone API) |
| 3 | `/lifecycle/changes` Cambi di ruolo, `/lifecycle/onboarding` Inserimento, `/lifecycle/offboarding` Uscite, `/recruiting/internal-candidates`, `/recruiting/internal-mobility`, `/analytics/workforce-planning` | funzioni HR che si ricavano da dati che esistono (storia delle assegnazioni, ex dipendenti, posizioni vacanti, posizioni obiettivo) | letture nuove su tabelle esistenti (`sys_user_position_assignments`, `sys_organization_unit_history`, `sys_user_target_positions`, posizioni); endpoint nuovi con test di integrazione prima della pagina |
| 4 | `/shifts` Turni e orari, `/compensation/benefits` Welfare e benefit, `/compensation/merit-cycles` Cicli di revisione salariale, `/learning/mandatory` Formazione obbligatoria, `/me/requests` Le mie richieste | funzioni HR assenti: nessuna tabella le regge oggi | tabelle nuove con migrazione, revisione Fable prima dell'unione, prova a due passate (`ci-rehearsal.sh --from-prod`) dal thread del rilascio, dati RTL generati con la catena relazionale |

## Simulazione del gruppo 1

- Già vero: le quattro API e i loro permessi (`interview:feedback`, `offer:manage`, `predictions:read`, `organization_unit:read`).
- Effetto: quattro pagine in `apps/web/src/app/(authenticated)/`, i testi in `apps/web/src/locales/{it,en}/`, le schede Colloqui e Offerte nel gruppo della selezione (`section-tabs.tsx`, con il loro permesso), una migrazione che aggiunge le quattro voci al registro (solo `INSERT … ON CONFLICT DO NOTHING`, post-condizione: nessuna voce esistente cambia).
- Chi porta il risultato: la CI sulla PR; l'unione con CI verde fuori da un rilascio armato; il rilascio e la prova dal vivo dal thread del rilascio.
- Serve Enzo: no.
- Distruttiva: no.

## Che cosa non si chiude in questa sessione

Il gruppo 4 ha tabelle nuove e una revisione Fable per ciascuna migrazione: può chiudersi in una sessione successiva. Lo stato si legge dalla tabella qui sotto.

## Stato

| gruppo | PR | unita | in produzione | voce visibile |
|---|---|---|---|---|
| 1 | — | — | — | — |
| 2 | — | — | — | — |
| 3 | — | — | — | — |
| 4 | — | — | — | — |
