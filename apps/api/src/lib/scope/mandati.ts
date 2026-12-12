/**
 * apps/api/src/lib/scope/mandati.ts — mandato K, R-1 (passo 33/0).
 *
 * ADR-0027/ADR-0036 già dicono "nessuna lista di ruoli locale decide una vista": qui in
 * `lib/scope/` è la fonte, non un'eccezione. Ma `resolver.ts` copre solo l'asse
 * ORGANIZZATIVO (chi vede i dati sensibili di chi). I 93 siti misurati da `I-C` sono
 * domande diverse — «posso concedere un ruolo», «ho il mandato GDPR», «vedo solo i clienti
 * che mi sono stati assegnati» — che finora ogni modulo si riscriveva a mano
 * (`isPlatformAdmin(actor)`, `actor.roles.includes("PLATFORM_ADMIN")`…): 93 copie che
 * potevano divergere senza che nessuna delle altre lo sapesse.
 *
 * Questo file espone quei mandati come PREDICATI, ciascuno definito da UN insieme di ruoli
 * in UN posto. Un ruolo nuovo entra nell'insieme qui e SOLO qui (mandato K, sezione, passo
 * 33): il sito che lo usa non cambia mai quando nasce un ruolo, cambia solo questo file.
 *
 * `haMandatoPiattaformaAssegnato` e `haMandatoGdpr` nascono con l'insieme di OGGI (misurato,
 * non indovinato): il primo vuoto perché il ruolo che lo popola non esiste ancora
 * (D9=B — lo riempiono R-9, R-8, R-5); il secondo con `PLATFORM_ADMIN`, perché è quello che
 * `gdpr/service.ts:43` controlla oggi con `isPlatform(actor)`.
 *
 * `DPO` (R-2, migration 000423) NON entra in `GDPR_MANDATE_ROLES`: decisione C di Enzo
 * (2026-09-18, esiti/RISPOSTE_ENZO.md) — resta tenant-scoped come TENANT_ADMIN/HRMS_MANAGER,
 * che hanno lo stesso permesso RBAC `gdpr:retention` ma lo stesso 403 `PLATFORM_ONLY` da
 * `runRetention` (difetto preesistente, registrato in REGISTRO_SCOPERTE, non risolto qui).
 */

import type { ActorContext } from "../actor.js";
import type { RoleCode } from "../../config/constants.js";
import { HR_MANDATED_ROLES, TENANT_WIDE_MASKED_ROLES } from "./resolver.js";

/** Il mandato tecnico di piattaforma (ADR-0032): apre la superficie, non i dati sensibili. */
export const PLATFORM_MANDATE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["PLATFORM_ADMIN"]);

/**
 * I ruoli di piattaforma che vedono/scrivono solo sui clienti a cui sono stati assegnati
 * (D9=B, mandato K — R-0 ha costruito la tabella di assegnazione con l'insieme vuoto; oggi
 * contiene i quattro ruoli qui sotto, S-22/INC-08). Lo hanno riempito, in ordine di nascita: R-9
 * (`PLATFORM_OPERATOR`, `SALES`), R-8 (`IMPLEMENTATION_CONSULTANT`), R-5
 * (`BLUEPRINT_MANAGER`). `SECURITY_ADMIN` (R-7) NON entra qui: è un ruolo di cliente
 * (mandato, sezione 2, conseguenza c).
 */
export const PLATFORM_ASSIGNED_MANDATE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>([
  "PLATFORM_OPERATOR",
  "SALES",
  // Mandato K, R-5 (2026-09-19, mig. 000430): vede solo i tenant_blueprint dei clienti
  // a cui e' assegnato (D9=B), non tutti come PLATFORM_ADMIN.
  "BLUEPRINT_MANAGER",
  // Mandato K, R-8 (2026-09-19, mig. 000431): vede solo i moduli dell'avviamento
  // (tenant-blueprints, seed-*, tenant-import-runs, tenants) dei clienti a cui e'
  // assegnato (D9=B), non tutti come PLATFORM_ADMIN.
  "IMPLEMENTATION_CONSULTANT",
]);

/**
 * I ruoli del piano di piattaforma: il mandato tecnico e i ruoli assegnati ai clienti (modelli,
 * avviamento, vendita, operazioni). Li concede e li revoca solo chi ha il mandato di piattaforma.
 * Revisione indipendente della #604 (B1, 2026-11-29): `grantRole` fermava solo i ruoli con
 * `auth_role_is_platform = true` (il solo PLATFORM_ADMIN), così un concessore di tenant
 * (TENANT_ADMIN, SECURITY_ADMIN, HRMS_MANAGER) poteva darsi BLUEPRINT_MANAGER o SALES.
 * TAXONOMY_STEWARD e SECURITY_ADMIN restano fuori: sono ruoli di cliente.
 */
