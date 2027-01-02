/**
 * apps/api/src/modules/assistant-knowledge/carica-tenant.ts — il caricatore dello scaffale 2 della
 * biblioteca dell'assistente: l'organizzazione del tenant (ADR-0065 D1, D2, D3; piano del RAG voce R4).
 *
 *   pnpm assistant-knowledge:carica-tenant                    tutti i tenant, scrive nel database del .env
 *   pnpm assistant-knowledge:carica-tenant --tenant <uuid>    un tenant solo
 *   pnpm assistant-knowledge:carica-tenant --prova            dice che cosa farebbe, senza scrivere
 *
 * LO SCAFFALE 3 (R4c). Dopo lo scaffale 2 lo stesso giro carica i testi sulle persone (`persone.ts`),
 * ognuno con la sua persona: impronte e sparite si contano per scaffale.
 *
 * CHE COSA ENTRA. Sei generi, ognuno con il permesso della sua pagina (letto nelle rotte):
 *   processo   processi del tenant con le loro attività      organization_unit_processes:read
 *   posizione  posizioni attive                              position:read
 *   unita      unità organizzative attive                    organization_unit:read
 *   ruolo      ruoli del tenant                              job_role:read
 *   kpi        definizioni dei KPI del tenant                kpi:read
 *   documento  documenti aziendali pubblicati, con i PDF     me:content:read, pubblico DOCUMENTO (R4b,
 *              allegati estratti pagina per pagina           regola e limiti in `documenti.ts`)
 * Il testo descrive l'oggetto e non porta mai una persona: titolari, responsabili e pesi economici
 * restano fuori. Arrivano, se la persona li può vedere, con la rilettura dal vivo del gateway (D3b),
 * che passa dalla rotta della pagina con le sue maschere. I cataloghi globali (righe senza tenant)
 * non entrano.
 *
 * IL PUBBLICO. Le pagine di questi cinque generi li mostrano a tutto il tenant con il permesso
 * (letto nei servizi): pubblico TUTTI, così la biblioteca non vede né più né meno delle pagine.
 * L'unità della fonte si registra comunque (posizioni, unità), per il pubblico PERIMETRO di R4b e R4c.
 *
 * IL GIRO (D9). Come lo scaffale 1: impronta del testo intero per fonte, riscrittura delle sole fonti
 * cambiate con i loro pezzi nella stessa transazione, fonti sparite tolte per elenco di id, poi i
 * vettori dei testi che non lo hanno. Senza chiave Voyage i vettori si saltano e lo si dice.
 */
import { pool, withTransaction } from "../../db/client.js";
import { env } from "../../config/env.js";
import { makeEmbedder, type Embedder } from "../semantic-matching/voyage-client.js";
import * as repo from "./repository.js";
import type { FonteDaCaricare } from "./repository.js";
import { sha256, spezza, vettorizza } from "./carica-piattaforma.js";
import { fontiDeiDocumenti, type ContoDocumenti, type OpzioniDocumenti } from "./documenti.js";
import { fontiDellePersone } from "./persone.js";

type Db = Parameters<typeof repo.impronteDelloScaffale>[0];

interface Oggetto {
  kind: string;
  table: string;
  rowId: string;
  permission: string;
  unitId: string | null;
  title: string;
  link: string;
  date: string | null;
  /** Le righe del testo, già in ordine; quelle vuote si tolgono. */
  righe: (string | null)[];
}

const riga = (etichetta: string, valore: string | number | null | undefined): string | null =>
  valore === null || valore === undefined || String(valore).trim() === "" ? null : `${etichetta}: ${String(valore).trim()}`;

/** La fonte di un oggetto: un pezzo per ogni parte del testo, ognuno con il titolo in testa. */
export function fonteDi(tenantId: string, o: Oggetto): FonteDaCaricare {
  const corpo = o.righe.filter((r): r is string => r !== null).join("\n");
  const testoIntero = `${o.title}\n\n${corpo}`;
  const pezzi = spezza(corpo).map((parte, i) => {
    const text = `${o.title}\n\n${parte}`;
    return { ord: i + 1, locator: null, text, hash: sha256(text) };
  });
  if (pezzi.length === 0) pezzi.push({ ord: 1, locator: null, text: o.title, hash: sha256(o.title) });
  return {
    kind: o.kind, ref: `${o.table}:${o.rowId}`, title: o.title.slice(0, 300), link: o.link, date: o.date,
    hash: sha256(testoIntero), audience: "TUTTI", pezzi,
    tenant: { tenantId, table: o.table, rowId: o.rowId, permission: o.permission, unitId: o.unitId },
  };
}

