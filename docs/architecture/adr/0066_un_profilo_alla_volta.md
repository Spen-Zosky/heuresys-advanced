# ADR-0066 — Un profilo alla volta: chi ha più ruoli sceglie con quale lavorare

- **Status**: ACCETTATO il 2026-12-01 da Enzo Spenuso, alle 02:34 UTC (03:34 ora di Roma), nel thread «Scegliere il ruolo al login», sulla scheda «Approvi ADR-0066, un profilo alla volta per chi ha più ruoli?»: «Sì, ma capo unità sempre». La proposta limitava il perimetro di chi dirige un'unità ai profili di guida; la scelta di Enzo lo tiene in ogni profilo, e D5 è scritta così.
- **Date**: 2026-12-01
- **Redatto da**: Claude Code, thread «Scegliere il ruolo al login» del progetto «ENZO: heuresys ecosystem».
- **Richiesta**: Enzo Spenuso, 2026-12-01 alle 03:26 ora di Roma: un utente con più ruoli funzionali, come Valentina Conti (Amministratore tenant e capo della divisione Risorse umane e organizzazione), deve poter scegliere al login con quale profilo entrare, perché i perimetri possono essere diversi; il problema è trasversale e non si risolve dando all'utente il ruolo più ampio, che violerebbe il rispetto dei contesti dei ruoli e dei perimetri.
- **Builds on**: ADR-0027 e ADR-0036 (i due assi, perimetri e mandati), ADR-0050 (mandati forti, secondo fattore, D6 l'agente non porta mandati), ADR-0040 (l'agente legge ciò che legge la persona), ADR-0063 (Heuresys AI-driven); regola di Enzo del 2026-10-31 (il ruolo segue il lavoro) e del 2026-10-31 (USER è comune a ogni utente).
- **Metro ADR-0063**: asse 1 (sicurezza e perimetri), asse 3 (agenti con i permessi della persona); criterio 1 (gli agenti lavorano con le persone secondo i loro permessi).
- **Non tocca**: gli invarianti I1-I23 (anzi li rende veri anche per chi ha più ruoli), la tabella delle concessioni `sys.sys_user_auth_roles`, i permessi di ciascun ruolo, il cancello delle scritture degli agenti.

> **In parole semplici.**
> 1. Chi ha un solo ruolo (oltre a «Dipendente», che hanno tutti) entra come oggi.
> 2. Chi ne ha più d'uno, dopo password e secondo fattore, sceglie il profilo. Lavora con quello e con nient'altro: permessi, perimetro, barra laterale, cockpit, assistente e agenti.
> 3. Per cambiare profilo esce e rientra (fase 1, scelta di Enzo del 2026-12-01). Il cambio dall'intestazione senza ridigitare la password è la fase 2: l'API lo sa già fare (D4), manca il comando nel web.
> 4. Non esiste più un caso in cui i permessi di due ruoli si sommano.

## §1 — Contesto

Letto nel codice il 2026-12-01 (commit `7dfd0b6`). Al login, al rinnovo e in `/v1/auth/me` l'API legge tutte le concessioni attive della persona (`getUserRoleGrants`, `apps/api/src/modules/auth/repository.ts`) e mette tutti i ruoli nel gettone di accesso (`issueLoginBundle`, `apps/api/src/modules/auth/service.ts`). Ogni decisione a valle legge quell'elenco: `requirePermission` concede un permesso se lo ha almeno uno dei ruoli (`userHasPermission`, `apps/api/src/middleware/rbac.ts`), il perimetro organizzativo prende il più largo fra i ruoli (`resolveOrgReadScope`, `apps/api/src/lib/scope/resolver.ts`), il web mostra il ruolo di precedenza più alta (`primaryRoleOf`, `apps/web/src/lib/role-precedence.ts`) e il gettone d'agente eredita i ruoli della sessione (`apps/api/src/modules/agent-tokens/routes.ts`). Il risultato è l'unione dei permessi e il più largo dei perimetri: esattamente ciò che la richiesta esclude.

Misurato in produzione il 2026-12-01 alle 03:30 ora di Roma (lettura con l'utente di sola lettura, concessioni non revocate, escluso USER): 9 utenze hanno più di un ruolo. Fra queste `valentina.conti@rtl-bank.org` (HRMS_MANAGER, MANAGER, TENANT_ADMIN), `maria.colombo@rtl-bank.org` (MANAGER, PEOPLE_MANAGER), `beatrice.russo@rtl-bank.org` (RECRUITER, TAXONOMY_STEWARD, TEAM_LEADER), `enzo.spenuso@heuresys.com` (CEO, PLATFORM_ADMIN). Il comando che rifà la misura è nel §4.

## §2 — Decisioni

**D1 — Un profilo è un ruolo.** I profili di una persona sono i suoi ruoli attivi, escluso USER. USER accompagna sempre il profilo scelto, perché l'area personale `/me` è di tutti (regola del 2026-10-31). La sessione porta solo il profilo e USER; non porta mai due ruoli funzionali o gerarchici insieme. Chi ha un solo profilo non sceglie niente.

**D2 — La scelta al login, sempre.** Dopo la password e il secondo fattore, chi ha più profili riceve una sessione ristretta di scelta: nessun permesso, valida solo per leggere i propri profili e sceglierne uno, che scade con il gettone di accesso (15 minuti). Il profilo usato l'ultima volta è proposto in cima, ma non scelto in automatico. La pagina di scelta (`/scegli-profilo`) è in italiano e in inglese, con l'italiano di default, e mostra per ogni profilo il nome del ruolo; una pagina autenticata aperta da una sessione di sola scelta rimanda lì. La sessione di sola scelta si usa una volta (la sessione nuova prende la sua famiglia, e un secondo uso la trova già aperta) e non vale più se, dopo la sua emissione, le sessioni della persona sono state chiuse d'autorità (revoca dell'amministratore, reset o cambio della password, blocco).

