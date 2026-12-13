"use client";

import { StatoSpento } from "@/components/stato-pagina";

/**
 * Rischio & Successione. Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026): il rischio
 * di uscita calcolato e la prontezza calcolata sono SPENTI per tutti (`GIUDIZI_SPENTI`), e
 * `/v1/me/risk` risponde 410. La scheda dice perché invece di mostrare un errore. La versione che
 * mostrava i due punteggi si recupera con `git show 18b1f30:<questo file>` quando un giudizio
 * torna acceso dopo la prova sui dati (giro 5).
 */
export function RiskTab() {
  return (
    <div className="space-y-6" data-testid="career-risk">
      <StatoSpento giudizio="RISCHIO_USCITA" livelloTitolo="h2" testId="career-flight-risk-spento" />
      <StatoSpento giudizio="PRONTEZZA_CALCOLATA" livelloTitolo="h2" testId="career-readiness-spento" />
    </div>
  );
}
