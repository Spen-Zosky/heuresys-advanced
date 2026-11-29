import { describe, it, expect } from "vitest";
import { calcolaSottoVincoli, peso, punteggio, type IngressoSottoVincoli, type Vincoli } from "../../src/modules/scenari/calcolatori/sotto-vincoli.js";
import { CRITICITA_ALTE, MESI_DI_PRONTEZZA, PRONTEZZE, type PosizioneOmbra, type Successore, type TitolareOmbra } from "../../src/modules/scenari/calcolatori/successione.js";
import { generatore } from "../../src/modules/insights/probabilita.js";

/**
 * F3b-4 del piano Heuresys AI-driven: la famiglia SOTTO VINCOLI (S-T5, mobilità interna ottimale).
 * I casi a mano sono calcolati sul disegno qui sotto; l'ottimo si confronta poi con la ricerca
 * esaustiva su 300 casi a caso: un'ottimizzazione, non un tentativo.
 */
const pos = (id: string, codice: string, criticita: string | null): PosizioneOmbra => ({ id: `o-${id}`, sourceId: id, codice, titolo: codice, criticita });
const tit = (p: string, u: string): TitolareOmbra => ({ id: `a-${p}-${u}`, posizioneId: `o-${p}`, userId: u, tipo: "PRIMARY" });
const suc = (p: string, u: string, r: Successore["prontezza"]): Successore => ({ posizioneSourceId: p, userId: u, prontezza: r, confermato: false });

/**
 *   V1 (CRITICAL, 4) e V2 (MEDIUM, 2) vuote, da coprire.
 *   P1 (HIGH, 3) di A, P2 (LOW, 1) di B, P3 (MEDIUM, 2) di C; D non ha posizione.
 *   Candidati e valore (peso coperto − peso lasciato):
 *     A→V1 subito 4−3=1 · B→V1 a 12 mesi 4−1=3 · D→V1 a 24 mesi 4−0=4 · B→V2 subito 2−1=1 · C→V2 a 6 mesi 2−2=0 (escluso)
 */
const caso: IngressoSottoVincoli = {
  posizioni: [pos("V1", "A1", "CRITICAL"), pos("V2", "A2", "MEDIUM"), pos("P1", "B1", "HIGH"), pos("P2", "B2", "LOW"), pos("P3", "B3", "MEDIUM")],
  titolari: [tit("P1", "A"), tit("P2", "B"), tit("P3", "C")],
  successori: [suc("V1", "A", "READY_NOW"), suc("V1", "B", "READY_1_YEAR"), suc("V1", "D", "READY_2_YEARS"), suc("V2", "B", "READY_NOW"), suc("V2", "C", "READY_6_MONTHS")],
  daCoprire: ["o-V1", "o-V2"],
  uscite: [],
};
const chi = (e: ReturnType<typeof calcolaSottoVincoli>) => e.spostamenti.map((s) => `${s.userId}>${s.posizioneId}`);

describe("calcolatore sotto vincoli", () => {
  it("senza vincoli: D copre V1 e B copre V2, valore 5, resta vuota P2", () => {
    const e = calcolaSottoVincoli(caso);
    expect(chi(e)).toEqual(["D>o-V1", "B>o-V2"]);
    expect(e.valoreTotale).toBe(5);
    expect(e.coperte).toBe(2);
    expect(e.scoperte).toEqual(["o-P2"]);
    expect(e.vuotiCreati).toBe(1);
    expect(e.scoperteCritiche).toBe(0);
    expect(e.mesiAllaCopertura).toBe(24);
    expect(e.candidatiAmmessi).toBe(4);
    expect(e.pesoDaCoprire).toBe(6);
  });

  it("pronti entro 12 mesi: B su V1 (3) batte A su V1 e B su V2 insieme (2)", () => {
    const e = calcolaSottoVincoli(caso, { mesiMassimi: 12 });
    expect(chi(e)).toEqual(["B>o-V1"]);
    expect(e.valoreTotale).toBe(3);
    expect(e.scoperte).toEqual(["o-V2", "o-P2"]);
    expect(e.mesiAllaCopertura).toBe(12);
  });

  it("proteggere le posizioni critiche toglie A, che lascerebbe P1", () => {
    const e = calcolaSottoVincoli(caso, { mesiMassimi: 0, proteggiCritiche: true });
    expect(chi(e)).toEqual(["B>o-V2"]);
    const senza = calcolaSottoVincoli(caso, { mesiMassimi: 0 });
    expect(chi(senza)).toEqual(["A>o-V1", "B>o-V2"]); // pronti subito: A su V1 (1) e B su V2 (1), valore 2
  });

  it("al più uno spostamento: D su V1", () => {
    expect(chi(calcolaSottoVincoli(caso, { massimoSpostamenti: 1 }))).toEqual(["D>o-V1"]);
    const zero = calcolaSottoVincoli(caso, { massimoSpostamenti: 0 });
    expect(zero.spostamenti).toEqual([]);
    expect(zero.scoperte).toEqual(["o-V1", "o-V2"]);
    expect(zero.scoperteCritiche).toBe(1);
  });

  it("chi esce non è candidabile e una posizione già vuota lasciata non conta come vuoto nuovo", () => {
    expect(chi(calcolaSottoVincoli({ ...caso, uscite: ["D"] }))).toEqual(["B>o-V1"]);
    // B tiene V2 (da coprire): lasciandola non crea un vuoto, quindi B→V1 vale 4
    const x = { ...caso, titolari: [tit("P1", "A"), tit("V2", "B"), tit("P3", "C")], successori: [suc("V1", "B", "READY_NOW")] };
    const e = calcolaSottoVincoli(x);
    expect(e.spostamenti).toEqual([{ userId: "B", posizioneId: "o-V1", lasciaPosizioneId: null, mesi: 0, valore: 4 }]);
  });

  it("è l'ottimo: uguale alla ricerca esaustiva su 300 casi a caso", () => {
    const caso_ = generatore(20261128);
    const int = (n: number) => Math.floor(caso_() * n);
    const crit = ["CRITICAL", "HIGH", "MEDIUM", "LOW", null] as const;
    for (let k = 0; k < 300; k++) {
      const nPos = 2 + int(6);
      const posizioni = Array.from({ length: nPos }, (_, i) => pos(`P${i}`, `C${i}`, crit[int(5)]!));
      const persone = Array.from({ length: 1 + int(6) }, (_, i) => `U${i}`);
      const titolari = persone.flatMap((u, i) => (i < nPos && caso_() < 0.6 ? [tit(`P${i}`, u)] : []));
      const occupate = new Set(titolari.map((t) => t.posizioneId));
      const daCoprire = posizioni.filter((p) => !occupate.has(p.id) || caso_() < 0.2).map((p) => p.id);
      const successori: Successore[] = [];
      for (const p of posizioni) for (const u of persone) if (caso_() < 0.35) successori.push(suc(p.sourceId!, u, PRONTEZZE[int(5)]!));
      const vincoli: Vincoli = { ...(caso_() < 0.5 ? { mesiMassimi: [0, 6, 12, 24][int(4)]! } : {}), ...(caso_() < 0.5 ? { massimoSpostamenti: int(4) } : {}), proteggiCritiche: caso_() < 0.5 };
      const x: IngressoSottoVincoli = { posizioni, titolari, successori, daCoprire, uscite: caso_() < 0.3 ? [persone[0]!] : [] };
      const e = calcolaSottoVincoli(x, vincoli);
      expect(punteggio(e.spostamenti), `caso ${k}`).toBe(esaustiva(x, vincoli));
    }
  });

  it("pesi di criticità", () => {
    expect([peso("CRITICAL"), peso("HIGH"), peso("MEDIUM"), peso(null), peso("LOW")]).toEqual([4, 3, 2, 2, 1]);
  });
});

