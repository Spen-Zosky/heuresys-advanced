/**
 * apps/api/src/modules/dashboard/qualita.ts — la salute dei dati della Panoramica (6/12/2026).
 *
 * Enzo ha unito «Outlook» e «Panoramica azienda» in una pagina sola, «Panoramica», che apre con lo
 * stato della qualità dei dati del tenant su quattro assi:
 *   · COMPLETEZZA — le righe che hanno ciò che serve (posizioni con titolare, con requisiti, …);
 *   · COERENZA    — i controlli di incoerenza che il database già tiene (le viste `sys.v_*`);
 *   · FRESCHEZZA  — da quanti giorni non si aggiorna ciascun dominio;
 *   · AGENTI      — le segnalazioni dei segnalatori (ADR-0063 F4a), aperte e chiuse.
 * Sola lettura, SQL grezzo e parametrizzato. Ogni numero viene da una riga: niente stime, e una
 * misura senza niente da guardare dice «non misurata», non «100».
 *
 * I nomi di tabella e di vista sono una lista chiusa scritta qui; la colonna del tenant si legge
 * dal catalogo (`information_schema`) perché ogni tabella la chiama a modo suo
 * (`position_tenant_id`, `user_tenant_id`, …). Una vista che in questo database non c'è si salta.
 * Le segnalazioni di illeciti restano fuori (isolamento, ADR-0036 §5).
 */
import type { Pool } from "pg";
import type {
  DashboardQualitaAsse,
  DashboardQualitaDettaglioResponse,
  DashboardQualitaDominio,
  DashboardQualitaMisura,
  DashboardQualitaResponse,
  DashboardQualitaTone,
} from "@heuresys/shared";
import { pool } from "../../db/client.js";
import { puoVedereCliente, type ActorContext } from "../../lib/actor.js";
import { haMandatoPiattaforma } from "../../lib/scope/mandati.js";
import { ForbiddenError, NotFoundError } from "../../errors/index.js";
import { personaAttesa } from "../../lib/scope/incarichi-in-attesa.js";
import { personaInForza } from "../../lib/scope/persone.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

type Q = Pool;

/* ---------------------------------------------------------------- completezza */

const ASSEGNAZIONE_ATTIVA = `a.user_position_assignment_status = 'ACTIVE'
  AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= ${OGGI_A_ROMA_SQL})`;

interface Completezza {
  code: string;
  link: string | null;
  /** Conta le righe a posto e quelle guardate; $1 è il tenant. */
  misura: string;
  /** Le righe fuori posto, con le colonne nell'ordine della tabella; $1 il tenant, $2 il limite. */
  righe: string;
  colonne: string[];
  linkRiga?: (r: Record<string, unknown>) => string | null;
}

const POSIZIONI_ATTIVE = `p.position_tenant_id = $1 AND p.position_is_active`;
const UNITA_ATTIVE = `ou.organization_unit_tenant_id = $1 AND ou.organization_unit_is_active`;
const linkPosizione = (r: Record<string, unknown>) => (typeof r._id === "string" ? `/positions/${r._id}` : null);
const linkUnita = () => "/organization/org-chart";

/** Una misura di posizioni: buone quelle che soddisfano `cond`. */
function suPosizioni(code: string, cond: string, link: string | null): Completezza {
  return {
    code,
    link,
    misura: `SELECT count(*) FILTER (WHERE ${cond})::int AS buone, count(*)::int AS totale
               FROM sys.sys_positions p WHERE ${POSIZIONI_ATTIVE}`,
    righe: `SELECT p.position_id AS _id, p.position_title AS posizione, ou.organization_unit_name AS unita,
                   p.position_criticality AS criticita, count(*) OVER ()::int AS _totale
              FROM sys.sys_positions p
              LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
             WHERE ${POSIZIONI_ATTIVE} AND NOT (${cond})
             ORDER BY p.position_title LIMIT $2`,
    colonne: ["posizione", "unita", "criticita"],
    linkRiga: linkPosizione,
  };
}

