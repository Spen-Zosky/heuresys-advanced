/**
 * apps/web/src/lib/mia-posizione.ts — le due catene della pagina «La mia posizione».
 *
 * Enzo, 7/12/2026 (bozza C scelta): la pagina non ridisegna l'organigramma del cliente, mostra solo
 * dove sta chi è collegato. Due catene, perché per I1 l'unità e la linea di riporto sono cose diverse:
 *  - la catena delle unità, dalla Direzione Generale fino all'unità della propria posizione;
 *  - la linea di riporto delle posizioni, dalla propria posizione in su fino a chi non riporta a nessuno.
 * Si calcolano dalla stessa risposta dell'organigramma vivo (`GET /v1/me/organigramma`), senza
 * chiamate nuove: le unità portano il padre e il responsabile, le posizioni a chi riportano.
 */
import type { OrganigrammaResponse, OrganigrammaUnita } from "@heuresys/shared";

export interface AnelloUnita {
  id: string;
  nome: string;
  tipo: string | null;
  responsabileId: string | null;
  responsabile: string | null;
  /** Il titolo della posizione del responsabile nell'unità, se la persona vi è assegnata. */
  titoloResponsabile: string | null;
  addettiTotali: number;
  vertice: boolean;
}

export interface AnelloPosizione {
  id: string;
  titolo: string;
  titolareId: string | null;
  titolare: string | null;
}

export interface MiaPosizione {
  societa: string | null;
  posizioneId: string;
  posizione: string;
  unitaId: string;
  /** Dalla Direzione Generale (o dalla radice) fino alla propria unità. */
  unita: AnelloUnita[];
  /** Dalla cima della linea di riporto fino alla propria posizione. */
  riporti: AnelloPosizione[];
  /** Quante posizioni riportano direttamente alla propria. */
  tiRiportano: number;
  /** Le altre posizioni della persona, oltre a quella disegnata. */
  altrePosizioni: number;
}

const DG = "GENERAL_MANAGEMENT";

export function miaPosizione(r: OrganigrammaResponse | undefined, userId: string | null | undefined): MiaPosizione | null {
  if (!r || !userId) return null;
  const mie = r.unita.flatMap((u) => u.persone.filter((p) => p.id === userId).map((p) => ({ u, p })));
  if (!mie.length) return null;
  // Più posizioni: si disegna quella in cui la persona guida l'unità, se c'è, altrimenti la prima.
  const scelta = mie.find((x) => x.p.responsabile) ?? mie[0]!;
  const perId = new Map(r.unita.map((u) => [u.id, u]));

  const salita: OrganigrammaUnita[] = [];
  const visti = new Set<string>();
  for (let u: OrganigrammaUnita | undefined = scelta.u; u && !visti.has(u.id); u = u.padreId ? perId.get(u.padreId) : undefined) {
    visti.add(u.id);
    salita.unshift(u);
  }
  // Come l'organigramma (conVertice): se la radice è la società con sotto la Direzione Generale, la società è
  // l'etichetta del disegno e al vertice sta la Direzione Generale.
  let societa: string | null = null;
  if (salita.length > 1 && !salita[0]!.padreId && salita[1]!.tipo === DG) societa = salita.shift()!.nome;

  const unita: AnelloUnita[] = salita.map((u, i) => {
    const capo = u.responsabileId ? u.persone.find((p) => p.id === u.responsabileId) : u.persone.find((p) => p.responsabile);
    return {
      id: u.id, nome: u.nome, tipo: u.tipo,
      responsabileId: u.responsabileId ?? capo?.id ?? null,
      responsabile: u.responsabile ?? capo?.etichetta ?? null,
      titoloResponsabile: capo?.posizione ?? null,
      addettiTotali: u.addettiTotali,
      vertice: i === 0,
    };
  });

  const posPerId = new Map(r.posizioni.map((p) => [p.id, p]));
  const riporti: AnelloPosizione[] = [];
  const vistePos = new Set<string>();
  for (let p = posPerId.get(scelta.p.posizioneId); p && !vistePos.has(p.id); p = p.riportaAId ? posPerId.get(p.riportaAId) : undefined) {
    vistePos.add(p.id);
    riporti.unshift({ id: p.id, titolo: p.titolo, titolareId: p.titolareId, titolare: p.titolare });
  }
  if (!riporti.length) riporti.push({ id: scelta.p.posizioneId, titolo: scelta.p.posizione, titolareId: userId, titolare: scelta.p.etichetta });

  return {
    societa,
    posizioneId: scelta.p.posizioneId,
    posizione: scelta.p.posizione,
    unitaId: scelta.u.id,
    unita,
    riporti,
    tiRiportano: r.posizioni.filter((p) => p.riportaAId === scelta.p.posizioneId).length,
    altrePosizioni: mie.length - 1,
  };
}

/** Le iniziali di «Cognome, Nome»: prima il nome, poi il cognome. */
export function iniziali(etichetta: string | null | undefined): string {
  if (!etichetta) return "—";
  const [cognome = "", nome = ""] = etichetta.split(",").map((s) => s.trim());
  const a = (nome[0] ?? "") + (cognome[0] ?? "");
  return a.toUpperCase() || "—";
}
