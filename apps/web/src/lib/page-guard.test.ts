import { describe, expect, it } from "vitest";
import { chiaviNomePaginaNegata, pageVerdict, routeContains, type RouteAccess } from "./page-guard";

const ROUTES: RouteAccess[] = [
  { route: "/me", allowed: true },
  { route: "/users", allowed: false },
  { route: "/admin/roles", allowed: false },
  { route: "/admin/mfa-policy", allowed: true },
  { route: "/analytics/skills", allowed: true },
  { route: "/analytics/skills-by-category", allowed: false },
  { route: "/system-health", allowed: false },
  { route: "/system-health", allowed: true },
  { route: "/analytics/compensation", allowed: false },
];

describe("routeContains", () => {
  it("rispetta il confine di segmento", () => {
    expect(routeContains("/analytics/skills", "/analytics/skills")).toBe(true);
    expect(routeContains("/analytics/skills", "/analytics/skills/x")).toBe(true);
    expect(routeContains("/analytics/skills", "/analytics/skills-by-category")).toBe(false);
    expect(routeContains("/", "/me")).toBe(false);
  });
});

describe("pageVerdict", () => {
  it("apre una pagina del proprio menu e le sue sotto-pagine", () => {
    expect(pageVerdict("/me", ROUTES).kind).toBe("allowed");
    expect(pageVerdict("/me/security", ROUTES).kind).toBe("allowed");
  });

  it("nega una pagina del registro che non spetta, anche nel dettaglio", () => {
    expect(pageVerdict("/users", ROUTES)).toEqual({ kind: "denied", route: "/users" });
    expect(pageVerdict("/users/0000-1111", ROUTES)).toEqual({ kind: "denied", route: "/users" });
  });

  it("vince la rotta più lunga", () => {
    expect(pageVerdict("/analytics/skills-by-category", ROUTES).kind).toBe("denied");
    expect(pageVerdict("/analytics/skills", ROUTES).kind).toBe("allowed");
  });

  it("basta una riga aperta per la stessa rotta", () => {
    expect(pageVerdict("/system-health", ROUTES).kind).toBe("allowed");
  });

  it("tratta la barra finale come la stessa pagina (D-25)", () => {
    expect(pageVerdict("/admin/mfa-policy/", ROUTES).kind).toBe("allowed");
    expect(pageVerdict("/admin/roles/", ROUTES).kind).toBe("denied");
  });

  it("una pagina senza riga propria non segue più una «principale» (navigazione A + C, 7/12)", () => {
    // Le schede scritte a mano di S1009 non esistono più: ogni scheda è una voce con la sua riga.
    expect(pageVerdict("/compensation-intelligence", ROUTES)).toEqual({ kind: "allowed", route: null });
    expect(pageVerdict("/analytics/compensation", ROUTES)).toEqual({ kind: "denied", route: "/analytics/compensation" });
  });

  it("lascia aperto ciò che il registro non conosce", () => {
    expect(pageVerdict("/qualcosa-di-nuovo", ROUTES)).toEqual({ kind: "allowed", route: null });
  });
});

// Forense 23/11/2026: K29 (il diniego nomina la pagina sbagliata).
describe("chiaviNomePaginaNegata (K29)", () => {
  it("una pagina negata si nomina con la propria voce", () => {
    const v = pageVerdict("/admin/roles", ROUTES);
    expect(chiaviNomePaginaNegata("/admin/roles", v)).toEqual(["shell:nav.voci.admin_roles"]);
  });

  it("la rotta del verdetto vale ancora quando contiene la pagina richiesta (dettaglio di una pagina negata)", () => {
    const v = pageVerdict("/users/0000-1111", ROUTES);
    expect(chiaviNomePaginaNegata("/users/0000-1111", v)).toEqual([
      "shell:nav.voci.users_0000-1111",
      "shell:nav.voci.users",
    ]);
  });
});