// ── il corpus di un tenant ──────────────────────────────────────────────────────────

async function processi(db: Db, tenantId: string): Promise<Oggetto[]> {
  const { rows } = await db.query<{
    id: string; code: string; name: string; description: string | null; level: number; parent: string | null;
    owner: string | null; data: string | null; attivita: string | null;
  }>(
    `SELECT tp.tenant_process_id AS id, tp.tenant_process_code AS code, tp.tenant_process_name AS name,
            tp.tenant_process_description AS description, tp.tenant_process_level AS level,
            par.tenant_process_name AS parent, op.position_title AS owner,
            to_char(tp.updated_at, 'YYYY-MM-DD') AS data,
            (SELECT string_agg(
                      concat_ws(' — ', st.tenant_process_step_ordinal || '. ' || st.tenant_process_step_name,
                                'unità: ' || ou.organization_unit_name,
                                'esegue: ' || coalesce(ep.position_title, jr.job_role_name, st.tenant_process_step_executor_text),
                                'input: ' || st.tenant_process_step_input,
                                'output: ' || st.tenant_process_step_output),
                      E'\\n' ORDER BY st.tenant_process_step_ordinal, st.tenant_process_step_code)
               FROM sys.sys_tenant_process_steps st
               LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = st.tenant_process_step_org_unit_id
               LEFT JOIN sys.sys_positions ep ON ep.position_id = st.tenant_process_step_executor_position_id
               LEFT JOIN sys.sys_job_roles jr ON jr.job_role_id = st.tenant_process_step_executor_job_role_id
              WHERE st.tenant_process_step_process_id = tp.tenant_process_id) AS attivita
       FROM sys.sys_tenant_processes tp
       LEFT JOIN sys.sys_tenant_processes par ON par.tenant_process_id = tp.tenant_process_parent_id
       LEFT JOIN sys.sys_positions op ON op.position_id = tp.tenant_process_owner_position_id
      WHERE tp.tenant_process_tenant_id = $1 AND tp.tenant_process_is_active
      ORDER BY tp.tenant_process_code`,
    [tenantId],
  );
  return rows.map((r) => ({
    kind: "processo", table: "sys_tenant_processes", rowId: r.id, permission: "organization_unit_processes:read", unitId: null,
    title: `Processo: ${r.name}`, link: `/tenant-processes/${r.id}`, date: r.data,
    righe: [
      riga("Codice", r.code), riga("Livello", r.level), riga("Processo padre", r.parent),
      riga("Posizione responsabile", r.owner), riga("Descrizione", r.description),
      r.attivita ? `Attività:\n${r.attivita}` : null,
    ],
  }));
}

async function posizioni(db: Db, tenantId: string): Promise<Oggetto[]> {
  const { rows } = await db.query<{
    id: string; code: string; title: string; unit_id: string | null; unit: string | null; role: string | null;
    reports_to: string | null; criticality: string | null; data: string | null;
  }>(
    `SELECT p.position_id AS id, p.position_code AS code, p.position_title AS title,
            p.position_organization_unit_id AS unit_id, ou.organization_unit_name AS unit,
            jr.job_role_name AS role, rp.position_title AS reports_to, p.position_criticality AS criticality,
            to_char(p.updated_at, 'YYYY-MM-DD') AS data
       FROM sys.sys_positions p
       LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
       LEFT JOIN sys.sys_job_roles jr ON jr.job_role_id = p.position_job_role_id
       LEFT JOIN sys.sys_positions rp ON rp.position_id = p.position_reports_to_position_id
      WHERE p.position_tenant_id = $1 AND p.position_is_active
      ORDER BY p.position_code`,
    [tenantId],
  );
  return rows.map((r) => ({
    kind: "posizione", table: "sys_positions", rowId: r.id, permission: "position:read", unitId: r.unit_id,
    title: `Posizione: ${r.title}`, link: `/positions/${r.id}`, date: r.data,
    righe: [riga("Codice", r.code), riga("Unità", r.unit), riga("Ruolo", r.role), riga("Riporta a", r.reports_to), riga("Criticità", r.criticality)],
  }));
}

