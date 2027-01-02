/**
 * Revisione indipendente della #604 (B1, 2026-11-29): chi non ha il mandato di piattaforma non concede
 * i ruoli del piano di piattaforma, nemmeno a sé stesso. Prima `grantRole` fermava solo i ruoli con
 * `auth_role_is_platform = true` (oggi il solo PLATFORM_ADMIN): un concessore di tenant (TENANT_ADMIN,
 * SECURITY_ADMIN, HRMS_MANAGER) poteva darsi BLUEPRINT_MANAGER, SALES, PLATFORM_OPERATOR o
 * IMPLEMENTATION_CONSULTANT, cioè le chiavi dei modelli e dell'avviamento dei clienti.
 * Il repository è simulato: la prova guarda la sola decisione del servizio.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorContext } from "../../src/lib/actor.js";

const insertRoleGrant = vi.fn(async () => ({ id: "g" }));
vi.mock("../../src/db/client.js", () => ({ pool: {} }));
vi.mock("../../src/modules/users/repository.js", () => ({
  findUserById: vi.fn(async () => ({ id: "bersaglio", tenantId: "t1" })),
  findRoleByCode: vi.fn(async () => ({ id: "r", isPlatform: false })),
  findActiveGrant: vi.fn(async () => null),
  insertRoleGrant,
}));

const { usersService } = await import("../../src/modules/users/service.js");
const { PLATFORM_PLANE_ROLES, MODEL_MANAGEMENT_ROLES, PROCESS_DESIGN_ROLES, PLATFORM_ASSIGNED_MANDATE_ROLES } =
  await import("../../src/lib/scope/mandati.js");

const attore = (roles: string[]): ActorContext =>
  ({ userId: "attore", tenantId: "t1", roles } as unknown as ActorContext);

const PIANO = ["BLUEPRINT_MANAGER", "SALES", "PLATFORM_OPERATOR", "IMPLEMENTATION_CONSULTANT"] as const;
const CONCESSORI_DI_TENANT = ["TENANT_ADMIN", "SECURITY_ADMIN", "HRMS_MANAGER"] as const;

describe("grantRole: i ruoli del piano di piattaforma li concede solo PLATFORM_ADMIN", () => {
  beforeEach(() => insertRoleGrant.mockClear());

  for (const concessore of CONCESSORI_DI_TENANT) {
    for (const ruolo of PIANO) {
      it(`${concessore} non concede ${ruolo} → PLATFORM_GRANT_FORBIDDEN`, async () => {
        await expect(
          usersService.grantRole(attore([concessore, "USER"]), "bersaglio", ruolo, undefined),
        ).rejects.toMatchObject({ code: "PLATFORM_GRANT_FORBIDDEN" });
        expect(insertRoleGrant).not.toHaveBeenCalled();
      });
    }
  }

  it("controprova: un concessore di tenant concede ancora un ruolo di cliente", async () => {
    await usersService.grantRole(attore(["HRMS_MANAGER", "USER"]), "bersaglio", "TEAM_LEADER", undefined);
    expect(insertRoleGrant).toHaveBeenCalledTimes(1);
  });

  it("controprova: PLATFORM_ADMIN concede un ruolo del piano di piattaforma", async () => {
    await usersService.grantRole(attore(["PLATFORM_ADMIN"]), "bersaglio", "BLUEPRINT_MANAGER", undefined);
    expect(insertRoleGrant).toHaveBeenCalledTimes(1);
  });

  it("chi apre i modelli di tutti i tenant (gestione modelli, disegno dei processi) sta nel piano", () => {
    // haMandatoGestioneModelli toglie il perimetro in tenant-blueprints: chi lo porta vede i fascicoli di
    // tutti i clienti. Un ruolo nuovo in questi insiemi senza entrare nel piano si vedrebbe qui rosso.
    for (const r of [...MODEL_MANAGEMENT_ROLES, ...PROCESS_DESIGN_ROLES, ...PLATFORM_ASSIGNED_MANDATE_ROLES])
      expect(PLATFORM_PLANE_ROLES.has(r)).toBe(true);
  });

  it("l'insieme copre il mandato di piattaforma e i ruoli assegnati, non i ruoli di cliente", () => {
    for (const r of ["PLATFORM_ADMIN", ...PIANO]) expect(PLATFORM_PLANE_ROLES.has(r as never)).toBe(true);
    for (const r of ["HRMS_MANAGER", "TENANT_ADMIN", "SECURITY_ADMIN", "TAXONOMY_STEWARD", "USER"])
      expect(PLATFORM_PLANE_ROLES.has(r as never)).toBe(false);
  });
});
