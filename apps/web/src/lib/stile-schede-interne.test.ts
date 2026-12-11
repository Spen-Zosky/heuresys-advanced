import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { schedaInterna } from "./stile-schede-interne";

const SRC = join(__dirname, "..");
// La sola riga sottolineata ammessa è quella delle schede del sottogruppo, che porta ad altre pagine.
const AMMESSI = new Set(["components/navigazione-pagina.tsx"]);

function sorgenti(dir: string, out: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) sorgenti(p, out);
    else if (p.endsWith(".tsx") && !p.endsWith(".test.tsx")) out.push(p);
  }
  return out;
}

describe("schede interne di una pagina", () => {
  it("nessuna scheda interna è sottolineata come la riga che porta ad altre pagine", () => {
    const colpevoli = sorgenti(SRC)
      .map((p) => relative(SRC, p).split("\\").join("/"))
      .filter((r) => !AMMESSI.has(r))
      .filter((r) => /border-b-2[^"`]*border-(primary|transparent)|border-(primary|transparent)[^"`]*border-b-2/.test(readFileSync(join(SRC, r), "utf8")));
    expect(colpevoli).toEqual([]);
  });

  it("la scheda scelta è in rilievo e le altre no", () => {
    expect(schedaInterna(true)).toContain("bg-background");
    expect(schedaInterna(false)).not.toContain("bg-background");
  });
});
