/**
 * apps/api/src/lib/scope/incarichi-in-attesa.ts — un incarico nuovo approvato in anticipo non ha ancora una riga: la
 * decisione aspetta sulla richiesta (`metadata.programmata`); un trasferimento aspetta sull'incarico che si lascia
 * (`metadata.programmato`). Vedi `approvals/effects/position-assignment.ts`.
 *
 * Chi cerca le mancanze (persone senza posizione, posizioni scoperte) le deve guardare: chi comincia fra un mese
 * non è stato dimenticato. La stessa condizione sta in `sys.fn_organization_integrity_violations` (000393).
 */
const attesa = (chiave: "userId" | "positionId", id: string) =>
  `EXISTS (SELECT 1 FROM sys.sys_approval_requests in_attesa
            WHERE in_attesa.approval_request_resource_type = 'USER_POSITION_ASSIGNMENT'
              AND in_attesa.approval_request_metadata #>> '{programmata,${chiave}}' = ${id}::text)`;

/** La persona (`alias` di `sys_users`) ha un incarico già approvato che deve ancora cominciare. */
export const personaAttesa = (alias: string) => attesa("userId", `${alias}.user_id`);

/** Sulla posizione (`alias` di `sys_positions`) qualcuno è già atteso, per un incarico nuovo o un trasferimento. */
export const posizioneAttesa = (alias: string) =>
  `(${attesa("positionId", `${alias}.position_id`)}
    OR EXISTS (SELECT 1 FROM sys.sys_user_position_assignments arriva
                WHERE arriva.user_position_assignment_status = 'ACTIVE'
                  AND arriva.user_position_assignment_metadata #>> '{programmato,newPositionId}' = ${alias}.position_id::text))`;
