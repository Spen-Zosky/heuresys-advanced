/**
 * apps/web/src/components/ispeziona/modello.ts — il modello comune delle pagine «Ispeziona» di processi e progetti,
 * e le funzioni pure che lo calcolano (senza React, per poterle provare).
 *
 * Un processo e un progetto si guardano con le stesse quattro viste (blocchi, grafo, corsie per unità, tempi):
 * qui diventano la stessa cosa, un elenco di VOCI con l'unità che le esegue, i legami di precedenza e il tempo.
 *   · processo: le attività nell'ordine del modello, una dopo l'altra dentro lo stesso (sotto)processo; il tempo
 *     sono le ore tipiche per ciclo dichiarate, una dopo l'altra;
 *   · progetto: attività e tappe del piano, le dipendenze dichiarate, le date pianificate.
 * L'unità è quella dichiarata dall'attività (o dall'attività di processo collegata alla fase); la relazione STAFF
 * dell'unità decide la convenzione line-staff dell'organigramma (linea = contorno pieno, supporto = tratteggiato).
 */
import type { ProjectScheda, TenantProcessScheda } from "@heuresys/shared";
import { attivitaInOrdine } from "@/components/processo/corsie-fasi";
import { nomeFaseDi, vociDelPiano } from "@/components/progetto/viste-logica";

export type Scala = "ore" | "giorni" | "passi";

export type Voce = {
  id: string;
  /** numero dell'attività come lo vede la persona; le tappe non ne hanno */
  n: number | null;
  nome: string;
  unitaId: string | null;
  unitaNome: string | null;
  staff: boolean;
  tappa: boolean;
  fase: string | null;
  /** inizio e fine sulla scala del soggetto (ore, giorni dall'epoca, passi); fine esclusa; NaN = senza tempo */
  s: number;
  e: number;
  deps: string[];
  /** ore tipiche per ciclo (processo) */
  ore: number | null;
  /** date del progetto, `YYYY-MM-DD` */
  inizio: string | null;
  fine: string | null;
  /** il nome dell'unità che esegue, o di chi esegue se manca l'unità, già scritto per esteso */
  esecutore: string | null;
};

export type Soggetto = { chiave: "processo" | "progetto"; id: string; titolo: string; scala: Scala; voci: Voce[] };

const GIORNO = 86_400_000;
export const giornoDi = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / GIORNO;
export const dataDiGiorno = (g: number) => new Date(g * GIORNO);

export function daProcesso(s: TenantProcessScheda): Soggetto {
  const att = attivitaInOrdine(s);
  const prima = new Map<string, string>();
  const voci: Voce[] = att.map((a) => {
    const dep = prima.get(a.processId);
    prima.set(a.processId, a.activityId);
    return {
      id: a.activityId, n: a.ordinal, nome: a.name, unitaId: a.unitId, unitaNome: a.unitName, staff: a.unitRelation === "STAFF", tappa: false,
      fase: s.subprocesses.find((p) => p.processId === a.processId)?.name ?? null,
      s: 0, e: 0, deps: dep ? [dep] : [], ore: a.typicalHoursPerCycle, inizio: null, fine: null, esecutore: a.executorName,
    };
  });
  const haOre = voci.some((v) => v.ore !== null);
  let ora = 0;
  voci.forEach((v, i) => {
    if (haOre) { v.s = ora; ora += v.ore ?? 0; v.e = ora; } else { v.s = i; v.e = i + 1; }
  });
  return { chiave: "processo", id: s.process.processId, titolo: s.process.name, scala: haOre ? "ore" : "passi", voci };
}

