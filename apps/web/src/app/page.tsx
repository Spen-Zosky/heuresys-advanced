/**
 * Landing pubblica di heuresys.com: componente del server per il titolo, la descrizione e le anteprime
 * di condivisione nella lingua del visitatore (cookie NEXT_LOCALE, stessa regola del layout radice);
 * la pagina vera è il componente del browser in components/landing/pagina-landing.tsx.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import PaginaLanding from "@/components/landing/pagina-landing";
import { interTesto } from "@/components/landing/caratteri";
import { COOKIE_LINGUA, linguaDa } from "@/lib/lingua";
import it from "@/locales/it/landing.json";
import en from "@/locales/en/landing.json";

const SITO = "https://www.heuresys.com";

export async function generateMetadata(): Promise<Metadata> {
  const lingua = linguaDa((await cookies()).get(COOKIE_LINGUA)?.value);
  const { title, description } = (lingua === "en" ? en : it).meta;
  return {
    metadataBase: new URL(SITO),
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      url: "/",
      siteName: "Heuresys",
      title,
      description,
      locale: lingua === "en" ? "en_US" : "it_IT",
      alternateLocale: lingua === "en" ? ["it_IT"] : ["en_US"],
    },
    twitter: { card: "summary", title, description },
  };
}

export default function HomePage() {
  // Il main lo apre la pagina, non il componente (K03). La pila del design system comincia con «Exo 2»,
  // caricato qui solo per il logo: il testo della landing resta in Inter.
  return (
    <main data-testid="landing-page" className="min-h-screen bg-background text-foreground" style={{ fontFamily: interTesto.style.fontFamily }}>
      <PaginaLanding />
    </main>
  );
}
