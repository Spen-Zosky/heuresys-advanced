/**
 * apps/api/src/modules/approvals/senza-oggetto.ts — le richieste che aspettano una decisione su qualcosa che non c'è più.
 *
 * Un fascicolo si può cancellare mentre la sua versione aspetta un'approvazione (la riga esce in cascata, la richiesta
 * no): chi deve decidere la trova fra le sue per sempre, e approvarla finirebbe in un errore. Il rito orario delle
 * approvazioni la chiude e ci scrive il perché. Nessuna riga si cancella e nessuno figura come chi ha deciso: i passi
 * restano «saltati». Nessun avviso: la richiesta sparisce da ciò che aspetta, che è quanto serve sapere.
 */
import { pool, withTransaction } from "../../db/client.js";
import { testoRichiestaSenzaOggetto } from "../../lib/notifications/messaggi.js";
import { concludiDecisione } from "./effects/position-assignment.js";
import { TENANT_BLUEPRINT_APPLICATION } from "./effects/tenant-blueprint-application.js";
import { TENANT_BLUEPRINT_APPROVAL } from "./effects/tenant-blueprint-approval.js";
import * as repo from "./repository.js";

/** I tipi che decidono su una versione di fascicolo: quelli di cui si sa dire se l'oggetto c'è ancora. */
const TIPI = [TENANT_BLUEPRINT_APPROVAL, TENANT_BLUEPRINT_APPLICATION];

const SENZA_OGGETTO = `q.approval_request_status IN ('PENDING', 'APPROVED') AND q.approval_request_resource_type = ANY($1::text[])
  AND q.approval_request_resource_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM sys.sys_tenant_blueprint_versions v WHERE v.tenant_blueprint_version_id = q.approval_request_resource_id)`;

/** Torna quante ne ha chiuse. Una transazione per richiesta, riletta sotto lock: rilanciato non rifà niente. */
export async function chiudiRichiesteSenzaOggetto(): Promise<number> {
  const trovate = await pool.query<{ id: string }>(
    `SELECT q.approval_request_id AS id FROM sys.sys_approval_requests q WHERE ${SENZA_OGGETTO} ORDER BY q.created_at, 1`, [TIPI]);
  let chiuse = 0;
  for (const { id } of trovate.rows) {
    const chiusa = await withTransaction(async (client) => {
      const ancora = await client.query(
        `SELECT 1 FROM sys.sys_approval_requests q WHERE ${SENZA_OGGETTO} AND q.approval_request_id = $2 FOR UPDATE OF q`, [TIPI, id]);
      if (ancora.rowCount !== 1) return false;
      for (const passo of await repo.loadSteps(client, id)) {
        if (passo.status === "PENDING" && passo.approverUserId) await repo.markInboxReadForStep(client, passo.approvalStepId, passo.approverUserId);
      }
      await repo.skipPendingGte(client, id, 1);
      await repo.setRequestStatus(client, id, "REJECTED");
      const testo = testoRichiestaSenzaOggetto();
      await concludiDecisione(client, id, { esito: "ANNULLATA", oggetto: testo.subject, motivo: testo.body });
      return true;
    });
    if (chiusa) chiuse++;
  }
  return chiuse;
}
