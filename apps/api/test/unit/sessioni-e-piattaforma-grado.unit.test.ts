/**
 * Tre ritocchi emersi dalla revisione indipendente della #641 (2026-11-29):
 *  1. chiudere le sessioni di un titolare di grado pari o superiore (auth:revoke_user) segue la stessa
 *     regola di grado dell'amministrazione delle utenze;
 *  2. PLATFORM_ADMIN non disattiva né cancella un altro PLATFORM_ADMIN in un solo passo: l'incarico si
 *     toglie prima con l'atto a due persone (ADR-0050 D4), poi l'utenza si disattiva;
 *  3. chiudere le sessioni di un altro titolare del piano di piattaforma resta consentito a
 *     PLATFORM_ADMIN: è la misura d'emergenza su un'utenza compromessa e non toglie nessun incarico.
 * Il repository è simulato: la prova guarda la sola decisione.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RoleCode } from "../../src/config/constants.js";

let utenteBersaglio: { userTenantId: string } | null = { userTenantId: "t1" };
let ruoliBersaglio: string[] = [];
const revokeAll = vi.fn(async () => undefined);
vi.mock("../../src/db/client.js", () => ({
  pool: {},
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
}));
vi.mock("../../src/modules/auth/repository.js", () => ({
  findUserForMe: vi.fn(async () => utenteBersaglio),
  getUserRoleGrants: vi.fn(async () => ruoliBersaglio.map((roleCode) => ({ roleCode, isPlatform: false, tenantId: "t1" }))),
  revokeAllRefreshTokensForUser: revokeAll,
  insertLoginEvent: vi.fn(async () => undefined),
}));

// auth/service.ts legge la configurazione all'import (chiavi JWT, database): qui basta un involucro.
vi.mock("../../src/config/env.js", () => ({
  env: new Proxy({ ADMIN_ORIGIN: "http://x", MFA_ENFORCEMENT_ENABLED: false }, { get: (t, k) => (k in t ? (t as never)[k] : undefined) }),
  loginRateLimitMax: () => 10,
}));
const { createAuthService } = await import("../../src/modules/auth/service.js");
const { puoAmministrareUtenzaDi } = await import("../../src/lib/scope/mandati.js");

const servizio = createAuthService({
  jwtSign: () => "x", mailer: {} as never, log: {} as never,
});
const revoca = (ruoliAttore: RoleCode[], tenant: string | null, bersaglio = "bersaglio", attore = "attore") =>
  servizio.adminRevokeUser({ actorUserId: attore, actorTenantId: tenant, actorRoles: ruoliAttore, targetUserId: bersaglio });

const MANDATI_FORTI = ["TENANT_ADMIN", "HRMS_MANAGER", "SECURITY_ADMIN", "DPO", "WHISTLEBLOWING_CUSTODIAN", "PEOPLE_MANAGER"];

describe("chiusura delle sessioni e grado del bersaglio", () => {
  beforeEach(() => { revokeAll.mockClear(); utenteBersaglio = { userTenantId: "t1" }; });

  for (const attore of ["TENANT_ADMIN", "SECURITY_ADMIN"] as RoleCode[]) {
    for (const ruolo of [...MANDATI_FORTI, "PLATFORM_ADMIN"]) {
      if (attore === ruolo) continue;
      it(`${attore} non chiude le sessioni di chi porta ${ruolo}`, async () => {
        ruoliBersaglio = [ruolo, "USER"];
        await expect(revoca([attore, "USER"], "t1")).rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
        expect(revokeAll).not.toHaveBeenCalled();
      });
    }
  }

  it("TENANT_ADMIN non chiude le sessioni di un titolare di grado pari (HRMS_MANAGER)", async () => {
    ruoliBersaglio = ["HRMS_MANAGER"];
    await expect(revoca(["TENANT_ADMIN"], "t1")).rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
  });

  it("controprova: chiude le sessioni di una persona con ruoli ordinari e le proprie", async () => {
    ruoliBersaglio = ["MANAGER", "USER"];
    await revoca(["TENANT_ADMIN"], "t1");
    ruoliBersaglio = ["TENANT_ADMIN"];
    await revoca(["TENANT_ADMIN"], "t1", "attore", "attore");
    expect(revokeAll).toHaveBeenCalledTimes(2);
  });

  it("controprova: PLATFORM_ADMIN chiude le sessioni di chiunque, anche di un altro PLATFORM_ADMIN", async () => {
    for (const ruolo of [...MANDATI_FORTI, "PLATFORM_ADMIN"]) {
      ruoliBersaglio = [ruolo];
      await revoca(["PLATFORM_ADMIN"], null);
    }
    expect(revokeAll).toHaveBeenCalledTimes(MANDATI_FORTI.length + 1);
  });

  it("il vincolo di tenant resta com'era", async () => {
    utenteBersaglio = { userTenantId: "altro" };
    ruoliBersaglio = ["USER"];
    await expect(revoca(["TENANT_ADMIN"], "t1")).rejects.toThrow(/outside your tenant/);
  });
});

describe("PLATFORM_ADMIN e un altro PLATFORM_ADMIN", () => {
  const attore = { userId: "a", tenantId: null, roles: ["PLATFORM_ADMIN"] } as never;

  it("non amministra l'utenza di un altro PLATFORM_ADMIN: prima l'atto che toglie l'incarico", () => {
    expect(puoAmministrareUtenzaDi(attore, ["PLATFORM_ADMIN", "USER"])).toBe(false);
  });
  it("controprova: amministra ancora l'utenza di ogni altro grado e dei ruoli del piano assegnati", () => {
    for (const r of [...MANDATI_FORTI, "SALES", "BLUEPRINT_MANAGER", "USER"] as RoleCode[]) {
      expect(puoAmministrareUtenzaDi(attore, [r])).toBe(true);
    }
  });
  it("dopo l'atto (ruolo tolto) l'utenza si disattiva", () => {
    expect(puoAmministrareUtenzaDi(attore, ["USER"])).toBe(true);
  });
});
