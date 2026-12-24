/**
 * apps/api/test/oggi-a-roma.integration.test.ts — «oggi» è il giorno di Roma, non quello della
 * sessione del database.
 *
 * Il difetto: la pubblicazione scrive la validità con la data di Roma e le letture la
 * confrontavano con `CURRENT_DATE`, che in produzione segue UTC. Fra la mezzanotte e l'una di Roma
 * (le due d'estate) il documento appena pubblicato non si vedeva, e quello scaduto si vedeva ancora.
 *
 * La prova non aspetta la mezzanotte: sposta il fuso della sessione di 24 ore indietro e di 26
 * avanti (Roma d'estate è a UTC+2), così `CURRENT_DATE` non è mai il giorno di Roma, a qualunque ora
 * e in qualunque stagione giri. La prima
 * asserzione lo verifica, altrimenti il resto passerebbe anche con il difetto in piedi.
 */
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { closePool, pool } from "../src/db/client.js";
import { OGGI_A_ROMA_SQL } from "../src/lib/date-only.js";
import { obiettiviDiCarrieraInAttesa } from "../src/modules/agent-signals/repository.js";
import { fontiDeiDocumenti } from "../src/modules/assistant-knowledge/documenti.js";
import { createDocument, findPublishedByIdForTenant, listPublishedForTenant, setDocumentStatusById } from "../src/modules/content/repository.js";
import type { ObjectStore } from "../src/modules/content/media-store.js";
import { LENTI } from "../src/modules/quadro/lenti.js";

const PAROLA = `oggiaroma${randomUUID().slice(0, 8)}`;
const FUSI = [
  { nome: "la sessione è un giorno indietro", ore: -24 },
  { nome: "la sessione è un giorno avanti", ore: 26 },
];

let tenantId = "";
let userId = "";
const doc = { appenaPubblicato: "", scadeOggi: "", scadutoIeri: "", valeDaDomani: "" };

async function giornoDiRoma(scarto: number): Promise<string> {
  const r = await pool.query<{ d: string }>(`SELECT to_char(${OGGI_A_ROMA_SQL} + $1::int, 'YYYY-MM-DD') AS d`, [scarto]);
  return r.rows[0]!.d;
}

async function pubblica(titolo: string, date: { effectiveDate?: string; expiresDate?: string }): Promise<string> {
  const d = await createDocument({ userId, tenantId }, { title: `${titolo} ${PAROLA}`, kind: "policy", body: `Testo ${PAROLA}.`, bodyFormat: "markdown", ...date });
  await setDocumentStatusById(pool, d.documentId, "published", { publishedByUserId: userId });
  return d.documentId;
}

const spostaLaSessione = (ore: number) => pool.query(`SET TIME ZONE ${ore}`);

async function documentiScaduti(): Promise<number> {
  const lente = LENTI.find((l) => l.chiave === "documenti-da-rivedere")!;
  const r = await pool.query<{ prima: number }>(lente.sql, [[tenantId], null]);
  return Number(r.rows[0]!.prima);
}

beforeAll(async () => {
  // una persona attiva senza obiettivi di carriera: quello scritto qui sotto è il suo solo
  const u = await pool.query<{ user_id: string; user_tenant_id: string; position_id: string }>(
    `SELECT u.user_id, u.user_tenant_id, p.position_id
       FROM sys.sys_users u
       JOIN LATERAL (SELECT position_id FROM sys.sys_positions WHERE position_tenant_id = u.user_tenant_id ORDER BY position_id LIMIT 1) p ON true
      WHERE u.user_status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM sys.sys_user_target_positions t WHERE t.user_target_position_user_id = u.user_id)
      ORDER BY u.user_id LIMIT 1`,
  );
  expect(u.rows[0], "una persona attiva senza obiettivi di carriera").toBeDefined();
  userId = u.rows[0]!.user_id;
  tenantId = u.rows[0]!.user_tenant_id;

  doc.appenaPubblicato = await pubblica("Appena pubblicato", {});
  doc.scadeOggi = await pubblica("Scade oggi", { expiresDate: await giornoDiRoma(0) });
  doc.scadutoIeri = await pubblica("Scaduto ieri", { expiresDate: await giornoDiRoma(-1) });
  doc.valeDaDomani = await pubblica("Vale da domani", { effectiveDate: await giornoDiRoma(1) });

  await pool.query(
    `INSERT INTO sys.sys_user_target_positions
       (user_target_position_tenant_id, user_target_position_user_id, user_target_position_position_id, user_target_position_review_status, created_at)
     VALUES ($1, $2, $3, 'PENDING_REVIEW', ((now() AT TIME ZONE 'Europe/Rome') - interval '3 days') AT TIME ZONE 'Europe/Rome')`,
    [tenantId, userId, u.rows[0]!.position_id],
  );
});

