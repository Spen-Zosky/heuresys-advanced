"use client";

/**
 * apps/web/src/components/assistente/pulsante-assistente.tsx — il pulsante dell'assistente, scelto da
 * Enzo il 2026-12-07 fra gli esempi (`/mnt/project-files/assistente-pulsante/`, variante 3 con
 * l'icona F): un'etichetta compatta «AI» con la H di Heuresys, in basso a destra, tenue e senza
 * alone, con tre stati. A riposo «AI»; al lavoro «AI…» con un piccolo cerchio che gira (solo se il
 * sistema non chiede movimento ridotto: il testo dice comunque che sta lavorando); una decisione che
 * aspetta la persona con il distintivo ambra. Il nome intero («Chiedi a Heuresys AI», con la
 * scorciatoia) sta nel nome accessibile e nel suggerimento. Componente di questa applicazione: le
 * parole vengono dalle traduzioni.
 */
import { useId, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { etichettaScorciatoia, type StatoPulsante } from "@/lib/agente/apertura";

const nessunCambio = () => () => {};

/** La scorciatoia scritta per la piattaforma della persona; sul server non si scrive niente. */
function useScorciatoia(): string {
  const piattaforma = useSyncExternalStore(nessunCambio, () => navigator.platform, () => null);
  return piattaforma === null ? "" : etichettaScorciatoia(piattaforma);
}

/** La H di Heuresys con la scintilla, nel colore di marca sfumato (icona F degli esempi). */
function SegnoHeuresysAI({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={`url(#${id})`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6aa8ff" />
          <stop offset="0.55" stopColor="#8b7cf8" />
          <stop offset="1" stopColor="#c07af5" />
        </linearGradient>
      </defs>
      <path d="M5 4v16M14 9v11M5 12h9" />
      <path d="M18.5 2.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill={`url(#${id})`} strokeWidth={1} />
    </svg>
  );
}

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
  const chiedi = t("agente.pulsante.chiedi");
  const nome =
    stato === "decisione" ? `${chiedi}, ${t("agente.pulsante.decisione")}` : stato === "lavoro" ? `${chiedi}, ${t("agente.pulsante.lavoro")}` : chiedi;
  return (
    <button
      type="button"
      data-testid="agente-launcher"
      data-stato={stato}
      aria-label={nome}
      aria-expanded={aperto}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+J Meta+J"
      title={scorciatoia ? `${nome} (${scorciatoia})` : nome}
      onClick={onToggle}
      className={[
        "fixed bottom-5 right-5 z-40 inline-flex h-[34px] items-center gap-1.5 rounded-full pl-2.5 pr-3 text-[13px] font-semibold",
        "border border-primary/45 bg-background text-primary shadow-sm transition-colors",
        "hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      ].join(" ")}
    >
      {/* Il velo di colore sta sopra un fondo opaco: le righe delle tabelle sotto non trapelano. */}
      <span aria-hidden className={`pointer-events-none absolute inset-0 rounded-full ${aperto ? "bg-primary/20" : "bg-primary/10"}`} />
      <SegnoHeuresysAI className="relative h-4 w-4 shrink-0" />
      <span className="relative">{stato === "lavoro" ? t("agente.pulsante.etichettaLavoro") : t("agente.pulsante.etichetta")}</span>
      {stato === "lavoro" && (
        <span
          aria-hidden
          data-testid="agente-launcher-busy"
          className="relative h-3 w-3 shrink-0 rounded-full border-2 border-primary/30 border-t-primary motion-safe:animate-spin motion-reduce:hidden"
        />
      )}
      {stato === "decisione" && (
        <span
          aria-hidden
          data-testid="agente-launcher-busy"
          className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-background bg-amber-400 px-0.5 text-[10px] font-bold text-black"
        >
          1
        </span>
      )}
    </button>
  );
}
