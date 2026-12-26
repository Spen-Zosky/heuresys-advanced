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
import { pool, withTransaction } from "../../db/client.js";
import { ConflictError } from "../../errors/index.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";
import { applicaAdesso, parseMeta } from "./effects/position-assignment.js";

export interface EsitoProgrammati { trovati: number; applicati: number; falliti: number }

/** `$1` è il giorno da considerare oggi, o null. L'ultimo giorno di una chiusura è compreso. */
const DOVUTE = `a.user_position_assignment_status = 'ACTIVE'
  AND to_char(a.user_position_assignment_end_date, 'YYYY-MM-DD')
      = coalesce(a.user_position_assignment_metadata #>> '{programmato,endDate}',
                 a.user_position_assignment_metadata #>> '{programmato,startDate}')
  AND CASE a.user_position_assignment_metadata #>> '{programmato,action}'
        WHEN 'TERMINATE' THEN a.user_position_assignment_end_date < coalesce($1::date, ${OGGI_A_ROMA_SQL})
        WHEN 'TRANSFER' THEN a.user_position_assignment_end_date <= coalesce($1::date, ${OGGI_A_ROMA_SQL})
        ELSE false
      END`;

/** Una transazione per riga: un incarico che non si può applicare non ferma gli altri. */
async function applica(id: string, oggi: string | null): Promise<boolean> {
  return withTransaction(async (client) => {
    // Riletta sotto lock: fra l'elenco e qui può essere arrivata una decisione nuova.
    const r = await client.query<{ tenant_id: string; user_status: string; programmato: Record<string, unknown> }>(
      `SELECT a.user_position_assignment_tenant_id AS tenant_id, u.user_status,
              a.user_position_assignment_metadata -> 'programmato' AS programmato
         FROM sys.sys_user_position_assignments a
         JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
        WHERE a.user_position_assignment_id = $2 AND ${DOVUTE}
          FOR UPDATE OF a`,
      [oggi, id],
    );
    const riga = r.rows[0];
    if (!riga) return false;
    const meta = parseMeta(riga.programmato);
    if (meta.action === "TRANSFER" && riga.user_status !== "ACTIVE") {
      throw new ConflictError("la persona non e' piu' attiva: il trasferimento programmato non si applica", "APPLY_EFFECT_FAILED");
    }
    await applicaAdesso(client, riga.tenant_id, meta);
    return true;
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
      if (await applica(id, oggi)) esito.applicati++;
    } catch (err) {
      esito.falliti++;
      console.error(`incarico programmato ${id} non applicato: ${(err as Error).message}`);
    }
  }
  return esito;
}