async function unita(db: Db, tenantId: string): Promise<Oggetto[]> {
  const { rows } = await db.query<{
    id: string; code: string; name: string; type: string | null; parent: string | null; site: string | null;
    site_kind: string | null; control: string | null; planned: number | null; data: string | null;
  }>(
    `SELECT o.organization_unit_id AS id, o.organization_unit_code AS code, o.organization_unit_name AS name,
            o.organization_unit_type AS type, par.organization_unit_name AS parent,
            o.organization_unit_site_code AS site, o.organization_unit_site_kind AS site_kind,
            o.organization_unit_control_function AS control, o.organization_unit_planned_headcount AS planned,
            to_char(o.updated_at, 'YYYY-MM-DD') AS data
       FROM sys.sys_organization_units o
       LEFT JOIN sys.sys_organization_units par ON par.organization_unit_id = o.organization_unit_parent_id
      WHERE o.organization_unit_tenant_id = $1 AND o.organization_unit_is_active
      ORDER BY o.organization_unit_code`,
    [tenantId],
  );
  return rows.map((r) => ({
    kind: "unita", table: "sys_organization_units", rowId: r.id, permission: "organization_unit:read", unitId: r.id,
    title: `Unità organizzativa: ${r.name}`, link: "/organization", date: r.data,
    righe: [
      riga("Codice", r.code), riga("Tipo", r.type), riga("Dipende da", r.parent), riga("Sede", r.site),
      riga("Tipo di sede", r.site_kind), riga("Funzione di controllo", r.control), riga("Organico previsto", r.planned),
    ],
  }));
}

async function ruoli(db: Db, tenantId: string): Promise<Oggetto[]> {
  const { rows } = await db.query<{
    id: string; code: string; name: string; description: string | null; seniority: string | null; family: string | null; data: string | null;
  }>(
    `SELECT jr.job_role_id AS id, jr.job_role_code AS code, jr.job_role_name AS name,
            jr.job_role_description AS description, jr.job_role_seniority_level AS seniority,
            jf.job_family_name AS family, to_char(jr.updated_at, 'YYYY-MM-DD') AS data
       FROM sys.sys_job_roles jr
       LEFT JOIN sys.sys_job_families jf ON jf.job_family_id = jr.job_role_family_id
      WHERE jr.job_role_tenant_id = $1
      ORDER BY jr.job_role_code`,
    [tenantId],
  );
  return rows.map((r) => ({
    kind: "ruolo", table: "sys_job_roles", rowId: r.id, permission: "job_role:read", unitId: null,
    title: `Ruolo: ${r.name}`, link: "/job-catalog", date: r.data,
    righe: [riga("Codice", r.code), riga("Famiglia", r.family), riga("Livello", r.seniority), riga("Descrizione", r.description)],
  }));
}

async function kpi(db: Db, tenantId: string): Promise<Oggetto[]> {
  const { rows } = await db.query<{
    id: string; code: string; name: string; description: string | null; formula: string | null; unit: string | null;
    polarity: string | null; data: string | null;
  }>(
    `SELECT k.kpi_definition_id AS id, k.kpi_definition_code AS code, k.kpi_definition_name AS name,
            k.kpi_definition_description AS description, k.kpi_definition_formula AS formula,
            k.kpi_definition_unit AS unit, k.kpi_definition_polarity AS polarity,
            to_char(k.updated_at, 'YYYY-MM-DD') AS data
       FROM sys.sys_kpi_definitions k
      WHERE k.kpi_definition_tenant_id = $1
      ORDER BY k.kpi_definition_code`,
    [tenantId],
  );
  return rows.map((r) => ({
    kind: "kpi", table: "sys_kpi_definitions", rowId: r.id, permission: "kpi:read", unitId: null,
    title: `KPI: ${r.name}`, link: "/kpis", date: r.data,
    righe: [riga("Codice", r.code), riga("Descrizione", r.description), riga("Formula", r.formula), riga("Unità di misura", r.unit), riga("Polarità", r.polarity)],
  }));
}

export async function corpusDelTenant(db: Db, tenantId: string, opts: OpzioniDocumenti = {}): Promise<{ fonti: FonteDaCaricare[]; documenti: ContoDocumenti }> {
  const gruppi = await Promise.all([processi, posizioni, unita, ruoli, kpi].map((f) => f(db, tenantId)));
  const doc = await fontiDeiDocumenti(db, tenantId, opts);
  return { fonti: [...gruppi.flat().map((o) => fonteDi(tenantId, o)), ...doc.fonti], documenti: doc.conto };
}

// ── il giro ────────────────────────────────────────────────────────────────────────

export interface EsitoTenant {
  tenantId: string; fonti: number; nuove: number; cambiate: number; uguali: number; tolte: number; pezzi: number;
  perGenere: Record<string, number>;
  /** R4b: i documenti letti e i PDF saltati, con il perché */
  documenti: ContoDocumenti;
  /** R4c: lo scaffale 3, i testi sulle persone, con il suo giro */
  persone: GiroScaffale;
}

/** L'esito di un giro su uno scaffale: che cosa si scrive, che cosa resta, che cosa si toglie. */
export interface GiroScaffale { fonti: number; nuove: number; cambiate: number; uguali: number; tolte: number; pezzi: number; perGenere: Record<string, number> }

