/**
 * kpi-durevole.test.ts — HEURESYS-AI-20261212, O1: il percorso durevole delle modifiche di un indicatore (gateway).
 * Puro: il fetch è finto e registra ogni chiamata; si prova che cosa il gateway manda all'API e con quale sessione.
 */
import { describe, it, expect } from "vitest";
import { ApprovalRegistry } from "../src/approval-bridge.js";
import { makeCanUseTool } from "../src/write-gate.js";
import { MemoryAuditSink } from "../src/audit-sink.js";
import {
  applicaKpiDurevole, kpiDurevoleAcceso, messaggioPerIlModello, richiestaKpiDaChiamata, STRUMENTO_KPI,
} from "../src/kpi-durevole.js";

const KPI = "11111111-2222-4333-8444-555555555555";
const PERSONA = { cookieAccess: "acc", cookieCsrf: "csrf", csrfHeader: "csrf" };

function fetchFinto(risposte: Record<string, { status: number; body: unknown }>) {
  const chiamate: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    chiamate.push({ url, ...init });
    const chiave = `${init.method} ${url.replace(/^https?:\/\/[^/]+/, "")}`;
    const r = Object.entries(risposte).find(([k]) => chiave.startsWith(k))?.[1] ?? { status: 500, body: {} };
    return { ok: r.status < 300, status: r.status, json: async () => r.body };
  };
  return { f, chiamate };
}

