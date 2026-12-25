"use client";

/**
 * Il dettaglio di un posto della successione, in finestre a cascata (giro 3, G3-13).
 *
 * Enzo, 19/12/2026, sull'anteprima della tavola: «nessun campo di nessuna riga è ispezionabile con
 * clic o doppio clic, quindi non c'è modo di approfondire le singole situazioni». Da qui ogni posto
 * della tavola si apre: chi lo tiene, a chi riporta, i piani, i candidati con la loro prontezza
 * dichiarata e il posto che lascerebbero (il buco a catena). Il posto di un candidato apre a sua
 * volta la sua copertura sopra la precedente, e il filo in alto riporta a qualunque passo. Persone,
 * posizioni e unità aprono la scheda rapida comune (`Riferimento`). I dati vengono da
 * `GET /v1/successione/posti/:positionId`, nel perimetro di chi guarda.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ChevronRight, X } from "lucide-react";
import type { DettaglioPosto, RigaTavola } from "@heuresys/shared";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { apiFetch } from "@/lib/api/fetch";
import { isApiError } from "@/lib/api/errors";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { Riferimento, useScheda } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { StatusPill } from "@/components/status-pill";
import { MaskedCell } from "@/components/masked-cell";

/** Un passo della cascata: un posto, oppure un gruppo di posti uguali senza candidati. */
export type PassoPosto =
  | { tipo: "posto"; id: string; titolo: string }
  | { tipo: "gruppo"; titolo: string; righe: RigaTavola[] };

const Ctx = createContext<{ apri: (p: PassoPosto) => void } | null>(null);

export function useDettaglioPosto() {
  return useContext(Ctx);
}

/** Un valore della tavola che apre il dettaglio del suo posto. */
export function ApriPosto({ passo, children, testId, className }: { passo: PassoPosto; children: ReactNode; testId?: string; className?: string }) {
  const d = useDettaglioPosto();
  if (!d) return <>{children}</>;
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={(e) => { e.stopPropagation(); d.apri(passo); }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`cursor-pointer rounded-sm text-left underline decoration-primary/30 underline-offset-2 hover:decoration-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${className ?? ""}`}
    >
      {children}
    </button>
  );
}

function Voce({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{etichetta}</dt>
      <dd className="text-sm text-foreground">{children}</dd>
    </div>
  );
}