export const PLATFORM_PLANE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>([
  ...PLATFORM_MANDATE_ROLES,
  ...PLATFORM_ASSIGNED_MANDATE_ROLES,
]);

export function ruoloDelPianoDiPiattaforma(role: RoleCode): boolean {
  return PLATFORM_PLANE_ROLES.has(role);
}

/**
 * Chi può concedere o revocare un ruolo a un'altra persona (`users/service.ts` `grantRole` /
 * `revokeRole`, e `listRoles` che ne condivide il predicato). `SECURITY_ADMIN` (R-7, migration
 * 000425) vi entra col vincolo di tenant che `TENANT_ADMIN` già ha e `PLATFORM_ADMIN` no:
 * `grantRole` distingue i due casi con `isPlatformAdmin(actor)` (letterale su
 * `roles.includes("PLATFORM_ADMIN")`), quindi `SECURITY_ADMIN` cade da solo nel ramo
 * tenant-scoped — nessun altro sito da toccare per questo vincolo.
 */
export const CAN_GRANT_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>([
  "PLATFORM_ADMIN",
  "TENANT_ADMIN",
  "SECURITY_ADMIN",
  // Enzo, 2026-11-28 (mig. 000531): il Direttore Risorse Umane concede e revoca i ruoli alle
  // persone del proprio tenant. Cade nel ramo tenant-scoped come TENANT_ADMIN; i mandati forti
  // restano un atto che decide un secondo titolare (ADR-0050 D4), le incompatibilità D7 valgono.
  "HRMS_MANAGER",
]);

/**
 * Il mandato GDPR (`gdpr/service.ts`). Oggi = ciò che `isPlatform(actor)` già copriva
 * (misurato: `gdpr/service.ts:43,157`). `DPO` (R-2, migration 000423) NON vi entra —
 * decisione C di Enzo, 2026-09-18: resta tenant-scoped come TENANT_ADMIN/HRMS_MANAGER.
 * La migrazione 000423 toglie `gdpr:erase` a `HRMS_MANAGER` (D3=A, guardia G-D2).
 */
export const GDPR_MANDATE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["PLATFORM_ADMIN"]);

/** Il mandato HR tenant-wide: alias leggibile di `HR_MANDATED_ROLES` (fonte in resolver.ts —
 *  non si duplica l'insieme, si duplica solo il nome per chi legge da qui). */
export function haMandatoHr(actor: ActorContext): boolean {
  return actor.roles.some((r) => HR_MANDATED_ROLES.has(r));
}

export function haMandatoPiattaforma(actor: ActorContext): boolean {
  return actor.roles.some((r) => PLATFORM_MANDATE_ROLES.has(r));
}

/**
 * Variante di `haMandatoPiattaforma` per i siti che non hanno un `ActorContext` completo
 * (es. `auth/service.ts`, che riceve solo `actorRoles: RoleCode[]` nel suo input tipizzato).
 */
export function ruoliHannoMandatoPiattaforma(roles: readonly RoleCode[]): boolean {
  return roles.some((r) => PLATFORM_MANDATE_ROLES.has(r));
}

export function haMandatoPiattaformaAssegnato(actor: ActorContext): boolean {
  return actor.roles.some((r) => PLATFORM_ASSIGNED_MANDATE_ROLES.has(r));
}

export function puoConcedereRuoli(actor: ActorContext): boolean {
  return actor.roles.some((r) => CAN_GRANT_ROLES.has(r));
}

export function haMandatoGdpr(actor: ActorContext): boolean {
  return actor.roles.some((r) => GDPR_MANDATE_ROLES.has(r));
}

/**
 * Chi amministra le utenze delle persone del tenant: le disattiva, le cancella (revoca di creazione,
 * ADR-0037) e ne cambia i campi riservati (email, stato…). Regola di Enzo del 2026-11-28: il ruolo
 * HRMS_MANAGER ha i permessi pieni su tutto ciò che fa funzionare organizzazione e risorse umane,
 * persone comprese; prima il servizio lo riservava al solo TENANT_ADMIN per nome, mentre il permesso
 * RBAC `user:delete` lo aveva già anche HRMS_MANAGER. PEOPLE_MANAGER resta fuori: ha il perimetro del
 * mandato HR ma permessi più stretti (resolver.ts). Il vincolo di tenant resta nel servizio.
 */
export const USER_ACCOUNT_MANDATE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["TENANT_ADMIN", "HRMS_MANAGER"]);

export function haMandatoUtenze(actor: ActorContext): boolean {
  return actor.roles.some((r) => USER_ACCOUNT_MANDATE_ROLES.has(r));
}