describe("O1, gateway: percorso durevole della modifica di un indicatore", () => {
  it("l'interruttore è spento per difetto", () => {
    expect(kpiDurevoleAcceso({})).toBe(false);
    expect(kpiDurevoleAcceso({ AGENT_GATEWAY_KPI_DUREVOLE: "1" })).toBe(true);
  });

  it("passa dal percorso durevole solo la modifica di un indicatore esistente con campi ammessi", () => {
    expect(richiestaKpiDaChiamata(STRUMENTO_KPI, { id: KPI, payload: { description: "nuova" } })?.kpiDefinitionId).toBe(KPI);
    expect(richiestaKpiDaChiamata(STRUMENTO_KPI, { payload: { name: "nuovo" } })).toBeNull(); // creazione
    expect(richiestaKpiDaChiamata(STRUMENTO_KPI, { id: KPI, payload: { metadata: {} } })).toBeNull(); // campo non ammesso
    expect(richiestaKpiDaChiamata("hrx_positions_upsert", { id: KPI, payload: { name: "x" } })).toBeNull();
  });

  it("VERDE: proposta, decisione e applicazione con i cookie della persona, e la ricevuta torna al modello", async () => {
    const { f, chiamate } = fetchFinto({
      "POST /v1/approvals/kpi-proposals": { status: 200, body: { approvalRequestId: "r1" } },
      "GET /v1/approvals/r1": { status: 200, body: { steps: [{ approvalStepId: "s1" }], metadata: { ricevutaKpi: { decisaDa: "u1" } } } },
      "POST /v1/approvals/r1/steps/s1/decide": { status: 200, body: {} },
      "POST /v1/approvals/r1/apply": { status: 200, body: {} },
    });
    const e = await applicaKpiDurevole("http://api", PERSONA, richiestaKpiDaChiamata(STRUMENTO_KPI, { id: KPI, payload: { unit: "giorni" } })!, f);
    expect(e).toEqual({ ok: true, approvalRequestId: "r1", ricevuta: { decisaDa: "u1" } });
    expect(chiamate.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST http://api/v1/approvals/kpi-proposals", "GET http://api/v1/approvals/r1",
      "POST http://api/v1/approvals/r1/steps/s1/decide", "POST http://api/v1/approvals/r1/apply", "GET http://api/v1/approvals/r1",
    ]);
    expect(chiamate.every((c) => c.headers["cookie"] === "hrx_access=acc; hrx_csrf=csrf" && !("authorization" in c.headers))).toBe(true);
    // l'apply e le letture non hanno corpo: niente tipo JSON (l'API rifiuta un POST JSON vuoto, visto dal vivo)
    expect(chiamate.filter((c) => c.body === undefined).every((c) => !("content-type" in c.headers))).toBe(true);
    expect(chiamate.filter((c) => c.body !== undefined).every((c) => c.headers["content-type"] === "application/json")).toBe(true);
    expect(messaggioPerIlModello(e)).toContain("non ripeterla");
  });

  it("ROSSO: se l'apply è obsoleto non si scrive e il modello lo sa; se la proposta è rifiutata ci si ferma lì", async () => {
    const obsoleta = fetchFinto({
      "POST /v1/approvals/kpi-proposals": { status: 200, body: { approvalRequestId: "r2" } },
      "GET /v1/approvals/r2": { status: 200, body: { steps: [{ approvalStepId: "s2" }] } },
      "POST /v1/approvals/r2/steps/s2/decide": { status: 200, body: {} },
      "POST /v1/approvals/r2/apply": { status: 409, body: { error: { code: "KPI_PROPOSAL_STALE" } } },
    });
    const e = await applicaKpiDurevole("http://api", PERSONA, { kpiDefinitionId: KPI, modifiche: { unit: "x" }, motivo: "m" }, obsoleta.f);
    expect(e).toMatchObject({ ok: false, passo: "applicazione", codice: "KPI_PROPOSAL_STALE" });
    expect(messaggioPerIlModello(e)).toContain("non è stato modificato");
    expect(messaggioPerIlModello(e)).toContain("r2 resta approvata ma non applicata");

    const rifiutata = fetchFinto({ "POST /v1/approvals/kpi-proposals": { status: 403, body: { error: { code: "KPI_PROPOSAL_PERSON_ONLY" } } } });
    const e2 = await applicaKpiDurevole("http://api", PERSONA, { kpiDefinitionId: KPI, modifiche: { unit: "x" }, motivo: "m" }, rifiutata.f);
    expect(e2).toMatchObject({ ok: false, passo: "proposta", codice: "KPI_PROPOSAL_PERSON_ONLY" });
    expect(rifiutata.chiamate).toHaveLength(1);
  });

  it("il cancello non lascia scrivere il modello quando la scrittura è già stata applicata per la via durevole", async () => {
    const reg = new ApprovalRegistry({ approvalTimeoutMs: 5_000 });
    const audit = new MemoryAuditSink();
    let id = "";
    const canUseTool = makeCanUseTool(async (req) => {
      const p = reg.create("persona-1", { tool: req.tool, input: req.input });
      id = p.approvalId;
      expect(reg.contesto(id, "persona-1")?.tool).toBe(req.tool);
      expect(reg.contesto(id, "altra-persona")).toBeUndefined();
      reg.resolveAs(id, "allow", "persona-1", { messaggio: "applicata dall'approvazione r1", scritta: true });
      return p.decided;
    }, { audit });
    const d = await canUseTool(`mcp__heuresys__${STRUMENTO_KPI}`, { id: KPI, payload: { unit: "giorni" } });
    expect(d).toEqual({ behavior: "deny", message: "applicata dall'approvazione r1" });
    expect(reg.contesto(id, "persona-1")).toBeUndefined(); // risolta: il contesto non resta in memoria
    await new Promise((r) => setTimeout(r, 5));
    expect(audit.entries.at(-1)?.reason).toContain("WRITE_APPLIED_DURABLY");
  });

  it("rilievo 5: una catena consentita ma non applicata non si registra come applicata", async () => {
    const reg = new ApprovalRegistry({ approvalTimeoutMs: 5_000 });
    const audit = new MemoryAuditSink();
    const canUseTool = makeCanUseTool(async (req) => {
      const p = reg.create("persona-1", { tool: req.tool, input: req.input });
      reg.resolveAs(p.approvalId, "allow", "persona-1", { messaggio: "non applicata", scritta: false });
      return p.decided;
    }, { audit });
    const d = await canUseTool(`mcp__heuresys__${STRUMENTO_KPI}`, { id: KPI, payload: { unit: "giorni" } });
    expect(d).toEqual({ behavior: "deny", message: "non applicata" });
    await new Promise((r) => setTimeout(r, 5));
    expect(audit.entries.at(-1)?.reason).toContain("WRITE_DURABLE_NOT_APPLIED");
    expect(audit.entries.at(-1)?.reason).not.toContain("WRITE_APPLIED_DURABLY");
  });

  it("rilievo 1: trattenuta, la richiesta non scade durante la catena e l'esito arriva", async () => {
    let ora = 0;
    const reg = new ApprovalRegistry({ approvalTimeoutMs: 40, now: () => ora });
    const p = reg.create("persona-1", { tool: STRUMENTO_KPI, input: {} });
    ora = 10;
    expect(reg.trattieni(p.approvalId, "altra-persona")).toBeUndefined();
    expect(reg.trattieni(p.approvalId, "persona-1")).toBe(30);
    await new Promise((r) => setTimeout(r, 80)); // oltre la scadenza: trattenuta, resta in attesa
    expect(reg.resolveAs(p.approvalId, "allow", "persona-1", { messaggio: "fatto", scritta: true })).toBe("resolved");
    expect(await p.decided).toEqual({ applicataAltrove: "fatto", scritta: true });
  });

  it("rilievo 1: oltre il tetto la catena si interrompe e l'esito è da riconciliare, non «niente scritto»", async () => {
    const lento = async (url: string, init: { method: string; signal?: AbortSignal }) => {
      if (url.endsWith("/apply")) {
        await new Promise((_, rifiuta) => init.signal?.addEventListener("abort", () => rifiuta(new Error("abort"))));
      }
      const body = url.endsWith("/kpi-proposals") ? { approvalRequestId: "r9" } : { steps: [{ approvalStepId: "s9" }] };
      return { ok: true, status: 200, json: async () => body };
    };
    const e = await applicaKpiDurevole("http://api", PERSONA, { kpiDefinitionId: KPI, modifiche: { unit: "x" }, motivo: "m" }, lento, 50);
    expect(e).toMatchObject({ ok: false, passo: "applicazione", tempoScaduto: true, approvalRequestId: "r9" });
    expect(messaggioPerIlModello(e)).toContain("Esito da riconciliare");
    expect(messaggioPerIlModello(e)).toContain("r9");
  });

  it("rilievi 3 e 6: la versione vista va all'API; un'interruzione dice in che stato resta la richiesta", async () => {
    const { f, chiamate } = fetchFinto({
      "POST /v1/approvals/kpi-proposals": { status: 200, body: { approvalRequestId: "r3" } },
      "GET /v1/approvals/r3": { status: 200, body: { steps: [{ approvalStepId: "s3" }] } },
      "POST /v1/approvals/r3/steps/s3/decide": { status: 403, body: { error: { code: "PERMISSION_DENIED" } } },
    });
    const e = await applicaKpiDurevole("http://api", PERSONA, { kpiDefinitionId: KPI, modifiche: { unit: "x" }, motivo: "m", versioneVista: "2026-12-12T18:22:22.367Z" }, f);
    expect(JSON.parse(chiamate[0]!.body!).versioneVista).toBe("2026-12-12T18:22:22.367Z");
    expect(messaggioPerIlModello(e)).toContain("r3 resta in attesa");
    const stale = fetchFinto({ "POST /v1/approvals/kpi-proposals": { status: 409, body: { error: { code: "KPI_PROPOSAL_STALE" } } } });
    const e2 = await applicaKpiDurevole("http://api", PERSONA, { kpiDefinitionId: KPI, modifiche: { unit: "x" }, motivo: "m", versioneVista: "v" }, stale.f);
    expect(messaggioPerIlModello(e2)).toContain("nessuna richiesta è nata");
  });
});