function CorpoPosto({ id }: { id: string }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const d = useDettaglioPosto();
  const scheda = useScheda();
  const q = useQuery({
    queryKey: ["successione", "posto", id],
    queryFn: () => apiFetch<DettaglioPosto>(`/v1/successione/posti/${id}`),
  });
  if (q.isLoading) return <StatoCaricamento />;
  // L'albero dei riporti e quello delle unità possono divergere: il posto di un mio riporto può stare in un'unità che non guido.
  if (q.isError && isApiError(q.error) && q.error.status === 404) {
    return <p className="text-sm text-muted-foreground" data-testid="successione-dettaglio-non-leggibile">{t("successione.dettaglio.nonLeggibile")}</p>;
  }
  if (q.isError) return <StatoErrore errore={q.error} onRiprova={() => void q.refetch()} />;
  const p = q.data;
  if (!p) return null;
  const n = (v: number) => fmt.numero(v);
  const prontezza = (r: string | null) => (r ? t(`successione.prontezza.${r}`, { defaultValue: r }) : t("successione.dettaglio.prontezzaMancante"));
  return (
    <div className="space-y-5" data-testid="successione-dettaglio">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Voce etichetta={t("successione.dettaglio.posizione")}>
          <Riferimento tipo="posizione" id={p.positionId}>{p.positionTitle}</Riferimento>
        </Voce>
        <Voce etichetta={t("successione.col.unita")}>
          {p.unitId && p.unitName ? <Riferimento tipo="unita" id={p.unitId}>{p.unitName}</Riferimento> : "—"}
        </Voce>
        <Voce etichetta={t("successione.dettaglio.titolari")}>
          {p.holders.length === 0
            ? t("successione.dettaglio.vacante")
            : p.holders.map((h, i) => (
              <span key={h.userId}>{i > 0 ? "; " : ""}<Riferimento tipo="persona" id={h.userId}>{h.name}</Riferimento></span>
            ))}
        </Voce>
        <Voce etichetta={t("successione.dettaglio.riportaA")}>
          {p.reportsTo ? <Riferimento tipo="posizione" id={p.reportsTo.positionId}>{p.reportsTo.positionTitle}</Riferimento> : "—"}
        </Voce>
        <Voce etichetta={t("successione.col.criticita")}>
          {p.criticality ? t(`successione.criticita.${p.criticality}`) : "—"}
        </Voce>
        <Voce etichetta={t("successione.dettaglio.piani")}>
          {p.plans.length === 0
            ? t("successione.dettaglio.nessunPiano")
            : p.plans.map((x) => x.name ?? t("successione.dettaglio.pianoSenzaNome")).join("; ")}
        </Voce>
      </dl>

      <div className="grid gap-2 sm:grid-cols-4" data-testid="successione-dettaglio-copertura">
        {([
          [t("successione.col.candidati"), p.candidates],
          [t("successione.col.prontiOra"), p.readyNow],
          [t("successione.col.entroAnno"), p.withinYear],
          [t("successione.col.buchi"), p.chainGaps],
        ] as const).map(([k, v]) => (
          <div key={k} className="rounded-md border border-border p-2">
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className="text-lg font-semibold tabular-nums">{v === undefined ? <MaskedCell /> : n(v)}</p>
          </div>
        ))}
      </div>

      <section>
        <h3 className="mb-2 text-sm font-medium text-foreground">{t("successione.dettaglio.candidati")}</h3>
        {p.candidates > 0 && p.successors.length === 0 ? null : p.successors.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="successione-dettaglio-nessuno">{t("successione.dettaglio.nessunCandidato")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="successione-dettaglio-candidati">
              <caption className="sr-only">{t("successione.dettaglio.candidati")}</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">{t("successione.dettaglio.persona")}</th>
                  <th className="py-2 pr-3 font-medium">{t("successione.dettaglio.prontezza")}</th>
                  <th className="py-2 pr-3 font-medium">{t("successione.dettaglio.postoAttuale")}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t("successione.dettaglio.chiLoCopre")}</th>
                  <th className="py-2 pr-3 font-medium">{t("successione.dettaglio.aggiornata")}</th>
                  <th className="py-2 font-medium">{t("successione.col.stato")}</th>
                </tr>
              </thead>
              <tbody>
                {p.successors.map((c) => (
                  <tr key={`${c.poolId}-${c.userId}`} data-testid="successione-dettaglio-candidato" tabIndex={0} title={t("successione.dettaglio.apriPersona")}
                    onClick={() => scheda?.apri("persona", c.userId)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); scheda?.apri("persona", c.userId); } }}
                    className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                    <td className="py-2 pr-3"><Riferimento tipo="persona" id={c.userId}>{c.name}</Riferimento></td>
                    <td className="py-2 pr-3">{c.readiness === undefined ? <MaskedCell /> : prontezza(c.readiness)}</td>
                    <td className="py-2 pr-3">
                      {c.ownPost ? (
                        <span>
                          <Riferimento tipo="posizione" id={c.ownPost.positionId}>{c.ownPost.positionTitle}</Riferimento>
                          {c.ownPost.unitId && c.ownPost.unitName ? (
                            <span className="text-muted-foreground"> · <Riferimento tipo="unita" id={c.ownPost.unitId}>{c.ownPost.unitName}</Riferimento></span>
                          ) : null}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {c.ownPost && d ? (
                        <ApriPosto testId="successione-dettaglio-catena" passo={{ tipo: "posto", id: c.ownPost.positionId, titolo: c.ownPost.positionTitle }}>
                          {n(c.ownPost.candidates)}
                        </ApriPosto>
                      ) : "—"}
                    </td>
                    <td className="py-2 pr-3">{c.updatedOn ? fmt.data(c.updatedOn) : "—"}</td>
                    <td className="py-2">
                      {c.chainGap
                        ? <StatusPill tone="warning">{t("successione.dettaglio.lasciaBuco")}</StatusPill>
                        : <StatusPill tone="neutral">{t(`successione.statoCandidato.${c.status}`, { defaultValue: c.status })}</StatusPill>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {p.successorsOutOfScope > 0 ? (
          <p className="mt-2 text-sm text-muted-foreground" data-testid="successione-dettaglio-fuori">
            {t("successione.dettaglio.fuoriPerimetro", { count: p.successorsOutOfScope })}
          </p>
        ) : null}
        <p className="mt-2 text-xs text-muted-foreground">{t("successione.dettaglio.nota")}</p>
      </section>
    </div>
  );
}

function CorpoGruppo({ righe }: { righe: RigaTavola[] }) {
  const { t } = useTranslation("hr");
  const d = useDettaglioPosto();
  return (
    <div className="overflow-x-auto" data-testid="successione-gruppo">
      <table className="w-full text-sm">
        <caption className="sr-only">{t("successione.dettaglio.gruppo")}</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">{t("successione.col.unita")}</th>
            <th className="py-2 pr-3 font-medium">{t("successione.col.posizione")}</th>
            <th className="py-2 font-medium">{t("successione.col.criticita")}</th>
          </tr>
        </thead>
        <tbody>
          {righe.map((r) => (
            <tr key={r.positionId} data-testid="successione-gruppo-riga" tabIndex={0} title={t("successione.tavola.apriRiga")}
              onClick={() => d?.apri({ tipo: "posto", id: r.positionId, titolo: r.positionTitle })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); d?.apri({ tipo: "posto", id: r.positionId, titolo: r.positionTitle }); } }}
              className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <td className="py-2 pr-3">{r.unitId && r.unitName ? <Riferimento tipo="unita" id={r.unitId}>{r.unitName}</Riferimento> : "—"}</td>
              <td className="py-2 pr-3">
                <ApriPosto passo={{ tipo: "posto", id: r.positionId, titolo: r.positionTitle }} className="font-medium text-primary">{r.positionTitle}</ApriPosto>
              </td>
              <td className="py-2">{r.criticality ? t(`successione.criticita.${r.criticality}`) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** La cascata dei posti: avvolge la tavola (o un'altra vista) e ne apre i dettagli. */
export function DettaglioPostoProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation("hr");
  const [pila, setPila] = useState<PassoPosto[]>([]);
  const apri = useCallback((p: PassoPosto) => setPila((x) => [...x, p].slice(-8)), []);
  const indietro = useCallback(() => setPila((x) => x.slice(0, -1)), []);
  const valore = useMemo(() => ({ apri }), [apri]);
  const cima = pila[pila.length - 1];
  return (
    <Ctx.Provider value={valore}>
      {children}
      <Dialog open={!!cima} onOpenChange={(o) => { if (!o) setPila([]); }}>
        {cima ? (
          <DialogContent
            className={MODALE.grande}
            showCloseButton={false}
            data-testid="successione-finestra"
            onEscapeKeyDown={(e) => { if (pila.length > 1) { e.preventDefault(); indietro(); } }}
          >
            {pila.length > 1 ? (
              <nav aria-label={t("successione.dettaglio.percorso")} className="mb-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                {pila.slice(0, -1).map((p, i) => (
                  <span key={`${p.titolo}-${i}`} className="flex items-center gap-1">
                    <button type="button" className="hover:text-foreground hover:underline" onClick={() => setPila((x) => x.slice(0, i + 1))}>
                      {p.titolo}
                    </button>
                    <ChevronRight className="h-3 w-3" aria-hidden />
                  </span>
                ))}
              </nav>
            ) : null}
            <div className="flex items-start gap-3">
              <div className="min-w-0">
                <DialogTitle className="text-lg font-bold leading-tight">{cima.titolo}</DialogTitle>
                <DialogDescription className="text-xs">
                  {cima.tipo === "posto" ? t("successione.dettaglio.descrizione") : t("successione.dettaglio.gruppoDescrizione", { n: cima.righe.length })}
                </DialogDescription>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2">
                {pila.length > 1 ? (
                  <button type="button" data-testid="successione-finestra-indietro" className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted" onClick={indietro}>
                    {t("successione.dettaglio.indietro")}
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="successione-finestra-chiudi"
                  aria-label={t("successione.dettaglio.chiudi")}
                  className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-xs hover:bg-muted"
                  onClick={() => setPila([])}
                >
                  {pila.length > 1 ? t("successione.dettaglio.chiudiTutto") : <X className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="mt-3">
              {cima.tipo === "posto" ? <CorpoPosto key={cima.id} id={cima.id} /> : <CorpoGruppo righe={cima.righe} />}
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </Ctx.Provider>
  );
}
