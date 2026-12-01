/**
 * apps/api/src/modules/assistant-knowledge/domande.ts — come una domanda diventa generica prima di
 * entrare nel registro delle strade (ADR-0065 D11 livello 4, piano del RAG voce R3b). Funzioni pure.
 *
 * LA REGOLA. Nel registro non entra niente che dica chi ha chiesto o di chi si parlava: si tolgono
 * le parole con cifre (importi, date, matricole, codici), con «@», «/» o «:» (posta, indirizzi,
 * percorsi), le parole con una maiuscola dopo la prima (nomi propri, nomi delle unità), e ogni
 * parola che sia il nome o il cognome di una persona del tenant, anche scritta in minuscolo.
 * Ciò che resta sono parole comuni del mestiere. Se resta meno di due parole, non si salva niente:
 * una domanda troppo corta non serve al raggruppamento e rischia di essere solo un nome.
 */

const MAX_DOMANDA = 300;

/** Le lettere senza accenti, per confrontare «Niccolò» con «niccolo». */
export const senzaAccenti = (s: string): string => s.normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** La forma con cui si confrontano due parole: minuscola, senza accenti, senza apostrofi in coda. */
export const chiave = (s: string): string => senzaAccenti(s).toLowerCase().replace(/['’]+$/u, "");

const LETTERA = /\p{L}/u;
/** Toglie ciò che non è lettera in testa e ciò che non è lettera né apostrofo in coda, senza regex ripetute (CodeQL). */
function spunta(p: string): string {
  const c = [...p];
  let i = 0;
  while (i < c.length && !LETTERA.test(c[i]!)) i++;
  let j = c.length;
  while (j > i && !LETTERA.test(c[j - 1]!) && c[j - 1] !== "'" && c[j - 1] !== "’") j--;
  return c.slice(i, j).join("");
}

/**
 * La domanda resa generica, o null. `nomi` sono nomi e cognomi delle persone del tenant già in
 * forma `chiave` (anche le singole parole di un cognome composto).
 */
export function rendiGenerica(domanda: string, nomi: ReadonlySet<string>): string | null {
  const parole = domanda
    // caratteri di controllo e invisibili via: in JSON diventerebbero \u0001, con cifre
    .replace(/[\p{C}]/gu, " ")
    .replace(/[“”«»"`]/gu, " ")
    .split(/\s+/u)
    .map(spunta)
    .filter(Boolean);
  const tenute: string[] = [];
  parole.forEach((p, i) => {
    if (/[0-9@/:\\#_=+<>|]/u.test(p)) return;
    if (i > 0 && /\p{Lu}/u.test(p)) return;
    if (/\p{Lu}.*\p{Lu}/u.test(p)) return; // sigle e nomi in maiuscolo, anche in testa
    const k = chiave(p);
    if (nomi.has(k)) return;
    // un nome dentro una parola composta (D'Angelo, dell'Orto, mario.rossi, mario-rossi):
    // si guarda ogni pezzo fra apostrofi, punti, trattini e virgole
    if (k.split(/['’.,-]+/u).some((x) => x && nomi.has(x))) return;
    tenute.push(p.toLowerCase());
  });
  if (tenute.length < 2) return null;
  const testo = tenute.join(" ");
  const tagliata = testo.length > MAX_DOMANDA ? testo.slice(0, MAX_DOMANDA).replace(/\s+\S*$/u, "") : testo;
  // dopo il taglio deve restare una domanda di almeno due parole, come vuole il CHECK di 000552
  return tagliata.split(" ").length >= 2 ? tagliata : null;
}

/** Le parole di nomi e cognomi, in forma `chiave`, comprese le parti dei nomi composti. */
export function paroleDeiNomi(nomi: Iterable<string | null>): Set<string> {
  const out = new Set<string>();
  for (const n of nomi) {
    if (!n) continue;
    for (const p of n.split(/[\s-]+/u)) {
      const k = chiave(p);
      if (k.length >= 2) out.add(k);
      const dopo = k.split(/['’]/u).pop();
      if (dopo && dopo.length >= 2) out.add(dopo);
    }
  }
  return out;
}

/**
 * Il percorso di una pagina ridotto a modello: senza query, i segmenti che sono identificativi
 * (uuid, numeri, codici con cifre) diventano `:id`. Null se il percorso non è riconoscibile.
 */
export function paginaModello(percorso: string | undefined): string | null {
  if (!percorso) return null;
  const senzaQuery = percorso.split(/[?#]/u)[0] ?? "";
  if (!senzaQuery.startsWith("/")) return null;
  const segmenti = senzaQuery
    .split("/")
    .filter(Boolean)
    .map((s) => (/[0-9]/u.test(s) || s.length > 40 ? ":id" : s.toLowerCase()));
  const p = `/${segmenti.join("/")}`;
  return /^\/[a-z0-9/_:.[\]-]*$/u.test(p) && p.length <= 200 ? p : null;
}

/** Il lunedì della settimana di `d`, come AAAA-MM-GG (UTC). */
export function lunedi(d: Date): string {
  const g = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = g.getUTCDay() || 7;
  g.setUTCDate(g.getUTCDate() - (dow - 1));
  return g.toISOString().slice(0, 10);
}