function suUnita(code: string, cond: string): Completezza {
  return {
    code,
    link: "/organization/org-chart",
    misura: `SELECT count(*) FILTER (WHERE ${cond})::int AS buone, count(*)::int AS totale
               FROM sys.sys_organization_units ou WHERE ${UNITA_ATTIVE}`,
    righe: `SELECT ou.organization_unit_id AS _id, ou.organization_unit_name AS unita,
                   ou.organization_unit_type AS tipo, count(*) OVER ()::int AS _totale
              FROM sys.sys_organization_units ou
             WHERE ${UNITA_ATTIVE} AND NOT (${cond})
             ORDER BY ou.organization_unit_name LIMIT $2`,
    colonne: ["unita", "tipo"],
    linkRiga: linkUnita,
  };
}

const COMPLETEZZA: Completezza[] = [
  {
    code: "persone-con-posizione",
    link: "/users",
    misura: `SELECT count(*) FILTER (WHERE EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                                                  WHERE a.user_position_assignment_user_id = u.user_id AND ${ASSEGNAZIONE_ATTIVA})
                                            OR ${personaAttesa("u")})::int AS buone,
                    count(*)::int AS totale
               FROM sys.sys_users u WHERE u.user_tenant_id = $1 AND ${personaInForza("u")}`,
    righe: `SELECT u.user_id AS _id,
                   concat_ws(', ', nullif(u.user_last_name, ''), nullif(u.user_first_name, '')) AS persona,
                   u.user_status AS stato, count(*) OVER ()::int AS _totale
              FROM sys.sys_users u
             WHERE u.user_tenant_id = $1 AND ${personaInForza("u")}
               AND NOT EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
                                WHERE a.user_position_assignment_user_id = u.user_id AND ${ASSEGNAZIONE_ATTIVA})
               AND NOT ${personaAttesa("u")}
             ORDER BY u.user_last_name, u.user_first_name LIMIT $2`,
    colonne: ["persona", "stato"],
    linkRiga: (r) => (typeof r._id === "string" ? `/users/${r._id}` : null),
  },
  suPosizioni("posizioni-con-titolare",
    `EXISTS (SELECT 1 FROM sys.sys_user_position_assignments a
              WHERE a.user_position_assignment_position_id = p.position_id AND ${ASSEGNAZIONE_ATTIVA})`, "/positions"),
  suUnita("unita-con-responsabile", "ou.organization_unit_manager_user_id IS NOT NULL"),
  suPosizioni("posizioni-con-requisiti",
    `EXISTS (SELECT 1 FROM sys.sys_position_skill_requirements r WHERE r.position_id = p.position_id)`, "/positions"),
  suPosizioni("posizioni-con-criticita", "p.position_criticality IS NOT NULL", "/positions"),
  suPosizioni("posizioni-con-ruolo", "p.position_job_role_id IS NOT NULL", "/job-catalog"),
  suUnita("unita-con-organico-pianificato", "ou.organization_unit_planned_headcount IS NOT NULL"),
  {
    // La vista delle posizioni con requisiti critici: «cieca» è la posizione il cui titolare non ha
    // competenze registrate, quindi il confronto con i requisiti non si può fare.
    code: "titolari-valutabili",
    link: "/analytics/skills",
    misura: `SELECT count(*) FILTER (WHERE NOT g.cieca)::int AS buone, count(*)::int AS totale
               FROM sys.v_positions_with_critical_skill_gap g WHERE g.tenant_id = $1`,
    righe: `SELECT g.position_id AS _id, g.position_title AS posizione, g.organization_unit_name AS unita,
                   concat_ws(', ', nullif(u.user_last_name, ''), nullif(u.user_first_name, '')) AS titolare,
                   count(*) OVER ()::int AS _totale
              FROM sys.v_positions_with_critical_skill_gap g
              LEFT JOIN sys.sys_users u ON u.user_id = g.user_id
             WHERE g.tenant_id = $1 AND g.cieca
             ORDER BY g.position_title LIMIT $2`,
    colonne: ["posizione", "unita", "titolare"],
    linkRiga: linkPosizione,
  },
];

