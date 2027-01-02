/**
 * apps/api/src/modules/approvals/effects/kpi-definition.ts — mandato HEURESYS-AI-20261212, corsia A, O1
 * (piano `docs/piani/heuresys-ai-20261212/PIANO_G1-advanced.md`, sezioni 2 e 4, decisioni D-1…D-5).
 *
 * L'effetto deterministico di una proposta di modifica di un indicatore (`resource_type = 'kpi_definition'`).
 * La proposta nasce da `kpi-proposals.ts` (di solito preparata dall'assistente per la persona) e vive nel motore
 * delle approvazioni: è l'intento durevole, sopravvive al riavvio, e la decide la persona che l'ha chiesta
 * (ADR-0063 D3). Quando la richiesta è APPROVED e si applica, questo effetto, nella STESSA transazione di
 * APPROVED → APPLIED, senza modello e senza ripetere il turno dell'agente:
 *
 *   1. legge la proposta dai metadati e controlla che parli dell'oggetto della richiesta;
 *   2. rifiuta se è scaduta (KPI_PROPOSAL_EXPIRED);
 *   3. controlla chi ha deciso: una persona (non un agente) che è anche chi ha chiesto, e che ha ANCORA
 *      `kpi:update` nel tenant (KPI_PROPOSAL_DECIDER);
 *   4. blocca la riga dell'indicatore del tenant della richiesta e confronta versione (`updated_at`) e impronta
 *      dei campi che la proposta tocca: se l'indicatore è cambiato dopo la proposta, la proposta è obsoleta
 *      (KPI_PROPOSAL_STALE) e non si scrive niente;
 *   5. scrive con un UPDATE condizionato alla versione (zero righe = obsoleta, nessuna scrittura);
 *   6. rilegge la riga, controlla che i campi siano quelli proposti e mette la ricevuta nei metadati della
 *      richiesta (versione prima e dopo, impronta prima e dopo, chi ha deciso).
 *
 * Un rifiuto è un ConflictError con codice tipizzato: la transazione si annulla, la richiesta resta APPROVED
 * (non APPLIED), e chi legge la richiesta vede perché. Il secondo apply di una richiesta già APPLIED lo ferma
 * `markApplied` (409 NOT_APPROVED): la ricevuta si legge dal registro (D-4).
 */
import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { ConflictError } from "../../../errors/index.js";
import { userHasPermission } from "../../../middleware/rbac.js";
import type { RoleCode } from "../../../config/constants.js";
import type { ApprovalRequestRow } from "../repository.js";

export const KPI_DEFINITION = "kpi_definition";

/** I campi di un indicatore che una proposta può toccare, con la colonna che li tiene. */
export const CAMPI_KPI = {
  name: "kpi_definition_name",
  description: "kpi_definition_description",
  formula: "kpi_definition_formula",
  unit: "kpi_definition_unit",
  polarity: "kpi_definition_polarity",
} as const;
export type CampoKpi = keyof typeof CAMPI_KPI;
export type ModificheKpi = Partial<Record<CampoKpi, string | null>>;

export interface PropostaKpi {
  kpiDefinitionId: string;
  /** `updated_at` dell'indicatore letto alla proposta, in forma ISO con microsecondi (`to_char` del database). */
  versione: string;
  /** SHA-256 dei campi toccati com'erano alla proposta (forma canonica: chiavi in ordine). */
  improntaPrima: string;
  modifiche: ModificheKpi;
  motivo: string;
  /** Istante oltre il quale la proposta non si applica più. */
  scadeIl: string;
}

const CODICI = {
  scaduta: "KPI_PROPOSAL_EXPIRED",
  obsoleta: "KPI_PROPOSAL_STALE",
  decisore: "KPI_PROPOSAL_DECIDER",
  forma: "KPI_PROPOSAL_INVALID",
} as const;
const rifiuta = (codice: string, msg: string): never => {
  throw new ConflictError(`kpi_definition: ${msg}`, codice);
};

