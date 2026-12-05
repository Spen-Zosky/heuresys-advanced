/**
 * apps/api/src/modules/quadro/risoluzione.ts — il percorso di risoluzione di un avviso
 * (Enzo, 2026-12-02; ADR-0063: l'agente propone, la persona col ruolo giusto conferma, la
 * piattaforma esegue, l'avviso si ricalcola). Un solo meccanismo per tutte le pagine e per il
 * cockpit: restituisce i passi, gli elementi interessati sul perimetro di chi guarda e, dove
 * l'API esiste già, l'azione eseguibile sul posto. Dove manca una funzione lo dichiara
 * (`mancante`) invece di fingere un percorso che non si può chiudere.
 */
import type { ElementoRisoluzione, RisoluzioneResponse } from "@heuresys/shared";
import { pool } from "../../db/client.js";
import type { ActorContext } from "../../lib/actor.js";
import { userHasPermission } from "../../middleware/rbac.js";
import { LENTI, PP, testoPer, type Lingua, type Testo } from "./lenti.js";
import { perimetroQuadro } from "./service.js";

const NOME = `CASE WHEN nullif(trim(u.user_last_name), '') IS NOT NULL AND nullif(trim(u.user_first_name), '') IS NOT NULL
                  THEN trim(u.user_last_name) || ', ' || trim(u.user_first_name)
                  ELSE coalesce(nullif(trim(u.user_last_name), ''), nullif(trim(u.user_display_name), ''), u.user_email, '—') END`;

interface Riga { id: string; etichetta: string; contesto: string | null }
type Cerca = (clienti: string[] | null, persone: string[] | null, attore: string) => Promise<Riga[]>;

interface Definizione {
  chiDecide: [string, string];
  /** funzione che non esiste ancora, detta chiara; assente = il percorso si chiude con le API di oggi */
  mancante?: [string, string];
  cerca?: Cerca;
  href?: (id: string) => string;
  decidi?: boolean;
}

const righe = async (sql: string, params: unknown[]): Promise<Riga[]> =>
  (await pool.query<Riga>(sql, params)).rows;

const PERSONE_SENZA_RUOLO: Cerca = (c, p) =>
  righe(`SELECT u.user_id::text AS id, ${NOME} AS etichetta, u.user_email AS contesto FROM sys.sys_users u
          WHERE u.user_status = 'ACTIVE' AND $2::uuid[] IS NULL
            AND ($1::uuid[] IS NULL OR u.user_tenant_id = ANY($1::uuid[]))
            AND NOT EXISTS (SELECT 1 FROM sys.sys_user_auth_roles r
                             WHERE r.user_auth_role_user_id = u.user_id AND r.user_auth_role_revoked_at IS NULL)
          ORDER BY 2 LIMIT 50`, [c, p]);

const PERSONE_SENZA_POSIZIONE: Cerca = (c, p) =>
  righe(`WITH ${PP} SELECT u.user_id::text AS id, ${NOME} AS etichetta, NULL::text AS contesto
           FROM pp JOIN sys.sys_users u ON u.user_id = pp.user_id
          WHERE NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                             WHERE a.user_position_assignment_user_id = u.user_id AND a.user_position_assignment_status = 'ACTIVE')
          ORDER BY 2 LIMIT 50`, [c, p]);

const APPROVAZIONI_MIE: Cerca = (c, _p, attore) =>
  righe(`SELECT s.approval_step_id::text AS id, r.approval_request_title AS etichetta, s.approval_step_request_id::text AS contesto
           FROM sys.sys_approval_steps s JOIN sys.sys_approval_requests r ON r.approval_request_id = s.approval_step_request_id
          WHERE s.approval_step_status = 'PENDING' AND r.approval_request_status = 'PENDING'
            AND s.approval_step_approver_user_id = $2::uuid
            AND ($1::uuid[] IS NULL OR r.approval_request_tenant_id = ANY($1::uuid[]))
          ORDER BY r.created_at LIMIT 50`, [c, attore]);

