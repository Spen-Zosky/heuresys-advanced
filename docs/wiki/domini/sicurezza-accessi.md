---
dominio: sicurezza-accessi
natura: riferimento
stato: vivo
aggiornato_il: 2027-01-02
sintesi: Autenticazione separata, perimetro gerarchico e modalità funzionale, maschere e mandati
fonti: [.claude/rules/security-auth.md, apps/api/src/lib/scope/mask.ts, apps/api/src/lib/scope/mandati.ts, apps/api/src/modules/mandate-acts/service.ts, docs/architecture/adr/0036_hierarchical_and_functional_domains.md, docs/architecture/adr/0067_amministratore_tenant_fuori_dai_mandati_hr.md, apps/api/src/lib/accesso.ts]
concetti: [perimetro, mandato, maschera, autenticazione]
---

# Sicurezza e accessi

## Com'è oggi

- L'autenticazione è separata da `sys.sys_users`, nelle tabelle `sys.sys_auth_*` (I7); password Argon2id (ADR-0005), JWT breve con refresh ruotato in cookie HttpOnly e CSRF (ADR-0006). Regole in [security-auth](../../../.claude/rules/security-auth.md).
- L'accesso è l'intersezione di perimetro gerarchico e modalità funzionale `edit/read/mask/none` (ADR-0036, I16-I22); l'isolamento dei tenant è nel middleware, mai RLS (I5).
- I mandati HR (`HRMS_MANAGER`, `PEOPLE_MANAGER`) vedono tutto il tenant salvo le eccezioni di ADR-0036 §5; `TENANT_ADMIN` è un mandato tecnico della Divisione IT, senza ruolo sui contenuti HR (ADR-0067); `PLATFORM_ADMIN` è tecnico e vede `COMPENSATION` ed `EVALUATION` mascherate (ADR-0032, `apps/api/src/lib/scope/mask.ts`); `DPO` ha il perimetro tenant-wide mascherato.
- Il modello dei ruoli: il comando si calcola, il funzionale si decide (ADR-0057); la piattaforma concede ruoli dentro un cliente solo con un motivo scritto (ADR-0055); la forza dell'identificazione segue il mandato (ADR-0050).
- Chi può entrare si controlla a ogni richiesta, non solo all'accesso (`apps/api/src/lib/accesso.ts`): un'utenza non attiva, una sessione chiusa da chi amministra e le persone di un'azienda sospesa o archiviata si fermano subito. La piattaforma resta dentro e può riattivare l'azienda. Un incarico approvato con una data futura dà posizione e accessi da quel giorno, non dalla firma.

## Decisioni in vigore

<!-- generato:decisioni -->
| ADR | Decisione | Status nel file |
|---|---|---|
| [0005](../../architecture/adr/0005_password_hashing_argon2id.md) | Password Hashing: Argon2id | Accepted |
| [0006](../../architecture/adr/0006_auth_strategy_jwt_plus_httponly_cookie.md) | Auth Strategy: Short JWT + Rotated Refresh + HttpOnly Cookie + CSRF | Accepted |
| [0021](../../architecture/adr/0021_ssh_tunnel_automation_and_service_key.md) | SSH tunnel automation via restricted service-account key (B-31 / CW-B62 closure) | ACCEPTED |
| [0027](../../architecture/adr/0027_two_axis_contextual_authorization.md) | Two-axis contextual authorization: the organizational chain gates sensitive personal data, the functional chain gates activities | SUPERSEDED by ADR-0036 |
| [0032](../../architecture/adr/0032_platform_mandate_masks_pay_and_evaluation.md) | The platform mandate stops opening pay and evaluation: `mask` becomes a real state | ACCEPTED |
| [0036](../../architecture/adr/0036_hierarchical_and_functional_domains.md) | Hierarchical and functional domains: the perimeter and the modality are orthogonal | ACCEPTED * |
| [0037](../../architecture/adr/0037_user_deletion_is_anonymization.md) | Cancellare una persona significa anonimizzarla; la cancellazione fisica è la revoca di una creazione | Accepted |
| [0050](../../architecture/adr/0050_identificazione_legata_al_mandato.md) | La forza dell'identificazione segue il mandato funzionale | ACCETTATO il 2026-11-03 da Enzo Spenuso |
| [0055](../../architecture/adr/0055_la_piattaforma_concede_ruoli_nel_cliente_con_un_motivo.md) | La piattaforma concede ruoli dentro un cliente solo con un motivo scritto | ACCETTATO il 2026-11-06 da Enzo Spenuso, alle 01:22 UTC |
| [0057](../../architecture/adr/0057_il_modello_dei_ruoli.md) | Il modello dei ruoli: il comando si calcola, il funzionale si decide | ACCETTATO il 2026-11-10 da Enzo Spenuso, alle 15:16 UTC |
<!-- /generato -->

