/**
 * apps/api/src/modules/scenari/calcolatori/sotto-vincoli.ts — il calcolatore della famiglia SOTTO VINCOLI,
 * voce F3b-4 del piano docs/piani/PIANO_heuresys-ai-driven_20261126.md (ADR-0063 D5).
 *
 * Serve la voce S-T5 del catalogo (mobilità interna ottimale): assegnare persone alle posizioni da
 * coprire in modo da coprire il più possibile, pesato per criticità, creando il meno possibile di
 * vuoti nuovi, rispettando i vincoli scelti. È un'ottimizzazione esatta, non una serie di tentativi:
 * il problema è un abbinamento di peso massimo con al più K spostamenti, e si risolve con il flusso a
 * costo minimo per cammini minimi successivi, che dopo k aumenti dà l'abbinamento ottimo con k archi.
 *
 * Logica PURA: niente database, niente orologio, niente caso.
 *
 * Regole, scritte una volta (il servizio le dichiara come politiche dello scenario):
 *   1. Le posizioni da coprire sono date. Un candidato per una posizione è una persona della sua tavola
 *      di successione con prontezza dichiarata e diversa da NOT_READY, che non esce e non è già titolare
 *      di quella posizione.
 *   2. Il valore di uno spostamento è il peso della posizione coperta meno il peso della posizione che
 *      il candidato lascia scoperta (zero se non ne tiene una, o se anche quella è da coprire, perché è
 *      già vuota). Pesi di criticità: CRITICAL 4, HIGH 3, MEDIUM 2 (anche senza criticità), LOW 1.
 *      Si accettano solo spostamenti di valore positivo: uno spostamento che sposta il vuoto su una
 *      posizione altrettanto importante non migliora niente.
 *   3. L'obiettivo, in ordine: il valore totale più alto; a parità, meno mesi di prontezza sommati; a
 *      parità, meno persone spostate. Si codifica in un intero solo: valore × 10 000 − mesi × 10 − 1 per
 *      spostamento (i mesi di una persona sono al più 24, le posizioni poche centinaia: i gradini non si
 *      sovrappongono).
 *   4. Un livello solo: chi si sposta lascia la sua posizione scoperta e quella non si copre a sua volta
 *      (la cascata è la famiglia CASCATA; insieme, la famiglia COMBINATO).
 *   5. I vincoli: al più `massimoSpostamenti` persone; solo candidati pronti entro `mesiMassimi`; nessun
 *      candidato può lasciare una posizione critica o ad alta criticità se `proteggiCritiche`.
 */
import { CRITICITA_ALTE, MESI_DI_PRONTEZZA, type PosizioneOmbra, type Successore, type TitolareOmbra } from "./successione.js";

export const CALCOLATORE_SOTTO_VINCOLI = "sotto-vincoli@0.1.0" as const;

export const PESI_CRITICITA: Readonly<Record<string, number>> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
export const PESO_SENZA_CRITICITA = 2;
const SCALA_VALORE = 10_000;
const SCALA_MESI = 10;

export function peso(criticita: string | null): number {
  return PESI_CRITICITA[criticita ?? ""] ?? PESO_SENZA_CRITICITA;
}

export interface Vincoli {
  massimoSpostamenti?: number;
  mesiMassimi?: number;
  proteggiCritiche?: boolean;
}

export interface IngressoSottoVincoli {
  posizioni: readonly PosizioneOmbra[];
  titolari: readonly TitolareOmbra[];
  successori: readonly Successore[];
  /** le posizioni ombra da coprire */
  daCoprire: readonly string[];
  /** chi esce (per esempio chi tiene una posizione da coprire): non è candidabile */
  uscite: readonly string[];
}

export interface Spostamento {
  userId: string;
  /** posizione ombra coperta */
  posizioneId: string;
  /** posizione ombra che la persona lascia, se ne tiene una */
  lasciaPosizioneId: string | null;
  mesi: number;
  valore: number;
}

export interface EsitoSottoVincoli {
  spostamenti: Spostamento[];
  daCoprire: number;
  coperte: number;
  /** posizioni scoperte alla fine: le da coprire rimaste e i vuoti nuovi */
  scoperte: string[];
  scoperteCritiche: number;
  vuotiCreati: number;
  valoreTotale: number;
  pesoDaCoprire: number;
  mesiAllaCopertura: number | null;
  /** quanti spostamenti di valore positivo erano possibili prima dei vincoli */
  candidatiAmmessi: number;
  /** le persone fra cui l'opzione ha scelto: i candidati ammessi dalla regola 2, prima dei vincoli (per l'equità) */
  candidati: readonly string[];
}

