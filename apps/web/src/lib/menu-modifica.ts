/**
 * apps/web/src/lib/menu-modifica.ts — le operazioni del pennino «Modifica» sulla struttura della barra
 * laterale (passo 3). Tutte pure: prendono l'elenco dei nodi e ne restituiscono uno nuovo; il server
 * (`/v1/ui-structure/draft`) ricontrolla ogni bozza prima di salvarla.
 *
 * «Elimina» nasconde (`hidden`), non toglie il nodo: la voce resta nella struttura e riappare con
 * «Ripristina». «Copia» duplica un ramo con le sue voci in un altro punto della barra.
 */
import type { UiStructureInterface, UiStructureNode } from "@heuresys/shared/schemas/ui-structure";
import { alberoDelGruppo, ICONA_GRUPPO, ICONA_RAMO, ICONA_VOCE, ramoDi, type Ramo, type VoceMenu } from "./menu-albero";

export type Nodo = UiStructureNode;
type Traduci = (chiave: string, ripiego: string) => string;

/** Rinumera le posizioni di ogni gruppo di fratelli da 0, mantenendo l'ordine attuale. */
export function rinumera(nodi: readonly Nodo[]): Nodo[] {
  const perPadre = new Map<string | null, Nodo[]>();
  for (const n of nodi) {
    const a = perPadre.get(n.parentKey);
    if (a) a.push(n);
    else perPadre.set(n.parentKey, [n]);
  }
  const nuove = new Map<string, number>();
  for (const fratelli of perPadre.values()) {
    [...fratelli].sort((a, b) => a.position - b.position).forEach((n, i) => nuove.set(n.nodeKey, i));
  }
  return nodi.map((n) => ({ ...n, position: nuove.get(n.nodeKey) ?? n.position }));
}

const fratelli = (nodi: readonly Nodo[], parentKey: string | null) =>
  nodi.filter((n) => n.parentKey === parentKey).sort((a, b) => a.position - b.position);

/** Scambia il nodo con il fratello precedente (-1) o successivo (+1). */
export function sposta(nodi: readonly Nodo[], nodeKey: string, verso: -1 | 1): Nodo[] {
  const n = nodi.find((x) => x.nodeKey === nodeKey);
  if (!n) return [...nodi];
  const f = fratelli(nodi, n.parentKey);
  const i = f.findIndex((x) => x.nodeKey === nodeKey);
  const altro = f[i + verso];
  if (!altro) return [...nodi];
  return rinumera(nodi.map((x) =>
    x.nodeKey === n.nodeKey ? { ...x, position: altro.position }
      : x.nodeKey === altro.nodeKey ? { ...x, position: n.position } : x));
}

const discendenti = (nodi: readonly Nodo[], nodeKey: string): Set<string> => {
  const fuori = new Set<string>([nodeKey]);
  for (let cambiato = true; cambiato;) {
    cambiato = false;
    for (const n of nodi) if (n.parentKey && fuori.has(n.parentKey) && !fuori.has(n.nodeKey)) { fuori.add(n.nodeKey); cambiato = true; }
  }
  return fuori;
};

/** Dove si può spostare un ramo o una voce: ogni gruppo o ramo che non sia lui, un suo discendente o il padre di ora. */
export function destinazioni(nodi: readonly Nodo[], nodeKey: string): Nodo[] {
  const n = nodi.find((x) => x.nodeKey === nodeKey);
  if (!n || n.kind === "GROUP") return [];
  const esclusi = discendenti(nodi, nodeKey);
  return nodi.filter((x) => x.kind !== "ITEM" && !esclusi.has(x.nodeKey) && x.nodeKey !== n.parentKey);
}

/** Sposta un ramo o una voce dentro un altro gruppo o ramo, in fondo. */
export function muoviIn(nodi: readonly Nodo[], nodeKey: string, nuovoPadre: string): Nodo[] {
  if (!destinazioni(nodi, nodeKey).some((d) => d.nodeKey === nuovoPadre)) return [...nodi];
  const fine = fratelli(nodi, nuovoPadre).length;
  return rinumera(nodi.map((x) => (x.nodeKey === nodeKey ? { ...x, parentKey: nuovoPadre, position: fine } : x)));
}

export const rinomina = (nodi: readonly Nodo[], nodeKey: string, labelIt: string, labelEn: string): Nodo[] =>
  nodi.map((x) => (x.nodeKey === nodeKey ? { ...x, labelIt: labelIt.trim() || x.labelIt, labelEn: labelEn.trim() || x.labelEn } : x));

