/**
 * apps/web/src/lib/mia-posizione.test.ts — le due catene di «La mia posizione» (bozza C, Enzo 7/12/2026).
 */
import { describe, it, expect } from "vitest";
import type { OrganigrammaResponse } from "@heuresys/shared";
import { iniziali, miaPosizione } from "./mia-posizione";

const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const unita = (n: number, nome: string, tipo: string, padre: number | null, resp: number | null, persone: Array<[number, string, number, string, boolean]>) => ({
  id: id(n), codice: null, nome, tipo, relazione: "LINEA", padreId: padre ? id(padre) : null, livello: 1, filiale: false,
  responsabileId: resp ? id(resp) : null, responsabile: resp ? persone.find((p) => p[0] === resp)?.[1] ?? null : null,
  persone: persone.map(([u, e, pos, t, r]) => ({ id: id(u), etichetta: e, posizioneId: id(pos), posizione: t, responsabile: r })),
  posizioni: persone.length, scoperte: 0, addettiTotali: persone.length, sedeCodice: null, sedeTipo: null, organicoPrevisto: null, ragioneOrganico: null,
});
const pos = (n: number, titolo: string, riporta: number | null, titolare: [number, string] | null) => ({
  id: id(n), titolo, unitaId: null, riportaAId: riporta ? id(riporta) : null, titolareId: titolare ? id(titolare[0]) : null, titolare: titolare?.[1] ?? null,
});

const R: OrganigrammaResponse = {
  tenantId: id(999), cliente: "RTL Bank", calcolatoIl: "2026-12-07T19:00:00Z",
  unita: [
    unita(1, "RTL Bank", "COMPANY", null, null, []),
    unita(2, "Direzione Generale", "GENERAL_MANAGEMENT", 1, 101, [[101, "Ricci, Alberto", 201, "Direttore Generale", true]]),
    unita(3, "Divisione Risorse Umane e Organizzazione", "DIVISION", 2, 102, [[102, "Conti, Valentina", 202, "Direttore di Divisione", true]]),
    unita(4, "Direzione Risorse Umane", "DEPARTMENT", 3, 103, [[103, "Colombo, Maria", 203, "Responsabile di Direzione", true]]),
    unita(5, "Ufficio Amministrazione del Personale", "OFFICE", 4, 104, [
      [104, "Bruno, Marco", 204, "Responsabile di Ufficio", true],
      [105, "Greco, Sara", 205, "Addetta Amministrazione del Personale", false],
    ]),
    unita(6, "Marketing", "DEPARTMENT", 2, null, []),
  ],
  posizioni: [
    pos(201, "Direttore Generale", null, [101, "Ricci, Alberto"]),
    pos(202, "Direttore di Divisione", 201, [102, "Conti, Valentina"]),
    pos(203, "Responsabile di Direzione", 202, [103, "Colombo, Maria"]),
    pos(204, "Responsabile di Ufficio", 203, [104, "Bruno, Marco"]),
    pos(205, "Addetta Amministrazione del Personale", 204, [105, "Greco, Sara"]),
    pos(206, "Addetto vacante", 204, null),
  ],
  avvisi: { posizioniSenzaRiporto: 0, riportiFuoriCliente: 0, unitaSenzaResponsabile: 0 },
};

describe("miaPosizione", () => {
  it("disegna solo la catena dalla Direzione Generale alla propria unità, con la società come etichetta", () => {
    const m = miaPosizione(R, id(105))!;
    expect(m.societa).toBe("RTL Bank");
    expect(m.unita.map((u) => u.nome)).toEqual(["Direzione Generale", "Divisione Risorse Umane e Organizzazione", "Direzione Risorse Umane", "Ufficio Amministrazione del Personale"]);
    expect(m.unita.some((u) => u.nome === "Marketing")).toBe(false);
    expect(m.unita[0]!.vertice).toBe(true);
    expect(m.unita[3]!.responsabile).toBe("Bruno, Marco");
    expect(m.unita[3]!.titoloResponsabile).toBe("Responsabile di Ufficio");
  });

  it("la linea di riporto sale dalla propria posizione fino alla cima", () => {
    const m = miaPosizione(R, id(105))!;
    expect(m.riporti.map((p) => p.titolare)).toEqual(["Ricci, Alberto", "Conti, Valentina", "Colombo, Maria", "Bruno, Marco", "Greco, Sara"]);
    expect(m.tiRiportano).toBe(0);
  });

  it("un capo vede quante posizioni gli riportano", () => {
    expect(miaPosizione(R, id(104))!.tiRiportano).toBe(2);
  });

  it("senza posizione nel cliente non disegna niente", () => {
    expect(miaPosizione(R, id(777))).toBeNull();
    expect(miaPosizione(undefined, id(105))).toBeNull();
  });

  it("un riporto circolare non blocca la pagina", () => {
    const giro = { ...R, posizioni: R.posizioni.map((p) => (p.id === id(201) ? { ...p, riportaAId: id(205) } : p)) };
    expect(miaPosizione(giro, id(105))!.riporti).toHaveLength(5);
  });

  it("le iniziali partono dal nome", () => {
    expect(iniziali("Greco, Sara")).toBe("SG");
    expect(iniziali(null)).toBe("—");
  });
});
