/**
 * apps/api/src/modules/contesti/service.ts — la sezione «Risorse Umane» di ogni pagina di contesto.
 *
 * Enzo, 7/12/2026: il «Contesto HRMS» esce dal menu e il suo contenuto diventa una sezione in ogni
 * contesto (Generale, Sede Centrale, CEO Staff, Divisioni, Direzioni, Filiali, scheda di un'unità),
 * riferita al solo perimetro della pagina e confrontata con l'azienda intera. Il calcolo e le regole
 * delle scoperte stanno in componi.ts; qui l'accesso, il perimetro di chi guarda e le letture.
 *
 * Accesso: chi ha uno dei permessi delle pagine di contesto. Il perimetro segue `scopeTierAndRole`
 * (come i cruscotti): piattaforma e mandati HR vedono il tenant, chi guida una catena vede la sua.
 * Retribuzioni e valutazioni si leggono solo se la matrice M1 le apre (ADR-0032/0036): altrimenti la
 * query non le tocca e la risposta lo dichiara.
 */
import { pool } from "../../db/client.js";
import { puoVedereCliente, type ActorContext } from "../../lib/actor.js";
import { ForbiddenError, NotFoundError } from "../../errors/index.js";
import { userPermissionCodes } from "../../middleware/rbac.js";
import { dominiCheApronoUnaSuperficie, scopeTierAndRole } from "../../lib/scope/domains.js";
import { modalitaDellaVista } from "../../lib/scope/matrix.js";
import { unitaNelPerimetroOrganizzativo } from "../dashboard/repository.js";
import type { RisorseUmaneQuery, RisorseUmaneResponse } from "@heuresys/shared";
import * as repo from "./repository.js";
import { componi } from "./componi.js";

/** I permessi delle pagine di contesto: basta uno. */
export const PERMESSI_DEI_CONTESTI = ["dashboard_org:view", "dashboard_hr:view", "org_director:read", "dashboard_branch:view"] as const;

/* ---------- il servizio ---------- */

async function risolviCliente(actor: ActorContext, q: RisorseUmaneQuery): Promise<{ t: string; cliente: string }> {
  // Per una sola unità senza cliente dichiarato il cliente è quello dell'unità (la scheda dell'unità non lo
  // conosce); la visibilità del cliente si controlla comunque qui sotto.
  const dallUnita = !q.tenantId && q.contesto === "unita" && q.unitaId ? await repo.tenantDellUnita(pool, q.unitaId) : null;
  const t = q.tenantId ?? dallUnita ?? actor.tenantId;
  if (!t) throw new ForbiddenError("A tenantId is required", "TENANT_ID_REQUIRED");
  if (!puoVedereCliente(actor, t)) throw new NotFoundError("Tenant");
  const cliente = await repo.nomeCliente(pool, t);
  if (cliente === null) throw new NotFoundError("Tenant");
  return { t, cliente };
}

export const contestiService = {
  async risorseUmane(actor: ActorContext, q: RisorseUmaneQuery): Promise<RisorseUmaneResponse> {
    const permessi = new Set(userPermissionCodes(actor));
    if (!PERMESSI_DEI_CONTESTI.some((p) => permessi.has(p))) {
      throw new ForbiddenError(`Manca uno dei permessi ${PERMESSI_DEI_CONTESTI.join(", ")}`, "FORBIDDEN");
    }
    const { t, cliente } = await risolviCliente(actor, q);
    const { tier } = await scopeTierAndRole(pool, actor, "dashboard");
    const domini = await dominiCheApronoUnaSuperficie(pool, actor);
    const aperte = {
      EVALUATION: modalitaDellaVista(domini, ["EVALUATION"]) === "open",
      SKILL: modalitaDellaVista(domini, ["SKILL"]) === "open",
      ACTIVITY: modalitaDellaVista(domini, ["ACTIVITY"]) === "open",
    };
    const mascherati = {
      retribuzioni: modalitaDellaVista(domini, ["COMPENSATION"]) !== "open",
      valutazioni: modalitaDellaVista(domini, ["EVALUATION"]) !== "open",
    };

    const [unitaRows, persone, cert, posizioni, uscite, ultimoClima] = await Promise.all([
      repo.caricaUnita(pool, t),
      repo.caricaPersone(pool, t, !mascherati.retribuzioni, !mascherati.valutazioni),
      repo.caricaCertificazioniCritiche(pool, t),
      repo.caricaPosizioni(pool, t),
      repo.caricaUscite(pool, t),
      repo.ultimoClima(pool, t),
    ]);
    if (q.contesto === "unita" && !unitaRows.some((u) => u.id === q.unitaId)) throw new NotFoundError("Organization unit");
    const catena = tier === "TEAM" ? new Set(await unitaNelPerimetroOrganizzativo(pool, actor.userId)) : null;
    return componi({ q, t, cliente, catena, aperte, mascherati, unitaRows, persone, cert, posizioni, uscite, ultimoClima });
  },
};