afterEach(async () => {
  await pool.query("SET TIME ZONE DEFAULT");
});

afterAll(async () => {
  await closePool();
});

describe.each(FUSI)("«oggi» è il giorno di Roma anche quando $nome", ({ ore }) => {
  it("la sessione spostata non è al giorno di Roma", async () => {
    await spostaLaSessione(ore);
    const r = await pool.query<{ scarto: number }>(`SELECT CURRENT_DATE - ${OGGI_A_ROMA_SQL} AS scarto`);
    expect(Math.sign(Number(r.rows[0]!.scarto))).toBe(Math.sign(ore));
  });

  it("area personale: si vede ciò che vale oggi, non lo scaduto né ciò che vale da domani", async () => {
    await spostaLaSessione(ore);
    const { items, total } = await listPublishedForTenant(pool, tenantId, { q: PAROLA, limit: 10, offset: 0 });
    expect(items.map((d) => d.documentId).sort()).toEqual([doc.appenaPubblicato, doc.scadeOggi].sort());
    expect(total).toBe(2);
    expect(await findPublishedByIdForTenant(pool, tenantId, doc.appenaPubblicato)).not.toBeNull();
    expect(await findPublishedByIdForTenant(pool, tenantId, doc.scadeOggi)).not.toBeNull();
    expect(await findPublishedByIdForTenant(pool, tenantId, doc.scadutoIeri)).toBeNull();
    expect(await findPublishedByIdForTenant(pool, tenantId, doc.valeDaDomani)).toBeNull();
  });

  it("biblioteca dell'assistente: si caricano gli stessi documenti", async () => {
    await spostaLaSessione(ore);
    const store: ObjectStore = { put: async () => undefined, delete: async () => undefined, createReadStream: () => Readable.from([Buffer.alloc(0)]) };
    const { fonti } = await fontiDeiDocumenti(pool, tenantId, { store, estrai: async () => null });
    const nostre = fonti.filter((f) => Object.values(doc).includes(f.tenant!.rowId));
    expect(nostre.map((f) => f.tenant!.rowId).sort()).toEqual([doc.appenaPubblicato, doc.scadeOggi].sort());
    // e la data che l'assistente cita è il giorno di pubblicazione a Roma
    const oggi = await giornoDiRoma(0);
    expect(nostre.map((f) => f.date)).toEqual([oggi, oggi]);
  });

  it("quadro: i documenti scaduti sono gli stessi che si contano a Roma", async () => {
    const atteso = await pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sys.sys_content_documents
        WHERE document_tenant_id = $1 AND document_status = 'published' AND document_expires_date <= $2::date`,
      [tenantId, await giornoDiRoma(-1)],
    );
    await spostaLaSessione(ore);
    expect(await documentiScaduti()).toBe(atteso.rows[0]!.n);
  });

  it("obiettivi di carriera in attesa: i giorni sono quelli del calendario di Roma", async () => {
    await spostaLaSessione(ore);
    const mio = async (giorni: number) => (await obiettiviDiCarrieraInAttesa(pool, giorni)).find((r) => r.user_id === userId);
    expect((await mio(2))?.days).toBe(3);
    expect(await mio(3)).toBeUndefined();
  });
});
