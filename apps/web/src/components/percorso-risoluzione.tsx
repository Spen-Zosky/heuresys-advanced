"use client";

/**
 * apps/web/src/components/percorso-risoluzione.tsx — il percorso di risoluzione di un avviso,
 * uno solo per tutte le pagine e per il cockpit (Enzo, 2026-12-02: «cliccare sugli avvisi non
 * verdi e poter lanciare e completare i processi di risoluzione»).
 *
 * Quattro passi (proponi, conferma, esegui, verifica) con barra di avanzamento; gli elementi
 * interessati, «Cognome, Nome», ognuno con l'azione eseguibile sul posto quando l'API esiste già
 * (altrimenti apre l'elemento nel punto dove si agisce); in fondo, se manca una funzione, lo dice.
 */
import Link from "next/link";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Circle, Loader2 } from "lucide-react";
import { Button } from "@heuresys/ui";
import type { RisoluzioneResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";

export type StatoPasso = "fatto" | "attuale" | "da-fare";

export function PassiRisoluzione({ passi, attuale }: { passi: Array<{ codice: string; titolo: string; dettaglio: string }>; attuale: number }) {
  const { t } = useTranslation("common");
  const pct = Math.round((Math.min(attuale, passi.length) / passi.length) * 100);
  return (
    <div data-testid="risoluzione-passi">
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("risoluzione.avanzamento")}>
        <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {passi.map((p, n) => {
          const stato: StatoPasso = n < attuale ? "fatto" : n === attuale ? "attuale" : "da-fare";
          return (
            <li key={p.codice} data-passo={p.codice} data-stato={stato} className={`flex gap-2 rounded-lg border p-2 text-sm ${stato === "attuale" ? "border-primary bg-primary/5" : "border-border"}`}>
              {stato === "fatto" ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> : <Circle className={`mt-0.5 h-4 w-4 shrink-0 ${stato === "attuale" ? "text-primary" : "text-muted-foreground"}`} aria-hidden />}
              <span><span className="font-semibold">{n + 1}. {p.titolo}</span><span className="block text-xs text-muted-foreground">{p.dettaglio}</span></span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Il percorso di un avviso del quadro: si carica da /v1/me/quadro/:chiave/risoluzione. */
export function PercorsoAvviso({ chiave, hrefAzione, etichettaAzione, onFatto }: { chiave: string; hrefAzione: string | null; etichettaAzione: string | null; onFatto?: () => void }) {
  const { t, i18n } = useTranslation("common");
  const lingua = i18n.language?.toLowerCase().startsWith("en") ? "en" : "it";
  const qc = useQueryClient();
  const chiaveQ = ["me", "quadro", "risoluzione", chiave, lingua];
  const q = useQuery({
    queryKey: chiaveQ,
    queryFn: ({ signal }) => apiFetch<RisoluzioneResponse>(`/v1/me/quadro/${encodeURIComponent(chiave)}/risoluzione?lingua=${lingua}`, { signal }),
    retry: 0,
  });
  const [eseguiti, setEseguiti] = useState<Record<string, string>>({});
  const [errore, setErrore] = useState<string | null>(null);
  const esegui = useMutation({
    mutationFn: async (a: { elemento: string; percorso: string; corpo: Record<string, unknown>; codice: string }) => {
      await apiFetch(a.percorso, { method: "POST", body: a.corpo });
      return a;
    },
    onSuccess: (a) => {
      setErrore(null);
      setEseguiti((e) => ({ ...e, [a.elemento]: a.codice }));
      // verifica: l'avviso si ricalcola
      void qc.invalidateQueries({ queryKey: ["me", "quadro"] });
      onFatto?.();
    },
    onError: () => setErrore(t("risoluzione.errore")),
  });
  if (q.isLoading) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("risoluzione.carico")}</p>;
  if (q.isError || !q.data) return <p className="text-sm text-danger" role="alert">{t("risoluzione.nonDisponibile")}</p>;
  const d = q.data;
  const fatti = Object.keys(eseguiti).length;
  const tutti = d.elementi.length > 0 && fatti >= d.elementi.length;
  // 0 proposta, 1 conferma, 2 esecuzione, 3 verifica, 4 chiuso
  const attuale = tutti ? 4 : fatti > 0 ? 2 : d.totale > 0 ? 1 : 0;
  return (
    <div className="grid gap-3" data-testid="risoluzione-avviso" data-completabile={d.completabile}>
      <PassiRisoluzione passi={d.passi} attuale={attuale} />
      <p className="text-xs text-muted-foreground">{t("risoluzione.chiDecide")}: <span className="font-medium text-foreground">{d.chiDecide}</span></p>
      {d.elementi.length > 0 ? (
        <ul className="grid gap-1" data-testid="risoluzione-elementi">
          {d.elementi.map((e) => {
            const fatta = eseguiti[e.id];
            return (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-sm" data-elemento={e.id}>
                <Link href={e.href} className="font-medium text-primary hover:underline">{e.etichetta}</Link>
                {fatta ? (
                  <span className="flex items-center gap-1 text-xs text-success"><Check className="h-3.5 w-3.5" aria-hidden />{t(fatta === "approva" ? "risoluzione.approvata" : "risoluzione.rifiutata")}</span>
                ) : e.azioni.length > 0 ? (
                  <span className="flex gap-1">
                    {e.azioni.map((a) => (
                      <Button key={a.codice} type="button" size="sm" variant={a.codice === "approva" ? undefined : "outline"} disabled={esegui.isPending}
                        onClick={() => esegui.mutate({ elemento: e.id, percorso: a.percorso, corpo: a.corpo, codice: a.codice })}>{a.etichetta}</Button>
                    ))}
                  </span>
                ) : (
                  <Link href={e.href} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">{t("risoluzione.apri")}<ArrowRight className="h-3 w-3" aria-hidden /></Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {d.totale > d.elementi.length ? <p className="text-xs text-muted-foreground">{t("risoluzione.altri", { count: d.totale - d.elementi.length })}</p> : null}
      {errore ? <p className="text-sm text-danger" role="alert">{errore}</p> : null}
      {tutti ? <p className="text-sm font-medium text-success" role="status">{t("risoluzione.chiuso")}</p> : null}
      {d.mancante ? <p className="rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground" data-testid="risoluzione-mancante">{d.mancante}</p> : null}
      {hrefAzione && etichettaAzione ? (
        <Link href={hrefAzione} className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline">{etichettaAzione}<ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
      ) : null}
    </div>
  );
}
