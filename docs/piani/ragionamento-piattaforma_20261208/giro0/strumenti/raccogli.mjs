// Giro 0, raccolta delle risposte della piattaforma (sola lettura).
// Entra come le persone di RTL con la password comune (RTL_PASSWORD_COMUNE dal .env della VM, mai stampata
// né scritta), sceglie il profilo con POST /auth/active-role e fa solo richieste GET. Senza l'intestazione
// di superficie le GET non scrivono la riga d'uso (apps/api/src/lib/valore/registro.ts).
// Uso: node raccogli.mjs <piano.json> <cartella giro0/piattaforma> [--base https://www.heuresys.com] [--solo uid,uid]
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const [pianoFile, OUT] = args;
const BASE = opt("base", "https://www.heuresys.com").replace(/\/$/, "");
const SOLO = (opt("solo", "") || "").split(",").filter(Boolean);
const VISTE = (opt("viste", "") || "").split(",").filter(Boolean); // es. --viste persona: solo quei compiti
const PAUSA_LOGIN_MS = Number(opt("pausa", "35000")); // 10 accessi ogni 5 minuti per indirizzo
const piano = JSON.parse(readFileSync(pianoFile, "utf8"));
const LOG = join(OUT, "_registro.tsv");

function password() {
  if (process.env.RTL_PASSWORD_COMUNE) return process.env.RTL_PASSWORD_COMUNE;
  const candidati = [join(homedir(), ".config/mod-collaudo/rtl-password-comune"),
    ...[".env", "apps/api/.env"].flatMap((r) => [join(homedir(), "heuresys-advanced", r), join(homedir(), "heuresys-servizio/advanced-produzione", r)])];
  for (const f of candidati) {
    if (!existsSync(f)) { console.error(`(${f}: assente)`); continue; }
    for (const riga of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = riga.match(/^\s*(?:export\s+)?RTL_PASSWORD_COMUNE\s*=\s*(.*?)\s*$/);
      if (m) { console.error(`(password comune letta da ${f})`); return m[1].replace(/^["']|["']$/g, ""); }
    }
    console.error(`(${f}: presente, senza la chiave)`);
  }
  throw new Error("RTL_PASSWORD_COMUNE non trovata nei .env della VM");
}
const PW = password();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cartella = (nome) => nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ora = () => new Date().toISOString();

class Sessione {
  constructor(chi) { this.chi = chi; this.cookie = new Map(); this.csrf = ""; }
  prendi(res) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [nv] = c.split(";"); const i = nv.indexOf("=");
      const n = nv.slice(0, i).trim(), v = nv.slice(i + 1).trim();
      if (v === "" || /max-age=0/i.test(c)) this.cookie.delete(n); else this.cookie.set(n, v);
    }
  }
  intestazioni(extra = {}) {
    return { accept: "application/json", cookie: [...this.cookie].map(([n, v]) => `${n}=${v}`).join("; "), ...extra };
  }
  async post(path, body) {
    const res = await fetch(`${BASE}/api${path}`, {
      method: "POST", redirect: "manual",
      headers: this.intestazioni({ "content-type": "application/json", ...(this.csrf ? { "x-csrf-token": this.csrf } : {}) }),
      body: JSON.stringify(body),
    });
    this.prendi(res);
    const corpo = await res.json().catch(() => ({}));
    if (corpo?.csrfToken) this.csrf = corpo.csrfToken;
    return { stato: res.status, corpo };
  }
  async get(path) {
    const t = Date.now();
    const res = await fetch(`${BASE}/api${path}`, { headers: this.intestazioni(), redirect: "manual" });
    this.prendi(res);
    const testo = await res.text();
    let corpo; try { corpo = JSON.parse(testo); } catch { corpo = testo.slice(0, 4000); }
    return { stato: res.status, ms: Date.now() - t, corpo };
  }
}

let ultimoLogin = 0, accessi = 0;
async function entra(p) {
  const attesa = ultimoLogin + PAUSA_LOGIN_MS - Date.now();
  if (attesa > 0) await sleep(attesa);
  ultimoLogin = Date.now(); accessi++;
  const s = new Sessione(p);
  const r = await s.post("/v1/auth/login", { email: p.email, password: PW });
  s.profili = r.corpo?.profiles ?? null;
  s.esitoLogin = `${r.stato} ${r.corpo?.status ?? ""}`.trim();
  s.ok = r.stato === 200 && (r.corpo?.status === "success" || r.corpo?.status === "role_selection_required");
  s.daScegliere = r.corpo?.status === "role_selection_required";
  return s;
}
async function profilo(s, ruolo) {
  const r = await s.post("/v1/auth/active-role", { roleCode: ruolo });
  return r.stato === 200 ? "ok" : `rifiutato ${r.stato} ${r.corpo?.code ?? r.corpo?.error ?? ""}`.trim();
}

function salva(dir, vista, profiloAttivo, chi, path, r) {
  mkdirSync(dir, { recursive: true });
  const nome = `${vista}__${path.replace(/^\/v1\//, "").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "ID").replace(/[^a-zA-Z0-9]+/g, "_").replace(/_$/, "")}.json`;
  writeFileSync(join(dir, nome), JSON.stringify({ vista, profilo: profiloAttivo, chi, metodo: "GET", path, stato: r.stato, ms: r.ms, raccolto_il: ora(), corpo: r.corpo }, null, 1));
  appendFileSync(LOG, [ora(), dir.split("/").pop(), vista, profiloAttivo, chi, path, r.stato, r.ms].join("\t") + "\n");
}
async function giro(s, dir, vista, prof, rotte) {
  for (const path of rotte) {
    const r = await s.get(path);
    salva(dir, vista, prof, s.chi.nome, path, r);
    await sleep(150);
  }
}

const SELF = ["/v1/me/profile", "/v1/me/career", "/v1/me/career-paths", "/v1/me/positions", "/v1/me/goals", "/v1/me/kpis", "/v1/me/performance",
  "/v1/me/skills", "/v1/me/gaps", "/v1/me/skill-gap-scores", "/v1/me/learning", "/v1/me/certifications", "/v1/me/risk", "/v1/me/development",
  "/v1/me/predictions", "/v1/me/mentor-matches", "/v1/me/analytics", "/v1/me/quadro", "/v1/me/timeline/summary", "/v1/me/inbox",
  "/v1/matching/me/positions", "/v1/matching/me/job-roles", "/v1/matching/me/occupations", "/v1/mandatory-training", "/v1/user-career-plans", "/v1/user-target-positions"];
const CAPO_SELF = ["/v1/me/team", "/v1/me/delegations/proposals", "/v1/agent-signals", "/v1/insights/flight-risk", "/v1/insights/skill-gap",
  "/v1/insights/succession-readiness", "/v1/analytics/kpi", "/v1/analytics/workforce", "/v1/analytics/attendance", "/v1/analytics/overtime",
  "/v1/learning-gaps/summary", "/v1/talent-review/nine-box"];
const SU = (u) => [`/v1/matching/users/${u}/positions`, `/v1/matching/users/${u}/job-roles`, `/v1/matching/users/${u}/occupations`, `/v1/matching/users/${u}/similar`,
  `/v1/insights/users/${u}/flight-risk`, `/v1/evidence/subject/${u}`, `/v1/successor-candidates?userId=${u}`, `/v1/talent-review/fit?userId=${u}`,
  `/v1/talent-review/readiness?userId=${u}`, `/v1/talent-review/succession?userId=${u}`, `/v1/talent-review/nine-box?userId=${u}`, `/v1/predictions?subjectUserId=${u}`,
  `/v1/performance-reviews?subjectUserId=${u}`, `/v1/goals?subjectUserId=${u}`, `/v1/user-timeline/summary?userId=${u}`, `/v1/user-career-plans?userId=${u}`,
  `/v1/user-target-positions?userId=${u}`, `/v1/learning-gaps?userId=${u}`];
const HR_UNA = ["/v1/advisor/suggestions", "/v1/cockpit/oggi", "/v1/agent-weekly-summary", "/v1/successor-candidates/readiness-distribution",
  "/v1/talent-review/succession", "/v1/compensation/distribution", "/v1/org-health"];
const VERTICE = ["/v1/org-health", "/v1/advisor/suggestions", "/v1/analytics/workforce", "/v1/talent-review/succession", "/v1/agent-signals"];

// Le prontezze dichiarate si leggono per candidatura: dagli id restituiti da successor-candidates?userId.
async function suPersona(s, dir, vista, prof, u) {
  await giro(s, dir, vista, prof, SU(u));
  const c = await s.get(`/v1/successor-candidates?userId=${u}`);
  const righe = Array.isArray(c.corpo?.data) ? c.corpo.data : Array.isArray(c.corpo?.items) ? c.corpo.items : Array.isArray(c.corpo) ? c.corpo : [];
  const ids = righe.map((x) => x.id ?? x.successorCandidateId ?? x.successor_candidate_id).filter(Boolean);
  for (const id of ids) {
    const r = await s.get(`/v1/successor-readiness?candidateId=${id}`);
    salva(dir, vista, prof, s.chi.nome, `/v1/successor-readiness?candidateId=${id}`, r);
    await sleep(150);
  }
}

// ---- accessi raggruppati per identità
const PRIO = ["CEO", "HRMS_MANAGER", "MANAGER", "BRANCH_MANAGER", "TEAM_LEADER"];
const capoRuolo = (ruoli) => PRIO.filter((r) => r !== "HRMS_MANAGER").find((r) => (ruoli ?? "").split(",").includes(r)) ?? null;
// USER non è un profilo selezionabile (ADR-0066 D1): chi ha altri ruoli ha sempre uno di essi più USER.
// Il profilo di base è quello meno ampio: prima un ruolo che non è né di capo né HR, poi il ruolo di capo, HR per ultimo.
const baseRuolo = (ruoli) => {
  const r = (ruoli ?? "").split(",").filter((x) => x && x !== "USER");
  if (!r.length) return "USER";
  return r.find((x) => !PRIO.includes(x)) ?? capoRuolo(ruoli) ?? r[0];
};
const ident = new Map(); // email -> {persona, compiti: [{ruolo, fn}]}
const aggiungi = (persona, ruolo, etichetta, fn) => {
  if (VISTE.length && !VISTE.includes(etichetta.split(" ")[0])) return;
  if (!ident.has(persona.email)) ident.set(persona.email, { persona, compiti: [] });
  ident.get(persona.email).compiti.push({ ruolo, etichetta, fn });
};
const campione = piano.filter((p) => !SOLO.length || SOLO.includes(p.uid));
for (const p of campione) {
  const dir = join(OUT, cartella(p.nome));
  const base = baseRuolo(p.ruoli);
  aggiungi(p, base, `persona ${p.nome}`, (s) => giro(s, dir, "persona", base, SELF));
  const cr = capoRuolo(p.ruoli);
  if (cr) aggiungi(p, cr, `persona-capo ${p.nome}`, (s) => giro(s, dir, "persona-capo", cr, CAPO_SELF));
  if (p.capo_email) {
    const capo = { uid: p.capo_uid, nome: p.capo_nome, email: p.capo_email, ruoli: p.capo_ruoli };
    const r = capoRuolo(p.capo_ruoli);
    aggiungi(capo, r, `capo di ${p.nome}`, (s) => suPersona(s, dir, "capo", r, p.uid));
  }
}
const hr = piano.find((p) => p.nome === "Conti, Valentina" && (p.ruoli ?? "").includes("HRMS_MANAGER"));
if (hr) {
  for (const p of campione) aggiungi(hr, "HRMS_MANAGER", `hr su ${p.nome}`, (s) => suPersona(s, join(OUT, cartella(p.nome)), "hr", "HRMS_MANAGER", p.uid));
  if (!SOLO.length) aggiungi(hr, "HRMS_MANAGER", "hr una volta", (s) => giro(s, join(OUT, "_hr"), "hr", "HRMS_MANAGER", HR_UNA));
}
const vert = piano.find((p) => p.nome === "Marchetti, Federica");
if (vert && !SOLO.length) aggiungi(vert, "CEO", "vertice", (s) => giro(s, join(OUT, "_vertice"), "vertice", "CEO", VERTICE));

mkdirSync(OUT, { recursive: true });
// Intestazione solo se il registro non c'è ancora: «wx» crea il file in un gesto, senza controllo separato.
try { writeFileSync(LOG, "ora\tcartella\tvista\tprofilo\tchi\tpath\tstato\tms\n", { flag: "wx" }); } catch (e) { if (e.code !== "EEXIST") throw e; }
const esiti = [];
console.log(`${ora()} inizio: ${ident.size} identità, base ${BASE}`);
for (const { persona, compiti } of ident.values()) {
  const s = await entra(persona);
  console.log(`${ora()} accesso ${persona.nome}: ${s.esitoLogin}; profili ${JSON.stringify(s.profili)}`);
  if (!s.ok) { for (const c of compiti) esiti.push({ chi: persona.nome, compito: c.etichetta, esito: `accesso ${s.esitoLogin}` }); continue; }
  // Ordine: prima il profilo di base, poi gli altri (stesso profilo = un solo cambio).
  const ordinati = [...compiti].sort((a, b) => (a.etichetta.startsWith("persona ") ? -1 : 0) - (b.etichetta.startsWith("persona ") ? -1 : 0));
  let attivo = null;
  for (const c of ordinati) {
    if (c.ruolo !== attivo) {
      const e = await profilo(s, c.ruolo);
      if (e !== "ok") {
        // Chi ha un solo profilo non deve sceglierlo: si registra e si prosegue con la sessione com'è.
        if (!s.daScegliere && attivo === null && c.ruolo === "USER") { attivo = "USER"; }
        else { esiti.push({ chi: persona.nome, compito: c.etichetta, esito: `profilo ${c.ruolo}: ${e}` }); continue; }
      } else attivo = c.ruolo;
    }
    try { await c.fn(s); esiti.push({ chi: persona.nome, compito: c.etichetta, esito: `ok (${attivo})` }); }
    catch (err) { esiti.push({ chi: persona.nome, compito: c.etichetta, esito: `errore ${err.message}` }); }
    console.log(`${ora()}   ${c.etichetta}: ${esiti.at(-1).esito}`);
  }
}
writeFileSync(join(OUT, "_esiti.json"), JSON.stringify({ fine: ora(), accessi, esiti }, null, 1));
console.log(`${ora()} fine: ${accessi} accessi`);
