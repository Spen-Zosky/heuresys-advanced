/**
 * apps/api/src/modules/assistant-knowledge/persone.ts — lo scaffale 3 della biblioteca
 * dell'assistente: i testi sulle persone (ADR-0065 D1, D2, D3, D12; piano del RAG voce R4c-1).
 *
 * CHE COSA ENTRA. Quattro generi, ognuno con il permesso e la rotta di lettura della sua pagina,
 * tutti di classe EVALUATION (`lib/scope/data-classes.ts`: `performance-review`, `goal`):
 *   valutazione            punti di forza, aree di miglioramento, commenti, piano di sviluppo e
 *                          aspirazioni delle valutazioni COMUNICATE (condivise o prese visione);
 *                          mai le note di calibrazione         performance-review:read
 *   obiettivo              titolo e descrizione                  goal:read
 *   avanzamento_obiettivo  note, ostacoli e prossimi passi dei check-in di un obiettivo
 * I commenti degli obiettivi restano a R4c-2: l'area personale non li mostra, quindi la persona non
 * potrebbe rileggere i commenti sui propri obiettivi. La persona della fonte è il soggetto della valutazione o dell'obiettivo: il filtro la usa (I17-I20),
 * e la fonte si cancella con lei. Il titolo non porta il nome della persona.
 *
 * L'INDICE È UN SEGNALIBRO (D3b). Il testo indicizzato serve solo a trovare: la ricerca non lo
 * restituisce, e il gateway rilegge la rotta della pagina con la sessione di chi chiede.
 *
 * I TESTI RIPETUTI (D12). Molti testi sono identici fra persone diverse: il testo si scrive una volta
 * per tenant (un vettore solo), ogni fonte ha la sua chiave d'accesso con la sua persona.
 */
import type { FonteDaCaricare } from "./repository.js";
import { sha256, spezza } from "./carica-piattaforma.js";

type Db = { query: <R extends object = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: R[] }> };

interface Testo {
  kind: string;
  rowId: string;
  ref: string;
  subject: string;
  permission: string;
  title: string;
  link: string;
  date: string | null;
  righe: (string | null)[];
}

const riga = (etichetta: string, valore: string | null | undefined): string | null =>
  valore === null || valore === undefined || valore.trim() === "" ? null : `${etichetta}: ${valore.trim()}`;

/** La fonte dello scaffale 3 di un testo; null se il testo è vuoto (un titolo da solo non si cerca). */
export function fonteDellaPersona(tenantId: string, t: Testo): FonteDaCaricare | null {
  const corpo = t.righe.filter((r): r is string => r !== null).join("\n");
  if (!corpo.trim()) return null;
  const pezzi = spezza(corpo).map((parte, i) => {
    const text = `${t.title}\n\n${parte}`;
    return { ord: i + 1, locator: null, text, hash: sha256(text) };
  });
  return {
    kind: t.kind, ref: t.ref, title: t.title.slice(0, 300), link: t.link, date: t.date,
    hash: sha256(`${t.subject}\u0000${t.title}\n\n${corpo}`), audience: "PERIMETRO", pezzi,
    tenant: {
      tenantId, table: t.kind === "valutazione" ? "sys_performance_reviews" : "sys_goals", rowId: t.rowId,
      permission: t.permission, unitId: null, subjectUserId: t.subject, dataClass: "EVALUATION",
    },
  };
}

