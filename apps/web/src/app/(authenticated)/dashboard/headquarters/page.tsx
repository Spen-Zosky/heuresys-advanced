"use client";

/**
 * /dashboard/headquarters — la Sede Centrale dei Contesti (Enzo, 2026-12-07: «tutto tranne le filiali»).
 * Le unità che non sono rete delle filiali, con la sezione Risorse Umane del loro perimetro e le sedi
 * registrate: vedi components/cruscotto-unita.tsx.
 */
import { CruscottoUnita } from "@/components/cruscotto-unita";

export default function Pagina() {
  return <CruscottoUnita tipo="sede" />;
}
