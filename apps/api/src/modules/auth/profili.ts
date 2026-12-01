/**
 * apps/api/src/modules/auth/profili.ts — ADR-0066, un profilo alla volta.
 *
 * Chi ha più ruoli sceglie con quale lavorare, e la sessione porta solo quello (più USER, che è
 * di tutti: regola di Enzo del 2026-10-31). Queste funzioni sono il solo posto che traduce le
 * concessioni della persona nei ruoli e nel tenant di una sessione: login, rinnovo, scelta e
 * cambio di profilo passano tutti da qui, così non esiste una strada che sommi i ruoli.
 *
 * Funzioni pure, senza database: le concessioni arrivano da `getUserRoleGrants`.
 */

import type { RoleCode } from "../../config/constants.js";
import { RUOLO_DI_OGNI_UTENTE } from "../../lib/scope/mandati.js";
import type { UserRoleGrant } from "./repository.js";

/** Il ruolo che accompagna ogni profilo: l'area personale `/me` è di tutti (I17). */
export const RUOLO_DI_TUTTI: RoleCode = RUOLO_DI_OGNI_UTENTE;

/**
 * I profili della persona: i suoi ruoli attivi, escluso USER, senza ripetizioni (ADR-0066 D1).
 * L'ordine è alfabetico e stabile: non è una scala di importanza, e la scelta resta alla persona.
 */
export function profiliDi(grants: readonly UserRoleGrant[]): RoleCode[] {
  return [...new Set(grants.map((g) => g.roleCode).filter((r) => r !== RUOLO_DI_TUTTI))].sort();
}

/** Vero se la persona deve scegliere il profilo prima di lavorare. */
export function serveScelta(grants: readonly UserRoleGrant[]): boolean {
  return profiliDi(grants).length > 1;
}

/**
 * Il profilo con cui la sessione lavora: quello chiesto, se la persona lo ha; il solo profilo,
 * se ne ha uno; null se ne ha più d'uno e nessuno valido è stato chiesto (la sessione deve
 * passare dalla scelta) oppure se ha solo USER.
 */
export function profiloEffettivo(
  grants: readonly UserRoleGrant[],
  chiesto: RoleCode | null | undefined,
): { profilo: RoleCode | null; daScegliere: boolean } {
  const profili = profiliDi(grants);
  if (chiesto && profili.includes(chiesto)) return { profilo: chiesto, daScegliere: false };
  if (profili.length === 1) return { profilo: profili[0]!, daScegliere: false };
  if (profili.length === 0) return { profilo: null, daScegliere: false };
  return { profilo: null, daScegliere: true };
}

/**
 * I ruoli della sessione per un profilo: il profilo e USER, mai altro. Con `profilo` null (la
 * persona ha solo USER) restano i soli ruoli che ha, cioè USER.
 */
export function ruoliDelProfilo(grants: readonly UserRoleGrant[], profilo: RoleCode | null): RoleCode[] {
  const haTutti = grants.some((g) => g.roleCode === RUOLO_DI_TUTTI);
  if (profilo === null) return haTutti ? [RUOLO_DI_TUTTI] : [];
  return haTutti ? [profilo, RUOLO_DI_TUTTI] : [profilo];
}

/**
 * Il tenant della sessione: nessuno (piattaforma) solo se il PROFILO scelto è una concessione di
 * piattaforma; altrimenti il tenant della persona. Prima bastava una concessione di piattaforma
 * qualunque fra quelle della persona per togliere il tenant a tutta la sessione.
 */
export function tenantDelProfilo(
  grants: readonly UserRoleGrant[],
  profilo: RoleCode | null,
  tenantDellaPersona: string,
): string | null {
  if (profilo === null) return tenantDellaPersona;
  const diPiattaforma = grants.some((g) => g.roleCode === profilo && g.isPlatform && g.tenantId === null);
  return diPiattaforma ? null : tenantDellaPersona;
}
