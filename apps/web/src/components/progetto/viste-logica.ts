/**
 * apps/web/src/components/progetto/viste-logica.ts — la parte pura (senza React) delle viste a blocchi e a
 * corsie del progetto: i passi (colonne) per precedenza, le righe dei blocchi e le corsie per unità, con la
 * convenzione line-staff dell'organigramma (linea con il contorno pieno, supporto tratteggiato e in fondo).
 */
import type { ProjectScheda } from "@heuresys/shared";

export type Fase = ProjectScheda["phases"][number];

/** Le voci che si disegnano: attività e tappe (le fasi contenitore danno solo il nome del gruppo). */
export function vociDelPiano(s: ProjectScheda): Fase[] {
  return s.phases.filter((f) => f.kind !== "PHASE");
}

/** Il nome della fase contenitore più vicina, che dice a quale fase del progetto appartiene la voce. */
export function nomeFaseDi(s: ProjectScheda, f: Fase): string | null {
  const per = new Map(s.phases.map((x) => [x.phaseId, x]));
  let p = f.parentId ? per.get(f.parentId) : undefined;
  const visti = new Set<string>();
  while (p && !visti.has(p.phaseId)) {
    if (p.kind === "PHASE") return p.name;
    visti.add(p.phaseId);
    p = p.parentId ? per.get(p.parentId) : undefined;
  }
  return null;
}

/**
 * Il passo di ogni voce: uno più il massimo dei passi dei suoi predecessori. Senza nessuna dipendenza
 * dichiarata il passo è la posizione nella sequenza del piano (data di inizio, poi ordine dell'albero).
 */
export function passi(s: ProjectScheda, voci: Fase[]): Map<string, number> {
  const ids = new Set(voci.map((v) => v.phaseId));
  const pred = new Map<string, string[]>();
  for (const d of s.dependencies) if (ids.has(d.predecessorId) && ids.has(d.successorId)) pred.set(d.successorId, [...(pred.get(d.successorId) ?? []), d.predecessorId]);
  const out = new Map<string, number>();
  if (pred.size === 0) {
    [...voci].sort((a, b) => (a.plannedStart ?? "9") < (b.plannedStart ?? "9") ? -1 : (a.plannedStart ?? "9") > (b.plannedStart ?? "9") ? 1 : 0)
      .forEach((v, i) => out.set(v.phaseId, i));
    return out;
  }
  const calcola = (id: string, giro: Set<string>): number => {
    const noto = out.get(id);
    if (noto !== undefined) return noto;
    if (giro.has(id)) return 0;
    giro.add(id);
    const c = Math.max(-1, ...(pred.get(id) ?? []).map((p) => calcola(p, giro))) + 1;
    out.set(id, c);
    return c;
  };
  for (const v of voci) calcola(v.phaseId, new Set());
  return out;
}

export type Corsia = { chiave: string; id: string | null; nome: string; staff: boolean };

/** Le corsie: prima le unità di linea (nell'ordine in cui compaiono), poi quelle di supporto, poi «senza unità». */
export function corsie(voci: Fase[], senzaUnita: string): Corsia[] {
  const viste = new Map<string, Corsia>();
  for (const v of voci) {
    if (v.kind === "MILESTONE") continue;
    const chiave = v.unitId ?? "senza";
    if (!viste.has(chiave)) viste.set(chiave, { chiave, id: v.unitId, nome: v.unitName ?? senzaUnita, staff: v.unitRelation === "STAFF" });
  }
  const tutte = [...viste.values()];
  return [...tutte.filter((c) => c.id && !c.staff), ...tutte.filter((c) => c.id && c.staff), ...tutte.filter((c) => !c.id)];
}

/** I passaggi fra unità diverse (arco con le due voci in corsie diverse): sono le interazioni da evidenziare. */
export function passaggio(a: Fase, b: Fase): boolean {
  return (a.unitId ?? (a.kind === "MILESTONE" ? "T" : "senza")) !== (b.unitId ?? (b.kind === "MILESTONE" ? "T" : "senza"));
}