async function valutazioni(db: Db, tenantId: string): Promise<Testo[]> {
  const { rows } = await db.query<{
    id: string; subject: string; tipo: string | null; da: string | null; a: string | null;
    forza: string | null; aree: string | null; resp: string | null; pers: string | null; auto: string | null;
    piano: string | null; aspir: string | null; data: string | null;
  }>(
    `SELECT r.review_id AS id, r.review_subject_user_id AS subject, r.review_type AS tipo,
            to_char(r.review_period_start, 'YYYY-MM-DD') AS da, to_char(r.review_period_end, 'YYYY-MM-DD') AS a,
            r.review_strengths AS forza, r.review_areas_for_improvement AS aree, r.review_manager_comments AS resp,
            r.review_employee_comments AS pers, r.review_self_comments AS auto,
            r.review_development_plan::text AS piano, r.review_career_aspirations::text AS aspir,
            to_char(coalesce(r.review_shared_at, r.review_acknowledged_at), 'YYYY-MM-DD') AS data
       FROM sys.sys_performance_reviews r
      WHERE r.review_tenant_id = $1 AND r.review_subject_user_id IS NOT NULL
        AND (r.review_shared_at IS NOT NULL OR r.review_acknowledged_at IS NOT NULL)
      ORDER BY r.review_id`,
    [tenantId],
  );
  return rows.map((r) => ({
    kind: "valutazione", rowId: r.id, ref: `sys_performance_reviews:${r.id}`, subject: r.subject,
    permission: "performance-review:read", link: `/performance-reviews/${r.id}`, date: r.data,
    title: `Valutazione${r.tipo ? ` ${r.tipo.toLowerCase()}` : ""}${r.da && r.a ? `, periodo ${r.da} - ${r.a}` : ""}`,
    righe: [
      riga("Punti di forza", r.forza), riga("Aree di miglioramento", r.aree), riga("Commento del responsabile", r.resp),
      riga("Commento della persona", r.pers), riga("Autovalutazione", r.auto), riga("Piano di sviluppo", r.piano),
      riga("Aspirazioni", r.aspir),
    ],
  }));
}

async function obiettivi(db: Db, tenantId: string): Promise<Testo[]> {
  const { rows } = await db.query<{
    id: string; subject: string; titolo: string; descr: string | null; data: string | null;
    checkin: string | null;
  }>(
    `SELECT g.goal_id AS id, g.goal_subject_user_id AS subject, g.goal_title AS titolo, g.goal_description AS descr,
            to_char(g.updated_at, 'YYYY-MM-DD') AS data,
            (SELECT string_agg(concat_ws(' — ', to_char(c.check_in_date, 'YYYY-MM-DD'),
                                         'note: ' || c.check_in_notes, 'ostacoli: ' || c.check_in_blockers,
                                         'prossimi passi: ' || c.check_in_next_steps),
                               E'\\n' ORDER BY c.check_in_date, c.check_in_id)
               FROM sys.sys_goal_check_ins c
              WHERE c.check_in_goal_id = g.goal_id
                AND coalesce(c.check_in_notes, c.check_in_blockers, c.check_in_next_steps) IS NOT NULL) AS checkin
       FROM sys.sys_goals g
      WHERE g.goal_tenant_id = $1 AND g.goal_subject_user_id IS NOT NULL
      ORDER BY g.goal_id`,
    [tenantId],
  );
  return rows.flatMap((r) => {
    const base = { rowId: r.id, subject: r.subject, permission: "goal:read", date: r.data };
    const titolo = `Obiettivo: ${r.titolo}`;
    return [
      { ...base, kind: "obiettivo", ref: `sys_goals:${r.id}`, link: `/goals/${r.id}`, title: titolo, righe: [riga("Descrizione", r.descr)] },
      { ...base, kind: "avanzamento_obiettivo", ref: `sys_goals:${r.id}:check-ins`, link: `/goals/${r.id}`, title: `Avanzamento — ${titolo}`, righe: [r.checkin] },
    ];
  });
}

/** Le fonti dello scaffale 3 di un tenant. */
export async function fontiDellePersone(db: Db, tenantId: string): Promise<FonteDaCaricare[]> {
  const testi = [...(await valutazioni(db, tenantId)), ...(await obiettivi(db, tenantId))];
  return testi.map((t) => fonteDellaPersona(tenantId, t)).filter((f): f is FonteDaCaricare => f !== null);
}
