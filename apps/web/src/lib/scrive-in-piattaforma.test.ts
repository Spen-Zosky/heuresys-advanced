import { describe, it, expect } from "vitest";
import { puoScrivereInPiattaforma as puo } from "./scrive-in-piattaforma";

describe("il comando di scrittura nei cataloghi di piattaforma c'è solo per il mandato di piattaforma", () => {
  it("PLATFORM_ADMIN con il permesso scrive, senza no", () => {
    expect(puo(["PLATFORM_ADMIN"], ["operating_model:update"], "operating_model:update")).toBe(true);
    expect(puo(["PLATFORM_ADMIN"], [], "operating_model:update")).toBe(false);
  });
  it("gli altri ruoli, anche con il permesso, non scrivono: il servizio risponderebbe 403", () => {
    for (const ruolo of ["HRMS_MANAGER", "BLUEPRINT_MANAGER", "TENANT_ADMIN"]) {
      expect(puo([ruolo], ["operating_model:update", "process_kpi_template:delete"], "operating_model:update")).toBe(false);
    }
  });
  it("senza dati (caricamento) non scrive", () => {
    expect(puo(undefined, undefined, "operating_model:update")).toBe(false);
  });
});
