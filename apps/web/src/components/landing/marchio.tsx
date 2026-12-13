/**
 * Il logo ufficiale nella landing pubblica: Exo 2 700 per tutte le lettere, corpo nel blu del logo
 * (#2563EB = hsl(221, 83%, 53%)) e «y» viola #a855f7 (file ufficiale
 * ux-design/heuresys_uxix_brand_identity_bundle_v1/assets/logo/heuresys-wordmark.svg; Enzo 13/12/2026:
 * «quello giusto ha anche la y in grassetto»). Usa HeuresysWordmark di @heuresys/ui in variante «brand»
 * (y a 700) e carica Exo 2 con next/font, che il resto del sito non carica.
 */
import { Exo_2, Inter } from "next/font/google";
import { HeuresysWordmark } from "@heuresys/ui";

const exo2 = Exo_2({ subsets: ["latin"], weight: ["700"], display: "swap" });
export const BLU_LOGO = "#2563EB";

export function Marchio({ px, fluid, as = "span", className }: { px: number; fluid?: string; as?: "span" | "h1" | "p"; className?: string }) {
  return (
    <HeuresysWordmark
      variant="brand"
      size={px}
      as={as}
      className={className}
      style={{ color: BLU_LOGO, fontFamily: exo2.style.fontFamily, fontWeight: 700, ...(fluid ? { fontSize: fluid } : {}) }}
    />
  );
}

/** «heuresys» dentro una frase: a 1,16 em sembra della stessa misura del testo intorno (Enzo 13/12/2026). */
export function MarchioInTesto() {
  return (
    <span
      className="whitespace-nowrap"
      style={{ fontFamily: exo2.style.fontFamily, fontWeight: 700, fontSize: "1.16em", color: BLU_LOGO }}
    >
      heures<span style={{ color: "#a855f7" }}>y</span>s
    </span>
  );
}

/** Il carattere del testo della landing (Inter, quello delle prove approvate da Enzo), servito dal sito. */
export const interTesto = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });
