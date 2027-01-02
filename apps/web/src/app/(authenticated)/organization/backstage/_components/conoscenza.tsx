"use client";

/**
 * La conoscenza dell'assistente nel Backstage (ADR-0065 D11 livello 4, piano del RAG voce R3b).
 *
 * Due parti. La copertura: per ogni settimana quante domande all'assistente hanno trovato risposta
 * nei dati del tenant, nella biblioteca, sul web, e quante non l'hanno trovata
 * (`GET /v1/assistant-knowledge/coverage`; il mandato di piattaforma vede tutti i tenant insieme).
 * Le proposte: ogni lunedì il giro settimanale raggruppa le domande non coperte e propone un
 * sinonimo, un documento o un concetto nuovo; il mandato di piattaforma le approva o le rifiuta,
 * con una conferma (`GET /v1/assistant-knowledge/proposals`, `POST …/proposals/:id/decision`).
 * Niente entra nella mappa dei concetti senza l'approvazione: l'approvazione dice che cosa fare,
 * e il lavoro (una descrizione, un documento, un concetto con le sue prove) passa da una PR.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { KnowledgeCoverageResult, KnowledgeCoverageWeek, KnowledgeProposal, KnowledgeProposalList } from "@heuresys/shared";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { MODALE } from "@/lib/modale";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { StatoErrore } from "@/components/stato-pagina";
import { StatusPill, type StatusTone } from "@/components/status-pill";

const CHIAVE_CONOSCENZA = ["assistant-knowledge", "backstage"] as const;
type Decisione = "APPROVATA" | "RIFIUTATA";

const TONO: Record<KnowledgeProposal["status"], StatusTone> = { PROPOSTA: "info", APPROVATA: "success", RIFIUTATA: "neutral" };

export function ConoscenzaAssistente({ decide }: { decide: boolean }) {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const qc = useQueryClient();
  const [scelta, setScelta] = useState<{ proposta: KnowledgeProposal; decisione: Decisione } | null>(null);
  const k = (x: string, o?: Record<string, unknown>) => t(`backstage.conoscenza.${x}`, o ?? {});

  const copertura = useQuery({
    queryKey: [...CHIAVE_CONOSCENZA, "copertura"],
    queryFn: ({ signal }) => apiFetch<KnowledgeCoverageResult>("/v1/assistant-knowledge/coverage?weeks=8", { signal }),
    staleTime: 60_000,
  });
  const proposte = useQuery({
    queryKey: [...CHIAVE_CONOSCENZA, "proposte"],
    queryFn: ({ signal }) => apiFetch<KnowledgeProposalList>("/v1/assistant-knowledge/proposals", { signal }),
    enabled: decide,
    staleTime: 60_000,
  });
  const decidi = useMutation({
    mutationFn: (s: { proposta: KnowledgeProposal; decisione: Decisione }) =>
      apiFetch<KnowledgeProposal>(`/v1/assistant-knowledge/proposals/${encodeURIComponent(s.proposta.id)}/decision`, {
        method: "POST",
        body: { status: s.decisione },
      }),
    onSuccess: async () => {
      setScelta(null);
      await qc.invalidateQueries({ queryKey: [...CHIAVE_CONOSCENZA, "proposte"] });
    },
    onError: async () => { await qc.invalidateQueries({ queryKey: [...CHIAVE_CONOSCENZA, "proposte"] }); },
  });

  const colonneCopertura: DataColumn<KnowledgeCoverageWeek>[] = [
    { header: k("colonne.settimana"), cell: (r) => fmt.data(r.week) },
    { header: k("colonne.concetto"), cell: (r) => fmt.numero(r.concetto) },
    { header: k("colonne.biblioteca"), cell: (r) => fmt.numero(r.biblioteca) },
    { header: k("colonne.web"), cell: (r) => fmt.numero(r.web) },
    { header: k("colonne.nonCoperta"), cell: (r) => fmt.numero(r.nonCoperta) },
    { header: k("colonne.totale"), cell: (r) => fmt.numero(r.totale) },
    {
      header: k("colonne.coperta"),
      cell: (r) => <StatusPill tone={r.coperta >= 0.9 ? "success" : r.coperta >= 0.7 ? "warning" : "danger"}>{fmt.percento(r.coperta, "0-1")}</StatusPill>,
    },
  ];

  const colonneProposte: DataColumn<KnowledgeProposal>[] = [
    { header: k("colonne.settimana"), cell: (r) => fmt.data(r.week) },
    { header: k("colonne.tipo"), cell: (r) => k(`tipi.${r.kind}`) },
    {
      header: k("colonne.proposta"),
      cell: (r) => (
        <div className="space-y-1">
          <p>{r.kind === "SINONIMO" && r.conceptId ? k("sinonimoDi", { termini: r.terms, concetto: r.conceptId }) : r.terms}</p>
          <ul className="list-disc pl-4 text-xs text-muted-foreground">
            {r.questions.slice(0, 3).map((q) => <li key={q}>{q}</li>)}
          </ul>
        </div>
      ),
    },
    { header: k("colonne.domande"), cell: (r) => fmt.numero(r.occurrences) },
    { header: k("colonne.clienti"), cell: (r) => fmt.numero(r.tenants) },
    {
      header: k("colonne.decisioni"),
      cell: (r) => r.status !== "PROPOSTA"
        ? (r.decidedAt ? <span className="text-xs">{fmt.dataOra(r.decidedAt)}</span> : "—")
        : (
          <div className="flex flex-wrap gap-1.5">
            {(["APPROVATA", "RIFIUTATA"] as const).map((d) => (
              <Button key={d} type="button" size="sm" variant={d === "APPROVATA" ? "default" : "outline"}
                onClick={() => { decidi.reset(); setScelta({ proposta: r, decisione: d }); }}
                disabled={decidi.isPending} data-testid={`conoscenza-proposta-${d}`}>
                {k(`decisioni.${d}`)}
              </Button>
            ))}
          </div>
        ),
    },
    { header: k("colonne.stato"), cell: (r) => <StatusPill tone={TONO[r.status]}>{k(`stati.${r.status}`)}</StatusPill> },
  ];

  return (
    <div className="space-y-4" data-testid="conoscenza-assistente">
      <section className="space-y-2 rounded-md border border-border bg-card p-3" data-testid="conoscenza-copertura">
        <div className="space-y-1">
          <h2 className="text-sm font-bold uppercase tracking-wider">{k("copertura.titolo")}</h2>
          <p className="text-xs text-muted-foreground">
            {copertura.data?.scope === "PIATTAFORMA" ? k("copertura.legendaPiattaforma") : k("copertura.legendaTenant")}
          </p>
        </div>
        <EntityTable
          isLoading={copertura.isLoading}
          isError={copertura.isError}
          error={copertura.error}
          rows={copertura.data?.weeks ?? []}
          rowKey={(r) => r.week}
          rowTestId="conoscenza-settimana"
          columns={colonneCopertura}
          caption={k("copertura.caption", { count: copertura.data?.weeks.length ?? 0 })}
          originPath="/v1/assistant-knowledge/coverage"
          pageSize={26}
          emptyTitle={k("copertura.vuoto")}
        />
      </section>
      {decide ? (
        <section className="space-y-2 rounded-md border border-border bg-card p-3" data-testid="conoscenza-proposte">
          <div className="space-y-1">
            <h2 className="text-sm font-bold uppercase tracking-wider">{k("proposte.titolo")}</h2>
            <p className="text-xs text-muted-foreground">{k("proposte.legenda")}</p>
          </div>
          <EntityTable
            isLoading={proposte.isLoading}
            isError={proposte.isError}
            error={proposte.error}
            rows={proposte.data?.items ?? []}
            rowKey={(r) => r.id}
            rowTestId="conoscenza-proposta"
            columns={colonneProposte}
            caption={k("proposte.caption", { count: proposte.data?.items.length ?? 0 })}
            originPath="/v1/assistant-knowledge/proposals"
            pageSize={50}
            emptyTitle={k("proposte.vuoto")}
          />
        </section>
      ) : null}
      <Dialog open={scelta !== null} onOpenChange={(o) => { if (!o && !decidi.isPending) setScelta(null); }}>
        <DialogContent className={MODALE.piccola} data-testid="conoscenza-conferma">
          {scelta ? (
            <>
              <DialogTitle>{k(`conferma.titolo.${scelta.decisione}`)}</DialogTitle>
              <DialogDescription>{k(`conferma.testo.${scelta.decisione}`, { termini: scelta.proposta.terms })}</DialogDescription>
              {decidi.isError ? <StatoErrore errore={decidi.error} titolo={k("conferma.errore")} testId="conoscenza-errore" /> : null}
              <div className="mt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setScelta(null)} disabled={decidi.isPending}>
                  {k("conferma.annulla")}
                </Button>
                <Button type="button" size="sm" onClick={() => decidi.mutate(scelta)} disabled={decidi.isPending} data-testid="conoscenza-conferma-si">
                  {decidi.isPending ? k("conferma.inCorso") : k(`decisioni.${scelta.decisione}`)}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
