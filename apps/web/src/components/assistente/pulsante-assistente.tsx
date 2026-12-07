"use client";

/**
 * apps/web/src/components/assistente/pulsante-assistente.tsx — il pulsante dell'assistente e la barra
 * «Chiedi all'assistente» dell'intestazione (richiesta di Enzo del 2026-12-07: il fumetto di prima
 * era «troppo anonimo e poco visibile»; proposta A + C con l'icona delle scintille).
 *
 * Il pulsante è una pillola luminosa in basso a destra con il nome e tre stati: a riposo, al lavoro
 * (l'icona e l'alone si animano, solo se il sistema non chiede movimento ridotto) e una decisione che
 * aspetta la persona (contorno e distintivo ambra). Sul telefono resta il solo cerchio con l'icona.
 * La barra sta nell'intestazione sugli schermi larghi e apre la stessa finestra. Componenti di questa
 * applicazione: le parole vengono dalle traduzioni e l'apertura da `lib/agente/apertura.ts`.
 */
import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { chiediAperturaAssistente, etichettaScorciatoia, type StatoPulsante } from "@/lib/agente/apertura";

const nessunCambio = () => () => {};

/** La scorciatoia scritta per la piattaforma della persona; sul server non si scrive niente. */
function useScorciatoia(): string {
  const piattaforma = useSyncExternalStore(nessunCambio, () => navigator.platform, () => null);
  return piattaforma === null ? "" : etichettaScorciatoia(piattaforma);
}

const SFONDO = "bg-[linear-gradient(135deg,#3b6fd8_0%,#5b4fd6_55%,#8a45d6_100%)]";

export function PulsanteAssistente({
  aperto,
  stato,
  onToggle,
}: {
  aperto: boolean;
  stato: StatoPulsante;
  onToggle: () => void;
}) {
  const { t } = useTranslation("common");
  const scorciatoia = useScorciatoia();
  const testo =
    stato === "decisione" ? t("agente.pulsante.decisione") : stato === "lavoro" ? t("agente.pulsante.lavoro") : t("agente.pulsante.chiedi");
  const nome = stato === "riposo" ? testo : `${t("agente.pulsante.chiedi")}, ${testo}`;
  return (
    <button
      type="button"
      data-testid="agente-launcher"
      data-stato={stato}
      aria-label={nome}
      aria-expanded={aperto}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+J Meta+J"
      title={scorciatoia ? `${t("agente.pulsante.chiedi")} (${scorciatoia})` : t("agente.pulsante.chiedi")}
      onClick={onToggle}
      className={[
        "group fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-full text-white",
        "w-12 justify-center sm:w-auto sm:justify-start sm:pl-3 sm:pr-4",
        SFONDO,
        "shadow-[0_10px_30px_-8px_rgba(91,79,214,0.75)] transition-transform",
        "hover:-translate-y-0.5 hover:shadow-[0_14px_36px_-8px_rgba(91,79,214,0.9)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        stato === "decisione" ? "ring-2 ring-amber-400" : "ring-1 ring-white/25",
      ].join(" ")}
    >
      {stato !== "riposo" && (
        <span
          aria-hidden
          data-testid="agente-launcher-busy"
          className={`pointer-events-none absolute inset-0 rounded-full motion-safe:animate-ping motion-reduce:hidden ${stato === "decisione" ? "bg-amber-400/25" : "bg-white/20"}`}
        />
      )}
      <Sparkles aria-hidden className={`relative h-5 w-5 shrink-0 ${stato === "lavoro" ? "motion-safe:animate-spin [animation-duration:2.4s]" : ""}`} />
      <span className="relative hidden whitespace-nowrap text-sm font-semibold sm:inline">{testo}</span>
      {stato === "riposo" && scorciatoia && (
        <kbd className="relative hidden rounded border border-white/30 bg-white/15 px-1.5 py-0.5 font-sans text-[11px] font-medium sm:inline">
          {scorciatoia}
        </kbd>
      )}
      {stato === "decisione" && (
        <span
          aria-hidden
          className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-amber-400 px-1 text-[11px] font-bold text-black"
        >
          1
        </span>
      )}
    </button>
  );
}

/** La barra dell'intestazione: invita a chiedere senza cercare il pulsante. Solo su schermi larghi. */
export function BarraChiediAssistente() {
  const { t } = useTranslation("common");
  const scorciatoia = useScorciatoia();
  return (
    <button
      type="button"
      data-testid="agente-barra-chiedi"
      aria-keyshortcuts="Control+J Meta+J"
      onClick={chiediAperturaAssistente}
      className="ml-2 hidden h-9 w-80 items-center gap-2 rounded-full border border-primary/40 bg-[linear-gradient(90deg,rgba(59,111,216,0.10),rgba(138,69,214,0.10))] px-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:flex"
    >
      <Sparkles aria-hidden className="h-4 w-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">{t("agente.pulsante.barra")}</span>
      {scorciatoia && (
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground">{scorciatoia}</kbd>
      )}
    </button>
  );
}
