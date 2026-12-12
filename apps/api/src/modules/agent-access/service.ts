/**
 * apps/api/src/modules/agent-access/service.ts — gli accessi degli agenti (ADR-0050 D6, ADR-0063).
 *
 * CHI VEDE CHE COSA: lo stesso pubblico e lo stesso perimetro del riepilogo settimanale degli agenti
 * (`agent_capability:read`; la piattaforma vede tutti i tenant, il Direttore HR e l'amministratore il
 * proprio). Le operazioni hanno il nome del permesso che la rotta chiede, nelle due lingue (R4).
 */
import type { AgentAccessQuery, AgentAccessResponse, AgentAccessKind, AgentAccessReason } from "@heuresys/shared";
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { operazioni, perimetro } from "../agent-weekly-summary/service.js";
import { nomiPermessi } from "../agent-weekly-summary/repository.js";
import * as repo from "./repository.js";

/** Oltre questo numero l'elenco delle decisioni si tronca, e la risposta lo dice (`decisionsTotal`). */
export const LIMITE_DECISIONI = 500;

export const agentAccessService = {
  async list(actor: ActorContext, q: AgentAccessQuery): Promise<AgentAccessResponse> {
    const tenantCode = await perimetro(actor);
    const { from, to } = await repo.finestra(pool, q.days);
    const [tot, pers, righe] = await Promise.all([
      repo.totali(pool, from, to, tenantCode),
      repo.persone(pool, from, to, tenantCode),
      repo.decisioni(pool, from, to, tenantCode, LIMITE_DECISIONI),
    ]);
    const cat = operazioni();
    const permessi = new Set<string>();
    for (const r of righe) {
      const p = cat.get(`${r.concept}/${r.operation}`)?.permission;
      if (p) permessi.add(p);
    }
    const nomi = await nomiPermessi(pool, [...permessi]);
    return {
      days: q.days,
      from,
      to,
      totals: tot,
      people: pers.map((p) => ({
        userId: p.user_id,
        personName: p.person_name,
        tenantName: p.tenant_name,
        reads: p.reads,
        writes: p.writes,
        refused: p.refused,
        conversations: p.conversations,
        lastAt: p.last_at,
      })),
      decisions: righe.map((r) => {
        const op = cat.get(`${r.concept}/${r.operation}`);
        return {
          id: r.id,
          at: r.at,
          userId: r.user_id,
          personName: r.person_name,
          tenantName: r.tenant_name,
          kind: r.kind as AgentAccessKind,
          reason: r.reason as AgentAccessReason,
          allowed: r.allowed,
          operationLabel: (op?.permission && nomi.get(op.permission)) || null,
          method: op?.method ?? null,
          people: r.people,
          conversationId: r.conversation_id,
        };
      }),
      decisionsTotal: tot.decisions,
    };
  },
};