/** «Elimina» (nascondi) o «Ripristina» un nodo: il nodo e tutto ciò che sta sotto non compaiono nella barra. */
export const nascondi = (nodi: readonly Nodo[], nodeKey: string, nascosto: boolean): Nodo[] =>
  nodi.map((x) => (x.nodeKey === nodeKey ? { ...x, hidden: nascosto } : x));

const chiaveLibera = (usate: Set<string>, base: string): string => {
  // Lo schema condiviso ammette lettere, cifre e . _ : - (niente «~»): le copie portano il suffisso «.c<N>».
  let k = 1;
  while (usate.has(`${base}.c${k}`)) k += 1;
  return `${base}.c${k}`;
};

/** Copia un ramo con le sue voci subito dopo l'originale, nello stesso padre. Le voci copiate puntano alla stessa pagina. */
export function copiaRamo(nodi: readonly Nodo[], nodeKey: string, suffissoIt = " (copia)", suffissoEn = " (copy)"): Nodo[] {
  const radice = nodi.find((x) => x.nodeKey === nodeKey);
  if (!radice || radice.kind !== "BRANCH") return [...nodi];
  const insieme = discendenti(nodi, nodeKey);
  const usate = new Set(nodi.map((x) => x.nodeKey));
  const nuoveChiavi = new Map<string, string>();
  for (const n of nodi) {
    if (!insieme.has(n.nodeKey)) continue;
    const nk = chiaveLibera(usate, n.nodeKey.replace(/\.c\d+$/, ""));
    usate.add(nk);
    nuoveChiavi.set(n.nodeKey, nk);
  }
  const copie: Nodo[] = nodi.filter((n) => insieme.has(n.nodeKey)).map((n) => ({
    ...n,
    nodeKey: nuoveChiavi.get(n.nodeKey)!,
    parentKey: n.nodeKey === nodeKey ? n.parentKey : nuoveChiavi.get(n.parentKey ?? "") ?? n.parentKey,
    position: n.nodeKey === nodeKey ? radice.position + 0.5 : n.position,
    ...(n.nodeKey === nodeKey ? { labelIt: `${n.labelIt}${suffissoIt}`, labelEn: `${n.labelEn}${suffissoEn}` } : {}),
  }));
  return rinumera([...nodi, ...copie]);
}

/** Aggiunge in fondo a un gruppo o ramo una pagina che esiste già. Il pennino non crea pagine. */
export function aggiungiVoce(nodi: readonly Nodo[], padre: string, pagina: UiStructureInterface, etichettaEn?: string): Nodo[] {
  const usate = new Set(nodi.map((x) => x.nodeKey));
  const base = `i:${pagina.code}`;
  const nodeKey = usate.has(base) ? chiaveLibera(usate, base) : base;
  const nodo: Nodo = {
    nodeKey, kind: "ITEM", parentKey: padre, position: fratelli(nodi, padre).length,
    labelIt: pagina.label, labelEn: etichettaEn ?? pagina.label, icon: ICONA_VOCE[pagina.route] ?? pagina.icon, hidden: false, interfaceCode: pagina.code,
  };
  return [...nodi, nodo];
}

/** Aggiunge un ramo vuoto in fondo a un gruppo o ramo. */
export function aggiungiRamo(nodi: readonly Nodo[], padre: string, labelIt: string, labelEn: string): Nodo[] {
  const usate = new Set(nodi.map((x) => x.nodeKey));
  const nodeKey = chiaveLibera(usate, "b:nuovo");
  return [...nodi, { nodeKey, kind: "BRANCH", parentKey: padre, position: fratelli(nodi, padre).length, labelIt, labelEn, icon: null, hidden: false, interfaceCode: null }];
}

/**
 * La struttura del codice (quella di oggi) come bozza di partenza: tutte le pagine attive, ognuna nel gruppo
 * e nel ramo che il codice le dà. `it` ed `en` traducono le etichette di gruppi, rami e voci.
 */
