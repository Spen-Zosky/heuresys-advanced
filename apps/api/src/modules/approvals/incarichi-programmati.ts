/**
 * apps/api/src/modules/approvals/incarichi-programmati.ts — le chiusure e i trasferimenti di
 * incarico approvati in anticipo, applicati quando arriva la loro data.
 *
 * L'effetto dell'approvazione (`effects/position-assignment.ts`) lascia la decisione sulla riga, in
 * `metadata.programmato`; qui la si esegue. Gira nel rito orario delle approvazioni (`sla-cli.ts`),
 * mai nell'API che serve le pagine. Rilanciato non rifà niente: una riga applicata non è più ACTIVE.
 *
 * Si toccano solo le righe programmate, e solo se la data è ancora quella approvata: un incarico con
 * una fine scritta da un'altra strada non si chiude da qui.
 */
import type { PoolClient } from "pg";
import { pool, withTransaction } from "../../db/client.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";
import { cognomeNomeSql } from "../../lib/nome-persona-sql.js";
import { emitNotification } from "../../lib/notifications/emit.js";
import { testoTrasferimentoNonAvvenuto } from "../../lib/notifications/messaggi.js";
import { personaInForza } from "../../lib/scope/persone.js";
import { applicaAdesso, parseMeta, rinunciaAlTrasferimento } from "./effects/position-assignment.js";

export interface EsitoProgrammati { trovati: number; applicati: number; falliti: number }

/** `$1` è il giorno da considerare oggi, o null. In tutti e due i casi `end_date` è l'ultimo giorno
 *  sulla riga vecchia, compreso: quello scelto per una chiusura, la vigilia per un trasferimento
 *  (o il giorno stesso, per chi ha cominciato proprio quel giorno). */
const DOVUTE = `a.user_position_assignment_status = 'ACTIVE'
  AND CASE a.user_position_assignment_metadata #>> '{programmato,action}'
        WHEN 'TERMINATE' THEN
          a.user_position_assignment_end_date = (a.user_position_assignment_metadata #>> '{programmato,endDate}')::date
          AND a.user_position_assignment_end_date < coalesce($1::date, ${OGGI_A_ROMA_SQL})
        WHEN 'TRANSFER' THEN
          a.user_position_assignment_end_date = greatest(a.user_position_assignment_start_date,
            (a.user_position_assignment_metadata #>> '{programmato,startDate}')::date - 1)
          AND (a.user_position_assignment_metadata #>> '{programmato,startDate}')::date <= coalesce($1::date, ${OGGI_A_ROMA_SQL})
        ELSE false
      END`;

type Esito = "applicato" | "rinunciato" | "superato";

/** Chi ha proposto e chi ha approvato: la richiesta risulta applicata, e senza un avviso nessuno dei
 *  due saprebbe che lo spostamento non c'è stato. */
async function avvisa(client: PoolClient, tenantId: string, richiesta: unknown, testo: { subject: string; body: string }): Promise<void> {
  if (typeof richiesta !== "string") return;
  const r = await client.query<{ user_id: string }>(
    `SELECT created_by AS user_id FROM sys.sys_approval_requests WHERE approval_request_id = $1 AND created_by IS NOT NULL
      UNION
     SELECT approval_step_decided_by FROM sys.sys_approval_steps
      WHERE approval_step_request_id = $1 AND approval_step_status = 'APPROVED' AND approval_step_decided_by IS NOT NULL`,
    [richiesta],
  );
  for (const { user_id } of r.rows) {
    await emitNotification(client, {
      tenantId, userId: user_id, type: "SYSTEM", ...testo, priority: "HIGH",
      resourceType: "APPROVAL_REQUEST", resourceId: richiesta, actionUrl: `/approvals/${richiesta}`,
    });
  }
}

/** Una transazione per riga: un incarico che non si può applicare non ferma gli altri. */
async function applica(id: string, oggi: string | null): Promise<Esito> {
  return withTransaction(async (client) => {
    // Riletta sotto lock: fra l'elenco e qui può essere arrivata una decisione nuova.
    const r = await client.query<{ tenant_id: string; in_forza: boolean; persona: string; programmato: Record<string, unknown> }>(
      `SELECT a.user_position_assignment_tenant_id AS tenant_id, ${personaInForza("u")} AS in_forza,
              coalesce(${cognomeNomeSql("u")}, '') AS persona,
              a.user_position_assignment_metadata -> 'programmato' AS programmato
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_id = $2 AND ${DOVUTE}
          FOR UPDATE OF a`,
      [oggi, id],
    );
    const riga = r.rows[0];
    if (!riga) return "superato";
    const meta = parseMeta(riga.programmato);
    if (meta.action === "TRANSFER") {
      const nuova = await client.query<{ titolo: string; attiva: boolean }>(
        `SELECT position_title AS titolo, position_is_active AS attiva FROM sys.sys_positions WHERE position_id = $1 AND position_tenant_id = $2`,
        [meta.newPositionId, riga.tenant_id],
      );
      // Chi è sospeso si sposta lo stesso: è ancora in forza, e al rientro trova il posto giusto.
      if (!riga.in_forza || !nuova.rows[0]?.attiva) {
        // Una volta sola, non a ogni ora: un trasferimento fallito a febbraio non deve riuscire a maggio.
        const testo = testoTrasferimentoNonAvvenuto(
          riga.persona, nuova.rows[0]?.titolo ?? "", meta.startDate, riga.in_forza ? "POSIZIONE" : "PERSONA");
        await rinunciaAlTrasferimento(client, riga.tenant_id, id, testo.body, !riga.in_forza);
        await avvisa(client, riga.tenant_id, riga.programmato["approvalRequestId"], testo);
        console.error(`incarico programmato ${id}: trasferimento non avvenuto, ${riga.in_forza ? "posizione non attiva" : "persona non in forza"}`);
        return "rinunciato";
      }
    }
    await applicaAdesso(client, riga.tenant_id, meta);
    return "applicato";
  });
}

export async function applicaIncarichiProgrammati(oggi: string | null = null): Promise<EsitoProgrammati> {
  const r = await pool.query<{ id: string }>(
    `SELECT a.user_position_assignment_id AS id FROM sys.sys_user_position_assignments a
      WHERE ${DOVUTE} ORDER BY a.user_position_assignment_end_date, 1`,
    [oggi],
  );
  const esito: EsitoProgrammati = { trovati: r.rows.length, applicati: 0, falliti: 0 };
  for (const { id } of r.rows) {
    try {
      const come = await applica(id, oggi);
      if (come === "applicato") esito.applicati++;
      if (come === "rinunciato") esito.falliti++;
    } catch (err) {
      esito.falliti++;
      console.error(`incarico programmato ${id} non applicato: ${(err as Error).message}`);
    }
  }
  return esito;
}
