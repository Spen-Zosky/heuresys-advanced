/**
 * ADR-0046 — dentro un'azienda gli elenchi mostrano solo le voci del suo tipo (piano
 * docs/piani/filtro-tipo-azienda_20270102/PIANO.md, regola di Enzo del 2026-12-07).
 *
 * Le attese si DERIVANO dal database: quali voci sono fuori dal perimetro e quali sono in uso lo dicono
 * le tabelle, interrogate qui senza passare dalle funzioni `sys.fn_perimetro_*` che si stanno provando.
 *
 * Le tre cose che non devono mai succedere:
 *   1. una voce estranea al tipo di azienda esce da un elenco, una ricerca, un grafo o un dettaglio;
 *   2. una voce che l'azienda USA sparisce (il rischio vero di questo filtro);
 *   3. la regola vale solo per le banche.
 *
 * Isolamento transazionale per file (D-52): tutto ciò che nasce qui torna indietro.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildTestApp, type TestApp } from "./helpers/build-test-app.js";
import { loginRaw } from "./helpers/login.js";
import { platformAdmin } from "./helpers/actors.js";
import { TEST_PERSONA_PASSWORD } from "./helpers/personas.js";
import { seminaModello } from "./helpers/modello-di-prova.js";
import { pool } from "../src/db/client.js";
import { knnOccupationsByVector, knnSkillsByVector } from "../src/modules/semantic-matching/repository.js";

const MARCA = `PTA-${Date.now()}`;
let suite: TestApp;
let hr: Record<string, string>;
let piattaforma: Record<string, string>;
let rtl: string;
let versione: string;
/** Competenze comuni fuori dalle righe del perimetro e non usate da RTL: non si devono vedere. */
let estranea: { id: string; nome: string };
/** Una competenza comune usata da una persona di RTL e fuori dalle righe del perimetro: si deve vedere. */
let inUsoMaFuori: string;

const uno = async <T>(sql: string, p: unknown[] = []): Promise<T> => {
  const r = await pool.query(sql, p);
  if (!r.rows[0]) throw new Error(`nessuna riga per la prova: ${sql.slice(0, 120)}`);
  return r.rows[0] as T;
};
const get = (url: string, headers: Record<string, string>) => suite.app.inject({ method: "GET", url, headers });
const entra = async (email: string, password?: string): Promise<Record<string, string>> => {
  const r = password ? await loginRaw(suite.app, email, password) : await loginRaw(suite.app, email);
  return {
    cookie: r.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
    "x-csrf-token": (r.json() as { csrfToken: string }).csrfToken,
    "content-type": "application/json",
  };
};

const USATE = `(SELECT user_skill_skill_id FROM sys.sys_user_skills WHERE user_skill_tenant_id = $1
      UNION SELECT user_skill_evidence_skill_id FROM sys.sys_user_skill_evidence WHERE user_skill_evidence_tenant_id = $1
      UNION SELECT skill_id FROM sys.sys_position_skill_requirements WHERE position_skill_requirement_tenant_id = $1
      UNION SELECT position_skill_requirement_history_skill_id FROM sys.sys_position_skill_requirement_history WHERE position_skill_requirement_history_tenant_id = $1
      UNION SELECT learning_gap_skill_id FROM sys.sys_learning_gaps WHERE learning_gap_tenant_id = $1 AND learning_gap_skill_id IS NOT NULL)`;

beforeAll(async () => {
  rtl = (await uno<{ id: string }>(`SELECT tenant_id AS id FROM sys.sys_tenancies WHERE tenant_code = 'RTL_BANK'`)).id;
  versione = (await uno<{ id: string }>(
    `SELECT blueprint_activation_variant_version_id AS id FROM sys.sys_blueprint_activations
      WHERE blueprint_activation_tenant_id = $1 AND blueprint_activation_status = 'ACTIVE'
        AND blueprint_activation_variant_version_id IS NOT NULL`, [rtl])).id;
  // La competenza della regola di Enzo: una voce di pasticceria, comune, fuori perimetro e non usata.
  estranea = await uno(
    `SELECT s.skill_id AS id, s.skill_name AS nome FROM sys.sys_skills s
      WHERE s.skill_tenant_id IS NULL AND s.skill_name ILIKE '%pasticceria%'
        AND s.skill_id NOT IN ${USATE}
      ORDER BY s.skill_code LIMIT 1`, [rtl]);
  // Una persona di RTL ne usa una di un altro settore: nasce qui, così la prova non dipende dai dati di oggi.
  inUsoMaFuori = (await uno<{ id: string }>(
    `SELECT s.skill_id AS id FROM sys.sys_skills s
      WHERE s.skill_tenant_id IS NULL AND s.skill_name ILIKE '%agricol%' AND s.skill_id NOT IN ${USATE}
        AND NOT EXISTS (SELECT 1 FROM sys.sys_blueprint_content_perimeters p
                         WHERE p.blueprint_content_perimeter_version_id = $2 AND p.blueprint_content_perimeter_code = s.skill_esco_uri)
      ORDER BY s.skill_code LIMIT 1`, [rtl, versione])).id;
  await pool.query(
    `INSERT INTO sys.sys_user_skills (user_skill_tenant_id, user_skill_user_id, user_skill_skill_id, user_skill_proficiency)
     SELECT user_skill_tenant_id, user_skill_user_id, $2, user_skill_proficiency FROM sys.sys_user_skills
      WHERE user_skill_tenant_id = $1 LIMIT 1`, [rtl, inUsoMaFuori]);

  suite = await buildTestApp();
  hr = await entra("responsabile-hr@collaudo.invalid", TEST_PERSONA_PASSWORD);
  piattaforma = await entra((await platformAdmin()).email);
});

