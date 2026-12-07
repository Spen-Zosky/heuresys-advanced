import { describe, expect, it } from "vitest";
import { indirizzoSezione, RINVII_SEZIONE } from "./rinvio-sezione";

describe("indirizzoSezione", () => {
  it("porta alla madre con la sezione", () => {
    expect(indirizzoSezione("/gaps", {})).toBe("/insights/skill-gap?sezione=lacune");
    expect(indirizzoSezione("/kpis", {})).toBe("/admin/catalogo-kpi?sezione=indicatori");
  });
  it("tiene i parametri dell'indirizzo vecchio (scheda interna, ritorno)", () => {
    expect(indirizzoSezione("/tassonomie", { scheda: "professioni", da: "/skills?q=x" }))
      .toBe("/skill-taxonomy?sezione=navigatore&scheda=professioni&da=%2Fskills%3Fq%3Dx");
  });
  it("la sezione non si sovrascrive dall'indirizzo", () => {
    expect(indirizzoSezione("/gaps", { sezione: "altro" })).toBe("/insights/skill-gap?sezione=lacune");
  });
  it("conosce le tre pagine decise da Enzo e nessun'altra", () => {
    expect(Object.keys(RINVII_SEZIONE).sort()).toEqual(["/gaps", "/kpis", "/tassonomie"]);
  });
});