export function bozzaDaCodice(pagine: readonly UiStructureInterface[], it: Traduci, en: Traduci): Nodo[] {
  const perGruppo = new Map<string, Array<VoceMenu & { ramo: string[] }>>();
  for (const p of pagine) {
    const { gruppo, ramo, ordine } = ramoDi(p.route, p.sidebarGroup);
    const v = { id: p.code, label: p.label, href: p.route, icona: ICONA_VOCE[p.route] ?? p.icon, ordine: ordine ?? p.order, ramo };
    const a = perGruppo.get(gruppo);
    if (a) a.push(v);
    else perGruppo.set(gruppo, [v]);
  }
  const nodi: Nodo[] = [];
  const usate = new Set<string>();
  const unica = (base: string) => { let k = base; for (let i = 2; usate.has(k); i += 1) k = `${base}.c${i}`; usate.add(k); return k; };
  const nomeVoce = (v: VoceMenu) => en(`nav.voci.${v.href.replace(/^\//, "").replace(/\//g, "_")}`, v.label);
  const scendi = (r: Ramo, padre: string, gruppo: string) => {
    let pos = 0;
    for (const v of r.voci) {
      nodi.push({ nodeKey: unica(`i:${v.id}`), kind: "ITEM", parentKey: padre, position: pos++, labelIt: v.label, labelEn: nomeVoce(v), icon: v.icona, hidden: false, interfaceCode: v.id });
    }
    for (const f of r.rami) {
      const k = unica(`b:${f.chiave}`);
      nodi.push({ nodeKey: k, kind: "BRANCH", parentKey: padre, position: pos++, labelIt: it(`nav.rami.${f.chiave}`, f.chiave), labelEn: en(`nav.rami.${f.chiave}`, f.chiave), icon: ICONA_RAMO[f.chiave] ?? null, hidden: false, interfaceCode: null });
      scendi(f, k, gruppo);
    }
  };
  const gruppi = [...perGruppo.entries()].map(([g, v]) => ({ g, v, min: Math.min(...v.map((x) => x.ordine)) })).sort((a, b) => a.min - b.min);
  gruppi.forEach(({ g, v }, i) => {
    const k = unica(`g:${g}`);
    const chiave = g === "me" ? "me_area" : g;
    nodi.push({ nodeKey: k, kind: "GROUP", parentKey: null, position: i, labelIt: it(`nav.groups.${chiave}`, g), labelEn: en(`nav.groups.${chiave}`, g), icon: ICONA_GRUPPO[g] ?? null, hidden: false, interfaceCode: null });
    scendi(alberoDelGruppo(v), k, g);
  });
  return nodi;
}

/** Cambia l'icona di un nodo (nome lucide in forma PascalCase; vuoto = nessuna icona propria). */
export const cambiaIcona = (nodi: readonly Nodo[], nodeKey: string, icona: string): Nodo[] =>
  nodi.map((x) => (x.nodeKey === nodeKey ? { ...x, icon: icona.trim() ? icona.trim().slice(0, 64) : null } : x));

/** Aggiunge un gruppo di primo livello in fondo alla barra. */
export function aggiungiGruppo(nodi: readonly Nodo[], labelIt: string, labelEn: string): Nodo[] {
  const usate = new Set(nodi.map((x) => x.nodeKey));
  const nodeKey = chiaveLibera(usate, "g:nuovo");
  return [...nodi, { nodeKey, kind: "GROUP", parentKey: null, position: fratelli(nodi, null).length, labelIt, labelEn, icon: null, hidden: false, interfaceCode: null }];
}

/** Il nome di una chiave valida per lo schema condiviso (lettere, cifre e . _ : -). */
const chiaveSicura = (k: string) => {
  const s = k.replace(/[^A-Za-z0-9._:-]/g, "_").replace(/^[^A-Za-z0-9]+/, "").slice(0, 80);
  return s || "n";
};

export interface EsitoImportazione {
  nodi: Nodo[];
  /** Rotte citate dal file che non corrispondono a una pagina attiva: restano fuori. */
  senzaPagina: string[];
  /** Pagine attive che il file non cita: entrano nascoste, perché nessuna pagina può sparire. */
  aggiunteNascoste: string[];
}

interface NodoPrototipo { id: string; kids?: NodoPrototipo[]; hidden?: boolean }

/**
 * Importa una struttura intera da un file JSON. Due formati:
 *  · quello dell'API e di «Esporta» (`{ nodes: [...] }` o direttamente l'elenco dei nodi);
 *  · quello della pagina di prova della barra (`{ ver, tree, names }`, esportazioni di Enzo v6/v7):
 *    `g:<gruppo>`, `b:<ramo>`, `l:<rotta>`, nomi propri in `names`.
 * Le voci che puntano a una pagina non attiva restano fuori (il server le rifiuterebbe); le pagine attive
 * che il file non cita entrano nascoste nel loro gruppo di sempre, così la bozza è valida e niente sparisce.
 */
