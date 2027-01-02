import type { ReactNode } from "react";
import { PaginaSpenta } from "@/components/pagina-spenta";

/** Giro 1 del ragionamento (8/12/2026): le pagine dei giudizi spenti dicono perché, senza numeri. */
export default function LayoutGiudiziSpenti({ children }: { children: ReactNode }) {
  return <PaginaSpenta>{children}</PaginaSpenta>;
}