/** La forma canonica dei campi toccati: chiavi in ordine, valori come sono (null compreso). */
export function improntaCampi(campi: Record<string, string | null>): string {
  const canonico = JSON.stringify(Object.keys(campi).sort().map((k) => [k, campi[k] ?? null]));
  return crypto.createHash("sha256").update(canonico).digest("hex");
}

/** Versione dell'indicatore come la confronta l'effetto: `updated_at` al microsecondo, in UTC. */
export const SQL_VERSIONE = `to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Legge versione e campi toccati di un indicatore del tenant (per la proposta e per l'effetto). */
export async function statoKpi(
  q: Pick<PoolClient, "query">,
  tenantId: string,
  kpiId: string,
  campi: CampoKpi[],
  perAggiornare = false,
): Promise<{ versione: string; valori: Record<string, string | null> } | null> {
  const colonne = campi.map((c) => `${CAMPI_KPI[c]} AS "${c}"`).join(", ");
  const r = await q.query<Record<string, string | null> & { versione: string }>(
    `SELECT ${SQL_VERSIONE} AS versione${colonne ? `, ${colonne}` : ""}
       FROM sys.sys_kpi_definitions
      WHERE kpi_definition_id = $1 AND kpi_definition_tenant_id = $2${perAggiornare ? " FOR UPDATE" : ""}`,
    [kpiId, tenantId],
  );
  const riga = r.rows[0];
  if (!riga) return null;
  const valori: Record<string, string | null> = {};
  for (const c of campi) valori[c] = riga[c] ?? null;
  return { versione: riga.versione, valori };
}

/** I valori ammessi per ogni campo: gli stessi vincoli della colonna (NOT NULL, CHECK della polarità, lunghezze). */
export const ModificheKpiSchema = z
  .object({
    name: z.string().min(1).max(255),
    description: z.string().max(8192).nullable(),
    formula: z.string().max(8192).nullable(),
    unit: z.string().max(64).nullable(),
    polarity: z.enum(["HIGHER_IS_BETTER", "LOWER_IS_BETTER", "TARGET_RANGE"]),
  })
  .partial()
  .strict()
  .refine((m) => Object.keys(m).length > 0, { message: "nessun campo da modificare" });

const PropostaKpiSchema = z.object({
  kpiDefinitionId: z.uuid(),
  versione: z.string().min(1),
  improntaPrima: z.string().regex(/^[0-9a-f]{64}$/),
  modifiche: ModificheKpiSchema,
  motivo: z.string().min(1),
  scadeIl: z.string().min(1),
});

/** Un campo di indicatore che una proposta può toccare (proprietà propria, non ereditata). */
export const eCampoKpi = (c: string): c is CampoKpi => Object.hasOwn(CAMPI_KPI, c);

export function leggiProposta(meta: Record<string, unknown>): PropostaKpi {
  const letta = PropostaKpiSchema.safeParse(meta["propostaKpi"]);
  if (!letta.success) {
    return rifiuta(CODICI.forma, `proposta non valida: ${letta.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  }
  return letta.data as PropostaKpi;
}

