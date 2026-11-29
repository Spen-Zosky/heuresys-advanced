/**
 * Chi amministra le utenze delle persone del tenant (Enzo, 2026-11-28): il ruolo HRMS_MANAGER ha i permessi
 * pieni su organizzazione e persone, quindi disattiva le utenze e ne cambia i campi riservati come
 * TENANT_ADMIN. Prima `users/service.ts` lo riservava al solo nome TENANT_ADMIN, mentre il permesso RBAC
 * `user:delete` lo aveva già anche HRMS_MANAGER: la rotta lasciava passare e il servizio rispondeva 404.
 */
import { describe, expect, it } from "vitest";
import { haMandatoUtenze, USER_ACCOUNT_MANDATE_ROLES } from "../../src/lib/scope/mandati.js";
import type { ActorContext } from "../../src/lib/actor.js";

const attore = (roles: string[]): ActorContext => ({ userId: "u", tenantId: "t", roles } as unknown as ActorContext);

describe("haMandatoUtenze", () => {
  it("vale per HRMS_MANAGER e per TENANT_ADMIN", () => {
    expect(haMandatoUtenze(attore(["HRMS_MANAGER", "USER"]))).toBe(true);
    expect(haMandatoUtenze(attore(["TENANT_ADMIN"]))).toBe(true);
  });
  it("non vale per chi ha solo il perimetro del mandato HR o un ruolo ordinario", () => {
    expect(haMandatoUtenze(attore(["PEOPLE_MANAGER"]))).toBe(false);
    expect(haMandatoUtenze(attore(["MANAGER", "USER"]))).toBe(false);
    expect(haMandatoUtenze(attore(["DPO"]))).toBe(false);
  });
  it("l'insieme è esattamente quello dichiarato", () => {
    expect([...USER_ACCOUNT_MANDATE_ROLES].sort()).toEqual(["HRMS_MANAGER", "TENANT_ADMIN"]);
  });
});
