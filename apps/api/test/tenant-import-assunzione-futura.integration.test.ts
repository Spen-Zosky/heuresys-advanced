/**
 * apps/api/test/tenant-import-assunzione-futura.integration.test.ts — chi è importato con una data di assunzione
 * che deve ancora venire prende posizione e accessi da quel giorno, non dal giorno della firma.
 *
 * Il difetto: l'importazione apriva subito l'incarico, ACTIVE, con una data d'inizio futura.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool, withTransaction } from "../src/db/client.js";
import type { ActorContext } from "../src/lib/actor.js";
import { oggiARoma } from "../src/lib/date-only.js";
import { applyTenantImportRun, TENANT_IMPORT_RUN, type EsitoIniezione } from "../src/modules/approvals/effects/tenant-import-run.js";
import { applicaIncarichiProgrammati } from "../src/modules/approvals/incarichi-programmati.js";
import type { ApprovalRequestRow } from "../src/modules/approvals/repository.js";
import { tenantImportRunsService } from "../src/modules/tenant-import-runs/service.js";
import { decisioniInAttesa } from "../src/modules/user-position-assignments/repository.js";
import { platformAdmin } from "./helpers/actors.js";
import { costruisciAziendaP4, righeDelCliente, type AziendaDiProvaP4 } from "./helpers/azienda-di-prova-p4.js";

const MARCA = `P4F-${Date.now()}`;
const GIORNO = oggiARoma(10);
let az: AziendaDiProvaP4;
let attore: ActorContext;
let esito: EsitoIniezione;
let corsa = "";

const incarichi = async (positionId: string) =>
  (await pool.query<{ stato: string; dal: string; origine: string; corsa: string | null }>(
    `SELECT a.user_position_assignment_status AS stato, to_char(a.user_position_assignment_start_date, 'YYYY-MM-DD') AS dal,
            a.origine_dato AS origine, a.user_position_assignment_metadata ->> 'tenantImportRunId' AS corsa
       FROM sys.sys_user_position_assignments a JOIN sys.sys_users u ON u.user_id = a.user_position_assignment_user_id
      WHERE a.user_position_assignment_position_id = $1 AND u.user_type = 'STANDARD'`,
    [positionId],
  )).rows;

/** Una fonte nuova con queste righe, e la sua corsa aperta. */
async function apri(nome: string, rows: ReturnType<typeof righeDelCliente>) {
  const { source } = await tenantImportRunsService.registraFonte(attore, { name: `${nome} ${MARCA}`, rows, metadata: {} });
  return tenantImportRunsService.apriCorsa(attore, { sourceExportId: source.sourceExportId, tenantId: az.tenantId });
}

const firma = (runId: string) =>
  withTransaction((client) =>
    applyTenantImportRun(client, {
      approvalRequestId: "00000000-0000-0000-0000-000000000000", resourceId: runId, resourceType: TENANT_IMPORT_RUN, createdBy: attore.userId,
    } as ApprovalRequestRow));

beforeAll(async () => {
  // i conteggi del rito sono esatti: le decisioni che il database ha già non c'entrano
  await pool.query(
    `UPDATE sys.sys_user_position_assignments SET user_position_assignment_metadata = user_position_assignment_metadata - 'programmato'
      WHERE user_position_assignment_metadata ? 'programmato'`,
  );
  az = await costruisciAziendaP4(pool, MARCA);
  const admin = await platformAdmin();
  attore = { userId: admin.userId, tenantId: admin.tenantId, roles: ["PLATFORM_ADMIN"] };
  const [anna, , carla] = righeDelCliente(az, MARCA);
  corsa = (await apri("Assunzioni", [anna!, { ...carla!, hire_date: GIORNO }])).runId;
  esito = await firma(corsa);
}, 120_000);

afterAll(async () => {
  await closePool();
});

describe("importare chi sarà assunto più avanti", () => {
  it("la persona entra, l'incarico aspetta; chi è già assunto lo prende subito", async () => {
    expect(esito).toMatchObject({ iniettate: 2, programmate: 1 });
    expect(await incarichi(az.posizioni.dg)).toEqual([{ stato: "ACTIVE", dal: "2021-03-15", origine: "IMPORT", corsa }]);
    expect(await incarichi(az.posizioni.extra), "nessun incarico prima del giorno").toEqual([]);
  });

  it("si vede sulla posizione e si può annullare, come ogni decisione in attesa", async () => {
    expect(await decisioniInAttesa(pool, az.tenantId, { positionId: az.posizioni.extra })).toMatchObject([
      { action: "ASSIGN", userDisplayName: "Bianchi, Carla", date: GIORNO, kind: "PRIMARY", canCancel: true },
    ]);
  });

  it("la posizione è presa: un'altra estrazione non ci mette nessuno", async () => {
    const elena = { ...righeDelCliente(az, MARCA)[4]!, position_code: az.codici.extra };
    const altra = await apri("Seconda estrazione", [elena]);
    expect(altra.referto).toMatchObject({ persone: 1, escluse: 1 });
    expect(altra.candidates?.[0]?.validations.find((v) => v.ruleCode === "POSITION_VACANT")).toMatchObject({
      status: "FAILED", message: expect.stringContaining(`dal ${GIORNO}`),
    });
  });

  it("quel giorno l'incarico si apre, e resta scritto che viene dall'importazione", async () => {
    expect(await applicaIncarichiProgrammati(oggiARoma(9))).toEqual({ trovati: 0, applicati: 0, falliti: 0 });
    expect(await applicaIncarichiProgrammati(GIORNO)).toEqual({ trovati: 1, applicati: 1, falliti: 0 });
    expect(await incarichi(az.posizioni.extra)).toEqual([{ stato: "ACTIVE", dal: GIORNO, origine: "IMPORT", corsa }]);
    expect(await applicaIncarichiProgrammati(GIORNO), "rilanciato non fa niente").toEqual({ trovati: 0, applicati: 0, falliti: 0 });
  });
});