export async function applyKpiDefinition(client: PoolClient, request: ApprovalRequestRow): Promise<void> {
  const p = leggiProposta(request.metadata);
  const tenantId = request.tenantId;
  if (request.resourceId !== p.kpiDefinitionId) rifiuta(CODICI.forma, "la proposta parla di un altro indicatore");

  // 2. scadenza, con l'orologio del database (lo stesso della transazione)
  const ora = (await client.query<{ scaduta: boolean }>("SELECT now() > $1::timestamptz AS scaduta", [p.scadeIl])).rows[0];
  if (ora?.scaduta) rifiuta(CODICI.scaduta, `proposta scaduta il ${p.scadeIl}`);

  // 3. chi ha deciso: l'ultimo passo APPROVED, una persona e non un agente, che è chi ha chiesto (ADR-0063 D3)
  const passo = (await client.query<{ decisore: string | null; da_agente: boolean }>(
    `SELECT approval_step_decided_by AS decisore, (approval_step_metadata ? 'decisoDaAgente') AS da_agente
       FROM sys.sys_approval_steps
      WHERE approval_step_request_id = $1 AND approval_step_status = 'APPROVED'
      ORDER BY approval_step_decided_at DESC NULLS LAST LIMIT 1`,
    [request.approvalRequestId],
  )).rows[0];
  if (!passo?.decisore) return rifiuta(CODICI.decisore, "nessuna decisione registrata");
  if (passo.da_agente) rifiuta(CODICI.decisore, "la decisione l'ha presa un agente: decide la persona");
  if (passo.decisore !== request.createdBy) rifiuta(CODICI.decisore, "decide la persona che ha chiesto la modifica");
  const ruoli = (await client.query<{ codice: RoleCode }>(
    `SELECT DISTINCT r.auth_role_code AS codice
       FROM sys.sys_user_auth_roles ur JOIN sys.sys_auth_roles r ON r.auth_role_id = ur.user_auth_role_role_id
       JOIN sys.sys_users u ON u.user_id = ur.user_auth_role_user_id
      WHERE ur.user_auth_role_user_id = $1 AND ur.user_auth_role_revoked_at IS NULL AND u.user_status = 'ACTIVE'
        AND (ur.user_auth_role_tenant_id = $2 OR ur.user_auth_role_tenant_id IS NULL)`,
    [passo.decisore, tenantId],
  )).rows.map((r) => r.codice);
  if (!userHasPermission({ roles: ruoli }, "kpi:update")) rifiuta(CODICI.decisore, "chi ha deciso non ha più kpi:update in questo tenant");

  // 4. versione e impronta, con la riga bloccata
  const campi = Object.keys(p.modifiche) as CampoKpi[];
  const prima = await statoKpi(client, tenantId, p.kpiDefinitionId, campi, true);
  if (!prima) return rifiuta(CODICI.obsoleta, "l'indicatore non c'è più in questo tenant");
  if (prima.versione !== p.versione || improntaCampi(prima.valori) !== p.improntaPrima) {
    rifiuta(CODICI.obsoleta, `l'indicatore è cambiato dopo la proposta (versione ${p.versione} → ${prima.versione}): serve una proposta nuova`);
  }

  // 5. UPDATE condizionato alla versione. `updated_at` lo mette il trigger `sys_set_updated_at` (now(), cioè l'istante
  // della transazione): due transazioni diverse hanno versioni diverse, due scritture nella stessa no, e per questo
  // il confronto guarda anche l'impronta dei campi.
  const params: unknown[] = [p.kpiDefinitionId, tenantId, p.versione, passo.decisore];
  const sets = campi.map((c) => { params.push(p.modifiche[c] ?? null); return `${CAMPI_KPI[c]} = $${params.length}`; });
  const scritte = await client.query(
    `UPDATE sys.sys_kpi_definitions SET ${sets.join(", ")}, updated_by = $4
      WHERE kpi_definition_id = $1 AND kpi_definition_tenant_id = $2 AND ${SQL_VERSIONE} = $3`,
    params,
  );
  if (scritte.rowCount !== 1) rifiuta(CODICI.obsoleta, "l'indicatore è cambiato durante l'applicazione");

  // 6. rilettura e ricevuta
  const dopo = await statoKpi(client, tenantId, p.kpiDefinitionId, campi);
  const attesi: Record<string, string | null> = {};
  for (const c of campi) attesi[c] = p.modifiche[c] ?? null;
  if (!dopo || improntaCampi(dopo.valori) !== improntaCampi(attesi)) {
    rifiuta(CODICI.obsoleta, "la rilettura non coincide con la modifica approvata");
  }
  await client.query(
    `UPDATE sys.sys_approval_requests
        SET approval_request_metadata = approval_request_metadata || jsonb_build_object('ricevutaKpi', $2::jsonb)
      WHERE approval_request_id = $1`,
    [request.approvalRequestId, JSON.stringify({
      versionePrima: p.versione, versioneDopo: dopo!.versione,
      improntaPrima: p.improntaPrima, improntaDopo: improntaCampi(dopo!.valori),
      decisaDa: passo.decisore, campi,
    })],
  );
}
