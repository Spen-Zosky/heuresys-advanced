/**
 * apps/api/src/modules/calibration-sessions/service.ts — #92 passo 3/7. READ-only.
 *
 * Tre grane, tre trattamenti (ADR-0036):
 * - SESSIONE: meta organizzativa di tenant. `summaryNotes` e' contenuto di
 *   calibrazione aggregato (misurato: 4/35) → mascherato sotto mandato
 *   piattaforma (soggetto null, vincolo 5);
 * - PARTECIPANTI: appartenenza (ACTIVITY), viaggiano con la sessione;
 * - DISCUSSIONI: giudizio su UNA persona (EVALUATION) → filtrate per soggetto
 *   sulla catena organizzativa (I18) e voti mascherati al platform (ADR-0032).
 */
import { pool } from "../../db/client.js";
import { isPlatform, type ActorContext } from "../../lib/actor.js";
import { NotFoundError } from "../../errors/index.js";
import { masksUnderPlatformMandate, maskFields, type Masked } from "../../lib/scope/mask.js";
import { resolveOrgReadScope } from "../../lib/scope/resolver.js";
import type {
  CalibrationSession, CalibrationSessionListQuery, CalibrationDiscussion,
} from "@heuresys/shared";
import * as repo from "./repository.js";

const SESSION_AGGREGATE_FIELDS = ["summaryNotes"] as const;
const DISCUSSION_JUDGMENT_FIELDS = [
  "adjustmentReason", "calibratedPotential", "calibratedRating",
  "notes", "originalPotential", "originalRating",
] as const;

function catalogTenant(actor: ActorContext): string | undefined {
  return isPlatform(actor) ? undefined : actor.tenantId ?? undefined;
}

/**
 * Le note di sintesi riassumono giudizi su tutte le persone della sessione, che può non essere della
 * catena di chi guarda: le legge chi ha un mandato sul tenant. Un capo (ADR-0069 D3) vede la sessione
 * e le discussioni sulle sue persone, le note arrivano nascoste e dichiarate in `masked`.
 */
async function nascondeLeNote(actor: ActorContext): Promise<boolean> {
  if (masksUnderPlatformMandate(actor, "EVALUATION", null)) return true;
  const scope = await resolveOrgReadScope(pool, actor);
  return scope.kind === "subtree" || scope.kind === "self";
}

const sealSession = (nascondi: boolean, s: CalibrationSession): Masked<CalibrationSession> =>
  nascondi ? maskFields(s, SESSION_AGGREGATE_FIELDS) : s;

export const calibrationSessionsService = {
  async list(actor: ActorContext, query: CalibrationSessionListQuery) {
    const page = await repo.listSessions(pool, catalogTenant(actor), query);
    const nascondi = await nascondeLeNote(actor);
    return { ...page, items: page.items.map((s) => sealSession(nascondi, s)) };
  },

  async getById(actor: ActorContext, id: string) {
    const session = await repo.findSessionById(pool, id);
    if (!session || (!isPlatform(actor) && session.tenantId !== actor.tenantId)) {
      throw new NotFoundError("CalibrationSession");
    }
    const participants = await repo.listParticipants(pool, id);
    return { session: sealSession(await nascondeLeNote(actor), session), participants };
  },

  /** Le discussioni della sessione, limitate ai soggetti che l'attore puo'
   *  leggere sull'asse organizzativo (I18): il mandato HR vede il tenant, il
   *  manager il suo sotto-albero, il platform tutte le righe ma coi voti
   *  mascherati (ADR-0032). */
  async listDiscussions(actor: ActorContext, sessionId: string) {
    const session = await repo.findSessionById(pool, sessionId);
    if (!session || (!isPlatform(actor) && session.tenantId !== actor.tenantId)) {
      throw new NotFoundError("CalibrationSession");
    }
    const scope = await resolveOrgReadScope(pool, actor);
    // Un capo legge le discussioni sulle sue persone, mai quella su se stesso: l'area personale non
    // mostra la calibrazione, e qui arriverebbe il voto di partenza con le ragioni della rettifica.
    const allowList =
      scope.kind === "subtree" || scope.kind === "self"
        ? scope.userIdAllowList.filter((id) => id !== actor.userId)
        : undefined;
    const page = await repo.listDiscussions(pool, sessionId, allowList);
    const items: Masked<CalibrationDiscussion>[] = page.items.map((d) =>
      masksUnderPlatformMandate(actor, "EVALUATION", d.subjectUserId)
        ? maskFields(d, DISCUSSION_JUDGMENT_FIELDS)
        : d,
    );
    return { items, total: items.length };
  },
};
