"use client";

/**
 * apps/web/src/components/pagina-spenta.tsx
 *
 * Giro 1 del ragionamento (decisione di Enzo dell'8/12/2026, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md, voce G1-5): una pagina che esiste solo
 * per un giudizio SPENTO non mostra più i suoi numeri. Il layout della cartella la sostituisce con
 * questo stato, che legge il giudizio dalla fonte unica (`giudizioSpentoDellaPagina`). Il codice
 * della pagina resta com'è: riaccendere il giudizio è togliere la sua riga da `GIUDIZI_SPENTI`, e
 * allora il layout lascia passare la pagina.
 */

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { giudizioSpentoDellaPagina } from "@heuresys/shared";
import { StatoSpento } from "@/components/stato-pagina";

export function PaginaSpenta({ children }: { children: ReactNode }) {
  const percorso = usePathname();
  const giudizio = giudizioSpentoDellaPagina(percorso);
  if (!giudizio) return <>{children}</>;
  return (
    <div data-testid="pagina-spenta" className="mx-auto max-w-3xl px-6 py-10">
      <StatoSpento giudizio={giudizio.id} livelloTitolo="h1" />
    </div>
  );
}