export function importaStruttura(json: unknown, pagine: readonly UiStructureInterface[], it: Traduci, en: Traduci): EsitoImportazione {
  const perRotta = new Map(pagine.map((p) => [p.route, p]));
  const perCodice = new Map(pagine.map((p) => [p.code, p]));
  const senzaPagina: string[] = [];
  let nodi: Nodo[] = [];
  const o = json as Record<string, unknown> | unknown[] | null;
  const elenco = Array.isArray(o) ? o : o && Array.isArray((o as { nodes?: unknown }).nodes) ? (o as { nodes: unknown[] }).nodes : null;
  if (elenco) {
    for (const r of elenco as Nodo[]) {
      if (r.kind === "ITEM" && (!r.interfaceCode || !perCodice.has(r.interfaceCode))) { senzaPagina.push(r.interfaceCode ?? r.nodeKey); continue; }
      nodi.push({ ...r, icon: r.icon ?? null, hidden: Boolean(r.hidden), interfaceCode: r.kind === "ITEM" ? r.interfaceCode : null });
    }
  } else if (o && !Array.isArray(o) && Array.isArray((o as { tree?: unknown }).tree)) {
    const names = ((o as { names?: Record<string, { it?: string; en?: string }> }).names) ?? {};
    const usate = new Set<string>();
    const unica = (base: string) => { let k = chiaveSicura(base); for (let i = 2; usate.has(k); i += 1) k = `${chiaveSicura(base)}.c${i}`; usate.add(k); return k; };
    const scendi = (n: NodoPrototipo, padre: string | null, posizione: number) => {
      const proprio = names[n.id];
      if (n.id.startsWith("l:")) {
        const rotta = n.id.slice(2);
        const p = perRotta.get(rotta);
        if (!p) { senzaPagina.push(rotta); return false; }
        const chiaveVoce = `nav.voci.${rotta.replace(/^\//, "").replace(/\//g, "_")}`;
        nodi.push({
          nodeKey: unica(`i:${p.code}`), kind: "ITEM", parentKey: padre, position: posizione,
          labelIt: proprio?.it ?? it(chiaveVoce, p.label), labelEn: proprio?.en ?? en(chiaveVoce, p.label),
          icon: ICONA_VOCE[rotta] ?? p.icon, hidden: Boolean(n.hidden), interfaceCode: p.code,
        });
        return true;
      }
      const gruppo = n.id.startsWith("g:");
      const chiave = n.id.slice(2);
      const k = unica(n.id);
      const tChiave = gruppo ? `nav.groups.${chiave === "me" ? "me_area" : chiave}` : `nav.rami.${chiave}`;
      nodi.push({
        nodeKey: k, kind: gruppo ? "GROUP" : "BRANCH", parentKey: gruppo ? null : padre, position: posizione,
        labelIt: proprio?.it ?? it(tChiave, chiave), labelEn: proprio?.en ?? en(tChiave, chiave),
        icon: gruppo ? ICONA_GRUPPO[chiave] ?? null : ICONA_RAMO[chiave] ?? null, hidden: Boolean(n.hidden), interfaceCode: null,
      });
      let pos = 0;
      for (const f of n.kids ?? []) if (scendi(f, k, pos)) pos += 1;
      return true;
    };
    let g = 0;
    for (const n of (o as { tree: NodoPrototipo[] }).tree) if (scendi(n, null, g)) g += 1;
  } else {
    throw new Error("formato non riconosciuto");
  }
  // Le pagine attive che il file non cita entrano nascoste, nel gruppo che il codice dà loro.
  const citate = new Set(nodi.filter((n) => n.kind === "ITEM").map((n) => n.interfaceCode));
  const aggiunteNascoste: string[] = [];
  const standard = bozzaDaCodice(pagine, it, en);
  for (const p of pagine) {
    if (citate.has(p.code)) continue;
    const { gruppo } = ramoDi(p.route, p.sidebarGroup);
    let padre = nodi.find((n) => n.kind === "GROUP" && n.nodeKey === `g:${gruppo}`)?.nodeKey;
    if (!padre) {
      const s = standard.find((n) => n.kind === "GROUP" && n.nodeKey === `g:${gruppo}`);
      nodi = aggiungiGruppo(nodi, s?.labelIt ?? gruppo, s?.labelEn ?? gruppo);
      padre = nodi[nodi.length - 1]!.nodeKey;
    }
    nodi = aggiungiVoce(nodi, padre, p);
    const ultimo = nodi[nodi.length - 1]!;
    nodi[nodi.length - 1] = { ...ultimo, hidden: true, labelEn: en(`nav.voci.${p.route.replace(/^\//, "").replace(/\//g, "_")}`, p.label) };
    aggiunteNascoste.push(p.route);
  }
  return { nodi: rinumera(nodi), senzaPagina, aggiunteNascoste };
}

/** Il file di «Esporta»: lo stesso formato che «Importa» rilegge. */
export const esportaStruttura = (nodi: readonly Nodo[]): string =>
  JSON.stringify({ formato: "heuresys-ui-structure", esportatoIl: new Date().toISOString(), nodes: nodi }, null, 1);
