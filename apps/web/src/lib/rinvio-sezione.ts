/**
 * apps/web/src/lib/rinvio-sezione.ts — i vecchi indirizzi delle tre schede senza voce.
 *
 * Navigazione A + C (Enzo, 2026-12-07): /tassonomie, /gaps e /kpis sono diventate sezioni interne
 * della loro pagina madre. Gli indirizzi restano validi (preferiti, collegamenti salvati, rimandi
 * dell'assistente): portano alla madre con la sezione giusta e con i parametri che avevano.
 */
export const RINVII_SEZIONE: Readonly<Record<string, { madre: string; sezione: string }>> = {
  "/tassonomie": { madre: "/skill-taxonomy", sezione: "navigatore" },
  "/gaps": { madre: "/insights/skill-gap", sezione: "lacune" },
  "/kpis": { madre: "/admin/catalogo-kpi", sezione: "indicatori" },
};

/** L'indirizzo della madre con la sezione e i parametri dell'indirizzo vecchio. */
export function indirizzoSezione(vecchio: string, parametri: Readonly<Record<string, string | string[] | undefined>>): string {
  const r = RINVII_SEZIONE[vecchio];
  if (!r) return vecchio;
  const p = new URLSearchParams();
  p.set("sezione", r.sezione);
  for (const [k, v] of Object.entries(parametri)) {
    if (k === "sezione") continue;
    if (typeof v === "string") p.set(k, v);
    else if (Array.isArray(v)) for (const x of v) p.append(k, x);
  }
  return `${r.madre}?${p.toString()}`;
}
