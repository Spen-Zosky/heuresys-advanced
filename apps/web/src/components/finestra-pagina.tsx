"use client";

/**
 * apps/web/src/components/finestra-pagina.tsx — una pagina di un altro sottogruppo o gruppo, aperta in
 * una finestra ampia sopra quella di partenza (navigazione A + C, Enzo 2026-12-07, esempio 1C).
 *
 * Il difetto che toglie: da «La mia panoramica» un avviso portava a «Le mie valutazioni», la barra saltava
 * a «I miei risultati» e la pagina di partenza spariva. Ora un clic su un collegamento che cambia contesto
 * apre la pagina d'arrivo qui, nella stessa finestra della scheda rapida di persone e posizioni (ampia,
 * ridimensionabile, a cascata con il filo per tornare indietro): la barra resta dov'è. «Apri la pagina
 * intera» porta alla pagina, che mostra «Torna a» la pagina di partenza.
 *
 * Dentro la finestra la pagina gira in una cornice (`iframe`) dello stesso sito, con la sua guardia, i
 * suoi permessi e la sua lingua: il layout la riconosce (`useIncorniciata`) e disegna solo il contenuto,
 * senza barra né intestazione. Un collegamento che, dentro la cornice, cambia ancora contesto non apre una
 * finestra nella finestra: lo chiede a questa (messaggio `heuresys:finestra`), che lo aggiunge alla cascata.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { ChevronRight, ExternalLink, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { MODALE } from "@/lib/modale";
import { conRitorno, posizioneNellaBarra, voceDelPercorso, type GruppoBarra, type NomeRamo } from "@/lib/navigazione";

export const MESSAGGIO_FINESTRA = "heuresys:finestra";
const PROFONDITA = 8;

const nienteDaAscoltare = () => () => {};

/** Vero quando questa pagina è dentro la cornice di una finestra (stessa origine: il sito non si lascia incorniciare da altri). */
export function useIncorniciata(): boolean {
  return useSyncExternalStore(nienteDaAscoltare, () => window.self !== window.top, () => false);
}

/** Dalla cornice, chiede alla pagina che la contiene di aprire `href` nella cascata. */
export function chiediFinestra(href: string): void {
  window.parent.postMessage({ tipo: MESSAGGIO_FINESTRA, href }, window.location.origin);
}

export interface StatoFinestra {
  apri: (href: string) => void;
}

export function useStatoFinestra(): [string[], StatoFinestra, (p: string[]) => void] {
  const [pila, setPila] = useState<string[]>([]);
  const apri = useCallback((href: string) => setPila((p) => (p[p.length - 1] === href ? p : [...p, href].slice(-PROFONDITA))), []);
  // Le richieste dalla cornice: solo dalla stessa origine e solo indirizzi interni.
  useEffect(() => {
    const ascolta = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { tipo?: unknown; href?: unknown } | null;
      if (!d || d.tipo !== MESSAGGIO_FINESTRA || typeof d.href !== "string") return;
      if (!d.href.startsWith("/") || d.href.startsWith("//")) return;
      apri(d.href);
    };
    window.addEventListener("message", ascolta);
    return () => window.removeEventListener("message", ascolta);
  }, [apri]);
  const stato = useMemo(() => ({ apri }), [apri]);
  return [pila, stato, setPila];
}

export function FinestraPagina({ pila, setPila, gruppi, nomeRamo, partenza }: {
  pila: string[]; setPila: (p: string[]) => void; gruppi: ReadonlyArray<GruppoBarra>; nomeRamo: NomeRamo; partenza: string;
}) {
  const { t } = useTranslation("shell");
  const router = useRouter();
  const cima = pila[pila.length - 1];
  const nome = (href: string) => voceDelPercorso(gruppi, href)?.label ?? href.split("?")[0]!;
  const voce = cima ? voceDelPercorso(gruppi, cima) : null;
  const filo = voce ? posizioneNellaBarra(gruppi, voce.href, nomeRamo)?.filo ?? [] : [];
  const paginaIntera = () => {
    if (!cima) return;
    setPila([]);
    router.push(conRitorno(cima, partenza));
  };
  return (
    <Dialog open={!!cima} onOpenChange={(o) => { if (!o) setPila([]); }}>
      {cima ? (
        <DialogContent
          className={`${MODALE.grande} flex flex-col`}
          showCloseButton={false}
          data-testid="finestra-pagina"
          onEscapeKeyDown={(e) => { if (pila.length > 1) { e.preventDefault(); setPila(pila.slice(0, -1)); } }}
        >
          {pila.length > 1 ? (
            <nav aria-label={t("navigazione.finestra.cascata")} className="mb-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              {pila.slice(0, -1).map((h, i) => (
                <span key={`${h}-${i}`} className="flex items-center gap-1">
                  <button type="button" className="hover:text-foreground hover:underline" onClick={() => setPila(pila.slice(0, i + 1))}>{nome(h)}</button>
                  <ChevronRight className="h-3 w-3" aria-hidden />
                </span>
              ))}
            </nav>
          ) : null}
          <div className="flex items-start gap-3">
            <div className="min-w-0">
              <DialogDescription className="text-xs">{filo.length > 0 ? filo.join(" › ") : t("navigazione.finestra.pagina")}</DialogDescription>
              <DialogTitle className="text-lg font-bold leading-tight">{nome(cima)}</DialogTitle>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {pila.length > 1 ? (
                <button type="button" data-testid="finestra-indietro" className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted" onClick={() => setPila(pila.slice(0, -1))}>
                  {t("navigazione.finestra.indietro")}
                </button>
              ) : null}
              <button
                type="button"
                data-testid="finestra-pagina-intera"
                onClick={paginaIntera}
                className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-xs font-medium hover:bg-muted"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                {t("navigazione.finestra.paginaIntera")}
              </button>
              <button
                type="button"
                data-testid="finestra-chiudi"
                aria-label={t("navigazione.finestra.chiudi")}
                className="inline-flex items-center rounded border border-border px-2 py-0.5 text-xs hover:bg-muted"
                onClick={() => setPila([])}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <iframe
            key={cima}
            src={cima}
            title={nome(cima)}
            data-testid="finestra-pagina-cornice"
            className="mt-3 h-[72vh] w-full flex-1 rounded-md border border-border bg-background"
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
