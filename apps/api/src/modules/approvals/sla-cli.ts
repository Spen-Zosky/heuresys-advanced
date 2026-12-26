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
 */
import { pool } from "../../db/client.js";
import { applicaIncarichiProgrammati, type EsitoProgrammati } from "./incarichi-programmati.js";
import { runApprovalSla } from "./sla.js";

export async function runApprovalSlaCli(): Promise<{
  stepsScanned: number;
  remindersEmitted: number;
  escalated: number;
  incarichiProgrammati: EsitoProgrammati;
}> {
  // Un guasto qui non deve togliere i promemoria a chi aspetta una decisione.
  const incarichiProgrammati = await applicaIncarichiProgrammati().catch((err: unknown): EsitoProgrammati => {
    console.error("incarichi programmati FAILED:", err);
    return { trovati: 0, applicati: 0, falliti: 1 };
  });
  const r = { ...(await runApprovalSla(pool)), incarichiProgrammati };
  console.log(JSON.stringify({ cli: "approvals-sla", ...r }));
  return r;
}

const invoked = process.argv[1] ?? "";
if (invoked.endsWith("sla-cli.ts") || invoked.endsWith("sla-cli.js")) {
  runApprovalSlaCli()
    .then(async (r) => {
      await pool.end();
      process.exit(r.incarichiProgrammati.falliti > 0 ? 1 : 0);
    })
    .catch((err: unknown) => {
      console.error("approvals-sla CLI FAILED:", err);
      void pool.end().finally(() => process.exit(1));
    });
}