afterAll(async () => { await suite.app.close(); });

describe("il perimetro della banca è composto", () => {
  it("la versione del modello di RTL dichiara competenze, professioni e attività", async () => {
    const r = await pool.query<{ s: string; n: number }>(
      `SELECT blueprint_content_perimeter_scheme AS s, count(*)::int AS n FROM sys.sys_blueprint_content_perimeters
        WHERE blueprint_content_perimeter_version_id = $1 GROUP BY 1`, [versione]);
    const n = Object.fromEntries(r.rows.map((x) => [x.s, x.n]));
    for (const s of ["ESCO_COMPETENZA", "ESCO_OCCUPAZIONE", "ISCO_08", "CP2021", "ATECO_2025", "NACE_2_1"]) {
      expect(n[s] ?? 0, s).toBeGreaterThan(0);
    }
  });
});

describe("1 — una voce estranea non si vede", () => {
  it("competenze: la ricerca «pasticceria» è vuota per l'HR della banca e piena per la piattaforma", async () => {
    const banca = await get("/v1/skills?search=pasticceria&limit=50", hr);
    const tutti = await get("/v1/skills?search=pasticceria&limit=50", piattaforma);
    expect(banca.statusCode, banca.body).toBe(200);
    expect(tutti.statusCode, tutti.body).toBe(200);
    expect(banca.json()).toMatchObject({ items: [], total: 0 });
    expect((tutti.json() as { total: number }).total).toBeGreaterThan(0);
  });

  it("competenze: il dettaglio di una voce estranea è 404, non un 403 che ne direbbe l'esistenza", async () => {
    expect((await get(`/v1/skills/${estranea.id}`, hr)).statusCode).toBe(404);
    expect((await get(`/v1/skills/${estranea.id}`, piattaforma)).statusCode).toBe(200);
  });

  it("competenze: dal grafo non esce nessuna voce fuori perimetro", async () => {
    const radice = await uno<{ id: string }>(
      `SELECT r.skill_id AS id FROM sys.sys_position_skill_requirements r JOIN sys.sys_skills s ON s.skill_id = r.skill_id
        WHERE r.position_skill_requirement_tenant_id = $1 AND s.skill_group_id IS NOT NULL LIMIT 1`, [rtl]);
    const banca = await get(`/v1/skills/graph?root=${radice.id}&depth=2`, hr);
    const tutti = await get(`/v1/skills/graph?root=${radice.id}&depth=2`, piattaforma);
    expect(banca.statusCode, banca.body).toBe(200);
    const nodi = (banca.json() as { nodes: { id: string; kind: string }[] }).nodes;
    expect(nodi.map((n) => n.id)).toContain(radice.id);
    const fuori = await pool.query(
      `SELECT s.skill_id FROM sys.sys_skills s
        WHERE s.skill_id = ANY($3::uuid[]) AND s.skill_tenant_id IS NULL AND s.skill_id NOT IN ${USATE}
          AND NOT EXISTS (SELECT 1 FROM sys.sys_blueprint_content_perimeters p
                           WHERE p.blueprint_content_perimeter_version_id = $2 AND p.blueprint_content_perimeter_code = s.skill_esco_uri)`,
      [rtl, versione, nodi.filter((n) => n.kind === "SKILL").map((n) => n.id)]);
    expect(fuori.rows).toEqual([]);
    expect(nodi.length).toBeLessThan((tutti.json() as { nodes: unknown[] }).nodes.length);
  });

  it("attività economiche e professioni: un HR di banca non trova agricoltura né pasticceri", async () => {
    for (const url of ["/v1/activity-classifications?search=agric&limit=50", "/v1/occupation-classifications?search=pasticc&limit=50"]) {
      const banca = await get(url, hr);
      const tutti = await get(url, piattaforma);
      expect(banca.statusCode, banca.body).toBe(200);
      expect((banca.json() as { total: number }).total, url).toBe(0);
      expect((tutti.json() as { total: number }).total, url).toBeGreaterThan(0);
    }
  });

  it("indicatori e corsi con un settore dichiarato diverso non si vedono", async () => {
    const k = await uno<{ id: string }>(`SELECT kpi_definition_id AS id FROM sys.sys_kpi_definitions WHERE kpi_definition_tenant_id IS NULL AND kpi_definition_code = 'OEE'`);
    const m = await uno<{ id: string }>(`SELECT learning_module_id AS id FROM sys.sys_learning_modules WHERE learning_module_tenant_id IS NULL AND learning_module_code = 'PROD-SUP-001'`);
    for (const url of [`/v1/kpi-definitions/${k.id}`, `/v1/learning-modules/${m.id}`]) {
      expect((await get(url, hr)).statusCode, url).toBe(404);
      expect((await get(url, piattaforma)).statusCode, url).toBe(200);
    }
    const lista = await get("/v1/kpi-definitions?search=OEE&limit=50", hr);
    expect((lista.json() as { items: { code: string }[] }).items.map((x) => x.code)).not.toContain("OEE");
  });

  it("famiglie di competenze: «Costruzione» e le altre manuali non si vedono, il dettaglio è 404", async () => {
    const f = await uno<{ id: string; nome: string }>(
      `SELECT skill_family_id AS id, skill_family_name AS nome FROM sys.sys_skill_families WHERE skill_family_name = 'Costruzione'`);
    const nomi = async (h: Record<string, string>) =>
      ((await get("/v1/skill-families?limit=200", h)).json() as { items: { name: string }[] }).items.map((x) => x.name);
    expect(await nomi(piattaforma)).toContain(f.nome);
    const banca = await nomi(hr);
    expect(banca).not.toContain(f.nome);
    expect(banca).toContain("Risk management");
    expect((await get(`/v1/skill-families/${f.id}`, hr)).statusCode).toBe(404);
  });

  it("ricerca per significato: il filtro sta prima dell'ordinamento, quindi il numero chiesto arriva tutto", async () => {
    // il vettore di una voce estranea: senza filtro la prima vicina è lei
    const v = await pool.query<{ v: string }>(`SELECT embedding::text AS v FROM sys.sys_skill_embeddings WHERE skill_id = $1`, [estranea.id]);
    if (!v.rows[0]) return; // banco senza vettori: lo copre la prova sulla copia della produzione
    const vec = JSON.parse(v.rows[0].v) as number[];
    const senza = await knnSkillsByVector(pool, vec, undefined, 10);
    const con = await knnSkillsByVector(pool, vec, rtl, 10);
    expect(senza.map((x) => x.skillId)).toContain(estranea.id);
    expect(con.map((x) => x.skillId)).not.toContain(estranea.id);
    expect(con).toHaveLength(10);
    const prof = await knnOccupationsByVector(pool, vec, 10, undefined, rtl);
    const ammesse = await pool.query<{ c: string }>(
      `SELECT blueprint_content_perimeter_code AS c FROM sys.sys_blueprint_content_perimeters
        WHERE blueprint_content_perimeter_version_id = $1 AND blueprint_content_perimeter_scheme = 'ESCO_OCCUPAZIONE'`, [versione]);
    const set = new Set(ammesse.rows.map((x) => x.c));
    expect(prof).toHaveLength(10);
    expect(prof.filter((p) => !set.has(p.escoUri))).toEqual([]);
  });
});

