/**
 * apps/api/src/modules/approvals/effects/index.ts
 * Registers every apply-effect handler (import this module for the registration
 * side-effect) and re-exports the registry accessor. service.ts imports this so the
 * handlers are registered as soon as the approvals module is loaded.
 */
import { registerApplyEffect } from "./registry.js";
import { interessatiFerie, interessatiIncarico } from "../regole.js";
import { TENANT_ACTIVATION, applyTenantActivation } from "./tenant-activation.js";
import { TENANT_MATERIALIZATION, applyTenantMaterialization } from "./tenant-materialization.js";
import {
  TENANT_BLUEPRINT_APPROVAL,
  applyTenantBlueprintApproval,
} from "./tenant-blueprint-approval.js";
import {
  TENANT_BLUEPRINT_APPLICATION,
  applyTenantBlueprintApplication,
} from "./tenant-blueprint-application.js";
import { TIME_OFF_REQUEST, applyTimeOffRequest } from "./time-off-request.js";
import { TENANT_IMPORT_RUN, applyTenantImportRun } from "./tenant-import-run.js";
import { USER_POSITION_ASSIGNMENT, applyPositionAssignment } from "./position-assignment.js";
import { KPI_DEFINITION, applyKpiDefinition } from "./kpi-definition.js";

// Le aziende: le richieste si aprono anche dalla rotta generica, ma le apre e le applica solo la piattaforma,
// che fa già gli stessi atti con le rotte dirette (tenants, tenant-materialization). Per questo la stessa persona
// può chiedere e decidere: la firma lascia traccia, non aggiunge un potere.
registerApplyEffect(TENANT_ACTIVATION, applyTenantActivation, { creazione: "PIATTAFORMA", decisione: "ANCHE_CHI_CHIEDE" });
registerApplyEffect(TENANT_MATERIALIZATION, applyTenantMaterialization, { creazione: "PIATTAFORMA", decisione: "ANCHE_CHI_CHIEDE" });
// Il fascicolo: gli approvatori li sceglie il modulo fra chi ha tenant_blueprint:approve, gli amministratori
// dell'azienda o, se non ne ha, la piattaforma: allora può essere chi sottopone (oggi un solo amministratore
// di piattaforma), e vietarglielo lascerebbe la richiesta ferma.
registerApplyEffect(TENANT_BLUEPRINT_APPROVAL, applyTenantBlueprintApproval, { creazione: "MODULO", decisione: "ANCHE_CHI_CHIEDE" });
// #198 T5 — l'atto che applica il fascicolo: APPROVED → APPLIED, costruzione, registro
// dell'origine e proiezione dell'identità, tutto nella stessa transazione.
registerApplyEffect(TENANT_BLUEPRINT_APPLICATION, applyTenantBlueprintApplication, { creazione: "MODULO", decisione: "ANCHE_CHI_CHIEDE" });
registerApplyEffect(TIME_OFF_REQUEST, applyTimeOffRequest, { creazione: "MODULO", decisione: "UN_ALTRO", interessati: interessatiFerie });
// #206 T6 — la corsa di importazione firmata (E26): le persone vere entrano, il segnaposto
// cede il posto, il registro dell'origine conferma posizioni e unita', tutto in una transazione.
// Firma chi ha seed_acquisition:approve, che può essere chi ha preparato la corsa.
registerApplyEffect(
  TENANT_IMPORT_RUN,
  async (client, request) => { await applyTenantImportRun(client, request); },
  { creazione: "MODULO", decisione: "ANCHE_CHI_CHIEDE" },
);
// Mandato K, G-1 (D4=B) — assegna/termina/trasferisci: la riga nasce/si chiude SOLO
// all'approvazione, mai da una rotta diretta (nessuna DELETE mai, I1).
registerApplyEffect(USER_POSITION_ASSIGNMENT, applyPositionAssignment, {
  creazione: "MODULO", decisione: "UN_ALTRO", interessati: interessatiIncarico,
});
// HEURESYS-AI-20261212, O1 — la modifica di un indicatore proposta (anche dall'assistente) e decisa dalla persona:
// versione, impronta, scadenza e decisore ricontrollati qui, scrittura condizionata, rilettura e ricevuta.
// Qui decide proprio chi ha chiesto (ADR-0063 D3), e l'effetto lo pretende.
registerApplyEffect(KPI_DEFINITION, applyKpiDefinition, { creazione: "MODULO", decisione: "ANCHE_CHI_CHIEDE" });

export { getApplyEffect, registerApplyEffect } from "./registry.js";
export type { ApplyEffectHandler } from "./registry.js";
