import { describe, expect, it } from "vitest";
import type { Ramo, VoceMenu } from "./menu-albero";
import {
  cambiaContesto, conRitorno, percorsoDiPartenza, posizioneNellaBarra, ritornoValido,
  schedeDelSottogruppo, voceDelPercorso, type GruppoBarra,
} from "./navigazione";

const v = (href: string, label: string): VoceMenu => ({ id: href, href, label, icona: null, ordine: 0 });
const ramo = (chiave: string, etichetta: string, voci: VoceMenu[], rami: Ramo[] = []): Ramo => ({ chiave, etichetta, voci, rami, ordine: 0 });

// Una barra come la v7: Sicurezza › Accessi, Gestione delle persone › Selezione (con due sotto-rami).
const GRUPPI: GruppoBarra[] = [
  { id: "compliance", etichetta: "Sicurezza e conformità", albero: ramo("", "", [], [
    ramo("conf_accessi", "Accessi", [v("/admin/roles", "Ruoli e permessi"), v("/admin/mfa-policy", "Autenticazione a più fattori")]),
  ]) },
  { id: "people", etichetta: "Gestione delle persone", albero: ramo("", "", [v("/users", "Persone")], [
    ramo("persone_anagrafica", "Selezione", [v("/recruiting", "Panoramica della selezione"), v("/recruiting/requisitions", "Richieste di assunzione")], [
      ramo("sel_esterna", "Selezione esterna", [v("/recruiting/postings", "Annunci"), v("/recruiting/candidates", "Candidati")]),
    ]),
  ]) },
  { id: "organization", etichetta: "Organizzazione", albero: ramo("", "", [], [
    ramo("org_struttura", "Struttura", [v("/positions", "Posizioni"), v("/job-catalog", "Mansioni")]),
  ]) },
];
const nome = (r: Ramo) => r.etichetta ?? r.chiave;

describe("posizioneNellaBarra", () => {
  it("dà filo e sorelle del sottogruppo", () => {
    const p = posizioneNellaBarra(GRUPPI, "/admin/roles", nome)!;
    expect(p.filo).toEqual(["Sicurezza e conformità", "Accessi"]);
    expect(p.sorelle.map((x) => x.href)).toEqual(["/admin/roles", "/admin/mfa-policy"]);
  });
  it("le sorelle sono le sole voci dello stesso contenitore, non quelle dei sotto-rami", () => {
    const p = posizioneNellaBarra(GRUPPI, "/recruiting/requisitions", nome)!;
    expect(p.filo).toEqual(["Gestione delle persone", "Selezione"]);
    expect(p.sorelle.map((x) => x.href)).toEqual(["/recruiting", "/recruiting/requisitions"]);
    expect(posizioneNellaBarra(GRUPPI, "/recruiting/postings", nome)!.filo).toEqual(["Gestione delle persone", "Selezione", "Selezione esterna"]);
  });
  it("una voce che il ruolo non vede non ha posizione", () => {
    expect(posizioneNellaBarra(GRUPPI, "/admin/agent-capabilities", nome)).toBeNull();
    expect(posizioneNellaBarra(GRUPPI, null, nome)).toBeNull();
  });
});

describe("schedeDelSottogruppo", () => {
  it("sulla pagina della voce mostra le sorelle", () => {
    const p = posizioneNellaBarra(GRUPPI, "/admin/roles", nome);
    expect(schedeDelSottogruppo(p, "/admin/roles").map((x) => x.label)).toEqual(["Ruoli e permessi", "Autenticazione a più fattori"]);
    expect(schedeDelSottogruppo(p, "/admin/roles/").length).toBe(2);
  });
  it("sul dettaglio di un elemento non le mostra (il filo porta all'elenco)", () => {
    expect(schedeDelSottogruppo(posizioneNellaBarra(GRUPPI, "/positions", nome), "/positions/abc")).toEqual([]);
  });
  it("una voce sola nel contenitore non fa una riga di schede", () => {
    expect(schedeDelSottogruppo(posizioneNellaBarra(GRUPPI, "/users", nome), "/users")).toEqual([]);
  });
});

describe("voceDelPercorso e cambiaContesto", () => {
  it("la voce di un dettaglio è la rotta più lunga che lo contiene", () => {
    expect(voceDelPercorso(GRUPPI, "/recruiting/requisitions/42?x=1")?.href).toBe("/recruiting/requisitions");
    expect(voceDelPercorso(GRUPPI, "/positions/abc")?.href).toBe("/positions");
  });
  it("fra sorelle il contesto resta; verso un altro sottogruppo o gruppo cambia", () => {
    expect(cambiaContesto(GRUPPI, "/admin/roles", "/admin/mfa-policy", nome)).toBe(false);
    expect(cambiaContesto(GRUPPI, "/positions", "/positions/abc", nome)).toBe(false);
    expect(cambiaContesto(GRUPPI, "/recruiting/requisitions", "/positions/abc", nome)).toBe(true);
    expect(cambiaContesto(GRUPPI, "/recruiting", "/recruiting/postings", nome)).toBe(true);
  });
});

describe("ritorno", () => {
  it("accetta solo percorsi interni", () => {
    expect(ritornoValido("/recruiting/requisitions?stato=aperta")).toBe("/recruiting/requisitions?stato=aperta");
    for (const x of ["https://altro.example", "//altro.example/x", "javascript:alert(1)", "/\\altro", "", null, "/a\nb"]) expect(ritornoValido(x)).toBeNull();
  });
  it("aggiunge il ritorno all'indirizzo, prima del frammento", () => {
    expect(conRitorno("/positions/abc", "/recruiting/requisitions?stato=aperta")).toBe("/positions/abc?da=%2Frecruiting%2Frequisitions%3Fstato%3Daperta");
    expect(conRitorno("/positions?q=1#x", "/a")).toBe("/positions?q=1&da=%2Fa#x");
    expect(conRitorno("/positions", "https://altro.example")).toBe("/positions");
  });
  it("il punto di partenza tiene scheda e filtri ma non il proprio ritorno", () => {
    expect(percorsoDiPartenza("/recruiting/requisitions", "?stato=aperta&scheda=2&da=%2Fx")).toBe("/recruiting/requisitions?stato=aperta&scheda=2");
    expect(percorsoDiPartenza("/admin/roles", "")).toBe("/admin/roles");
  });
});
