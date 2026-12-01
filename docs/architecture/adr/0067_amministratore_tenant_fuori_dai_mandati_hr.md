# ADR-0067 — Amministratore tenant fuori dai mandati HR

- **Status**: ACCETTATO il 2026-12-01 da Enzo Spenuso. Alle 13:21 UTC (14:21 ora di Roma), nel progetto «ENZO: heuresys ecosystem», ha scritto: «se non risolviamo perché Amministratore tenant compare ancora fra i ruoli HR e non permettiamo a valentina conti di entrare come HR io non posso vedere il cockpit». Alle 13:37 UTC, sulla scheda «A chi affido il ruolo Amministratore tenant su RTL?», ha scelto «Pietro Gallo», una persona della Divisione IT.
- **Date**: 2026-12-01
- **Redatto da**: Claude Code, thread «Scegliere il ruolo al login» del progetto «ENZO: heuresys ecosystem».
- **Builds on**: ADR-0027 e ADR-0036 (i due assi, i mandati HR), ADR-0050 (mandati forti e atto a due persone), ADR-0066 (un profilo alla volta); la definizione di TENANT_ADMIN data da Enzo il 2026-11-29 alle 16:27 ora di Roma e riportata in ADR-0064 B3 (PR #642, proposto): «è il responsabile della gestione tecnologica e lavora nella Divisione IT […] Non ha alcun ruolo sui contenuti».
- **Emenda**: l'invariante I22 di `CLAUDE.md` (e ADR-0036 nel punto in cui elenca TENANT_ADMIN fra i mandati HR). I mandati HR sono ora HRMS_MANAGER e PEOPLE_MANAGER.
- **Metro ADR-0063**: asse 1 (sicurezza e perimetri); criterio 1 (gli agenti lavorano con i permessi della persona, che devono essere quelli del suo lavoro).
- **Non tocca**: i permessi RBAC di TENANT_ADMIN (l'elenco dei permessi di contenuto da togliere è in ADR-0064 §4 e resta un seguito), il ciclo di vita tecnico delle utenze, la concessione dei ruoli, le cinque eccezioni di ADR-0036 §5.

> **In parole semplici.**
> 1. L'Amministratore tenant è un ruolo tecnico della Divisione IT: integrazioni, connettori, importazioni, help desk. Non legge più i dati delle persone di tutto il tenant come se fosse un responsabile HR.
> 2. I responsabili HR restano HRMS_MANAGER e PEOPLE_MANAGER.
> 3. In RTL il ruolo passa da Valentina Conti a Pietro Gallo, con l'atto a due persone. Valentina Conti entra con il profilo HR e da lì vede il cockpit (ADR-0066).

## §1 — Contesto

Letto nel codice il 2026-12-01: `HR_MANDATED_ROLES` in `apps/api/src/lib/scope/resolver.ts` conteneva TENANT_ADMIN. Da quell'insieme dipendono il perimetro dell'intero tenant in chiaro (`TENANT_WIDE_MANDATE_ROLES`), la deroga alla mascheratura del mandato di piattaforma (`masksUnderPlatformMandate` in `mask.ts`), i destinatari ammessi delle segnalazioni degli agenti con base MANDATO_HR (guardia G3 di `sys.sys_agent_signal_destinatario_ammesso`, migrazione 000522) e i moduli che leggono il mandato HR (`users`, `quadro`, `agent-signals`, `recruiting`). In produzione (lettura del 2026-12-01 alle 13:35 UTC) TENANT_ADMIN era tenuto solo da Valentina Conti, capo della Divisione Risorse Umane e Organizzazione, che tiene anche HRMS_MANAGER e MANAGER.

## §2 — Decisioni

**D1 — TENANT_ADMIN non è un mandato HR.** Esce da `HR_MANDATED_ROLES`, e quindi da `TENANT_WIDE_MANDATE_ROLES` e dalla deroga alla mascheratura di piattaforma. Il suo perimetro sui dati delle persone torna quello dell'asse gerarchico, come per ogni altro ruolo.

**D2 — La guardia del database segue.** La guardia G3 della 000522 ammette come destinatari con base MANDATO_HR solo HRMS_MANAGER e PEOPLE_MANAGER. Si emenda il file che la crea (ADR-0035), che la riscrive a ogni applicazione della catena.

**D3 — I candidati delle importazioni.** TENANT_ADMIN vede lo stato di una corsa di importazione, non i candidati in chiaro che porta: esce da `VEDONO_I_CANDIDATI_IMPORTATI_IN_CHIARO` (`mask.ts`).

**D4 — Restano a TENANT_ADMIN** il ciclo di vita tecnico delle utenze (`USER_ACCOUNT_MANDATE_ROLES`) e, finché ADR-0064 non è accettato, la proposta di concessione dei ruoli (`CAN_GRANT_ROLES`). È ancora un mandato forte (ADR-0050): si concede e si toglie con l'atto a due persone.

**D5 — In RTL il ruolo va a una persona della Divisione IT.** Scelta di Enzo: Pietro Gallo, responsabile della Direzione Sviluppo Software e Canali Digitali. Prima la concessione, poi la revoca a Valentina Conti, così il tenant non resta senza amministratore.

## §3 — Conseguenze

- Chi entra con il profilo Amministratore tenant non vede più in chiaro i dati delle persone fuori dalla propria catena. I test che usavano TENANT_ADMIN come mandato HR passano al ruolo HR.
- I permessi RBAC di contenuto ancora concessi a TENANT_ADMIN (ADR-0064 §4, riga 1) restano un seguito, da decidere con ADR-0064.

## §4 — Come si verifica

`rg -n '"TENANT_ADMIN"' apps/api/src/lib/scope/resolver.ts` non trova niente dentro `HR_MANDATED_ROLES`. In produzione, chi tiene TENANT_ADMIN:

```sql
select u.user_email from sys.sys_user_auth_roles ur
  join sys.sys_auth_roles r on r.auth_role_id = ur.user_auth_role_role_id
  join sys.sys_users u on u.user_id = ur.user_auth_role_user_id
 where r.auth_role_code = 'TENANT_ADMIN' and ur.user_auth_role_revoked_at is null;
```