describe("2 — ciò che l'azienda usa resta visibile, sempre", () => {
  it("una competenza di un altro settore ma posseduta da una persona di RTL si apre e si trova", async () => {
    const r = await get(`/v1/skills/${inUsoMaFuori}`, hr);
    expect(r.statusCode, r.body).toBe(200);
    const nome = (r.json() as { name: string }).name;
    const lista = await get(`/v1/skills?search=${encodeURIComponent(nome)}&limit=50`, hr);
    expect((lista.json() as { items: { skillId: string }[] }).items.map((s) => s.skillId)).toContain(inUsoMaFuori);
  });

  it("nessuna competenza, nessun indicatore e nessun corso in uso resta fuori", async () => {
    const perse = await pool.query(
      `SELECT x FROM ${USATE} AS u(x) WHERE x NOT IN (SELECT skill_id FROM sys.fn_perimetro_competenze($1))
       UNION ALL
       SELECT kpi_target_kpi_id FROM sys.sys_kpi_targets WHERE kpi_target_tenant_id = $1
          AND kpi_target_kpi_id NOT IN (SELECT kpi_definition_id FROM sys.fn_perimetro_indicatori($1))
       UNION ALL
       SELECT user_learning_assignment_module_id FROM sys.sys_user_learning_assignments WHERE user_learning_assignment_tenant_id = $1
          AND user_learning_assignment_module_id NOT IN (SELECT learning_module_id FROM sys.fn_perimetro_corsi($1))`, [rtl]);
    expect(perse.rows).toEqual([]);
  });

  it("una competenza comune nuova, scritta dalla piattaforma senza codice ESCO, l'azienda la vede subito", async () => {
    const r = await suite.app.inject({
      method: "POST", url: "/v1/skills", headers: piattaforma,
      payload: { code: MARCA, name: `Competenza ${MARCA}`, isGlobal: true },
    });
    expect(r.statusCode, r.body).toBe(201);
    const lista = await get(`/v1/skills?search=${MARCA}&limit=5`, hr);
    expect((lista.json() as { total: number }).total).toBe(1);
  });

  it("le voci proprie di un'azienda non passano a un'altra", async () => {
    const altre = await pool.query(
      `SELECT s.skill_id FROM sys.sys_skills s WHERE s.skill_tenant_id IS NOT NULL AND s.skill_tenant_id <> $1
          AND s.skill_id IN (SELECT skill_id FROM sys.fn_perimetro_competenze($1))`, [rtl]);
    expect(altre.rows).toEqual([]);
  });
});

