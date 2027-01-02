/**
 * apps/api/src/modules/approvals/incarichi-programmati.ts — le chiusure, i trasferimenti e le
 * assegnazioni approvati in anticipo, applicati quando arriva la loro data.
 *
 * L'effetto dell'approvazione (`effects/position-assignment.ts`) lascia la decisione sulla riga, in
 * `metadata.programmato`; qui la si esegue. Gira nel rito orario delle approvazioni (`sla-cli.ts`),
 * mai nell'API che serve le pagine. Rilanciato non rifà niente: una riga applicata non è più ACTIVE.
 *
 * Si toccano solo le righe programmate, e solo se la data è ancora quella approvata: un incarico con
 * una fine scritta da un'altra strada non si chiude da qui.
 *
 * Le assegnazioni nuove non hanno ancora una riga: la decisione aspetta sulla richiesta approvata
 * (`metadata.programmata`). Vengono per ultime, così chi finisce ieri e comincia oggi trova libero il posto.
 */
import { pool, withTransaction } from "../../db/client.js";
import { ConflictError } from "../../errors/index.js";
import type { CausaAssegnazioneAnnullata } from "../../lib/notifications/messaggi.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";
import { personaInForza } from "../../lib/scope/persone.js";
import {
  applicaAdesso, applicaIncaricoOChiudi, avvisaAssegnazioneAnnullata, avvisaChiusuraAnticipata, avvisaTrasferimentoAnnullato, concludiDecisione, parseMeta, rinunciaAllaDecisione,
  PRIMARY_GIA_ATTIVO, PRINCIPALE_SOVRAPPOSTO, USER_POSITION_ASSIGNMENT,
} from "./effects/position-assignment.js";
import { chiudiSenzaEffetto, markApplied } from "./repository.js";

export interface EsitoProgrammati { trovati: number; applicati: number; falliti: number }

const DISATTIVATA = `EXISTS (SELECT 1 FROM sys.sys_users d
                           WHERE d.user_id = a.user_position_assignment_user_id AND d.user_status = 'DEACTIVATED')`;

/** `$1` è il giorno da considerare oggi, o null. In tutti e due i casi `end_date` è l'ultimo giorno
 *  sulla riga vecchia, compreso: quello scelto per una chiusura, la vigilia per un trasferimento. Un'utenza disattivata non tiene
 *  incarichi attivi (000188, `v_deactivated_user_active_assignment`): la riga non aspetta. */
