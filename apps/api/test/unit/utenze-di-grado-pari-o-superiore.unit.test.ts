/**
 * Segnalazione di sicurezza sulla #604 (2026-11-29): chi ha il mandato sulle utenze (TENANT_ADMIN,
 * HRMS_MANAGER) poteva cambiare i campi riservati (email, stato), disattivare o cancellare l'utenza di
 * chi porta un ruolo pari o superiore (un altro mandato forte, un ruolo del piano di piattaforma):
 * il servizio non guardava i ruoli del bersaglio, e la disattivazione aggirava l'atto di mandato
 * (ADR-0050 D4). La regola sta sui ruoli: nessuno modifica, disattiva o cancella l'utenza di chi ha
 * un grado pari o superiore al proprio; PLATFORM_ADMIN resta sopra tutti tranne che su un altro PLATFORM_ADMIN (vedi sessioni-e-piattaforma-grado); la propria utenza resta
 * modificabile nei campi ordinari. Il repository è simulato: la prova guarda la sola decisione.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActorContext } from "../../src/lib/actor.js";

let ruoliBersaglio: string[] = [];
const updateUserPartial = vi.fn(async () => ({ userId: "bersaglio" }));
const deactivateUser = vi.fn(async () => true);
const hardDeleteUser = vi.fn(async () => true);
vi.mock("../../src/db/client.js", () => ({
  pool: {},
  withTransaction: async (fn: (client: unknown) => unknown) => fn({}),
}));
vi.mock("../../src/lib/scope/resolver.js", async (orig) => ({
  ...(await orig<typeof import("../../src/lib/scope/resolver.js")>()),
  canReadOrgTarget: vi.fn(async () => true),
}));
vi.mock("../../src/modules/users/repository.js", () => ({
  findUserById: vi.fn(async (_q: unknown, id: string) => ({ userId: id, tenantId: "t1", email: `${id}@x.it` })),
  listRoleGrantsForUser: vi.fn(async () => ruoliBersaglio.map((roleCode) => ({ roleCode, tenantId: "t1" }))),
  findUserByEmailInTenant: vi.fn(async () => null),
  findBlockingHistory: vi.fn(async () => []),
  updateUserPartial,
  deactivateUser,
  hardDeleteUser,
}));

const { usersService } = await import("../../src/modules/users/service.js");

const attore = (roles: string[]): ActorContext =>
  ({ userId: "attore", tenantId: "t1", roles } as unknown as ActorContext);

const SUPERIORI_O_PARI = ["TENANT_ADMIN", "HRMS_MANAGER", "SECURITY_ADMIN", "DPO", "WHISTLEBLOWING_CUSTODIAN",
  "PEOPLE_MANAGER", "BLUEPRINT_MANAGER", "PLATFORM_ADMIN"];

describe("utenze di grado pari o superiore", () => {
  beforeEach(() => {
    updateUserPartial.mockClear(); deactivateUser.mockClear(); hardDeleteUser.mockClear();
  });

  for (const concessore of ["HRMS_MANAGER", "TENANT_ADMIN"]) {
    for (const ruolo of SUPERIORI_O_PARI) {
      it(`${concessore} non tocca l'utenza di chi porta ${ruolo}`, async () => {
        ruoliBersaglio = [ruolo, "USER"];
        const a = attore([concessore, "USER"]);
        await expect(usersService.update(a, "bersaglio", { email: "nuova@x.it" } as never))
          .rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
        await expect(usersService.update(a, "bersaglio", { status: "SUSPENDED" } as never))
          .rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
        await expect(usersService.deactivate(a, "bersaglio")).rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
        await expect(usersService.purge(a, "bersaglio")).rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
        expect(updateUserPartial).not.toHaveBeenCalled();
        expect(deactivateUser).not.toHaveBeenCalled();
        expect(hardDeleteUser).not.toHaveBeenCalled();
      });
    }
  }

  it("controprova: HRMS_MANAGER amministra ancora l'utenza di una persona con ruoli ordinari", async () => {
    ruoliBersaglio = ["MANAGER", "TEAM_LEADER", "USER"];
    const a = attore(["HRMS_MANAGER", "USER"]);
    await usersService.update(a, "bersaglio", { email: "nuova@x.it" } as never);
    await usersService.deactivate(a, "bersaglio");
    await usersService.purge(a, "bersaglio");
    expect(updateUserPartial).toHaveBeenCalledTimes(1);
    expect(deactivateUser).toHaveBeenCalledTimes(1);
    expect(hardDeleteUser).toHaveBeenCalledTimes(1);
  });

  it("controprova: PLATFORM_ADMIN resta sopra tutti", async () => {
    ruoliBersaglio = ["TENANT_ADMIN", "HRMS_MANAGER", "USER"];
    await usersService.deactivate(attore(["PLATFORM_ADMIN"]), "bersaglio");
    expect(deactivateUser).toHaveBeenCalledTimes(1);
  });
});
