/**
 * apps/api/src/modules/approvals/regole.ts — chi fa nascere e chi decide una richiesta di un tipo del prodotto.
 *
 * Il motore delle approvazioni è generico: `POST /v1/approvals` accetta un tipo qualunque e gli approvatori li
 * sceglie chi chiede. Va bene per una richiesta libera, che approvata resta un segno; non per un tipo che il
 * prodotto riconosce, cioè che approvato scrive qualcosa o fa fede altrove. Ogni tipo così dichiara qui:
 *
 *   - `creazione`: MODULO, la richiesta nasce solo dal modulo che ne controlla la forma e sceglie gli
 *     approvatori; PIATTAFORMA, nasce anche dalla rotta generica, ma solo per mano di PLATFORM_ADMIN;
 *   - `decisione`: UN_ALTRO, non decide né chi ha chiesto né chi ne è il destinatario; ANCHE_CHI_CHIEDE, la
 *     stessa persona può chiedere e decidere, e accanto alla dichiarazione sta scritto perché.
 *
 * Un tipo con un effetto non può restare senza regola: `registerApplyEffect` la pretende. Un tipo senza regola
 * è libero: chi lo approva mette solo un segno.
 */
import type { Pool, PoolClient } from "pg";
import { EMPLOYEE_REQUEST_RESOURCE_TYPE } from "@heuresys/shared";

type Db = Pick<Pool | PoolClient, "query">;

/** Ciò che serve di una richiesta, nata o ancora da creare, per sapere chi coinvolge. */
export interface RichiestaDaGiudicare {
  tenantId: string;
  createdBy: string | null;
  resourceId: string | null;
  metadata: Record<string, unknown>;
}

/** Le persone di cui la richiesta decide qualcosa, oltre a chi l'ha fatta. */
export type Interessati = (db: Db, richiesta: RichiestaDaGiudicare) => Promise<string[]>;

export type RegolaRichiesta = { creazione: "MODULO" | "PIATTAFORMA" } & (
  | { decisione: "UN_ALTRO"; interessati: Interessati }
  | { decisione: "ANCHE_CHI_CHIEDE" }
);

const regole = new Map<string, RegolaRichiesta>();

export function dichiaraRegola(resourceType: string, regola: RegolaRichiesta): void {
  regole.set(resourceType, regola);
}

/** La regola di un tipo; `undefined` per una richiesta libera. */
export function regolaDi(resourceType: string | null | undefined): RegolaRichiesta | undefined {
  return resourceType ? regole.get(resourceType) : undefined;
}

/** I tipi con una regola, in ordine: per le prove, che li percorrono tutti. */
export function tipiConRegola(): string[] {
  return [...regole.keys()].sort();
}

/** Chi non può decidere la richiesta: vuoto se la regola non lo chiede. */
export async function personeCoinvolte(
  db: Db,
  regola: RegolaRichiesta | undefined,
  richiesta: RichiestaDaGiudicare,
): Promise<Set<string>> {
  if (regola?.decisione !== "UN_ALTRO") return new Set();
  const altri = await regola.interessati(db, richiesta);
  return new Set(richiesta.createdBy ? [richiesta.createdBy, ...altri] : altri);
}

/** Un identificativo dai metadati, in minuscolo come lo scrive il database: il contratto accetta anche le maiuscole. */
const identificativo = (m: Record<string, unknown>, chiave: string): string[] => {
  const v = m[chiave];
  return typeof v === "string" && v.length > 0 ? [v.toLowerCase()] : [];
};

/**
 * Ferie: la persona che si assenta. Le richieste del prodotto la portano nei metadati; quelle dello storico
 * indicano la riga di ferie (`resource_id`).
 */
export const interessatiFerie: Interessati = async (db, r) => {
  const dichiarata = identificativo(r.metadata, "subjectUserId");
  if (!r.resourceId) return dichiarata;
  const riga = await db.query<{ id: string }>(
    `SELECT request_subject_user_id AS id FROM sys.sys_time_off_requests WHERE request_id = $1`,
    [r.resourceId],
  );
  return [...dichiarata, ...riga.rows.map((x) => x.id)];
};

/** Incarichi: la persona da assegnare, o il titolare dell'incarico che si chiude o si sposta. */
export const interessatiIncarico: Interessati = async (db, r) => {
  const incarichi = identificativo(r.metadata, "assignmentId");
  const titolari = incarichi.length === 0 ? [] : (await db.query<{ id: string }>(
    `SELECT user_position_assignment_user_id AS id FROM sys.sys_user_position_assignments
      WHERE user_position_assignment_id::text = ANY($1::text[])`,
    [incarichi],
  )).rows.map((x) => x.id);
  return [...identificativo(r.metadata, "userId"), ...titolari];
};

// Nota spese, certificati e richieste generiche: nessun effetto, ma l'approvazione fa fede nell'area personale.
dichiaraRegola(EMPLOYEE_REQUEST_RESOURCE_TYPE, {
  creazione: "MODULO",
  decisione: "UN_ALTRO",
  interessati: async (_db, r) => identificativo(r.metadata, "subjectUserId"),
});