function confronta(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

interface Arco {
  da: number;
  a: number;
  capacita: number;
  costo: number;
  inverso: number;
  spostamento: Spostamento | null;
}

/**
 * Flusso a costo minimo per cammini minimi successivi (Bellman-Ford: i costi sono negativi).
 * Si ferma quando il cammino migliore non migliora più (costo ≥ 0) o al limite di unità.
 */
function flussoMinimo(nodi: number, archi: Arco[], sorgente: number, pozzo: number, limite: number): void {
  for (let unita = 0; unita < limite; unita++) {
    const dist = new Array<number>(nodi).fill(Infinity);
    const prec = new Array<number>(nodi).fill(-1);
    dist[sorgente] = 0;
    for (let giro = 0; giro < nodi - 1; giro++) {
      let cambiato = false;
      for (let i = 0; i < archi.length; i++) {
        const e = archi[i]!;
        if (e.capacita > 0 && dist[e.da]! !== Infinity && dist[e.da]! + e.costo < dist[e.a]!) {
          dist[e.a] = dist[e.da]! + e.costo;
          prec[e.a] = i;
          cambiato = true;
        }
      }
      if (!cambiato) break;
    }
    if (dist[pozzo] === Infinity || dist[pozzo]! >= 0) return;
    for (let v = pozzo; v !== sorgente; v = archi[prec[v]!]!.da) {
      const e = archi[prec[v]!]!;
      e.capacita -= 1;
      archi[e.inverso]!.capacita += 1;
    }
  }
}

export function calcolaSottoVincoli(x: IngressoSottoVincoli, vincoli: Vincoli = {}): EsitoSottoVincoli {
  const massimo = vincoli.massimoSpostamenti ?? Number.POSITIVE_INFINITY;
  if (!(massimo >= 0)) throw new Error(`massimo di spostamenti non valido: ${vincoli.massimoSpostamenti}`);
  const posizioni = new Map(x.posizioni.map((p) => [p.id, p]));
  const perSorgente = new Map<string, string>();
  for (const p of x.posizioni) if (p.sourceId) perSorgente.set(p.sourceId, p.id);
  const daCoprire = [...new Set(x.daCoprire)].filter((id) => posizioni.has(id)).sort((a, b) => confronta(posizioni.get(a)!.codice, posizioni.get(b)!.codice) || confronta(a, b));
  const insiemeDaCoprire = new Set(daCoprire);
  const escono = new Set(x.uscite);

  // la posizione PRIMARY di ogni persona (la prima per codice, se ne tiene più d'una) e i titolari delle posizioni
  const primariaDi = new Map<string, string>();
  const titolariDi = new Map<string, Set<string>>();
  for (const t of [...x.titolari].sort((a, b) => confronta(posizioni.get(a.posizioneId)?.codice ?? "", posizioni.get(b.posizioneId)?.codice ?? "") || confronta(a.id, b.id))) {
    if (t.tipo !== "PRIMARY" || t.userId === null || !posizioni.has(t.posizioneId)) continue;
    if (!primariaDi.has(t.userId)) primariaDi.set(t.userId, t.posizioneId);
    if (!titolariDi.has(t.posizioneId)) titolariDi.set(t.posizioneId, new Set());
    titolariDi.get(t.posizioneId)!.add(t.userId);
  }
  /** chi lascia una posizione la lascia scoperta solo se è l'unico titolare PRIMARY */
  const lascia = (userId: string): string | null => {
    const p = primariaDi.get(userId);
    if (!p || insiemeDaCoprire.has(p)) return null;
    return titolariDi.get(p)!.size === 1 ? p : null;
  };

  // gli spostamenti ammessi dalla regola 2, poi quelli che rispettano i vincoli
  const ammessi: Spostamento[] = [];
  const visti = new Set<string>();
  for (const s of [...x.successori].sort((a, b) => confronta(a.posizioneSourceId, b.posizioneSourceId) || confronta(a.userId, b.userId))) {
    const posId = perSorgente.get(s.posizioneSourceId);
    if (!posId || !insiemeDaCoprire.has(posId)) continue;
    const mesi = s.prontezza === null ? null : MESI_DI_PRONTEZZA[s.prontezza];
    if (mesi === null || escono.has(s.userId) || titolariDi.get(posId)?.has(s.userId)) continue;
    const chiave = `${s.userId}|${posId}`;
    if (visti.has(chiave)) continue;
    visti.add(chiave);
    const lasciata = lascia(s.userId);
    const valore = peso(posizioni.get(posId)!.criticita) - (lasciata ? peso(posizioni.get(lasciata)!.criticita) : 0);
    if (valore <= 0) continue;
    ammessi.push({ userId: s.userId, posizioneId: posId, lasciaPosizioneId: lasciata, mesi, valore });
  }
  const rispettano = ammessi.filter(
    (s) =>
      (vincoli.mesiMassimi === undefined || s.mesi <= vincoli.mesiMassimi) &&
      !(vincoli.proteggiCritiche && s.lasciaPosizioneId !== null && CRITICITA_ALTE.has(posizioni.get(s.lasciaPosizioneId)!.criticita ?? "")),
  );

  // il grafo: sorgente → persona → posizione → pozzo, capacità 1
  const persone = [...new Set(rispettano.map((s) => s.userId))].sort(confronta);
  const indicePersona = new Map(persone.map((u, i) => [u, 1 + i]));
  const indicePosizione = new Map(daCoprire.map((p, i) => [p, 1 + persone.length + i]));
  const sorgente = 0;
  const pozzo = 1 + persone.length + daCoprire.length;
  const nodi = pozzo + 1;
  const archi: Arco[] = [];
  const aggiungi = (da: number, a: number, costo: number, spostamento: Spostamento | null) => {
    archi.push({ da, a, capacita: 1, costo, inverso: archi.length + 1, spostamento });
    archi.push({ da: a, a: da, capacita: 0, costo: -costo, inverso: archi.length - 1, spostamento: null });
  };
  for (const u of persone) aggiungi(sorgente, indicePersona.get(u)!, 0, null);
  for (const s of rispettano) {
    aggiungi(indicePersona.get(s.userId)!, indicePosizione.get(s.posizioneId)!, -(s.valore * SCALA_VALORE - s.mesi * SCALA_MESI - 1), s);
  }
  for (const p of daCoprire) aggiungi(indicePosizione.get(p)!, pozzo, 0, null);
  flussoMinimo(nodi, archi, sorgente, pozzo, Math.min(massimo, persone.length, daCoprire.length));

  const spostamenti = archi
    .filter((e) => e.spostamento !== null && e.capacita === 0)
    .map((e) => e.spostamento!)
    .sort((a, b) => confronta(posizioni.get(a.posizioneId)!.codice, posizioni.get(b.posizioneId)!.codice) || confronta(a.userId, b.userId));

  const coperte = new Set(spostamenti.map((s) => s.posizioneId));
  const vuoti = spostamenti.flatMap((s) => (s.lasciaPosizioneId ? [s.lasciaPosizioneId] : []));
  const scoperte = [...daCoprire.filter((p) => !coperte.has(p)), ...vuoti].sort(
    (a, b) => confronta(posizioni.get(a)!.codice, posizioni.get(b)!.codice) || confronta(a, b),
  );
  return {
    spostamenti,
    daCoprire: daCoprire.length,
    coperte: coperte.size,
    scoperte,
    scoperteCritiche: scoperte.filter((p) => CRITICITA_ALTE.has(posizioni.get(p)!.criticita ?? "")).length,
    vuotiCreati: vuoti.length,
    valoreTotale: spostamenti.reduce((s, m) => s + m.valore, 0),
    pesoDaCoprire: daCoprire.reduce((s, p) => s + peso(posizioni.get(p)!.criticita), 0),
    mesiAllaCopertura: spostamenti.length === 0 ? null : Math.max(...spostamenti.map((s) => s.mesi)),
    candidatiAmmessi: ammessi.length,
    candidati: [...new Set(ammessi.map((s) => s.userId))].sort(confronta),
  };
}

/** Il punteggio della regola 3, esportato perché le prove confrontino l'ottimo con la ricerca esaustiva. */
export function punteggio(spostamenti: readonly Pick<Spostamento, "valore" | "mesi">[]): number {
  return spostamenti.reduce((s, m) => s + m.valore * SCALA_VALORE - m.mesi * SCALA_MESI - 1, 0);
}