## Come si fa

| cosa | comando |
|---|---|
| perimetri dell'agente | `python docs/kb/tools/check_concetti_agente.py` |

### Quando chi porta un incarico delicato lascia l'azienda

Vale per `TENANT_ADMIN`, `HRMS_MANAGER`, `DPO` e per gli altri mandati forti (`MANDATE_ROLES` in `apps/api/src/lib/scope/mandati.ts`), e per `PLATFORM_ADMIN`. L'ordine è fisso: prima l'incarico, poi l'utenza. Il servizio rifiuta l'ordine inverso (403 `TARGET_RANK_FORBIDDEN`), perché disattivare l'utenza di un titolare di grado pari o superiore aggirerebbe l'atto a due persone di ADR-0050 D4.

1. Chi può concedere ruoli propone l'atto di revoca dell'incarico (`POST /v1/mandate-acts`, tipo `REVOKE`, con il motivo): per i mandati del tenant lo propone un titolare di `TENANT_ADMIN`, `SECURITY_ADMIN` o `HRMS_MANAGER` del tenant; per `PLATFORM_ADMIN` lo propone un altro `PLATFORM_ADMIN`. Chi lascia può proporre la revoca del proprio incarico ma non la decide.
2. Un secondo titolare che può concedere ruoli approva (`POST /v1/mandate-acts/:id/approve`): non chi ha proposto, non la persona che lascia. Solo l'approvazione toglie il ruolo, e l'effetto porta il riferimento all'atto.
3. Con l'incarico tolto l'utenza è di grado ordinario: chi ha il mandato sulle utenze (`TENANT_ADMIN`, `HRMS_MANAGER`, `PLATFORM_ADMIN`) la disattiva (`DELETE /v1/users/:id`). Se la persona va anche cancellata dai dati, vale la regola di ADR-0037.
4. In emergenza, per una persona di grado ordinario, «Togli subito gli accessi» nella sua scheda sospende l'utenza e chiude le sessioni, con un motivo che resta nella storia; si ridanno dallo stesso riquadro. Per un'utenza compromessa di grado pari o superiore le sessioni si chiudono con `POST /v1/auth/admin/revoke-user/:userId`: lo può fare chi è di grado superiore, e `PLATFORM_ADMIN` anche su un altro `PLATFORM_ADMIN`; chiudere le sessioni non toglie nessun incarico, che si toglie comunque con l'atto.

Se la persona che lascia è l'unica a portare l'incarico, prima si concede lo stesso incarico a chi la sostituisce (stesso atto a due persone, tipo `GRANT`), perché l'atto di revoca ha sempre bisogno di un secondo titolare che lo decida. Lo stesso vale con due soli `PLATFORM_ADMIN`: se uno dei due è irraggiungibile o compromesso, l'altro non può né toglierne l'incarico né disattivarlo; resta la chiusura delle sessioni, e serve un terzo titolare, da concedere prima che serva.

## Storia

<!-- generato:storia -->
Il riordino del 2026-11-25 ha ritirato **5** documenti di questo dominio (lotti: ACC-1 1, B 4). Si recuperano con `git show <commit>:<percorso>` dai commit a1872a180, dbd339511, (il cestino del riordino è stato svuotato il 2026-11-26, voce R14); l'elenco completo è nel [registro dei ritiri](../../piani/riordino-documentazione_20261125/REGISTRO_RITIRI.tsv).

Da dove venivano: `docs/superpowers/specs` 3, `docs/superpowers/plans` 2.
<!-- /generato -->

## Vedi anche

[agenti-ia](agenti-ia.md), [api-backend](api-backend.md).
