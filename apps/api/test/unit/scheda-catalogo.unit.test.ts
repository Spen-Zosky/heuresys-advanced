/**
 * apps/api/test/scheda-catalogo.unit.test.ts — la scheda del catalogo dei processi resa nella lingua
 * della richiesta (src/modules/processes/scheda-catalogo.ts, 9/12/2026).
 */
import { describe, expect, it } from "vitest";
import { activityFromMeta, cardFromMeta, processCodes, unitCodes } from "../../src/modules/processes/scheda-catalogo.js";

const IT = {
  tipo: "PRIMARIO",
  area: "OPERATIONS",
  finalita: "Concedere il credito",
  confini: { inizio: "La richiesta", fine: "L'erogazione", non_comprende: ["Il recupero"] },
  attivatori: ["Una richiesta"],
  decisioni: [{ decisione: "Concedere o no", chi_decide: { unita: "DIR-CREDITI", posizione: "Responsabile" }, in_base_a: "Le deleghe" }],
  rischi_e_controlli: [{ rischio: "Insolvenza", controllo: "Istruttoria", livello: "PRIMO", chi: "UFF-CRED" }],
  indicatori: [{ nome: "Tempo di risposta", formula: "Mediana", unita_di_misura: "giorni", frequenza: "MENSILE", direzione: "PIU_BASSO_MEGLIO" }],
  relazioni: [{ tipo: "DIPENDE_DA", processo: "15", che_cosa: "Prodotti" }],
  fonti: [{ tipo: "NORMA", riferimento: "TUB" }],
};
const EN = {
  finalita: "Grant credit",
  confini: { inizio: "The request", fine: "Disbursement", non_comprende: ["Recovery"] },
  attivatori: ["A request"],
  decisioni: [{ decisione: "Grant or not", chi_decide: { unita: "DIR-CREDITI", posizione: "Responsabile" }, in_base_a: "Delegated powers" }],
  rischi_e_controlli: [{ rischio: "Default", controllo: "Assessment", livello: "PRIMO", chi: "UFF-CRED" }],
  indicatori: [{ nome: "Response time", formula: "Median", unita_di_misura: "days", frequenza: "MENSILE", direzione: "PIU_BASSO_MEGLIO" }],
  relazioni: [{ tipo: "DIPENDE_DA", processo: "15", che_cosa: "Products" }],
  fonti: [{ tipo: "NORMA", riferimento: "Consolidated Law on Banking" }],
};

describe("cardFromMeta", () => {
  it("in italiano legge la scheda italiana con le chiavi del contratto", () => {
    const c = cardFromMeta(IT, EN, "it")!;
    expect(c.purpose).toBe("Concedere il credito");
    expect(c.boundaries).toEqual({ start: "La richiesta", end: "L'erogazione", excludes: ["Il recupero"] });
    expect(c.decisions[0]).toEqual({ decision: "Concedere o no", unitCode: "DIR-CREDITI", position: "Responsabile", basis: "Le deleghe" });
    expect(c.risks[0]!.unitCode).toBe("UFF-CRED");
    expect(c.relations).toEqual([{ kind: "DIPENDE_DA", processCode: "15", what: "Prodotti" }]);
  });

  it("in inglese prende l'inglese e tiene i codici", () => {
    const c = cardFromMeta(IT, EN, "en")!;
    expect(c.purpose).toBe("Grant credit");
    expect(c.indicators[0]).toEqual({ name: "Response time", formula: "Median", measure: "days", frequency: "MENSILE", direction: "PIU_BASSO_MEGLIO" });
    expect(c.risks[0]).toEqual({ risk: "Default", control: "Assessment", level: "PRIMO", unitCode: "UFF-CRED" });
    expect(c.sources[0]!.reference).toBe("Consolidated Law on Banking");
  });

  it("senza inglese ripiega sull'italiano, e senza scheda risponde null", () => {
    expect(cardFromMeta(IT, null, "en")!.purpose).toBe("Concedere il credito");
    expect(cardFromMeta(null, EN, "en")).toBeNull();
  });
});

describe("activityFromMeta", () => {
  const META = {
    descrizione: "Valuta la pratica",
    natura: "DECISIONE",
    ingressi: ["La pratica"],
    consultate: ["DIV-RISK"],
    decisione: { domanda: "Si concede?", esiti: [{ esito: "Sì", prosegue: "05.03.03" }, { esito: "No", prosegue: "14" }] },
    agente: "Prepara il fascicolo",
    en: {
      descrizione: "Assesses the file",
      ingressi: ["The file"],
      decisione: { domanda: "Is it granted?", esiti: [{ esito: "Yes", prosegue: "05.03.03" }, { esito: "No", prosegue: "14" }] },
      agente: "Prepares the dossier",
    },
  };

  it("rende la decisione con gli esiti e il compito dell'agente nella lingua scelta", () => {
    const it_ = activityFromMeta(META, "it");
    expect(it_.decision).toEqual({ question: "Si concede?", outcomes: [{ outcome: "Sì", next: "05.03.03" }, { outcome: "No", next: "14" }] });
    expect(it_.agentTask).toBe("Prepara il fascicolo");
    const en = activityFromMeta(META, "en");
    expect(en.description).toBe("Assesses the file");
    expect(en.inputs).toEqual(["The file"]);
    expect(en.decision!.question).toBe("Is it granted?");
    expect(en.decision!.outcomes[0]).toEqual({ outcome: "Yes", next: "05.03.03" });
    expect(en.nature).toBe("DECISIONE");
    expect(en.consulted).toEqual(["DIV-RISK"]);
  });

  it("senza metadati risponde liste vuote, non un errore", () => {
    expect(activityFromMeta(null, "en")).toEqual({
      description: null, nature: null, inputs: [], outputs: [], systems: [], consulted: [], informed: [], decision: null, agentTask: null,
    });
  });

  it("raccoglie i codici di unità e di processo da risolvere", () => {
    const card = cardFromMeta(IT, null, "it");
    const att = [activityFromMeta(META, "it")];
    expect(unitCodes(card, att)).toEqual(["DIR-CREDITI", "DIV-RISK", "UFF-CRED"]);
    expect(processCodes(card, att, new Set(["05.03.03"]))).toEqual(["14", "15"]);
  });
});