export function daProgetto(s: ProjectScheda): Soggetto {
  const piano = vociDelPiano(s);
  const haDate = piano.some((f) => f.plannedStart || f.plannedEnd);
  let k = 0;
  const voci: Voce[] = piano.map((f, i) => {
    const tappa = f.kind === "MILESTONE";
    const a = f.plannedStart ?? f.plannedEnd, b = f.plannedEnd ?? f.plannedStart;
    const [gs, ge] = a && b ? [giornoDi(a), giornoDi(b) + 1] : [NaN, NaN];
    return {
      id: f.phaseId, n: tappa ? null : ++k, nome: f.name, unitaId: f.unitId, unitaNome: f.unitName, staff: f.unitRelation === "STAFF", tappa,
      fase: nomeFaseDi(s, f), s: haDate ? (tappa && !Number.isNaN(gs) ? gs + 1 : gs) : i, e: haDate ? (tappa ? (Number.isNaN(gs) ? NaN : gs + 1) : ge) : i + 1,
      deps: s.dependencies.filter((d) => d.successorId === f.phaseId).map((d) => d.predecessorId),
      ore: null, inizio: f.plannedStart ?? f.plannedEnd, fine: f.plannedEnd ?? f.plannedStart, esecutore: f.ownerName,
    };
  });
  return { chiave: "progetto", id: s.project.projectId, titolo: s.project.name, scala: haDate ? "giorni" : "passi", voci };
}

/** Il passo di ogni voce: uno più il massimo dei passi dei predecessori (senza legami: la sequenza). */
export function livelli(voci: Voce[]): Map<string, number> {
  const per = new Map(voci.map((v) => [v.id, v]));
  const out = new Map<string, number>();
  const calcola = (id: string, giro: Set<string>): number => {
    const noto = out.get(id);
    if (noto !== undefined) return noto;
    if (giro.has(id)) return 0;
    giro.add(id);
    const d = (per.get(id)?.deps ?? []).filter((x) => per.has(x));
    const c = Math.max(-1, ...d.map((x) => calcola(x, giro))) + 1;
    out.set(id, c);
    return c;
  };
  if (!voci.some((v) => v.deps.some((d) => per.has(d)))) { voci.forEach((v, i) => out.set(v.id, i)); return out; }
  voci.forEach((v) => calcola(v.id, new Set()));
  return out;
}

export type Unita = { chiave: string; id: string | null; nome: string; staff: boolean };

/** Le unità che compaiono: prima la linea, poi il supporto, poi «senza unità». Le tappe non hanno unità. */
export function unitaDelle(voci: Voce[], senzaUnita: string): Unita[] {
  const m = new Map<string, Unita>();
  for (const v of voci) {
    if (v.tappa) continue;
    const k = v.unitaId ?? "senza";
    if (!m.has(k)) m.set(k, { chiave: k, id: v.unitaId, nome: v.unitaNome ?? senzaUnita, staff: v.staff });
  }
  const t = [...m.values()];
  return [...t.filter((u) => u.id && !u.staff), ...t.filter((u) => u.id && u.staff), ...t.filter((u) => !u.id)];
}

export const chiaveUnita = (v: Voce) => (v.tappa ? "tappe" : v.unitaId ?? "senza");
/** Un passaggio è il legame fra due voci di unità diverse (la tappa conta come una unità a sé). */
export const passaggio = (a: Voce, b: Voce) => chiaveUnita(a) !== chiaveUnita(b);

/** Le interazioni fra unità: da → a, con le coppie di voci che le compongono. */
export function interazioni(voci: Voce[]): { da: string; a: string; coppie: [Voce, Voce][] }[] {
  const per = new Map(voci.map((v) => [v.id, v]));
  const m = new Map<string, { da: string; a: string; coppie: [Voce, Voce][] }>();
  for (const b of voci) for (const d of b.deps) {
    const a = per.get(d);
    if (!a || !passaggio(a, b)) continue;
    const k = `${chiaveUnita(a)}>${chiaveUnita(b)}`;
    const r = m.get(k) ?? { da: chiaveUnita(a), a: chiaveUnita(b), coppie: [] };
    r.coppie.push([a, b]);
    m.set(k, r);
  }
  return [...m.values()];
}
