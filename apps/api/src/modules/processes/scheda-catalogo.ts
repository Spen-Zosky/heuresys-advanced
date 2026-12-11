/**
 * apps/api/src/modules/processes/scheda-catalogo.ts
 *
 * La scheda del catalogo dei processi (heuresys-datastore src/carico/catalogo_processi, caricata su
 * RTL il 9/12/2026 da db/scripts/processi/carica-catalogo-processi.sql) letta dai metadati e resa
 * nella lingua della richiesta. Il processo porta `metadata.scheda` (italiano) e
 * `metadata.scheda_en`; l'attività porta i suoi dettagli in `metadata` e l'inglese in
 * `metadata.en`. Senza inglese si ripiega sull'italiano, campo per campo: un testo che manca non
 * sparisce. Le chiavi del catalogo sono italiane; la risposta le porta con nomi inglesi, come il
 * resto del contratto. Funzioni pure, senza database: le prova `test/unit/scheda-catalogo.test.ts`.
 */
import type { TenantProcessCard } from "@heuresys/shared";

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);
const objs = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Obj => x !== null) : []);

/**
 * Il valore della chiave nella lingua scelta: per l'inglese si prende `en[k]` se c'è, altrimenti
 * l'italiano. Per una lista di oggetti il ripiego è elemento per elemento, perché i codici (unità,
 * processo, livello) stanno solo nell'italiano quando l'inglese li ha lasciati uguali.
 */
function scegli(it: Obj, en: Obj | null, k: string): unknown {
  return en && en[k] !== undefined && en[k] !== null ? en[k] : it[k];
}

function lista(it: Obj, en: Obj | null, k: string): Obj[] {
  const a = objs(it[k]);
  const b = en ? objs(en[k]) : [];
  return a.map((x, i) => ({ ...x, ...(b.length === a.length ? b[i] : {}) }));
}

export function cardFromMeta(it: unknown, en: unknown, locale: string): TenantProcessCard | null {
  const i = obj(it);
  if (!i) return null;
  const e = locale === "en" ? obj(en) : null;
  const confini = obj(scegli(i, e, "confini")) ?? {};
  return {
    purpose: str(scegli(i, e, "finalita")),
    beneficiaries: strs(scegli(i, e, "beneficiari")),
    boundaries: { start: str(confini.inizio), end: str(confini.fine), excludes: strs(confini.non_comprende) },
    triggers: strs(scegli(i, e, "attivatori")),
    inputs: strs(scegli(i, e, "ingressi")),
    outputs: strs(scegli(i, e, "uscite")),
    decisions: lista(i, e, "decisioni").map((d) => {
      const chi = obj(d.chi_decide) ?? {};
      return { decision: str(d.decisione) ?? "", unitCode: str(chi.unita), position: str(chi.posizione), basis: str(d.in_base_a) };
    }).filter((d) => d.decision !== ""),
    risks: lista(i, e, "rischi_e_controlli").map((r) => ({
      risk: str(r.rischio) ?? "", control: str(r.controllo) ?? "", level: str(r.livello), unitCode: str(r.chi),
    })).filter((r) => r.risk !== ""),
    indicators: lista(i, e, "indicatori").map((k) => ({
      name: str(k.nome) ?? "", formula: str(k.formula), measure: str(k.unita_di_misura), frequency: str(k.frequenza), direction: str(k.direzione),
    })).filter((k) => k.name !== ""),
    norms: lista(i, e, "norme").map((n) => ({ reference: str(n.riferimento) ?? "", requirement: str(n.che_cosa_impone) })).filter((n) => n.reference !== ""),
    relations: lista(i, e, "relazioni").map((r) => ({ kind: str(r.tipo) ?? "", processCode: str(r.processo) ?? "", what: str(r.che_cosa) }))
      .filter((r) => r.kind !== "" && r.processCode !== ""),
    exceptions: strs(scegli(i, e, "eccezioni")),
    skills: strs(scegli(i, e, "competenze")),
    sources: lista(i, e, "fonti").map((f) => ({ kind: str(f.tipo), reference: str(f.riferimento) ?? "" })).filter((f) => f.reference !== ""),
  };
}

export type DettagliAttivita = {
  description: string | null;
  nature: string | null;
  inputs: string[];
  outputs: string[];
  systems: string[];
  consulted: string[];
  informed: string[];
  decision: { question: string; outcomes: { outcome: string; next: string }[] } | null;
  agentTask: string | null;
};

export function activityFromMeta(meta: unknown, locale: string): DettagliAttivita {
  const m = obj(meta) ?? {};
  const e = locale === "en" ? obj(m.en) : null;
  const d = obj(m.decisione);
  const de = e ? obj(e.decisione) : null;
  let decision: DettagliAttivita["decision"] = null;
  if (d) {
    const esiti = objs(d.esiti);
    const esitiEn = de ? objs(de.esiti) : [];
    decision = {
      question: str(de?.domanda) ?? str(d.domanda) ?? "",
      outcomes: esiti.map((x, k) => ({
        outcome: str(esitiEn.length === esiti.length ? esitiEn[k]?.esito : null) ?? str(x.esito) ?? "",
        next: str(x.prosegue) ?? "",
      })).filter((x) => x.next !== ""),
    };
  }
  const pick = (k: string) => (e && e[k] !== undefined ? e[k] : m[k]);
  return {
    description: str(pick("descrizione")),
    nature: str(m.natura),
    inputs: strs(pick("ingressi")),
    outputs: strs(pick("uscite")),
    systems: strs(pick("sistemi")),
    consulted: strs(m.consultate),
    informed: strs(m.informate),
    decision,
    agentTask: str(pick("agente")),
  };
}

/** I codici di unità citati da una scheda e dalle attività, da risolvere nel tenant. */
export function unitCodes(card: TenantProcessCard | null, att: DettagliAttivita[]): string[] {
  const s = new Set<string>();
  for (const d of card?.decisions ?? []) if (d.unitCode) s.add(d.unitCode);
  for (const r of card?.risks ?? []) if (r.unitCode) s.add(r.unitCode);
  for (const a of att) for (const c of [...a.consulted, ...a.informed]) s.add(c);
  return [...s].sort();
}

/** I codici di processo citati dalle relazioni e dagli esiti che portano fuori dal processo. */
export function processCodes(card: TenantProcessCard | null, att: DettagliAttivita[], codiciAttivita: Set<string>): string[] {
  const s = new Set<string>();
  for (const r of card?.relations ?? []) s.add(r.processCode);
  for (const a of att) for (const o of a.decision?.outcomes ?? []) if (!codiciAttivita.has(o.next) && /^[0-9]{2}$/.test(o.next)) s.add(o.next);
  return [...s].sort();
}

/** Area, tipo, indicatori e relazioni di un processo per la mappa. */
export function mapFromMeta(it: unknown, en: unknown, locale: string) {
  const i = obj(it);
  const card = cardFromMeta(it, en, locale);
  return {
    area: i ? str(i.area) : null,
    kind: i ? str(i.tipo) : null,
    indicatorCount: card?.indicators.length ?? 0,
    relations: card?.relations ?? [],
  };
}
