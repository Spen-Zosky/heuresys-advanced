/**
 * apps/api/src/modules/approvals/kpi-proposals.ts — mandato HEURESYS-AI-20261212, corsia A, O1.
 *
 * La proposta di modifica di un indicatore come intento durevole (piano G1, D-1): una richiesta nel motore delle
 * approvazioni con `resource_type = 'kpi_definition'`, un solo passo assegnato a chi la chiede (ADR-0063 D3: decide
 * la persona collegata), e nei metadati ciò che serve all'effetto deterministico per decidere se è ancora valida:
 * versione e impronta dell'indicatore al momento della proposta, le modifiche, il motivo, la scadenza.
 *
 * Proporre non scrive sull'indicatore. Propone solo una persona con `kpi:update`, nella sua sessione: un agente no
 * (decisione D-8 del lotto, ADR-0050 D6 alla lettera). L'assistente prepara il contenuto; la richiesta nasce al clic
 * «Consenti» della persona, e la scrittura solo dalla sua decisione, ricontrollata dall'effetto. Solo indicatori del
 * proprio tenant: gli indicatori globali non si toccano da qui.
 */
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../errors/index.js";
import { pool } from "../../db/client.js";
import { userHasPermission } from "../../middleware/rbac.js";
import type { ActorContext } from "../../lib/actor.js";
import type { ApprovalRequest } from "@heuresys/shared";
import { approvalService } from "./service.js";
import {
  KPI_DEFINITION, ModificheKpiSchema, eCampoKpi, improntaCampi, statoKpi,
  type ModificheKpi, type PropostaKpi,
} from "./effects/kpi-definition.js";

const DURATA_PREDEFINITA_MINUTI = 24 * 60;
const DURATA_MASSIMA_MINUTI = 7 * 24 * 60;

export interface ProponiModificaKpi {
  kpiDefinitionId: string;
  modifiche: ModificheKpi;
  motivo: string;
  durataMinuti?: number;
  /** La versione che la persona aveva davanti quando ha consentito: se l'indicatore è cambiato, 409. */
  versioneVista?: string;
  /** Chi l'ha preparata, per chi legge la richiesta (per esempio «assistente-hr»). */
  origine?: string;
}

export async function proponiModificaKpi(a: ActorContext, input: ProponiModificaKpi): Promise<ApprovalRequest> {
  // D-8 (scheda del lotto): ADR-0050 D6 alla lettera, un agente non crea la richiesta; la crea la persona, anche
  // quando è il gateway a chiamare al suo clic «Consenti», con la sessione di lei.
  if (a.agente) throw new ForbiddenError("La proposta la crea la persona, non un agente (ADR-0050 D6)", "KPI_PROPOSAL_PERSON_ONLY");
  if (!userHasPermission({ roles: a.roles }, "kpi:update")) {
    throw new ForbiddenError("Missing permission: kpi:update", "FORBIDDEN");
  }
  if (!a.tenantId) throw new ForbiddenError("Una proposta su un indicatore nasce nel tenant di chi la chiede", "KPI_PROPOSAL_NO_TENANT");

  // Forma e valori con lo stesso schema che l'effetto rilegge (revisione, rilievo 7): nessun campo ereditato o ignoto.
  const forma = ModificheKpiSchema.safeParse(input.modifiche);
  const errori: Record<string, string> = {};
  if (!forma.success) for (const i of forma.error.issues) errori[i.path.join(".") || "modifiche"] = i.message;
  if (input.motivo.trim().length === 0) errori["motivo"] = "obbligatorio";
  const durata = input.durataMinuti ?? DURATA_PREDEFINITA_MINUTI;
  if (!Number.isInteger(durata) || durata < 1 || durata > DURATA_MASSIMA_MINUTI) errori["durataMinuti"] = `fra 1 e ${DURATA_MASSIMA_MINUTI}`;
  if (Object.keys(errori).length > 0 || !forma.success) throw new ValidationError(errori, "Proposta di modifica non valida");
  const campi = Object.keys(forma.data).filter(eCampoKpi);

  const stato = await statoKpi(pool, a.tenantId, input.kpiDefinitionId, campi);
  if (!stato) throw new NotFoundError("KpiDefinition");
  // La versione vista arriva dall'API come istante al millisecondo (`updatedAt`), quella del database al microsecondo:
  // si confrontano come istanti, al millisecondo; l'impronta dei campi la ricontrolla comunque l'effetto.
  if (input.versioneVista !== undefined && Date.parse(input.versioneVista) !== Date.parse(stato.versione)) {
    throw new ConflictError("L'indicatore è cambiato dopo che la proposta è stata mostrata: va rivista", "KPI_PROPOSAL_STALE");
  }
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
      origine: input.origine ?? "persona",
    },
  } as Parameters<typeof approvalService.createRequest>[1], { tipoRiservato: true });
}
