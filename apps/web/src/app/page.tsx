"use client";
/**
 * Landing pubblica di heuresys.com, riscritta il 13/12/2026 sullo stato reale della piattaforma
 * (thread «Riscrivere la landing page di Heuresys»; testi approvati da Enzo nel documento
 * «Nuova landing page di Heuresys: struttura e testi»). Hero divisa (variante B scelta da Enzo):
 * a sinistra il logo ufficiale, il titolo e le azioni; a destra lo schema animato degli agenti.
 * Nessun dato di un tenant: è una pagina pubblica.
 */
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Button, Card, CardContent, HeaderLanguageSwitcher } from "@heuresys/ui";
import LeadForm from "@/components/lead-form";
import SchemaAgenti from "@/components/landing/schema-agenti";
import { BLU_LOGO, Marchio, MarchioInTesto } from "@/components/landing/marchio";
import { setLocale } from "@/lib/i18n";

const PASSI = ["know", "decide", "align"] as const;
const AGENTI = ["mirror", "assistant", "signals", "library", "confirm"] as const;
const FIDUCIA = ["numbers", "fairness", "journal", "permissions", "italy"] as const;
const MODELLO = ["catalogs", "references"] as const;
const PUBBLICO = ["hr", "unit", "everyone"] as const;
const VIOLA = "#a855f7";
/**
 * Il carattere del testo resta quello di sempre: la pila del design system comincia con «Exo 2», che il
 * sito non carica; qui Exo 2 è caricato solo per il logo, e senza questa riga lo prenderebbe tutto il testo.
 */
const CARATTERE_TESTO = "[font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif]";

