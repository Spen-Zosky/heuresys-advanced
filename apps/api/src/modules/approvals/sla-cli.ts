/**
 * apps/api/src/modules/approvals/sla-cli.ts
 * 3.3 BPM approval-flow slice-3b — scheduled CLI-bypass entrypoint for the systemd timer.
 *
 *   pnpm --filter @heuresys/api approvals:sla
 *
 * Scans overdue PENDING approval steps IN-PROCESS — no HTTP/auth (the scheduler is a
 * clock, not a user) — emitting reminder/overdue in-app notifications and escalating
 * past the threshold. In-app delivery is fully functional without SMTP. Invoked only
 * by heuresys-advanced-approvals-sla.timer (or manually by an operator). Mirrors the
 * notifications digest CLI.
 *
 * Prima dei promemoria applica le chiusure e i trasferimenti di incarico approvati in anticipo e
 * arrivati alla loro data (`incarichi-programmati.ts`). Se uno non si può applicare il rito finisce
 * comunque il suo giro ed esce con 1: un trasferimento approvato e non avvenuto si deve vedere.
 * Chiude anche le richieste su un fascicolo cancellato (`senza-oggetto.ts`), prima di sollecitarle.
 */
import { pool } from "../../db/client.js";
import { applicaIncarichiProgrammati, type EsitoProgrammati } from "./incarichi-programmati.js";
import { chiudiRichiesteSenzaOggetto } from "./senza-oggetto.js";
import { runApprovalSla } from "./sla.js";

export async function runApprovalSlaCli(): Promise<{
  stepsScanned: number;
  remindersEmitted: number;
  escalated: number;
  incarichiProgrammati: EsitoProgrammati;
  /** Le richieste chiuse perché il loro oggetto non c'è più; `null` se il passo non è riuscito. */
  senzaOggetto: number | null;
}> {
  // Un guasto qui non deve togliere i promemoria a chi aspetta una decisione.
  const incarichiProgrammati = await applicaIncarichiProgrammati().catch((err: unknown): EsitoProgrammati => {
    console.error("incarichi programmati FAILED:", err);
    return { trovati: 0, applicati: 0, falliti: 1 };
  });
  const senzaOggetto = await chiudiRichiesteSenzaOggetto().catch((err: unknown) => {
    console.error("richieste senza oggetto FAILED:", err);
    return null;
  });
  const r = { ...(await runApprovalSla(pool)), incarichiProgrammati, senzaOggetto };
  console.log(JSON.stringify({ cli: "approvals-sla", ...r }));
  return r;
}

const invoked = process.argv[1] ?? "";
if (invoked.endsWith("sla-cli.ts") || invoked.endsWith("sla-cli.js")) {
  runApprovalSlaCli()
    .then(async (r) => {
      await pool.end();
      process.exit(r.incarichiProgrammati.falliti > 0 || r.senzaOggetto === null ? 1 : 0);
    })
    .catch((err: unknown) => {
      console.error("approvals-sla CLI FAILED:", err);
      void pool.end().finally(() => process.exit(1));
    });
}