describe("le scritture si fermano al perimetro", () => {
  it("una competenza estranea non si aggancia a una posizione: 422 FUORI_PERIMETRO, e non nasce nessuna riga", async () => {
    const p = await uno<{ id: string }>(
      `SELECT position_id AS id FROM sys.sys_positions WHERE position_tenant_id = $1 AND position_is_active ORDER BY position_code LIMIT 1`, [rtl]);
    const r = await suite.app.inject({
      method: "POST", url: `/v1/positions/${p.id}/skills`, headers: hr,
      payload: { skillId: estranea.id, requiredProficiency: "COMPETENT" },
    });
    expect(r.statusCode, r.body).toBe(422);
    expect((r.json() as { error: { code: string } }).error.code).toBe("FUORI_PERIMETRO");
    const n = await pool.query(`SELECT 1 FROM sys.sys_position_skill_requirements WHERE position_id = $1 AND skill_id = $2`, [p.id, estranea.id]);
    expect(n.rowCount).toBe(0);
  });
});

describe("3 — la regola vale per qualunque tipo di azienda", () => {
  it("un'azienda manifatturiera vede il suo settore e non quello di una banca; senza perimetro vede tutto", async () => {
    const modello = await seminaModello(pool, MARCA);
    const t = (await uno<{ id: string }>(
      `INSERT INTO sys.sys_tenancies (tenant_code, tenant_name, tenant_status, tenant_industry_code)
       VALUES ($1, $1, 'ACTIVE', 'FIN_BANKING') RETURNING tenant_id AS id`, [MARCA])).id;
    const quante = async () => (await uno<{ n: number }>(`SELECT count(*)::int AS n FROM sys.fn_perimetro_competenze($1)`, [t])).n;
    const comuni = (await uno<{ n: number }>(`SELECT count(*)::int AS n FROM sys.sys_skills WHERE skill_is_global`)).n;
    expect(await quante(), "senza attivazione: stato transitorio").toBe(comuni);

    await pool.query(
      `INSERT INTO sys.sys_blueprint_activations
         (blueprint_activation_tenant_id, blueprint_activation_variant_id, blueprint_activation_variant_version_id,
          blueprint_activation_status, blueprint_activation_effective_from)
       VALUES ($1, $2, $3, 'ACTIVE', '2020-01-01')`, [t, modello.variantId, modello.variantVersionId]);
    expect(await quante(), "modello senza perimetro: stato transitorio").toBe(comuni);

    const uri = (await uno<{ u: string }>(`SELECT skill_esco_uri AS u FROM sys.sys_skills WHERE skill_id = $1`, [estranea.id])).u;
    await pool.query(
      `INSERT INTO sys.sys_blueprint_content_perimeters
         (blueprint_content_perimeter_version_id, blueprint_content_perimeter_scheme, blueprint_content_perimeter_code)
       VALUES ($1, 'ESCO_COMPETENZA', $2)`, [modello.variantVersionId, uri]);
    // le voci scritte dalla piattaforma (senza codice ESCO) sono di tutti: qui si guardano quelle di ESCO
    const vede = await pool.query<{ id: string }>(
      `SELECT p.skill_id AS id FROM sys.fn_perimetro_competenze($1) p JOIN sys.sys_skills s ON s.skill_id = p.skill_id
        WHERE s.skill_esco_uri LIKE 'http%'`, [t]);
    expect(vede.rows.map((x) => x.id)).toEqual([estranea.id]);
  });
});
