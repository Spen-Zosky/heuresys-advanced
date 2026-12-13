/**
 * apps/web/src/lib/stile-schede-interne.ts — l'aspetto delle schede INTERNE di una pagina.
 *
 * Navigazione A + C (Enzo, 2026-12-07): in cima a una pagina c'è la riga delle schede del
 * sottogruppo, sottolineata, che porta ad ALTRE pagine (components/navigazione-pagina.tsx).
 * Le schede che cambiano vista DENTRO la stessa pagina devono vedersi diverse, altrimenti si
 * leggono due righe uguali una sotto l'altra e non si capisce quale porta via (il difetto visto
 * in «Il mio spazio»). Le schede interne hanno quindi un aspetto solo, quello delle Tabs di
 * @heuresys/ui usate da components/schede-pagina.tsx: una pillola grigia con la scheda scelta in
 * rilievo. I componenti che disegnano a mano i propri pulsanti usano queste due classi; la prova
 * stile-schede-interne.test.ts rifiuta una scheda interna sottolineata fuori dalla riga di navigazione.
 */
export const LISTA_SCHEDE_INTERNE =
  "inline-flex h-auto max-w-full flex-wrap items-center justify-start gap-1 rounded-md bg-muted p-1 text-muted-foreground";

export function schedaInterna(attiva: boolean): string {
  return [
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium transition-all",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    attiva ? "bg-background text-foreground shadow" : "hover:text-foreground",
  ].join(" ");
}
