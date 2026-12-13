# Verbale G2 · corsia Advanced · HEURESYS-AI-20261212

Dimostrazione dal vivo di O1 (modifica di un indicatore proposta e decisa dalla persona, applicata da un effetto deterministico) sul banco isolato. Orari in UTC, 12/12/2026. Nessun segreto in questo file.

## Ambiente

| Cosa | Valore |
|---|---|
| Database | `heuresys_banco_ai_1`, cluster `ci` della VM (porta 5436), copia di `heuresys_ci` con commento `COPIA banco HEURESYS-AI-20261212 …`; ruolo `ubuntu` con CONNECT solo su questo database |
| API | codice del ramo `claude/project-thread-yplftc`, `tsx --conditions heuresys-source`, 127.0.0.1:18093, chiavi RS256 e segreto dei cookie creati in memoria all'avvio, `MFA_ENFORCEMENT_ENABLED=false` (ammesso solo in dev/test da `config/env.ts`; senza, l'HRMS_MANAGER del banco andava all'iscrizione del secondo fattore) |
| Persona | Alfieri, Anna (HRMS_MANAGER + USER, BANCO_ALFA), parola d'ordine usa-e-getta creata in memoria dal guidatore e scritta come impronta Argon2id solo sul banco, dopo la guardia su database, porta e commento |
| Guidatore | `giro-g2.mjs` nello scratchpad della sessione (non nel repo): guardia, credenziale, indicatore `BANCO_KPI_G2`, login HTTP vero, chiamate HTTP, righe prima e dopo |

## Giro via API (18:23 UTC)

| Passo | Esito |
|---|---|
| guardia | `heuresys_banco_ai_1`, porta 5436 |
| prima | `BANCO_KPI_G2` descrizione «Descrizione di partenza G2», versione `2026-12-12T18:22:22.367925Z`, `updated_by` vuoto |
| login | 200 `success` |
| `POST /v1/approvals/kpi-proposals` (con `versioneVista`) | 200, richiesta `4b9846ea…` PENDING |
| `POST …/steps/:id/decide` APPROVE | 200 APPROVED |
| `POST …/apply` | 200 APPLIED |
| secondo `POST …/apply` | 409 `NOT_APPROVED` (la ripetizione non riscrive) |
| dopo | descrizione «Tempo medio, in giorni lavorativi, fra la richiesta del cliente e la risposta», versione `2026-12-12T18:23:08.550661Z`, `updated_by` = Alfieri; ricevuta nei metadati della richiesta (`decisaDa` Alfieri, `campi` description, impronte prima e dopo) |

Un tentativo precedente (18:22) è rimasto a metà ed è servito: l'apply senza corpo dichiarato JSON era rifiutato dall'API (400 `FST_ERR_CTP_EMPTY_JSON_BODY`), lo stesso difetto che il ponte del gateway aveva. Corretto nel gateway (`635baa059`) e nel guidatore. Quella richiesta (`36c0ce87…`) è restata APPROVED con la versione di prima.

## Obsoleta dal vivo (18:24 UTC)

| Passo | Esito |
|---|---|
| `POST /v1/approvals/36c0ce87…/apply` (proposta fatta sulla versione `18:22:22`, indicatore cambiato alle `18:23:08`) | 409 `KPI_PROPOSAL_STALE` |
| dopo | indicatore invariato (versione `18:23:08`), richiesta ancora APPROVED, nessuna ricevuta |
| proposta identica allo stato attuale | 409 (`KPI_PROPOSAL_NOOP`: una proposta che non cambia niente non nasce) |

## Giro intero dalla finestra dell'assistente (20:40 UTC)

Gateway del ramo sul banco (127.0.0.1:18790, token dell'abbonamento caricato con lo strumento degli agenti dopo il sì di Enzo, `AGENT_GATEWAY_KPI_DUREVOLE=1` solo qui, persona ammessa: Alfieri), dopo la revisione indipendente (VIA CON NOTE) e le correzioni.

| Passo | Esito |
|---|---|
| prima | `BANCO_KPI_G2` descrizione «Tempo medio, in giorni lavorativi, fra la richiesta del cliente e la risposta», versione `2026-12-12T18:23:08.550661Z` |
| login di Alfieri, `POST /agent` con la richiesta in italiano | 200, flusso SSE |
| evento `approval_required` | strumento `hrx_kpi_defs_upsert`, input `{ id: BANCO_KPI_G2, payload: { description: «Giorni lavorativi medi fra la richiesta del cliente e la prima risposta completa» } }` |
| clic «Consenti» (`POST /agent/approve`, cookie di Alfieri) | 200 `{ ok: true, resolved: true }` |
| richiesta nata dal clic | `0b1d258e…`, origine `assistente-hr`, APPLIED; passo deciso da chi l'ha chiesta (Alfieri), senza firma d'agente, commento «consentita dalla persona nella finestra dell'assistente»; ricevuta con `decisaDa` Alfieri, campi `description`, impronte prima e dopo |
| diario del cancello | una voce `hrx_kpi_defs_upsert`, decisione `deny` (il modello non scrive), ragione `WRITE_APPLIED_DURABLY` |
| risposta del modello | «La modifica è stata salvata. Nell'indicatore è cambiata solo la descrizione…» |
| dopo | descrizione nuova, versione `2026-12-12T20:40:53.488113Z`, `updated_by` Alfieri |
| obsoleta, di nuovo | la richiesta `36c0ce87…` (versione `18:22:22`) applicata ora: 409 `KPI_PROPOSAL_STALE`, nulla scritto |

API e gateway del banco spenti alle 20:42 UTC.

## Come si ripete

Gateway: `AGENT_GATEWAY_PORT=18790 HEURESYS_API=http://127.0.0.1:18093 AGENT_GATEWAY_SUBSCRIPTION_AUTH=1 AGENT_GATEWAY_KPI_DUREVOLE=1 AGENT_GATEWAY_ALLOWED_USER_IDS=<persona> tsx src/server.ts` con il token degli agenti caricato. API: `tsx --conditions heuresys-source <avvio con chiavi in memoria>` con `POSTGRES_HOST=/var/run/postgresql POSTGRES_PORT=5436 POSTGRES_USER=ubuntu POSTGRES_DB=heuresys_banco_ai_1 PORT=18093 MFA_ENFORCEMENT_ENABLED=false`; poi `node giro-g2.mjs` (via API) oppure `node giro-g2.mjs --gateway http://127.0.0.1:18790`. Prove automatiche: `pnpm exec vitest run -c vitest.heuresys-ai.config.ts` in `apps/api` con lo stesso ambiente del database.