/**
 * Il grado di chi porta certi ruoli, per l'amministrazione delle utenze (segnalazione di sicurezza
 * sulla #604, 2026-11-29): 3 il piano di piattaforma, 2 un mandato forte (MANDATE_ROLES: TENANT_ADMIN,
 * HRMS_MANAGER, PEOPLE_MANAGER, DPO, SECURITY_ADMIN, custode delle segnalazioni), 1 ogni altro ruolo.
 * La regola sta sui ruoli, mai sulle persone.
 */
export function gradoDeiRuoli(roles: readonly RoleCode[]): number {
  if (roles.some((r) => ruoloDelPianoDiPiattaforma(r))) return 3;
  if (roles.some((r) => MANDATE_ROLES.has(r))) return 2;
  return 1;
}

/**
 * Nessuno modifica, disattiva o cancella l'utenza di chi ha un grado pari o superiore al proprio:
 * altrimenti chi ha il mandato sulle utenze neutralizzerebbe un mandato forte con un gesto solo,
 * aggirando l'atto a due mani (ADR-0050 D4). Fra ruoli ordinari (grado 1) la regola non si applica:
 * un responsabile modifica i campi ordinari dei suoi collaboratori.
 *
 * PLATFORM_ADMIN sta sopra ogni altro grado, ma non su un altro PLATFORM_ADMIN: l'incarico di
 * piattaforma si toglie con l'atto deciso da un secondo titolare (revisione Fable della #641,
 * 2026-11-29), e solo dopo l'utenza si disattiva. Lo stesso vale per la chiusura delle sessioni
 * (`azione: "sessioni"`) con una sola eccezione: PLATFORM_ADMIN la può fare anche su un altro
 * PLATFORM_ADMIN, perché è la misura d'emergenza su un'utenza compromessa e non toglie nessun incarico.
 */
export function puoAmministrareRuoliDi(
  ruoliAttore: readonly RoleCode[],
  ruoliBersaglio: readonly RoleCode[],
  azione: "utenza" | "sessioni" = "utenza",
): boolean {
  if (ruoliHannoMandatoPiattaforma(ruoliAttore)) {
    return azione === "sessioni" || !ruoliHannoMandatoPiattaforma(ruoliBersaglio);
  }
  const bersaglio = gradoDeiRuoli(ruoliBersaglio);
  return bersaglio === 1 || bersaglio < gradoDeiRuoli(ruoliAttore);
}

export function puoAmministrareUtenzaDi(actor: ActorContext, ruoliBersaglio: readonly RoleCode[]): boolean {
  return puoAmministrareRuoliDi(actor.roles, ruoliBersaglio, "utenza");
}

/** Chi gestisce i modelli (F14, Enzo 2026-11-26): apre ogni fascicolo di configurazione, in elenco e
 *  in scheda, senza il perimetro dei clienti assegnati. */
export const MODEL_MANAGEMENT_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["BLUEPRINT_MANAGER"]);

export function haMandatoGestioneModelli(actor: ActorContext): boolean {
  return actor.roles.some((r) => MODEL_MANAGEMENT_ROLES.has(r));
}

/** Chi disegna i processi del tenant (ADR-0060, voce P3): cambia il responsabile di ogni processo,
 *  non solo di quelli di cui regge la posizione. Si somma al mandato HR, che lo fa già. */
export const PROCESS_DESIGN_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["BLUEPRINT_MANAGER"]);

export function haMandatoDisegnoProcessi(actor: ActorContext): boolean {
  return haMandatoHr(actor) || actor.roles.some((r) => PROCESS_DESIGN_ROLES.has(r));
}

/**
 * Il ruolo di ogni utente (regola di Enzo del 2026-10-31, invariante I17): «il ruolo user è
 * comune a ogni user e con /me ogni user accede a tutti i suoi dati». La risoluzione dei
 * ruoli al login lo aggiunge quando manca la riga di assegnazione
 * (`modules/auth/repository.ts`, `getUserRoleGrants`): sta qui perché il nome di un ruolo
 * che decide una capacità vive in `lib/scope/` e solo qui (cricchetto S-5).
 */
export const RUOLO_DI_OGNI_UTENTE: RoleCode = "USER";

/**
 * Chi decide le richieste della persona all'azienda (certificati e richieste generiche, pagina
 * Le mie richieste, piano pagine mancanti gruppo 4b): i responsabili della Direzione HR del
 * tenant. Sta qui perché il nome di un ruolo che decide una capacità vive in `lib/scope/` (S-5).
 */
export const RUOLO_CHE_DECIDE_LE_RICHIESTE_HR: RoleCode = "HRMS_MANAGER";