/**
 * Un giro su uno scaffale di un tenant (D9): impronte, fonti cambiate riscritte, sparite tolte per
 * elenco di id dentro lo stesso scaffale, testi orfani tolti alla fine.
 */
async function giro(tenantId: string, scaffale: "TENANT" | "PERSONE", fonti: FonteDaCaricare[], prova: boolean): Promise<GiroScaffale> {
  const chiavi = new Set(fonti.map((f) => `${f.kind}\u0000${f.ref}`));
  const esistenti = await repo.impronteDelloScaffale(pool, tenantId, scaffale);
  // R5, rilievo b: una fonte letta solo in parte che esiste già resta com'era.
  const daScrivere = fonti.filter((f) => {
    const e = esistenti.get(`${f.kind}\u0000${f.ref}`);
    return !e || (!f.incompleta && (e.hash !== f.hash || e.audience !== f.audience));
  });
  const daTogliere = [...esistenti.entries()].filter(([k]) => !chiavi.has(k)).map(([, v]) => v.id);
  const perGenere: Record<string, number> = {};
  for (const f of fonti) perGenere[f.kind] = (perGenere[f.kind] ?? 0) + 1;
  const esito: GiroScaffale = {
    fonti: fonti.length,
    nuove: daScrivere.filter((f) => !esistenti.has(`${f.kind}\u0000${f.ref}`)).length,
    cambiate: daScrivere.filter((f) => esistenti.has(`${f.kind}\u0000${f.ref}`)).length,
    uguali: fonti.length - daScrivere.length,
    tolte: daTogliere.length,
    pezzi: fonti.reduce((n, f) => n + f.pezzi.length, 0),
    perGenere,
  };
  if (prova) return esito;
  for (const f of daScrivere) await withTransaction((c) => repo.scriviFonte(c, f));
  await withTransaction((c) => repo.togliFonti(c, daTogliere, tenantId));
  return esito;
}
export interface EsitoCaricaTenant { tenant: EsitoTenant[]; vettori: number | null }

export async function caricaTenant(tenantId: string, opts: { prova?: boolean } & OpzioniDocumenti = {}): Promise<EsitoTenant> {
  const prova = opts.prova === true;
  const { fonti, documenti } = await corpusDelTenant(pool, tenantId, opts);
  const tenant = await giro(tenantId, "TENANT", fonti, prova);
  const persone = await giro(tenantId, "PERSONE", await fontiDellePersone(pool, tenantId), prova);
  if (!prova) await withTransaction((c) => repo.togliTestiOrfani(c, tenantId));
  return { tenantId, ...tenant, documenti, persone };
}

export async function caricaTenants(opts: { tenantId?: string; prova?: boolean; embedder?: Embedder | null; log?: (o: object) => void } = {}): Promise<EsitoCaricaTenant> {
  const log = opts.log ?? ((o: object) => console.log(JSON.stringify(o)));
  const ids = opts.tenantId
    ? [opts.tenantId]
    : (await pool.query<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies ORDER BY tenant_id`)).rows.map((r) => r.id);
  const tenant: EsitoTenant[] = [];
  for (const id of ids) {
    const e = await caricaTenant(id, opts.prova ? { prova: true } : {});
    log({ fase: opts.prova ? "prova" : "tenant", ...e });
    tenant.push(e);
  }
  if (opts.prova) return { tenant, vettori: null };
  const embedder = opts.embedder !== undefined ? opts.embedder : env.VOYAGE_API_KEY ? makeEmbedder() : null;
  if (!embedder) {
    log({ fase: "vettori", saltati: true, motivo: "senza chiave Voyage la ricerca dello scaffale 2 resta per parole" });
    return { tenant, vettori: null };
  }
  let vettori = 0;
  for (const id of ids) vettori += await vettorizza(embedder, log, id);
  return { tenant, vettori };
}

const invocato = process.argv[1] ?? "";
if (invocato.endsWith("carica-tenant.ts") || invocato.endsWith("carica-tenant.js")) {
  const i = process.argv.indexOf("--tenant");
  const tenantId = i >= 0 ? process.argv[i + 1] : undefined;
  caricaTenants({ ...(tenantId ? { tenantId } : {}), prova: process.argv.includes("--prova") })
    .then((e) => { console.log(JSON.stringify({ fase: "fatto", tenant: e.tenant.length, vettori: e.vettori })); return pool.end(); })
    .then(() => process.exit(0))
    .catch((err: unknown) => { console.error("caricamento dello scaffale 2 FALLITO:", err); void pool.end().finally(() => process.exit(1)); });
}
