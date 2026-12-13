import { redirect } from "next/navigation";
import { indirizzoSezione } from "@/lib/rinvio-sezione";

/**
 * /tassonomie — indirizzo vecchio. Navigazione A + C (Enzo, 2026-12-07): la vista è una sezione interna
 * della sua pagina madre (lib/rinvio-sezione.ts); l'indirizzo resta valido e porta lì.
 */
export default async function Rinvio({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(indirizzoSezione("/tassonomie", await searchParams));
}