/**
 * I mandati funzionali che aprono le PROPRIE superfici amministrative nel menu (analisi
 * interfacce del 2026-10-31, D-17; ADR-0050, «il ruolo segue il lavoro»): DPO e
 * SECURITY_ADMIN non hanno un dominio organizzativo, per costruzione, e la voce compare
 * solo se la coppia permesso dichiarata è concessa dal mandato stesso
 * (`modules/me/service.ts`, `getInterfaces`).
 */
export const MANDATI_FUNZIONALI_CON_SUPERFICIE: ReadonlySet<RoleCode> = new Set<RoleCode>([
  "DPO",
  "SECURITY_ADMIN",
]);

/**
 * ADR-0050 D1 — l'insieme dei MANDATI FORTI: chi li porta vede, o governa, ciò che sta oltre la
 * propria catena. Un solo insieme, composto dagli altri e non elencato a mano: ogni regola
 * dell'ADR (secondo fattore senza esenzioni D2, esenzioni a scadenza D3, concessione come atto
 * D4, nuova conferma D5, agenti senza mandati D6) lo legge da qui.
 */
export const MANDATE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>([
  ...HR_MANDATED_ROLES,
  ...TENANT_WIDE_MASKED_ROLES,
  ...PLATFORM_MANDATE_ROLES,
  // ADR-0067 D4: fuori dai mandati HR, TENANT_ADMIN resta un mandato forte (atto a due persone).
  "TENANT_ADMIN",
  "SECURITY_ADMIN",
  "WHISTLEBLOWING_CUSTODIAN",
]);

/**
 * ADR-0050 D6 emendato (2026-11-18): i mandati che un agente non usa nemmeno in lettura. La custodia
 * delle segnalazioni (isolamento assoluto, ADR-0036 §5) e la sicurezza (credenziali, sessioni,
 * fattori: non sono dati di dominio). Gli altri mandati della persona valgono per le letture.
 */
export const MANDATI_MAI_ALL_AGENTE: ReadonlySet<RoleCode> = new Set<RoleCode>(["WHISTLEBLOWING_CUSTODIAN", "SECURITY_ADMIN"]);

/** ADR-0050 D1: la persona porta almeno un mandato forte. */
export function ruoliPortanoMandato(roles: readonly RoleCode[]): boolean {
  return roles.some((r) => MANDATE_ROLES.has(r));
}

/**
 * ADR-0050 D7 — separazione dei compiti: le coppie di mandati che non stanno sulla stessa persona.
 * Copia di `sys.f_mandati_incompatibili()` (mig 000475), che le fa rispettare a ogni concessione;
 * la parità la verifica adr0050-mandato-atto.integration.test.ts. Qui servono a rifiutare la
 * proposta subito, invece di lasciarla arrivare all'approvazione per farla cadere lì.
 */
export const INCOMPATIBILI: ReadonlyArray<readonly [RoleCode, RoleCode]> = [
  ["WHISTLEBLOWING_CUSTODIAN", "TENANT_ADMIN"],
  ["WHISTLEBLOWING_CUSTODIAN", "HRMS_MANAGER"],
  ["WHISTLEBLOWING_CUSTODIAN", "PEOPLE_MANAGER"],
  ["WHISTLEBLOWING_CUSTODIAN", "SECURITY_ADMIN"],
  ["SECURITY_ADMIN", "TENANT_ADMIN"],
  ["DPO", "TENANT_ADMIN"],
  ["DPO", "HRMS_MANAGER"],
  ["DPO", "PEOPLE_MANAGER"],
];

/** ADR-0050 D7: il primo ruolo già portato che non può stare con `ruolo`, oppure null. */
export function mandatoIncompatibileCon(ruolo: RoleCode, portati: readonly RoleCode[]): RoleCode | null {
  for (const altro of portati) {
    if (INCOMPATIBILI.some(([a, b]) => (a === ruolo && b === altro) || (a === altro && b === ruolo))) return altro;
  }
  return null;
}

/**
 * Chi legge la conoscenza tecnica della piattaforma nella biblioteca dell'assistente: wiki, ADR,
 * guide tecniche (ADR-0065 D8, decisione di Enzo del 2026-11-30). Il pubblico TECNICO delle fonti
 * della piattaforma si apre solo a questi ruoli; gli altri vedono le fonti per TUTTI.
 */
export const KNOWLEDGE_TECH_MANDATE_ROLES: ReadonlySet<RoleCode> = new Set<RoleCode>(["PLATFORM_ADMIN", "HRMS_MANAGER"]);

export function haMandatoConoscenzaTecnica(actor: ActorContext): boolean {
  return actor.roles.some((r) => KNOWLEDGE_TECH_MANDATE_ROLES.has(r));
}
