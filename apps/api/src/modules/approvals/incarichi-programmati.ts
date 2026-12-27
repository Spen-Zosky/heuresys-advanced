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
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";
import { personaInForza } from "../../lib/scope/persone.js";
import { applicaAdesso, avvisaTrasferimentoAnnullato, parseMeta, rinunciaAlTrasferimento } from "./effects/position-assignment.js";

export interface EsitoProgrammati { trovati: number; applicati: number; falliti: number }

const DISATTIVATA = `EXISTS (SELECT 1 FROM sys.sys_users d
                           WHERE d.user_id = a.user_position_assignment_user_id AND d.user_status = 'DEACTIVATED')`;

/** `$1` è il giorno da considerare oggi, o null. In tutti e due i casi `end_date` è l'ultimo giorno
 *  sulla riga vecchia, compreso: quello scelto per una chiusura, la vigilia per un trasferimento
 *  (o il giorno stesso, per chi ha cominciato proprio quel giorno). Un'utenza disattivata non tiene
 *  incarichi attivi (000188, `v_deactivated_user_active_assignment`): la riga non aspetta. */
const DOVUTE = `a.user_position_assignment_status = 'ACTIVE'
  AND CASE a.user_position_assignment_metadata #>> '{programmato,action}'
        WHEN 'TERMINATE' THEN
          a.user_position_assignment_end_date = (a.user_position_assignment_metadata #>> '{programmato,endDate}')::date
          AND (a.user_position_assignment_end_date < coalesce($1::date, ${OGGI_A_ROMA_SQL}) OR ${DISATTIVATA})
        WHEN 'TRANSFER' THEN
          a.user_position_assignment_end_date = greatest(a.user_position_assignment_start_date,
            (a.user_position_assignment_metadata #>> '{programmato,startDate}')::date - 1)
          AND ((a.user_position_assignment_metadata #>> '{programmato,startDate}')::date <= coalesce($1::date, ${OGGI_A_ROMA_SQL})
               OR ${DISATTIVATA})
        ELSE false
      END`;

type Esito = "applicato" | "rinunciato" | "superato";

/** Una transazione per riga: un incarico che non si può applicare non ferma gli altri. */
async function applica(id: string, oggi: string | null): Promise<Esito> {
  return withTransaction(async (client) => {
    // Riletta sotto lock: fra l'elenco e qui può essere arrivata una decisione nuova.
    const r = await client.query<{ tenant_id: string; in_forza: boolean; ultimo: string; programmato: Record<string, unknown> }>(
      `SELECT a.user_position_assignment_tenant_id AS tenant_id, ${personaInForza("u")} AS in_forza,
              to_char(greatest(a.user_position_assignment_start_date,
                least(a.user_position_assignment_end_date, coalesce($1::date, ${OGGI_A_ROMA_SQL}))), 'YYYY-MM-DD') AS ultimo,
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
      const attiva = await client.query(
        `SELECT 1 FROM sys.sys_positions WHERE position_id = $1 AND position_tenant_id = $2 AND position_is_active`,
        [meta.newPositionId, riga.tenant_id],
      );
      // Chi è sospeso si sposta lo stesso: è ancora in forza, e al rientro trova il posto giusto.
      if (!riga.in_forza || attiva.rowCount !== 1) {
        // Una volta sola, non a ogni ora: un trasferimento fallito a febbraio non deve riuscire a maggio.
        const motivo = await avvisaTrasferimentoAnnullato(client, riga.tenant_id, riga.programmato, riga.in_forza ? "POSIZIONE" : "PERSONA");
        await rinunciaAlTrasferimento(client, riga.tenant_id, id, motivo, riga.in_forza ? null : riga.ultimo);
        console.error(`incarico programmato ${id}: trasferimento annullato, ${riga.in_forza ? "posizione non attiva" : "persona non in forza"}`);
        return "rinunciato";
      }
    }
    if (meta.action !== "TERMINATE" || meta.endDate === riga.ultimo) {
      await applicaAdesso(client, riga.tenant_id, meta);
      return "applicato";
    }
    // Chiusa prima del tempo, finisce oggi: con la data approvata, futura, uscirebbe dall'organico
    // senza comparire fra le uscite. Il giorno approvato resta nelle note.
    await applicaAdesso(client, riga.tenant_id, { ...meta, endDate: riga.ultimo });
    await client.query(
      `UPDATE sys.sys_user_position_assignments
          SET user_position_assignment_notes = concat_ws(' | ', user_position_assignment_notes, $2::text)
        WHERE user_position_assignment_id = $1`,
      [id, `Ultimo giorno approvato: ${meta.endDate}. Chiuso prima perché l'utenza è disattivata.`],
    );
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