/* ---------------------------------------------------------------- coerenza */

/**
 * I controlli di incoerenza: viste che restituiscono una riga per ogni difetto. `filtro` restringe
 * le righe che contano come difetto, quando la vista elenca anche quelle a posto.
 */
const COERENZA: Array<{ vista: string; filtro?: string; link: string | null }> = [
  { vista: "v_tenant_industry_incoerente", link: "/tenants" },
  { vista: "v_contenuto_fuori_settore", link: "/content" },
  { vista: "v_valutazione_completata_non_condivisa", link: "/performance" },
  { vista: "v_agent_signals_fuori_perimetro", link: null },
  { vista: "v_contratto_a_termine_durata_incoerente", link: "/users" },
  { vista: "v_contratto_a_termine_fuori_ammissibilita", link: "/users" },
  { vista: "v_concessioni_fuori_cliente_senza_motivo", link: "/admin/roles" },
  { vista: "v_revoche_fuori_cliente_senza_traccia", link: "/admin/roles" },
  { vista: "v_ruoli_fuori_modello", link: "/admin/roles" },
  { vista: "v_esenzione_mfa_scaduta_o_senza_autore", link: null },
  { vista: "v_mandato_revisione_scaduta", link: null },
  { vista: "v_pavimento_area_personale_mancante", link: null },
  { vista: "v_decisioni_consolidamento_fuori_cliente_senza_motivo", link: "/consolidation" },
  { vista: "v_tenant_boundary_violations", link: null },
  { vista: "v_tenant_processes_parent_defects", link: "/tenant-processes" },
  { vista: "v_tenant_process_facets_defects", link: "/tenant-processes" },
  { vista: "v_tenant_process_step_mappings_defects", link: "/tenant-processes" },
  { vista: "v_titoli_responsabili_fuori_forma", link: "/positions" },
  { vista: "v_user_census_deviation", link: "/users" },
  { vista: "v_reward_gate_completeness", filtro: "missing_gates > 0", link: null },
  { vista: "v_registro_provenienza_orfano", filtro: "orfani_totale > 0", link: "/provenance" },
];

interface Colonna { nome: string; tipo: string }

/** Le colonne di ogni vista della lista, lette dal catalogo: una vista assente non compare. */
async function colonneDelleViste(q: Q): Promise<Map<string, Colonna[]>> {
  const r = await q.query<{ table_name: string; column_name: string; data_type: string }>(
    `SELECT table_name, column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'sys' AND table_name = ANY($1::text[])
      ORDER BY table_name, ordinal_position`,
    [COERENZA.map((c) => c.vista)],
  );
  const m = new Map<string, Colonna[]>();
  for (const row of r.rows) {
    const a = m.get(row.table_name) ?? [];
    a.push({ nome: row.column_name, tipo: row.data_type });
    m.set(row.table_name, a);
  }
  return m;
}

/**
 * Il filtro del tenant di una vista: `tenant_id`, altrimenti la prima colonna che finisce in
 * `_tenant_id`, altrimenti `tenant_code` (confrontato con il codice del tenant). Null: la vista
 * guarda tutta la piattaforma. $1 è sempre il tenant_id.
 */
function filtroTenant(cols: Colonna[]): string | null {
  const id = cols.find((c) => c.nome === "tenant_id")?.nome ?? cols.find((c) => c.nome.endsWith("_tenant_id"))?.nome;
  if (id) return `${ident(id)} = $1`;
  if (cols.some((c) => c.nome === "tenant_code")) {
    return `tenant_code = (SELECT tenant_code FROM sys.sys_tenancies WHERE tenant_id = $1)`;
  }
  return null;
}

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;