/** La ricerca esaustiva, scritta in modo indipendente dal calcolatore: tutti gli abbinamenti ammessi. */
function esaustiva(x: IngressoSottoVincoli, v: Vincoli): number {
  const mappa = new Map(x.posizioni.map((p) => [p.sourceId!, p]));
  const daCoprire = new Set(x.daCoprire);
  const primaria = new Map<string, string>();
  const quanti = new Map<string, number>();
  for (const t of [...x.titolari].sort((a, b) => (x.posizioni.find((p) => p.id === a.posizioneId)!.codice < x.posizioni.find((p) => p.id === b.posizioneId)!.codice ? -1 : 1))) {
    if (!primaria.has(t.userId!)) primaria.set(t.userId!, t.posizioneId);
    quanti.set(t.posizioneId, (quanti.get(t.posizioneId) ?? 0) + 1);
  }
  const archi: Array<{ u: string; p: string; valore: number; mesi: number }> = [];
  const visti = new Set<string>();
  for (const s of x.successori) {
    const p = mappa.get(s.posizioneSourceId)!;
    const mesi = s.prontezza === null ? null : MESI_DI_PRONTEZZA[s.prontezza];
    if (!daCoprire.has(p.id) || mesi === null || x.uscite.includes(s.userId)) continue;
    if (x.titolari.some((t) => t.posizioneId === p.id && t.userId === s.userId)) continue;
    if (visti.has(`${s.userId}${p.id}`)) continue;
    visti.add(`${s.userId}${p.id}`);
    const mia = primaria.get(s.userId);
    const lasciata = mia && !daCoprire.has(mia) && quanti.get(mia) === 1 ? x.posizioni.find((q) => q.id === mia)! : null;
    const valore = peso(p.criticita) - (lasciata ? peso(lasciata.criticita) : 0);
    if (valore <= 0) continue;
    if (v.mesiMassimi !== undefined && mesi > v.mesiMassimi) continue;
    if (v.proteggiCritiche && lasciata && CRITICITA_ALTE.has(lasciata.criticita ?? "")) continue;
    archi.push({ u: s.userId, p: p.id, valore, mesi });
  }
  const max = v.massimoSpostamenti ?? Infinity;
  let migliore = 0;
  const giro = (i: number, usatiU: Set<string>, usatiP: Set<string>, scelti: typeof archi) => {
    if (i === archi.length) {
      migliore = Math.max(migliore, punteggio(scelti));
      return;
    }
    giro(i + 1, usatiU, usatiP, scelti);
    const a = archi[i]!;
    if (scelti.length < max && !usatiU.has(a.u) && !usatiP.has(a.p)) {
      usatiU.add(a.u); usatiP.add(a.p); scelti.push(a);
      giro(i + 1, usatiU, usatiP, scelti);
      scelti.pop(); usatiU.delete(a.u); usatiP.delete(a.p);
    }
  };
  giro(0, new Set(), new Set(), []);
  return migliore;
}
