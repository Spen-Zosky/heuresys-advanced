/**
 * apps/web/src/lib/agente/apertura.ts — come si apre l'assistente da qualunque punto della pagina
 * (richiesta di Enzo del 2026-12-07: un pulsante che dica «strumento potente», più una barra
 * «Chiedi all'assistente» nell'intestazione).
 *
 * L'intestazione e la finestra dell'assistente sono montate in due rami diversi del layout: la barra
 * chiede l'apertura con un evento del browser, la finestra lo ascolta. La scorciatoia è Ctrl+J (⌘J
 * sul Mac): Ctrl+K è già la ricerca dei comandi dell'intestazione.
 */
export const EVENTO_APRI_ASSISTENTE = "heuresys:apri-assistente";

/** Chiede alla finestra dell'assistente di aprirsi con il campo della domanda pronto. */
export function chiediAperturaAssistente(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENTO_APRI_ASSISTENTE));
}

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
