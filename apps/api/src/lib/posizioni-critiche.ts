/**
 * apps/api/src/lib/posizioni-critiche.ts — che cosa vuol dire «posizione critica», in un posto solo.
 *
 * È critica la posizione **attiva** iscritta nel registro delle posizioni critiche
 * (`sys.sys_critical_positions`): è la dichiarazione che porta motivazione e impatto, ed è quella da cui
 * la 000278 deriva le altre. La criticità sull'anagrafica (`position_criticality`) è un grado della
 * posizione: «criticità alta» si conta a parte e non comprende le posizioni del registro. Il filtro
 * sulle posizioni attive lo mette chi legge, sulla sua `sys_positions`.
 *
 * Difetto del 2026-11-28: riquadri, segnali degli agenti e assistente usavano tre definizioni diverse,
 * che davano lo stesso numero solo finché i dati restavano concordi.
 */

/** Frammento SQL: vero se la posizione con quell'identificativo è nel registro. */
export const nelRegistroCritiche = (positionId: string): string =>
  `EXISTS (SELECT 1 FROM sys.sys_critical_positions registro_critiche
            WHERE registro_critiche.critical_position_position_id = ${positionId})`;