function Sezione({ id, titolo, intro, children }: { id: string; titolo: string; intro?: string; children: React.ReactNode }) {
  return (
    <section data-testid={`landing-${id}`} aria-labelledby={`titolo-${id}`} className="mx-auto max-w-6xl px-6 py-14">
      <h2 id={`titolo-${id}`} className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">{titolo}</h2>
      {intro ? <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">{intro}</p> : null}
      <div className="mt-8">{children}</div>
    </section>
  );
}

function Scheda({ titolo, testo, testid }: { titolo: string; testo: string; testid?: string }) {
  return (
    <Card data-testid={testid} className="h-full">
      <CardContent className="space-y-2 p-6">
        <h3 className="font-medium">{titolo}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{testo}</p>
      </CardContent>
    </Card>
  );
}

export default function HomePage() {
  const { t, i18n } = useTranslation("landing");
  const lingua = i18n.language === "en" ? "EN" : "IT";
  const cambiaLingua = () => setLocale(i18n.language === "en" ? "it" : "en");

  return (
    <main data-testid="landing-page" className={`min-h-screen bg-background text-foreground ${CARATTERE_TESTO}`}>
      <header className="mx-auto flex max-w-6xl items-center justify-end gap-4 px-6 py-5">
        <HeaderLanguageSwitcher language={lingua} onToggleLanguage={cambiaLingua} label={(l) => t("nav.language", { lang: l })} />
        <Link href="/login" data-testid="landing-login" className="text-sm text-muted-foreground hover:text-foreground">{t("nav.login")}</Link>
        <a href="#demo" className="max-sm:hidden"><Button size="sm">{t("nav.cta")}</Button></a>
      </header>

      <section data-testid="landing-hero" className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-6 pb-14 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <Marchio px={84} fluid="clamp(60px, 7vw, 84px)" className="-ml-1" />
          <h1 className="mt-6 text-3xl font-semibold leading-tight tracking-tight sm:text-[42px]">{t("hero.title")}</h1>
          <p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">{t("hero.subtitle")}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#demo"><Button size="lg" data-testid="hero-cta">{t("hero.cta")}</Button></a>
            <Link href="/login"><Button size="lg" variant="outline">{t("hero.login")}</Button></Link>
          </div>
          <ul data-testid="landing-trust-list" className="mt-8 space-y-2.5 text-sm text-muted-foreground">
            {(["sources", "human", "italy"] as const).map((k) => (
              <li key={k} className="flex items-center gap-2.5">
                <span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-[#34d3dc]" />
                <span>
                  <strong className="font-medium text-foreground">{t(`hero.trust.${k}Strong`)}</strong>
                  {/^[,.;:]/.test(t(`hero.trust.${k}`)) ? "" : " "}
                  {t(`hero.trust.${k}`)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <SchemaAgenti />
      </section>

      <section data-testid="landing-claim" className="mx-auto max-w-4xl px-6 pt-4 pb-10 text-center">
        <p className="text-[28px] font-semibold leading-snug sm:text-[34px]" style={{ color: VIOLA }}>{t("claim.line1")}</p>
        <p className="mt-2 text-xl font-semibold leading-snug sm:text-[26px]" style={{ color: BLU_LOGO }}>
          {t("claim.line2")}
          <br />
          <MarchioInTesto /> {t("claim.line3")}
        </p>
      </section>

      <section data-testid="landing-steps" className="mx-auto max-w-6xl px-6 py-10">
        <ol className="grid gap-4 md:grid-cols-3">
          {PASSI.map((k, i) => (
            <li key={k}>
              <Card className="h-full">
                <CardContent className="space-y-2 p-6">
                  <p aria-hidden="true" className="text-sm font-semibold text-primary">{i + 1}</p>
                  <h2 className="text-lg font-medium">{t(`steps.${k}.title`)}</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">{t(`steps.${k}.body`)}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <Sezione id="agents" titolo={t("agents.title")} intro={t("agents.intro")}>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {AGENTI.map((k) => <Scheda key={k} titolo={t(`agents.${k}.title`)} testo={t(`agents.${k}.body`)} />)}
        </div>
      </Sezione>

      <Sezione id="trust" titolo={t("trust.title")}>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FIDUCIA.map((k) => <Scheda key={k} titolo={t(`trust.${k}.title`)} testo={t(`trust.${k}.body`)} />)}
        </div>
      </Sezione>

      <Sezione id="model" titolo={t("model.title")}>
        <div className="grid gap-4 md:grid-cols-2">
          {MODELLO.map((k) => <Scheda key={k} titolo={t(`model.${k}.title`)} testo={t(`model.${k}.body`)} />)}
        </div>
      </Sezione>

      <Sezione id="audience" titolo={t("audience.title")}>
        <div className="grid gap-4 md:grid-cols-3">
          {PUBBLICO.map((k) => <Scheda key={k} titolo={t(`audience.${k}.title`)} testo={t(`audience.${k}.body`)} />)}
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-muted-foreground">{t("audience.note")}</p>
      </Sezione>

      <Sezione id="alongside" titolo={t("alongside.title")} intro={t("alongside.body")}>
        <Card className="mx-auto max-w-3xl border-primary/40">
          <CardContent className="space-y-2 p-6 text-center">
            <h3 className="font-medium">{t("alongside.vendorTitle")}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("alongside.vendorBody")}</p>
          </CardContent>
        </Card>
      </Sezione>

      <section id="demo" data-testid="landing-demo" aria-labelledby="titolo-demo" className="mx-auto max-w-2xl px-6 py-16">
        <h2 id="titolo-demo" className="text-center text-2xl font-semibold sm:text-3xl">{t("demo.title")}</h2>
        <p className="mx-auto mt-2 mb-6 max-w-xl text-center text-muted-foreground">{t("demo.subtitle")}</p>
        <LeadForm />
      </section>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        <p><MarchioInTesto /> — {t("footerHome.tagline")}</p>
        <p className="mt-2">
          <Link href="/whistleblowing" data-testid="landing-footer-whistleblowing" className="underline underline-offset-2 hover:text-foreground">
            {t("footer.whistleblowing")}
          </Link>
          <span aria-hidden="true" className="mx-2">·</span>
          <Link href="/accessibilita" data-testid="landing-footer-accessibility" className="underline underline-offset-2 hover:text-foreground">
            {t("footer.accessibility")}
          </Link>
          <span aria-hidden="true" className="mx-2">·</span>
          <Link href="/privacy" data-testid="landing-footer-privacy" className="underline underline-offset-2 hover:text-foreground">
            {t("footerHome.privacy")}
          </Link>
        </p>
      </footer>
    </main>
  );
}