/* ---------------------------------------------------------------- freschezza */

const DOMINI: Array<{ code: string; tabelle: string[]; link: string | null }> = [
  { code: "persone", tabelle: ["sys_users", "sys_user_position_assignments"], link: "/users" },
  { code: "organizzazione", tabelle: ["sys_positions", "sys_organization_units"], link: "/organization/org-chart" },
  { code: "presenze", tabelle: ["sys_attendance", "sys_time_off_requests", "sys_time_off_balances"], link: "/time-off" },
  { code: "retribuzione", tabelle: ["sys_user_pay_slips"], link: "/compensation" },
  { code: "obiettivi", tabelle: ["sys_goals"], link: "/goals" },
  { code: "valutazioni", tabelle: ["sys_performance_review_competency_ratings"], link: "/performance" },
  { code: "formazione", tabelle: ["sys_user_learning_evidence", "sys_user_learning_assignments"], link: "/learning" },
  { code: "competenze", tabelle: ["sys_user_skills", "sys_position_skill_requirements"], link: "/analytics/skills" },
  { code: "processi", tabelle: ["sys_tenant_processes"], link: "/tenant-processes" },
  { code: "welfare", tabelle: ["sys_user_benefit_enrollments"], link: null },
  { code: "approvazioni", tabelle: ["sys_approval_requests"], link: "/approvals" },
];

/** Entro 7 giorni il dominio è vivo, entro 30 da guardare, oltre è fermo. */
function tonoGiorni(g: number | null): DashboardQualitaTone {
  if (g === null) return "NON_MISURATO";
  if (g <= 7) return "BUONO";
  if (g <= 30) return "ATTENZIONE";
  return "CRITICO";
}

/* ---------------------------------------------------------------- toni e indici */

function tonoPercento(p: number | null): DashboardQualitaTone {
  if (p === null) return "NON_MISURATO";
  if (p >= 95) return "BUONO";
  if (p >= 80) return "ATTENZIONE";
  return "CRITICO";
}

const percento = (buone: number, totale: number): number | null =>
  totale === 0 ? null : Math.round((buone / totale) * 1000) / 10;

const media = (xs: Array<number | null>): number | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length === 0 ? null : Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
};

/* ---------------------------------------------------------------- tenant */

async function risolviTenant(q: Q, actor: ActorContext, richiesto?: string): Promise<{ id: string; nome: string }> {
  let t = richiesto ?? null;
  if (!t && haMandatoPiattaforma(actor)) {
    // Il mandato di piattaforma senza un tenant scelto parte dal primo cliente attivo diverso dal
    // tenant della piattaforma (come il Backstage), non dal tenant di casa.
    const r = await q.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM sys.sys_tenancies
        WHERE tenant_status = 'ACTIVE' AND tenant_id IS DISTINCT FROM $1::uuid
        ORDER BY tenant_name LIMIT 1`,
      [actor.tenantId ?? null],
    );
    t = r.rows[0]?.tenant_id ?? actor.tenantId ?? null;
  }
  t ??= actor.tenantId ?? null;
  if (!t) throw new ForbiddenError("A tenantId is required", "TENANT_ID_REQUIRED");
  if (!puoVedereCliente(actor, t)) throw new ForbiddenError("The data quality of another tenant is not visible", "PERMISSION_DENIED");
  const r = await q.query<{ tenant_name: string }>(`SELECT tenant_name FROM sys.sys_tenancies WHERE tenant_id = $1`, [t]);
  if (!r.rows[0]) throw new NotFoundError("Tenant");
  return { id: t, nome: r.rows[0].tenant_name };
}

/* ---------------------------------------------------------------- servizio */

export const qualitaService = {
  async panoramica(actor: ActorContext, tenantId?: string): Promise<DashboardQualitaResponse> {
    const q = pool;
    const tenant = await risolviTenant(q, actor, tenantId);
    const t = tenant.id;
    const piattaforma = haMandatoPiattaforma(actor);
    const misure: DashboardQualitaMisura[] = [];

    // completezza
    for (const c of COMPLETEZZA) {
      const r = await q.query<{ buone: number; totale: number }>(c.misura, [t]);
      const { buone, totale } = r.rows[0] ?? { buone: 0, totale: 0 };
      const p = percento(buone, totale);
      misure.push({
        code: c.code, asse: "COMPLETEZZA", buone, totale, percento: p, anomalie: totale - buone,
        tone: tonoPercento(p), piattaforma: false, dettaglio: totale - buone > 0 ? c.code : null, link: c.link,
      });
    }

    // coerenza: un controllo per vista; i controlli senza tenant solo per il mandato di piattaforma
    const viste = await colonneDelleViste(q);
    for (const c of COERENZA) {
      const cols = viste.get(c.vista);
      if (!cols) continue;
      const ct = filtroTenant(cols);
      if (ct === null && !piattaforma) continue;
      const dove = [ct, c.filtro ?? null].filter(Boolean).join(" AND ");
      const r = await q.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM sys.${ident(c.vista)}${dove ? ` WHERE ${dove}` : ""}`,
        ct ? [t] : [],
      );
      const n = r.rows[0]?.n ?? 0;
      misure.push({
        code: c.vista, asse: "COERENZA", buone: n === 0 ? 1 : 0, totale: 1, percento: n === 0 ? 100 : 0,
        anomalie: n, tone: n === 0 ? "BUONO" : "CRITICO", piattaforma: ct === null,
        dettaglio: n > 0 ? `controllo:${c.vista}` : null, link: c.link,
      });
    }

    // freschezza: righe e ultimo aggiornamento di ogni dominio, dalle sue tabelle
    const tabelle = DOMINI.flatMap((d) => d.tabelle);
    const cat = await q.query<{ table_name: string; column_name: string }>(
      `SELECT c.table_name, c.column_name FROM information_schema.columns c
        WHERE c.table_schema = 'sys' AND c.table_name = ANY($1::text[])
          AND (c.column_name LIKE '%tenant_id')
          AND EXISTS (SELECT 1 FROM information_schema.columns u
                       WHERE u.table_schema = 'sys' AND u.table_name = c.table_name AND u.column_name = 'updated_at')
        ORDER BY c.table_name, c.ordinal_position`,
      [tabelle],
    );
    const tenantDi = new Map<string, string>();
    for (const row of cat.rows) if (!tenantDi.has(row.table_name)) tenantDi.set(row.table_name, row.column_name);
    const domini: DashboardQualitaDominio[] = [];
    for (const d of DOMINI) {
      const presenti = d.tabelle.filter((x) => tenantDi.has(x));
      if (presenti.length === 0) continue;
      const parti = presenti.map((x) =>
        `SELECT count(*)::bigint AS n, max(updated_at) AS m FROM sys.${ident(x)} WHERE ${ident(tenantDi.get(x)!)} = $1`);
      const r = await q.query<{ righe: string; ultimo: Date | null }>(
        `SELECT sum(n)::bigint AS righe, max(m) AS ultimo FROM (${parti.join(" UNION ALL ")}) s`, [t],
      );
      const righe = Number(r.rows[0]?.righe ?? 0);
      const ultimo = r.rows[0]?.ultimo ?? null;
      const giorni = ultimo ? Math.max(0, Math.floor((Date.now() - ultimo.getTime()) / 86_400_000)) : null;
      domini.push({
        code: d.code, righe, ultimoAggiornamento: ultimo ? ultimo.toISOString() : null, giorni,
        tone: righe === 0 ? "NON_MISURATO" : tonoGiorni(giorni), link: d.link,
      });
    }
    const misurati = domini.filter((d) => d.tone !== "NON_MISURATO");
    const vivi = misurati.filter((d) => d.tone === "BUONO").length;
    misure.push({
      code: "domini-aggiornati", asse: "FRESCHEZZA", buone: vivi, totale: misurati.length,
      percento: percento(vivi, misurati.length), anomalie: misurati.length - vivi,
      tone: tonoPercento(percento(vivi, misurati.length)), piattaforma: false, dettaglio: null, link: null,
    });

    // agenti: una segnalazione è un soggetto per segnalatore, non una per destinatario
    const sg = await q.query<{ signaler_code: string; status: string; severity: string; n: number }>(
      `SELECT agent_signal_signaler_code AS signaler_code, agent_signal_status AS status,
              agent_signal_severity AS severity, count(DISTINCT agent_signal_subject_id)::int AS n
         FROM sys.sys_agent_signals WHERE agent_signal_tenant_id = $1
        GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`, [t],
    );
    const giro = await q.query<{ m: Date | null }>(
      `SELECT max(agent_signal_last_seen_at) AS m FROM sys.sys_agent_signals WHERE agent_signal_tenant_id = $1`, [t],
    );
    const tot = sg.rows.reduce((a, r) => a + r.n, 0);
    const aperte = sg.rows.filter((r) => r.status === "APERTA").reduce((a, r) => a + r.n, 0);
    misure.push({
      code: "segnalazioni-chiuse", asse: "AGENTI", buone: tot - aperte, totale: tot,
      percento: percento(tot - aperte, tot), anomalie: aperte,
      tone: tot === 0 ? "NON_MISURATO" : tonoPercento(percento(tot - aperte, tot)), piattaforma: false,
      dettaglio: aperte > 0 ? "segnalazioni-aperte" : null, link: null,
    });

    const base = await q.query<{ persone: number; posizioni: number; unita: number }>(
      `SELECT (SELECT count(*) FROM sys.sys_users u WHERE u.user_tenant_id = $1 AND ${personaInForza("u")})::int AS persone,
              (SELECT count(*) FROM sys.sys_positions p WHERE ${POSIZIONI_ATTIVE})::int AS posizioni,
              (SELECT count(*) FROM sys.sys_organization_units ou WHERE ${UNITA_ATTIVE})::int AS unita`, [t],
    );

    const indiceAsse = (a: DashboardQualitaAsse): number | null => {
      if (a === "FRESCHEZZA") {
        const punti: number[] = misurati.map((d) => (d.tone === "BUONO" ? 100 : d.tone === "ATTENZIONE" ? 50 : 0));
        return punti.length === 0 ? null : Math.round((punti.reduce((x, y) => x + y, 0) / punti.length) * 10) / 10;
      }
      return media(misure.filter((m) => m.asse === a).map((m) => m.percento));
    };
    const assi = (["COMPLETEZZA", "COERENZA", "FRESCHEZZA", "AGENTI"] as const).map((asse) => {
      const indice = indiceAsse(asse);
      return { asse, indice, tone: tonoPercento(indice) };
    });

    return {
      tenantId: t,
      tenantName: tenant.nome,
      indice: media(assi.map((a) => a.indice)),
      assi,
      misure,
      domini,
      segnalazioni: sg.rows.map((r) => ({ signalerCode: r.signaler_code, status: r.status, severity: r.severity, n: r.n })),
      ultimoGiroAgenti: giro.rows[0]?.m ? giro.rows[0].m.toISOString() : null,
      base: base.rows[0] ?? { persone: 0, posizioni: 0, unita: 0 },
      computedAt: new Date().toISOString(),
    };
  },

  async dettaglio(actor: ActorContext, code: string, tenantId?: string): Promise<DashboardQualitaDettaglioResponse> {
    const q = pool;
    const t = (await risolviTenant(q, actor, tenantId)).id;
    const LIMITE = 200;
    type Valore = string | number | boolean | null;
    const pulisci = (v: unknown): Valore =>
      v === null || v === undefined ? null
        : typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v
          : v instanceof Date ? v.toISOString()
            : Array.isArray(v) ? v.join(", ") : JSON.stringify(v);

    const comp = COMPLETEZZA.find((c) => c.code === code);
    if (comp) {
      const r = await q.query<Record<string, unknown>>(comp.righe, [t, LIMITE]);
      return {
        code,
        colonne: comp.colonne,
        righe: r.rows.map((row) => Object.fromEntries(comp.colonne.map((k) => [k, pulisci(row[k])]))),
        totale: Number(r.rows[0]?._totale ?? 0),
        link: r.rows.map((row) => comp.linkRiga?.(row) ?? null),
      };
    }

    if (code === "segnalazioni-aperte") {
      const r = await q.query<Record<string, unknown>>(
        `SELECT DISTINCT ON (s.agent_signal_signaler_code, s.agent_signal_subject_id)
                s.agent_signal_signaler_code AS segnalatore, s.agent_signal_severity AS gravita,
                coalesce(s.agent_signal_evidence->>'position', s.agent_signal_evidence->>'unit',
                         s.agent_signal_evidence->>'manager') AS soggetto,
                s.agent_signal_first_seen_at AS dal, s.agent_signal_source_url AS _link,
                count(*) OVER ()::int AS _totale
           FROM sys.sys_agent_signals s
          WHERE s.agent_signal_tenant_id = $1 AND s.agent_signal_status = 'APERTA'
          ORDER BY s.agent_signal_signaler_code, s.agent_signal_subject_id, s.agent_signal_first_seen_at
          LIMIT $2`, [t, LIMITE],
      );
      // count(*) OVER () conta prima del DISTINCT ON: il totale vero è il numero di soggetti distinti
      const tot = await q.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM (SELECT DISTINCT agent_signal_signaler_code, agent_signal_subject_id
           FROM sys.sys_agent_signals WHERE agent_signal_tenant_id = $1 AND agent_signal_status = 'APERTA') x`, [t],
      );
      const colonne = ["segnalatore", "gravita", "soggetto", "dal"];
      return {
        code, colonne,
        righe: r.rows.map((row) => Object.fromEntries(colonne.map((k) => [k, pulisci(row[k])]))),
        totale: tot.rows[0]?.n ?? 0,
        link: r.rows.map((row) => (typeof row._link === "string" ? row._link : null)),
      };
    }

    if (code.startsWith("controllo:")) {
      const vista = code.slice("controllo:".length);
      const c = COERENZA.find((x) => x.vista === vista);
      // da qui in poi il nome della vista viene dall'elenco chiuso COERENZA, mai dalla richiesta
      const cols = c ? (await colonneDelleViste(q)).get(c.vista) : undefined;
      if (!c || !cols) throw new NotFoundError("Quality check");
      const ct = filtroTenant(cols);
      if (ct === null && !haMandatoPiattaforma(actor)) throw new ForbiddenError("This check covers the whole platform", "PERMISSION_DENIED");
      // a video niente identificativi tecnici: si tolgono gli uuid e le colonne del tenant
      const visibili = cols.filter((x) => x.tipo !== "uuid" && !x.nome.endsWith("tenant_id")).map((x) => x.nome);
      const dove = [ct, c.filtro ?? null].filter(Boolean).join(" AND ");
      const par: unknown[] = ct ? [t, LIMITE] : [LIMITE];
      const lim = ct ? "$2" : "$1";
      const r = await q.query<Record<string, unknown>>(
        `SELECT *, count(*) OVER ()::int AS _totale FROM sys.${ident(c.vista)}${dove ? ` WHERE ${dove}` : ""} LIMIT ${lim}`, par,
      );
      return {
        code, colonne: visibili,
        righe: r.rows.map((row) => Object.fromEntries(visibili.map((k) => [k, pulisci(row[k])]))),
        totale: Number(r.rows[0]?._totale ?? 0),
        link: r.rows.map(() => c.link),
      };
    }

    throw new NotFoundError("Quality measure");
  },
};
