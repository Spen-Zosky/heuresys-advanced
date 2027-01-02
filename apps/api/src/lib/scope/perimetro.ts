/**
 * apps/api/src/lib/scope/perimetro.ts — quali voci di un catalogo vede un'azienda (ADR-0046, I21).
 *
 * LA REGOLA, una sola per ogni elenco, ricerca, lista di scelta e agente: un tenant vede le voci
 * del perimetro del suo TIPO DI AZIENDA, più quelle che USA GIÀ, più quelle PROPRIE. In una banca
 * non si cerca fra la pasticceria e le macchine agricole. Il secondo pezzo è la protezione: una
 * voce in uso non può sparire da un elenco, qualunque cosa dica il perimetro.
 *
 * DOVE STA. Le funzioni `sys.fn_perimetro_*` (migrazione 000568): una per catalogo, prendono il
 * tenant e restituiscono le chiavi visibili. Qui c'è solo il modo di scriverle in una query, così
 * un repository cambia una riga e nessuno riscrive la regola.
 *
 * ⚠ STATO TRANSITORIO (ADR-0046 §2). Se la versione del modello di un tenant non dichiara un
 * perimetro per uno schema, quel catalogo resta intero: niente si restringe prima che il perimetro
 * esista. Lo elenca `docs/kb/tools/check_perimetro_tenant.py`.
 *
 * ⚠ IL FILTRO STA NEL `WHERE`, prima dell'ordinamento e del conteggio (ADR-0046 §5). In una ricerca
 * per vicinanza fra vettori l'indice approssimato filtra DOPO la scansione: la sottoquery si chiude
 * con `OFFSET 0`, e la scansione è esatta (vedi `semantic-matching/repository.ts`).
 *
 * La piattaforma vede tutto: chi chiama passa `undefined` come tenant e non aggiunge il filtro.
 */

import type { Pool, PoolClient } from "pg";
import { isPlatform, type ActorContext } from "../actor.js";
import { UnprocessableEntityError } from "../../errors/index.js";

export type DbConnector = Pool | PoolClient;

/** I cataloghi che hanno un perimetro: insieme chiuso, nessun nome arriva dall'input. */
const CATALOGHI = {
  competenze: { funzione: "sys.fn_perimetro_competenze", chiave: "skill_id", tipo: "uuid" },
  professioni_esco: { funzione: "sys.fn_perimetro_professioni_esco", chiave: "esco_uri", tipo: "text" },
  classi_professione: { funzione: "sys.fn_perimetro_classi_professione", chiave: "occupation_classification_id", tipo: "uuid" },
  classi_attivita: { funzione: "sys.fn_perimetro_classi_attivita", chiave: "activity_classification_id", tipo: "uuid" },
  indicatori: { funzione: "sys.fn_perimetro_indicatori", chiave: "kpi_definition_id", tipo: "uuid" },
  corsi: { funzione: "sys.fn_perimetro_corsi", chiave: "learning_module_id", tipo: "uuid" },
  famiglie_competenze: { funzione: "sys.fn_perimetro_famiglie_competenze", chiave: "skill_family_id", tipo: "uuid" },
} as const;

export type CatalogoDiPerimetro = keyof typeof CATALOGHI;

/**
 * La condizione SQL «questa riga è fra le voci che il tenant vede».
 * `colonna` è la chiave della riga (con il suo alias), `parametro` la posizione del tenant ($n).
 */
export function nelPerimetroSql(catalogo: CatalogoDiPerimetro, colonna: string, parametro: number): string {
  const c = CATALOGHI[catalogo];
  return `${colonna} IN (SELECT pv.${c.chiave} FROM ${c.funzione}($${parametro}::uuid) pv)`;
}

/** Il tenant di cui vale il perimetro: nessuno (= tutto) per chi amministra la piattaforma. */
export function tenantDelPerimetro(actor: ActorContext): string | undefined {
  return isPlatform(actor) ? undefined : actor.tenantId ?? undefined;
}

/**
 * Chi costruisce un'azienda nuova deve poterne scegliere il settore fra tutti (ADR-0039, ADR-0046 §4):
 * per le sole attività economiche vale anche chi ha clienti assegnati dalla piattaforma.
 */
export function tenantDelPerimetroAttivita(actor: ActorContext): string | undefined {
  return actor.assignedTenantIds !== undefined ? undefined : tenantDelPerimetro(actor);
}

/** True se il tenant vede quella voce. */
export async function voceNelPerimetro(
  q: DbConnector, catalogo: CatalogoDiPerimetro, chiave: string, tenantId: string,
): Promise<boolean> {
  const c = CATALOGHI[catalogo];
  const r = await q.query(
    `SELECT 1 FROM ${c.funzione}($1::uuid) pv WHERE pv.${c.chiave} = $2::${c.tipo} LIMIT 1`, [tenantId, chiave]);
  return r.rows.length > 0;
}

/**
 * Le scritture che citano una voce di catalogo (ADR-0046 §4): fuori dal perimetro del tenant che la
 * riceve la risposta è 422 `FUORI_PERIMETRO`, chiunque scriva. La voce si chiede alla piattaforma.
 */
export async function esigiNelPerimetro(
  q: DbConnector, catalogo: CatalogoDiPerimetro, chiave: string, tenantId: string,
): Promise<void> {
  if (await voceNelPerimetro(q, catalogo, chiave, tenantId)) return;
  throw new UnprocessableEntityError(
    { catalogo, voce: chiave },
    "Questa voce non appartiene al tipo di azienda del tenant: va chiesta a chi amministra la piattaforma",
    "FUORI_PERIMETRO",
  );
}
