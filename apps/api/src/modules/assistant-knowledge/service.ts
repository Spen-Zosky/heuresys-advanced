/**
 * apps/api/src/modules/assistant-knowledge/service.ts — la biblioteca dell'assistente (ADR-0065,
 * piano del RAG voce R2: lo scaffale della piattaforma).
 *
 * CHI VEDE CHE COSA (D8). Le guide d'uso (pubblico TUTTI) le vede ogni persona che usa
 * l'assistente; ADR e documenti tecnici (pubblico TECNICO) solo PLATFORM_ADMIN e HRMS_MANAGER.
 * La regola sta qui, in un punto solo, e il database la applica prima di cercare (D3a).
 *
 * IL VETTORE DELLA DOMANDA. Si calcola con Voyage, passando dalla cache di query condivisa con il
 * matching semantico. Se Voyage non risponde, o la chiave manca, la ricerca resta per parole e lo
 * dichiara (`semantic: false`): una ricerca che fallisce in silenzio sembrerebbe «niente trovato».
 */
import type { KnowledgeConceptsQuery, KnowledgeConceptsResult, KnowledgeHit, KnowledgeSearchQuery, KnowledgeSearchResult, KnowledgeSource } from "@heuresys/shared";
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { NotFoundError } from "../../errors/index.js";
import { makeEmbedder, type Embedder } from "../semantic-matching/voyage-client.js";
import { withQueryCache } from "../semantic-matching/query-embedding-cache.js";
import * as repo from "./repository.js";
import { haMandatoConoscenzaTecnica } from "../../lib/scope/mandati.js";

export const LIMITE_PREDEFINITO = 6;

/** Dove si apre una fonte: la pagina della biblioteca (apps/web, `/assistente/biblioteca/[id]`). */
export const percorsoFonte = (id: string): string => `/assistente/biblioteca/${id}`;

export interface AssistantKnowledgeDeps {
  makeEmbedder: () => Embedder;
}

const defaultDeps: AssistantKnowledgeDeps = { makeEmbedder: () => withQueryCache(makeEmbedder()) };

export function lettoreDi(a: ActorContext): repo.Lettore {
  // ADR-0065 D8: il pubblico TECNICO lo apre il mandato, definito in lib/scope/mandati.ts.
  const tecnico = haMandatoConoscenzaTecnica(a);
  return { pubblici: tecnico ? ["TUTTI", "TECNICO"] : ["TUTTI"], scaffali: ["PIATTAFORMA"] };
}

async function vettoreDellaDomanda(q: string, deps: AssistantKnowledgeDeps): Promise<number[] | null> {
  try {
    const [v] = await deps.makeEmbedder().embed([q], "query");
    return v ?? null;
  } catch {
    return null;
  }
}

export const assistantKnowledgeService = {
  async cerca(a: ActorContext, q: KnowledgeSearchQuery, deps: AssistantKnowledgeDeps = defaultDeps): Promise<KnowledgeSearchResult> {
    const vettore = await vettoreDellaDomanda(q.q, deps);
    const righe = await repo.cerca(pool, lettoreDi(a), q.q, vettore, q.limit ?? LIMITE_PREDEFINITO);
    const hits: KnowledgeHit[] = righe.map((r) => ({
      sourceId: r.source_id,
      shelf: r.shelf,
      kind: r.kind,
      title: r.title,
      locator: r.locator,
      page: r.page,
      text: r.text,
      path: percorsoFonte(r.source_id),
      date: r.date,
      matchedBy: r.per_parole && r.per_significato ? "ENTRAMBI" : r.per_significato ? "SIGNIFICATO" : "PAROLE",
    }));
    return { query: q.q, semantic: vettore !== null, hits };
  },

  /** R3: i concetti per parole e per significato, per ogni persona che usa l'assistente (solo id). */
  async concetti(q: KnowledgeConceptsQuery, deps: AssistantKnowledgeDeps = defaultDeps): Promise<KnowledgeConceptsResult> {
    const vettore = await vettoreDellaDomanda(q.q, deps);
    const righe = await repo.cercaConcetti(pool, q.q, vettore, q.limit ?? 10);
    return {
      query: q.q,
      semantic: vettore !== null,
      concepts: righe.map((r) => ({
        conceptId: r.concept_id,
        matchedBy: r.per_parole && r.per_significato ? "ENTRAMBI" : r.per_significato ? "SIGNIFICATO" : "PAROLE",
      })),
    };
  },

  async fonte(a: ActorContext, id: string): Promise<KnowledgeSource> {
    const trovata = await repo.fonte(pool, lettoreDi(a), id);
    // Una fonte che la persona non può vedere non esiste per lei: 404, non 403.
    if (!trovata) throw new NotFoundError("Fonte della biblioteca", "KNOWLEDGE_SOURCE_NOT_FOUND");
    return { ...trovata.fonte, chunks: trovata.pezzi };
  },
};