**D3 — Il profilo vive nella sessione.** Il profilo scelto sta nel gettone di accesso (claim `ar`) e sulla riga di rinnovo (colonna nuova su `sys.sys_auth_refresh_tokens`). A ogni rinnovo l'API ricontrolla che la concessione sia ancora attiva: se è stata revocata, la sessione si chiude anche quando alla persona resta un solo altro profilo (motivo `ROLE_UNAVAILABLE`, errore `ROLE_SELECTION_REQUIRED`) e la persona riparte dal login e dalla scelta, invece di allargarsi o di scegliere da sé. `/v1/auth/me` restituisce i ruoli della sessione, il profilo attivo e l'elenco dei profili disponibili.

**D4 — Il cambio di profilo chiude la sessione vecchia.** Dall'intestazione si cambia profilo senza ridigitare la password (`POST /v1/auth/active-role`, con CSRF). L'API revoca l'intera famiglia della sessione con il motivo `ROLE_SWITCH` e ne apre una nuova solo se quella famiglia era ancora viva: da una sessione già chiusa (uscita, revoca, reset) il gettone di accesso rimasto nel browser non apre niente (`SESSION_REVOKED`); i gettoni d'agente nati dalla sessione vecchia smettono di valere subito, perché vivono quanto la loro famiglia. L'ora dell'ultima conferma del secondo fattore passa alla sessione nuova (ADR-0050 D5): un cambio di profilo non è una conferma e non la azzera.

**D5 — Chi dirige un'unità vede la sua catena in ogni profilo.** Il perimetro organizzativo di chi dirige un'unità dell'organigramma nasce dalla posizione, non da un ruolo (`isOrgUnitManager`, `apps/api/src/lib/scope/resolver.ts`), e resta in ogni profilo, anche tecnico: è il fatto di essere a capo di una catena (I22), non un permesso che si somma. I permessi restano quelli del solo profilo scelto: la catena dice su chi, il profilo dice che cosa (decisione di Enzo del 2026-12-01).

**D6 — Tutto ciò che legge i ruoli legge il profilo.** Permessi, perimetro, mascheratura, barra laterale, cockpit, Backstage, assistente e agenti leggono già i ruoli della sessione: con D1-D4 seguono il profilo senza un secondo meccanismo. Restano sulle concessioni complete della persona, perché riguardano la persona e non la sessione: l'obbligo del secondo fattore per chi porta un mandato forte (ADR-0050 D1/D2), la regola «mai più di quanto abbia chi delega» delle deleghe (ADR-0051) e la revoca amministrativa.

**D7 — Il registro.** Ogni scelta e ogni cambio di profilo scrivono una riga in `sys.sys_auth_login_events` (tipi nuovi `ROLE_SELECTED` e `ROLE_SWITCHED`, con il profilo di prima e quello di dopo). Il registro di accesso ai perimetri (la riga `scope.access` del log, `apps/api/src/lib/scope/audit.ts`) porta il profilo attivo, così ogni lettura si spiega con il profilo con cui è avvenuta.

**Attuazione in due fasi** (decisione di Enzo del 2026-12-01 alle 04:23 UTC, sulla scheda «Procedo con la fase 1, solo la scelta del profilo al login?»: «Sì, fase 1 ora»). La fase 1 porta in produzione D1, D2, D3, D5, D6, D7 e la parte di D4 che sta nell'API (`POST /v1/auth/active-role` da una sessione piena); nel web, per cambiare profilo si esce e si rientra. La fase 2 aggiunge il comando di cambio nell'intestazione.

## §3 — Conseguenze

- Una migrazione (numero da prenotare dopo il 000548): colonna del profilo sulle righe di rinnovo, motivo di revoca `ROLE_SWITCH`, tipi di evento `ROLE_SELECTED` e `ROLE_SWITCHED`. Si estendono i due vincoli esistenti nel file che li crea, senza toccare i dati.
- Le sessioni aperte prima del rilascio non hanno un profilo: al primo rinnovo chi ha più profili passa dalla scelta. Nessuna sessione resta con l'unione dei ruoli.
- Il web perde la precedenza dei ruoli come criterio di autorizzazione visibile: l'intestazione mostra il profilo attivo, non il «più rappresentativo».
- Chi ha più profili fa una scelta in più a ogni login. È il costo voluto.
- Fuori da questo ADR: quali ruoli debba avere ciascuna persona e che cosa veda TENANT_ADMIN (ADR-0064, proposto); dal 2026-12-01 TENANT_ADMIN non sta più fra i mandati HR in `HR_MANDATED_ROLES` (ADR-0064 B3, decisione di Enzo).

## §4 — Prova

Misura delle utenze con più profili (sola lettura, produzione):

```sql
select u.user_email, string_agg(r.auth_role_code, ',' order by r.auth_role_code)
  from sys.sys_user_auth_roles uar
  join sys.sys_auth_roles r on r.auth_role_id = uar.user_auth_role_role_id
  join sys.sys_users u on u.user_id = uar.user_auth_role_user_id
 where uar.user_auth_role_revoked_at is null and r.auth_role_code <> 'USER'
 group by 1 having count(*) > 1 order by 1;
```

Il lavoro si chiude con la prova dal vivo in produzione: login come `valentina.conti@rtl-bank.org`, scelta di ciascun profilo, e per ognuno la barra laterale, un elenco di persone con il suo conteggio, il cockpit e una domanda all'assistente; poi il cambio di profilo dall'intestazione e le righe nel registro.
