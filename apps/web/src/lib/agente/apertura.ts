/**
 * apps/web/src/lib/agente/apertura.ts — la scorciatoia e lo stato del pulsante dell'assistente
 * (richiesta di Enzo del 2026-12-07). La scorciatoia è Ctrl+J (⌘J sul Mac): Ctrl+K è già la ricerca
 * dei comandi dell'intestazione.
 */

type Tasto = { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean };

/** Vero per Ctrl+J o ⌘J, senza Alt né Maiuscolo. */
export function eScorciatoiaAssistente(e: Tasto): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "j";
}

/** La scorciatoia come la legge la persona: «⌘J» sul Mac, «Ctrl J» altrove. */
export function etichettaScorciatoia(piattaforma: string): string {
  return /mac|iphone|ipad/i.test(piattaforma) ? "⌘J" : "Ctrl J";
}

export type StatoPulsante = "riposo" | "lavoro" | "decisione";

/** Lo stato del pulsante: una decisione che aspetta la persona prevale sul lavoro in corso. */
export function statoPulsante(inCorso: boolean, decisioneInAttesa: boolean): StatoPulsante {
  if (decisioneInAttesa) return "decisione";
  return inCorso ? "lavoro" : "riposo";
}
