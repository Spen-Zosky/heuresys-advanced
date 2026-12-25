/** apps/web/src/lib/oggi-a-roma.test.ts — il giorno è quello di Roma anche quando a UTC è ancora ieri. */
import { describe, expect, it } from "vitest";
import { oggiARoma, piuGiorni } from "./oggi-a-roma";

describe("oggiARoma", () => {
  it.each([
    ["d'inverno, mezz'ora dopo la mezzanotte di Roma", "2026-12-23T23:30:00Z", "2026-12-24"],
    ["d'inverno, mezz'ora prima della mezzanotte di Roma", "2026-12-23T22:30:00Z", "2026-12-23"],
    ["d'estate, all'una e mezza di Roma", "2026-07-14T23:30:00Z", "2026-07-15"],
    ["a mezzogiorno", "2026-12-24T11:00:00Z", "2026-12-24"],
  ])("%s", (_quando, istante, atteso) => {
    expect(oggiARoma(new Date(istante))).toBe(atteso);
  });
});

describe("piuGiorni", () => {
  it.each([
    ["sono sempre giorni di calendario, anche se in mezzo cambia l'ora", "2027-02-10", 60, "2027-04-11"],
    ["passa l'anno", "2026-12-25", 60, "2027-02-23"],
  ])("%s", (_quando, giorno, giorni, atteso) => {
    expect(piuGiorni(giorno, giorni)).toBe(atteso);
  });
});
