/**
 * Revisione indipendente della #641 (2026-11-29): la cancellazione GDPR (art. 17) è la sola via viva del
 * verbo «cancella» sulle utenze, e non guardava il grado del soggetto. Stessa regola di users/service.ts:
 * l'utenza di chi porta un ruolo pari o superiore non si cancella da qui. Database simulato.
 */
import { describe, expect, it, vi } from "vitest";
import type { ActorContext } from "../../src/lib/actor.js";

let ruoliSoggetto: string[] = [];
const listDataMap = vi.fn(async () => []);
vi.mock("../../src/db/client.js", () => ({
  pool: { query: vi.fn(async () => ({ rows: [{ user_id: "soggetto", user_tenant_id: "t1", user_email: "s@x.it", user_status: "SUSPENDED" }] })) },
  withTransaction: vi.fn(async () => { throw new Error("non doveva arrivare alla scrittura"); }),
}));
vi.mock("../../src/modules/users/repository.js", () => ({
  listRoleGrantsForUser: vi.fn(async () => ruoliSoggetto.map((roleCode) => ({ roleCode }))),
}));
vi.mock("../../src/modules/gdpr/repository.js", () => ({ listDataMap, verifyDataMap: vi.fn(async () => undefined) }));

const { gdprService } = await import("../../src/modules/gdpr/service.js");
const attore = (roles: string[]): ActorContext => ({ userId: "attore", tenantId: "t1", roles } as unknown as ActorContext);

describe("eraseSubject: il grado del soggetto", () => {
  for (const [chi, ruolo] of [["DPO", "TENANT_ADMIN"], ["TENANT_ADMIN", "HRMS_MANAGER"], ["DPO", "PLATFORM_ADMIN"], ["TENANT_ADMIN", "DPO"]]) {
    it(`${chi} non cancella l'utenza sospesa di chi porta ${ruolo}`, async () => {
      ruoliSoggetto = [ruolo!, "USER"];
      listDataMap.mockClear();
      await expect(gdprService.eraseSubject(attore([chi!, "USER"]), "soggetto", true))
        .rejects.toMatchObject({ code: "TARGET_RANK_FORBIDDEN" });
      expect(listDataMap).not.toHaveBeenCalled();
    });
  }
  it("controprova: il soggetto con ruoli ordinari supera il controllo di grado", async () => {
    ruoliSoggetto = ["USER"];
    listDataMap.mockClear();
    await expect(gdprService.eraseSubject(attore(["DPO", "USER"]), "soggetto", true)).rejects.toThrow("non doveva arrivare alla scrittura");
    expect(listDataMap).toHaveBeenCalledTimes(1);
  });
});
