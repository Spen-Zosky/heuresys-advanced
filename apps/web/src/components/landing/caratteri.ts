/**
 * I caratteri della landing, caricati con next/font. Modulo senza altri import: lo importa anche
 * app/page.tsx, che è un componente del server, e non deve trascinare @heuresys/ui nel grafo del server
 * (il 13/12/2026 farlo ha esaurito la memoria di next build in CI).
 */
import { Exo_2, Inter } from "next/font/google";

/** Exo 2 700: solo per il logo. */
export const exo2 = Exo_2({ subsets: ["latin"], weight: ["700"], display: "swap" });
/** Il carattere del testo della landing (Inter, quello delle prove approvate da Enzo), servito dal sito. */
export const interTesto = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });
