/**
 * apps/api/src/lib/equita/pubblica.ts — ciò che di un controllo di equità già salvato si può far
 * uscire (E12, F6b, metodo 1.1.0). Le righe salvate col metodo 1.0.0 portano, per gruppo, persone e
 * favorevoli: con quei conteggi un gruppo piccolo si ricava per differenza. In lettura ogni gruppo
 * torna a nome, quota a percentuale intera e confrontato; la quota resta solo se i gruppi confrontati
 * sono almeno due. Le persone escono una volta, sul totale. Un testo che non è JSON passa com'è.
 */
interface GruppoSalvato { gruppo?: unknown; persone?: unknown; quota?: unknown; confrontato?: unknown }

export function gruppiPubblicabili(testo: string): string {
  let v: unknown;
  try { v = JSON.parse(testo); } catch { return testo; }
  if (!v || typeof v !== "object" || !Array.isArray((v as { gruppi?: unknown }).gruppi)) return testo;
  const o = v as { tratto?: unknown; persone?: unknown; gruppi: GruppoSalvato[] };
  const confrontati = o.gruppi.filter((g) => g.confrontato === true && typeof g.quota === "number").length;
  const gruppi = o.gruppi.map((g) => {
    const quota = confrontati >= 2 && g.confrontato === true && typeof g.quota === "number" ? Math.round(g.quota * 100) / 100 : null;
    return { gruppo: String(g.gruppo), quota, confrontato: quota !== null };
  });
  const persone = typeof o.persone === "number"
    ? o.persone
    : o.gruppi.reduce((a, g) => a + (typeof g.persone === "number" ? g.persone : 0), 0);
  return JSON.stringify({ tratto: o.tratto, persone, gruppi });
}
