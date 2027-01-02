/**
 * apps/web/src/lib/esporta-tabella.ts — il file CSV di una tabella («Esporta»).
 * Punto e virgola in italiano (è ciò che Excel si aspetta), virgola in inglese; BOM per gli accenti.
 */

/** Il testo di una cella su una riga sola. */
export function pulisci(s: string): string {
  return s.replace(/\s+/gu, " ").trim();
}

/** Come in `apps/api/src/modules/analytics/csv.ts` (F-004): una cella non diventa mai una formula. */
function cella(s: string): string {
  const formula = /^[=+@\t\r]/u.test(s) || (s.startsWith("-") && !/^-[\d.,]+( ?[%€])?$/u.test(s));
  // Anche dopo un possibile separatore dentro la cella: letta con un separatore diverso, quella
  // parte diventerebbe una cella a sé.
  const interno = s.replace(/([;,|\t][\s"]*)(?=[=+@-])/gu, "$1'");
  const v = formula ? `'${interno}` : interno;
  // Sempre tra virgolette: chi apre il file con un separatore diverso non deve poter spezzare una
  // cella e trovarsi una formula all'inizio del pezzo che segue.
  return `"${v.replace(/"/gu, '""')}"`;
}

export function testoCsv(righe: readonly (readonly string[])[], lingua: string | undefined): string {
  const separatore = (lingua ?? "it").startsWith("it") ? ";" : ",";
  return "\uFEFF" + righe.map((r) => r.map(cella).join(separatore)).join("\r\n") + "\r\n";
}

export function nomeFile(titolo: string, quando: Date): string {
  const base = titolo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-+|-+$/gu, "");
  const giorno = `${quando.getFullYear()}-${String(quando.getMonth() + 1).padStart(2, "0")}-${String(quando.getDate()).padStart(2, "0")}`;
  return `${base || "tabella"}_${giorno}.csv`;
}

export function scaricaCsv(nome: string, testo: string): void {
  const url = URL.createObjectURL(new Blob([testo], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}