const DEF: Record<string, Definizione> = {
  "approvazioni-in-attesa": { chiDecide: ["Chi è approvatore del passo", "The approver of the step"], cerca: APPROVAZIONI_MIE, decidi: true, href: () => "/approvals" },
  "richieste-assenza-in-attesa": { chiDecide: ["Chi è approvatore del passo", "The approver of the step"], cerca: APPROVAZIONI_MIE, decidi: true, href: () => "/approvals" },
  "utenze-senza-ruolo": { chiDecide: ["L'amministratore del cliente", "The client administrator"], cerca: PERSONE_SENZA_RUOLO, href: (id) => `/users/${id}` },
  "persone-senza-posizione": { chiDecide: ["La direzione risorse umane", "Human resources"], cerca: PERSONE_SENZA_POSIZIONE, href: (id) => `/users/${id}` },
  "utenze-senza-secondo-fattore": { chiDecide: ["L'amministratore del cliente", "The client administrator"] },
  "unita-senza-responsabile": { chiDecide: ["La direzione risorse umane", "Human resources"] },
  "ampiezza-di-controllo": { chiDecide: ["La direzione risorse umane", "Human resources"] },
  "posizioni-scoperte": { chiDecide: ["La direzione risorse umane", "Human resources"] },
  "posizioni-critiche-scoperte": { chiDecide: ["La direzione risorse umane", "Human resources"] },
  "alta-criticita-scoperte": { chiDecide: ["La direzione risorse umane", "Human resources"] },
  "critiche-senza-successore": { chiDecide: ["La direzione risorse umane e il capo della catena", "Human resources and the head of the chain"] },
  "alta-criticita-senza-successore": { chiDecide: ["La direzione risorse umane e il capo della catena", "Human resources and the head of the chain"] },
  "contratti-in-scadenza": { chiDecide: ["La direzione risorse umane", "Human resources"], mancante: ["La decisione sul contratto (rinnovo, trasformazione, uscita) non si registra ancora dal pannello.", "Recording the contract decision (renewal, conversion, exit) is not available yet."] },
  "contratti-fuori-dal-ccnl-prevalente": { chiDecide: ["La direzione risorse umane", "Human resources"], mancante: ["La decisione sul contratto non si registra ancora dal pannello.", "Recording the contract decision is not available yet."] },
  "rischio-di-uscita": { chiDecide: ["La direzione risorse umane e il capo diretto", "Human resources and the line manager"], mancante: ["L'intervento di trattenimento non si registra ancora dal pannello.", "The retention action cannot be recorded from the panel yet."] },
  "valutazioni-aperte": { chiDecide: ["La direzione risorse umane", "Human resources"], mancante: ["Il sollecito e la chiusura della valutazione non esistono ancora.", "Reminding or closing a review is not available yet."] },
  "selezioni-lunghe": { chiDecide: ["La direzione risorse umane", "Human resources"], mancante: ["Il cambio di stato della selezione non esiste ancora.", "Changing the state of a requisition is not available yet."] },
  "ferie-accumulate": { chiDecide: ["Il capo diretto", "The line manager"], mancante: ["L'invito a pianificare le ferie non esiste ancora.", "Inviting people to plan leave is not available yet."] },
  "giorni-di-assenza-30": { chiDecide: ["Il capo diretto", "The line manager"], mancante: ["Nessuna azione registrabile: è un andamento da leggere.", "No action to record: this is a trend to read."] },
};
const GENERICA: Definizione = { chiDecide: ["Il responsabile dell'area", "The area owner"] };

export async function leggiRisoluzione(actor: ActorContext, chiave: string, lingua: Lingua): Promise<RisoluzioneResponse | null> {
  if (!LENTI.some((l) => l.chiave === chiave)) return null;
  const L: Testo = testoPer(lingua);
  const d = DEF[chiave] ?? GENERICA;
  const { clienti, persone } = await perimetroQuadro(actor);
  const trovate = d.cerca ? await d.cerca(clienti, persone, actor.userId) : [];
  const puoDecidere = d.decidi === true && userHasPermission(actor, "approval:decide");
  const elementi: ElementoRisoluzione[] = trovate.map((r) => ({
    id: r.id,
    etichetta: r.etichetta,
    contesto: puoDecidere ? null : r.contesto,
    href: d.href ? d.href(r.id) : "/",
    azioni: puoDecidere
      ? (["approva", "rifiuta"] as const).map((codice) => ({
          codice,
          etichetta: codice === "approva" ? L.t("Approva", "Approve") : L.t("Rifiuta", "Reject"),
          metodo: "POST" as const,
          percorso: `/v1/approvals/${r.contesto}/steps/${r.id}/decide`,
          corpo: { decision: codice === "approva" ? "APPROVE" : "REJECT" },
        }))
      : [],
  }));
  const completabile = puoDecidere && elementi.length > 0;
  const mancante = d.mancante ? L.t(d.mancante[0], d.mancante[1]) : completabile ? null : L.t("Si completa aprendo ogni elemento nel punto dove si agisce.", "It is completed by opening each item where the action is taken.");
  return {
    chiave,
    chiDecide: L.t(d.chiDecide[0], d.chiDecide[1]),
    completabile,
    mancante,
    passi: [
      { codice: "proponi", titolo: L.t("Proposta", "Proposal"), dettaglio: L.t("L'agente di area elenca che cosa è fuori posto e propone la correzione.", "The area agent lists what is out of place and proposes the fix.") },
      { codice: "conferma", titolo: L.t("Conferma", "Confirmation"), dettaglio: L.t("La persona col ruolo giusto decide: nulla parte senza di lei.", "The person in the right role decides: nothing runs without them.") },
      { codice: "esegui", titolo: L.t("Esecuzione", "Execution"), dettaglio: L.t("La piattaforma applica la scelta con le funzioni di sempre, nei permessi della persona.", "The platform applies the choice with the usual functions, within the person's permissions.") },
      { codice: "verifica", titolo: L.t("Verifica", "Check"), dettaglio: L.t("L'avviso si ricalcola: se il problema è risolto torna verde.", "The alert is recalculated: if the problem is solved it turns green.") },
    ],
    elementi,
    totale: trovate.length,
  };
}
