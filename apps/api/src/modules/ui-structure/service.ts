/**
 * apps/api/src/modules/ui-structure/service.ts
 *
 * La struttura della barra laterale (mig. 000542). La legge chiunque abbia una sessione (la barra è
 * di tutti); la gestisce solo il mandato di piattaforma (PLATFORM_ADMIN): il permesso `ui_structure:manage`
 * lo ha solo quel ruolo e il servizio ricontrolla il mandato. Mai una scelta per persona.
 */

import { pool, withTransaction } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../errors/index.js";
import type {
  UiStructureDiscardResponse,
  UiStructureDraftResponse,
  UiStructureInterfacesResponse,
  UiStructurePublishedResponse,
  UiStructurePutDraftBody,
  UiStructureRestoreResponse,
  UiStructureVersion,
  UiStructureVersionsResponse,
} from "@heuresys/shared";
import * as repo from "./repository.js";
import { difettiDellaStruttura } from "./validate.js";

function soloPiattaforma(actor: ActorContext): void {
  if (!haMandatoPiattaforma(actor)) {
    throw new ForbiddenError("The sidebar structure is managed by PLATFORM_ADMIN only", "UI_STRUCTURE_ADMIN_ONLY");
  }
}

export const uiStructureService = {
  /** La struttura valida per tutti; null = quella del codice. */
  async published(_actor: ActorContext): Promise<UiStructurePublishedResponse> {
    const pubblicata = await repo.findByStatus(pool, "PUBLISHED");
    // La nota è un appunto interno di chi gestisce: la barra di tutti non la riceve.
    return { published: pubblicata ? { ...pubblicata, note: null } : null };
  },

  async draft(actor: ActorContext): Promise<UiStructureDraftResponse> {
    soloPiattaforma(actor);
    const [draft, published] = await Promise.all([
      repo.findByStatus(pool, "DRAFT"),
      repo.summaryByStatus(pool, "PUBLISHED"),
    ]);
    return { draft, published };
  },

  async interfaces(actor: ActorContext): Promise<UiStructureInterfacesResponse> {
    soloPiattaforma(actor);
    const items = await repo.activeInterfaces(pool);
    return { items, total: items.length };
  },

  async versions(actor: ActorContext): Promise<UiStructureVersionsResponse> {
    soloPiattaforma(actor);
    const items = await repo.listVersions(pool);
    return { items, total: items.length };
  },

  /** Salva la bozza (la crea se non c'è): sostituisce tutti i suoi nodi. Non tocca la struttura pubblicata. */
  async putDraft(actor: ActorContext, body: UiStructurePutDraftBody): Promise<UiStructureVersion> {
    soloPiattaforma(actor);
    const codici = await repo.activeInterfaceCodes(pool);
    const difetti = difettiDellaStruttura(body.nodes, codici);
    if (difetti.length > 0) {
      throw new ValidationError({ difetti }, `Struttura non valida: ${difetti.slice(0, 5).join("; ")}${difetti.length > 5 ? ` (+${difetti.length - 5})` : ""}`);
    }
    return withTransaction(async (client) => {
      await repo.lockScritture(client);
      const esistente = await repo.findByStatus(client, "DRAFT", { forUpdate: true });
      const id = esistente?.versionId ?? (await repo.insertDraft(client, body.note ?? null, actor.userId));
      if (esistente && body.note !== undefined) await repo.setNote(client, id, body.note);
      await repo.replaceDraftNodes(client, id, body.nodes);
      await repo.touchVersion(client, id);
      const salvata = await repo.findByStatus(client, "DRAFT");
      if (!salvata) throw new NotFoundError("UiStructureDraft");
      return salvata;
    });
  },

  /** «Pubblica»: la bozza diventa la struttura di tutti; quella di prima si archivia (la storia resta). */
  async publish(actor: ActorContext): Promise<{ published: UiStructureVersion }> {
    soloPiattaforma(actor);
    return withTransaction(async (client) => {
      await repo.lockScritture(client);
      const bozza = await repo.findByStatus(client, "DRAFT", { forUpdate: true });
      if (!bozza) throw new NotFoundError("UiStructureDraft");
      // Ricontrollo al momento di pubblicare: le pagine attive possono essere cambiate dopo il salvataggio.
      const difetti = difettiDellaStruttura(bozza.nodes, await repo.activeInterfaceCodes(client));
      if (difetti.length > 0) {
        throw new ConflictError(`La bozza non è più valida: ${difetti.slice(0, 5).join("; ")}`, "UI_STRUCTURE_DRAFT_INVALID");
      }
      const attuale = await repo.findByStatus(client, "PUBLISHED", { forUpdate: true });
      if (attuale) await repo.setStatus(client, attuale.versionId, "ARCHIVED");
      await repo.setStatus(client, bozza.versionId, "PUBLISHED", actor.userId);
      const pubblicata = await repo.findByStatus(client, "PUBLISHED");
      if (!pubblicata) throw new NotFoundError("UiStructurePublished");
      return { published: pubblicata };
    });
  },

  /** «Annulla»: la bozza si scarta (resta in storia come scartata). */
  async discard(actor: ActorContext): Promise<UiStructureDiscardResponse> {
    soloPiattaforma(actor);
    return withTransaction(async (client) => {
      await repo.lockScritture(client);
      const bozza = await repo.findByStatus(client, "DRAFT", { forUpdate: true });
      if (!bozza) return { discarded: false };
      await repo.setStatus(client, bozza.versionId, "DISCARDED");
      return { discarded: true };
    });
  },

  /** «Ripristina struttura standard»: la pubblicata si archivia e torna a valere la struttura del codice. */
  async restoreStandard(actor: ActorContext): Promise<UiStructureRestoreResponse> {
    soloPiattaforma(actor);
    return withTransaction(async (client) => {
      await repo.lockScritture(client);
      const attuale = await repo.findByStatus(client, "PUBLISHED", { forUpdate: true });
      if (!attuale) return { published: null, archivedVersionId: null };
      await repo.setStatus(client, attuale.versionId, "ARCHIVED");
      return { published: null, archivedVersionId: attuale.versionId };
    });
  },
};
