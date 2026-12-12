/**
 * apps/api/src/modules/approvals/kpi-proposals.ts — mandato HEURESYS-AI-20261212, corsia A, O1.
 *
 * La proposta di modifica di un indicatore come intento durevole (piano G1, D-1): una richiesta nel motore delle
 * approvazioni con `resource_type = 'kpi_definition'`, un solo passo assegnato a chi la chiede (ADR-0063 D3: decide
 * la persona collegata), e nei metadati ciò che serve all'effetto deterministico per decidere se è ancora valida:
 * versione e impronta dell'indicatore al momento della proposta, le modifiche, il motivo, la scadenza.
 *
 * Proporre non scrive sull'indicatore. Può proporre chi, come persona, ha `kpi:update`: anche un agente per conto
 * della persona (ADR-0050 D6: per le letture e la preparazione contano i ruoli pieni della persona), perché la
 * scrittura parte solo dalla decisione della persona e la ricontrolla l'effetto. Solo indicatori del proprio
 * tenant: gli indicatori globali non si toccano da qui.
 */
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../errors/index.js";
import { pool } from "../../db/client.js";
import { userHasPermission } from "../../middleware/rbac.js";
import type { ActorContext } from "../../lib/actor.js";
import type { ApprovalRequest } from "@heuresys/shared";
import { approvalService } from "./service.js";
import {
  CAMPI_KPI, KPI_DEFINITION, improntaCampi, statoKpi,
  type CampoKpi, type ModificheKpi, type PropostaKpi,
} from "./effects/kpi-definition.js";

const POLARITA = new Set(["HIGHER_IS_BETTER", "LOWER_IS_BETTER", "TARGET_RANGE"]);
const DURATA_PREDEFINITA_MINUTI = 24 * 60;
const DURATA_MASSIMA_MINUTI = 7 * 24 * 60;

export interface ProponiModificaKpi {
  kpiDefinitionId: string;
  modifiche: ModificheKpi;
  motivo: string;
  durataMinuti?: number;
  /** Chi l'ha preparata, per chi legge la richiesta (per esempio «assistente-hr»). */
  origine?: string;
}

export async function proponiModificaKpi(a: ActorContext, input: ProponiModificaKpi): Promise<ApprovalRequest> {
  const ruoliDellaPersona = a.agente?.ruoliPieni ? [...a.agente.ruoliPieni] : a.roles;
  if (!userHasPermission({ roles: ruoliDellaPersona }, "kpi:update")) {
    throw new ForbiddenError("Missing permission: kpi:update", "FORBIDDEN");
  }
  if (!a.tenantId) throw new ForbiddenError("Una proposta su un indicatore nasce nel tenant di chi la chiede", "KPI_PROPOSAL_NO_TENANT");

  const campi = Object.keys(input.modifiche) as CampoKpi[];
  const errori: Record<string, string> = {};
  if (campi.length === 0) errori["modifiche"] = "nessun campo da modificare";
  for (const c of campi) {
    if (!(c in CAMPI_KPI)) { errori[c] = "campo non ammesso"; continue; }
    const v = input.modifiche[c];
    if (v !== null && typeof v !== "string") errori[c] = "testo o null";
    if ((c === "name" || c === "polarity") && (v === null || v === "")) errori[c] = "obbligatorio";
    if (c === "polarity" && typeof v === "string" && !POLARITA.has(v)) errori[c] = "polarità sconosciuta";
  }
  if (input.motivo.trim().length === 0) errori["motivo"] = "obbligatorio";
  const durata = input.durataMinuti ?? DURATA_PREDEFINITA_MINUTI;
  if (!Number.isInteger(durata) || durata < 1 || durata > DURATA_MASSIMA_MINUTI) errori["durataMinuti"] = `fra 1 e ${DURATA_MASSIMA_MINUTI}`;
  if (Object.keys(errori).length > 0) throw new ValidationError(errori, "Proposta di modifica non valida");

  const stato = await statoKpi(pool, a.tenantId, input.kpiDefinitionId, campi);
  if (!stato) throw new NotFoundError("KpiDefinition");
  if (campi.every((c) => (stato.valori[c] ?? null) === (input.modifiche[c] ?? null))) {
    throw new ConflictError("La proposta non cambia niente", "KPI_PROPOSAL_NOOP");
  }

  const ora = await pool.query<{ scade: string }>("SELECT (now() + make_interval(mins => $1))::text AS scade", [durata]);
  const proposta: PropostaKpi = {
    kpiDefinitionId: input.kpiDefinitionId,
    versione: stato.versione,
    improntaPrima: improntaCampi(stato.valori),
    modifiche: Object.fromEntries(campi.map((c) => [c, input.modifiche[c] ?? null])) as ModificheKpi,
    motivo: input.motivo.trim(),
    scadeIl: ora.rows[0]!.scade,
  };
  return approvalService.createRequest(a, {
    title: `Modifica dell'indicatore: ${campi.join(", ")}`,
    body: proposta.motivo,
    approverUserIds: [a.userId],
    resourceType: KPI_DEFINITION,
    resourceId: input.kpiDefinitionId,
    metadata: {
      propostaKpi: proposta,
      prima: stato.valori,
      origine: input.origine ?? (a.agente ? `agente ${a.agente.codice}` : "persona"),
    },
  } as Parameters<typeof approvalService.createRequest>[1]);
}