const DOVUTE = `a.user_position_assignment_status = 'ACTIVE'
  AND CASE a.user_position_assignment_metadata #>> '{programmato,action}'
        WHEN 'TERMINATE' THEN
          a.user_position_assignment_end_date = (a.user_position_assignment_metadata #>> '{programmato,endDate}')::date
          AND (a.user_position_assignment_end_date < coalesce($1::date, ${OGGI_A_ROMA_SQL}) OR ${DISATTIVATA})
        WHEN 'TRANSFER' THEN
          a.user_position_assignment_end_date = (a.user_position_assignment_metadata #>> '{programmato,startDate}')::date - 1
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
        await rinunciaAllaDecisione(client, riga.tenant_id, id, motivo, riga.in_forza ? null : riga.ultimo);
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
    await avvisaChiusuraAnticipata(client, riga.tenant_id, riga.programmato, riga.ultimo);
    return "applicato";
  });
}

/** `$1` è il giorno da considerare oggi, o null. Chi è disattivato non comincerà: non si aspetta la data. */
const ASSEGNAZIONI_DOVUTE = `q.approval_request_resource_type = '${USER_POSITION_ASSIGNMENT}' AND q.approval_request_metadata ? 'programmata'
  AND ((q.approval_request_metadata #>> '{programmata,startDate}')::date <= coalesce($1::date, ${OGGI_A_ROMA_SQL})
       OR EXISTS (SELECT 1 FROM sys.sys_users d
                   WHERE d.user_id::text = q.approval_request_metadata #>> '{programmata,userId}' AND d.user_status = 'DEACTIVATED'))`;

async function applicaAssegnazione(richiesta: string, oggi: string | null): Promise<Esito> {
  return withTransaction(async (client) => {
    const r = await client.query<{ tenant_id: string; programmata: Record<string, unknown>; in_forza: boolean; attiva: boolean }>(
      `SELECT q.approval_request_tenant_id AS tenant_id, q.approval_request_metadata -> 'programmata' AS programmata,
              EXISTS (SELECT 1 FROM sys.sys_users u
                       WHERE u.user_id::text = q.approval_request_metadata #>> '{programmata,userId}' AND ${personaInForza("u")}) AS in_forza,
              EXISTS (SELECT 1 FROM sys.sys_positions p
                       WHERE p.position_id::text = q.approval_request_metadata #>> '{programmata,positionId}'
                         AND p.position_tenant_id = q.approval_request_tenant_id AND p.position_is_active) AS attiva
         FROM sys.sys_approval_requests q
        WHERE q.approval_request_id = $2 AND ${ASSEGNAZIONI_DOVUTE}
          FOR UPDATE OF q`,
      [oggi, richiesta],
    );
    const riga = r.rows[0];
    if (!riga) return "superato";
    const meta = parseMeta(riga.programmata);
    if (meta.action !== "ASSIGN") throw new Error("la decisione in attesa non è un'assegnazione");
    const rinuncia = async (causa: CausaAssegnazioneAnnullata): Promise<Esito> => {
      await avvisaAssegnazioneAnnullata(client, riga.tenant_id, meta, richiesta, causa);
      console.error(`assegnazione programmata ${richiesta}: annullata, causa ${causa}`);
      return "rinunciato";
    };
    if (!riga.in_forza) return rinuncia("PERSONA");
    if (!riga.attiva) return rinuncia("POSIZIONE");
    try {
      await applicaAdesso(client, riga.tenant_id, meta, { richiesta });
    } catch (err) {
      // Il controllo precede ogni scrittura: la transazione è ancora buona. Gli altri rifiuti si riprovano.
      if (err instanceof ConflictError && err.code === PRIMARY_GIA_ATTIVO) return rinuncia("INCARICO");
      if (err instanceof ConflictError && err.code === PRINCIPALE_SOVRAPPOSTO) return rinuncia("SOVRAPPOSTO");
      throw err;
    }
    await concludiDecisione(client, richiesta, { esito: "APPLICATA" });
    return "applicato";
  });
}

/**
 * Gli annullamenti già firmati si applicano qui se nessuno l'ha fatto dalla pagina: altrimenti il giorno arriverebbe,
 * e una decisione che due persone hanno annullato si farebbe lo stesso.
 */
async function applicaAnnullamento(richiesta: string): Promise<Esito> {
  return withTransaction(async (client) => {
    const r = await markApplied(client, richiesta);
    if (!r) return "superato";
    if ((await applicaIncaricoOChiudi(client, r)) !== "CHIUSA") return "applicato";
    await chiudiSenzaEffetto(client, richiesta);
    return "rinunciato";
  });
}

export async function applicaIncarichiProgrammati(oggi: string | null = null): Promise<EsitoProgrammati> {
  const esito: EsitoProgrammati = { trovati: 0, applicati: 0, falliti: 0 };
  const giro = async (che: string, ids: string[], uno: (id: string, oggi: string | null) => Promise<Esito>) => {
    esito.trovati += ids.length;
    for (const id of ids) {
      try {
        const come = await uno(id, oggi);
        if (come === "applicato") esito.applicati++;
        if (come === "rinunciato") esito.falliti++;
      } catch (err) {
        esito.falliti++;
        console.error(`${che} ${id} non applicato: ${(err as Error).message}`);
      }
    }
  };
  const annullamenti = await pool.query<{ id: string }>(
    `SELECT approval_request_id AS id FROM sys.sys_approval_requests
      WHERE approval_request_resource_type = '${USER_POSITION_ASSIGNMENT}' AND approval_request_status = 'APPROVED'
        AND approval_request_metadata ->> 'action' = 'CANCEL' ORDER BY approval_request_resolved_at, 1`);
  await giro("annullamento", annullamenti.rows.map((x) => x.id), applicaAnnullamento);
  const righe = await pool.query<{ id: string }>(
    `SELECT a.user_position_assignment_id AS id FROM sys.sys_user_position_assignments a
      WHERE ${DOVUTE} ORDER BY a.user_position_assignment_end_date, 1`,
    [oggi],
  );
  await giro("incarico programmato", righe.rows.map((x) => x.id), applica);
  const nuove = await pool.query<{ id: string }>(
    `SELECT q.approval_request_id AS id FROM sys.sys_approval_requests q
      WHERE ${ASSEGNAZIONI_DOVUTE} ORDER BY q.approval_request_metadata #>> '{programmata,startDate}', 1`,
    [oggi],
  );
  await giro("assegnazione programmata", nuove.rows.map((x) => x.id), applicaAssegnazione);
  return esito;
}
