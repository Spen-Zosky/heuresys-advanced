/**
 * apps/web/src/lib/navigazione.ts — dove si è nella barra, e dove si torna (strategia A + C della
 * proposta docs/piani/navigazione_20261207/PROPOSTA.md, scelta da Enzo il 2026-12-07).
 *
 * A. Le schede sono il sottogruppo. La riga di schede in testa a una pagina mostra esattamente le
 *    voci del sottogruppo della barra che contiene la voce accesa: stessi nomi, stesso ordine, solo
 *    quelle che il ruolo vede (l'albero è già costruito con le sole voci visibili). Nessuno le
 *    scrive a mano: vengono dall'albero che disegna la barra, quindi barra e schede coincidono
 *    sempre e una scheda non porta mai in una pagina negata né fuori dal sottogruppo.
 * C. Il filo (Gruppo › Sottogruppo › Pagina) dice dove si è; il ritorno viaggia nell'indirizzo
 *    (`?da=<percorso di partenza con i suoi parametri>`) e riporta alla pagina di prima con la
 *    scheda e i filtri che aveva.
 *
 * Funzioni pure: le prove sono in navigazione.test.ts.
 */
import type { Ramo, VoceMenu } from "./menu-albero";

/** Un gruppo di primo livello della barra, con l'albero che la barra disegna. */
export interface GruppoBarra {
  id: string;
  etichetta: string;
  albero: Ramo;
}

/** Dove sta una voce nella barra. */
export interface PosizioneBarra {
  /** la voce stessa */
  voce: VoceMenu;
  /** etichette del gruppo e dei rami sopra la voce, dall'alto */
  filo: string[];
  /** le voci del contenitore della voce (lei compresa), nell'ordine della barra */
  sorelle: VoceMenu[];
  /** chiave del contenitore (gruppo o ramo): due voci con la stessa chiave sono sorelle */
  contenitore: string;
}

/** Nome di un ramo: quello della struttura pubblicata, altrimenti quello che dà chi chiama. */
export type NomeRamo = (r: Ramo) => string;

/** Trova la voce `href` nell'albero della barra. null se la barra non la mostra a questo ruolo. */
export function posizioneNellaBarra(gruppi: ReadonlyArray<GruppoBarra>, href: string | null, nomeRamo: NomeRamo): PosizioneBarra | null {
  if (!href) return null;
  const cerca = (r: Ramo, filo: string[], chiave: string): PosizioneBarra | null => {
    const v = r.voci.find((x) => x.href === href);
    if (v) return { voce: v, filo, sorelle: r.voci, contenitore: chiave };
    for (const f of r.rami) {
      const trovata = cerca(f, [...filo, nomeRamo(f)], `${chiave}/${f.chiave}`);
      if (trovata) return trovata;
    }
    return null;
  };
  for (const g of gruppi) {
    const p = cerca(g.albero, [g.etichetta], g.id);
    if (p) return p;
  }
  return null;
}

/** true se `route` è `pathname` o la contiene, con il confine di segmento. */
function contiene(route: string, pathname: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

/** Le voci di tutta la barra, in ordine. */
export function tutteLeVoci(gruppi: ReadonlyArray<GruppoBarra>): VoceMenu[] {
  const out: VoceMenu[] = [];
  const giro = (r: Ramo) => {
    out.push(...r.voci);
    r.rami.forEach(giro);
  };
  gruppi.forEach((g) => giro(g.albero));
  return out;
}

/** La voce della barra che contiene un percorso: la rotta più lunga, con il confine di segmento. */
export function voceDelPercorso(gruppi: ReadonlyArray<GruppoBarra>, percorso: string): VoceMenu | null {
  const pathname = percorso.split(/[?#]/)[0] ?? "";
  let migliore: VoceMenu | null = null;
  for (const v of tutteLeVoci(gruppi)) {
    if (contiene(v.href, pathname) && (migliore === null || v.href.length > migliore.href.length)) migliore = v;
  }
  return migliore;
}

/**
 * Le schede da mostrare: le sorelle della voce, solo sulla pagina della voce (non sul dettaglio di
 * un suo elemento, che ha già il filo per tornare all'elenco) e solo se sono almeno due.
 */
export function schedeDelSottogruppo(pos: PosizioneBarra | null, pathname: string): VoceMenu[] {
  if (!pos || pos.sorelle.length < 2) return [];
  return normalizza(pathname) === pos.voce.href ? pos.sorelle : [];
}

function normalizza(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.replace(/\/+$/, "") || "/" : pathname;
}

/** Il parametro dell'indirizzo che porta il punto di ritorno. */
export const PARAMETRO_RITORNO = "da";

/**
 * Il punto di ritorno, se è un percorso interno all'applicazione. Tutto il resto si ignora: un
 * `?da=` è scritto nell'indirizzo, e un indirizzo si può copiare e modificare (niente rinvii verso
 * altri siti, niente `//host`, niente `javascript:`).
 */
export function ritornoValido(da: string | null | undefined): string | null {
  if (!da || da.length > 2000) return null;
  if (!da.startsWith("/") || da.startsWith("//") || da.includes("\\")) return null;
  if ([...da].some((c) => c.charCodeAt(0) < 0x20)) return null;
  return da;
}

/** `href` con il punto di ritorno `da` (percorso + parametri della pagina di partenza). */
export function conRitorno(href: string, da: string): string {
  const valido = ritornoValido(da);
  if (!valido) return href;
  const [base, hash] = href.split("#", 2) as [string, string | undefined];
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}${PARAMETRO_RITORNO}=${encodeURIComponent(valido)}${hash !== undefined ? `#${hash}` : ""}`;
}

/** Il percorso di partenza da scrivere nel ritorno: la pagina con i suoi parametri, senza il suo `da`. */
export function percorsoDiPartenza(pathname: string, search: string): string {
  const p = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  p.delete(PARAMETRO_RITORNO);
  const q = p.toString();
  return q ? `${pathname}?${q}` : pathname;
}

/**
 * Se un collegamento da `pathname` verso `href` cambia contesto: la voce d'arrivo sta in un altro
 * sottogruppo (o gruppo) della barra. Fra sorelle il contesto resta, e il ritorno non serve. Un
 * indirizzo che la barra non conosce (un dettaglio sotto una voce) vale come la sua voce.
 */
export function cambiaContesto(gruppi: ReadonlyArray<GruppoBarra>, pathname: string, href: string, nomeRamo: NomeRamo): boolean {
  const da = voceDelPercorso(gruppi, pathname);
  const a = voceDelPercorso(gruppi, href);
  if (!da || !a) return true;
  if (da.href === a.href) return false;
  const pDa = posizioneNellaBarra(gruppi, da.href, nomeRamo);
  const pA = posizioneNellaBarra(gruppi, a.href, nomeRamo);
  return !pDa || !pA || pDa.contenitore !== pA.contenitore;
}
