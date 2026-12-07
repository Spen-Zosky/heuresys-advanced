"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, Card, CardContent } from "@heuresys/ui";
import type { HierarchyLevelsCheckResponse, LivelloDellaScala } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { SchedePagina } from "@/components/schede-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan, useCurrentUser } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";

/**
 * Livelli gerarchici (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 1).
 *
 * Il principio gerarchia-livelli (#265, decisione di Enzo dell'11/10/2026): chi sta sopra non ha
 * mai un livello contrattuale inferiore a chi sta sotto. La pagina mostra la scala dei livelli del
 * contratto collettivo del tenant (dal più alto), gli avvisi dell'organigramma di oggi con la loro
 * motivazione scritta, e le persone che non si possono valutare perché il livello manca o non sta
 * nella scala. È un avviso, non un blocco: l'agente lo legge e lo segnala, chi decide è la persona.
 * Lettura con `organization_unit:read`, come la rotta; il controllo riguarda un tenant, quindi
 * senza un tenant di riferimento la pagina lo dice invece di chiamare l'API.
 */
export default function HierarchyLevelsPage() {
  const { t } = useTranslation("hr");
  const puo = useCan("organization_unit:read");
  const io = useCurrentUser();
  const conTenant = Boolean(io.data?.tenantId);
  const q = useQuery({
    queryKey: ["hierarchy-levels", "check"],
    queryFn: ({ signal }) => apiFetch<HierarchyLevelsCheckResponse>("/v1/hierarchy-levels/check", { signal }),
    enabled: puo && conTenant,
    retry: 0,
    staleTime: 60_000,
  });

  return (
    <div data-testid="hierarchy-levels-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("hierarchyLevels.title")} description={t("hierarchyLevels.description")} />
      {!puo ? (
        <StatoNegato testId="hierarchy-levels-denied" />
      ) : io.isLoading ? (
        <StatoCaricamento />
      ) : !conTenant ? (
        <StatoVuoto testId="hierarchy-levels-no-tenant" titolo={t("hierarchyLevels.noTenantTitle")} motivo={t("hierarchyLevels.noTenantDesc")} />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("hierarchyLevels.error")} testId="hierarchy-levels-error" onRiprova={() => void q.refetch()} />
      ) : q.data ? (
        <Esito d={q.data} />
      ) : null}
    </div>
  );
}

function Esito({ d }: { d: HierarchyLevelsCheckResponse }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const scala = useMemo(() => [...d.scala.dettagli].reverse(), [d.scala.dettagli]);
  const nomeLivello = useNomeLivello(d.scala.dettagli);

  if (d.scala.fonte === "ASSENTE") {
    return <StatoVuoto testId="hierarchy-levels-no-scale" titolo={t("hierarchyLevels.noScaleTitle")} motivo={t("hierarchyLevels.noScaleDesc")} />;
  }

  const riquadri = [
    { id: "levels", etichetta: t("hierarchyLevels.tiles.levels"), valore: d.scala.livelli.length },
    { id: "units", etichetta: t("hierarchyLevels.tiles.units"), valore: d.unitaControllate },
    { id: "warnings", etichetta: t("hierarchyLevels.tiles.warnings"), valore: d.avvisi.length },
    { id: "unassessable", etichetta: t("hierarchyLevels.tiles.unassessable"), valore: d.nonValutabili.length },
  ];

  return (
    <div className="space-y-6">
      {d.scala.fonte === "CORSA" ? (
        <p className="rounded-card border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground" data-testid="hierarchy-levels-from-run">
          {t("hierarchyLevels.scaleFromRun")}
        </p>
      ) : null}
      {d.fuoriPerimetro ? (
        <p className="rounded-card border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground" data-testid="hierarchy-levels-outside-scope">
          {t("hierarchyLevels.outsideScope", { count: d.fuoriPerimetro, n: fmt.numero(d.fuoriPerimetro) })}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {riquadri.map((r) => (
          <Card key={r.id} data-testid={`hierarchy-levels-tile-${r.id}`}>
            <CardContent className="space-y-1 p-4">
              <p className="text-sm text-muted-foreground">{r.etichetta}</p>
              <p className="text-2xl font-semibold">{fmt.numero(r.valore)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <SchedePagina
        schede={[
          {
            id: "avvisi",
            titolo: t("hierarchyLevels.tabs.warnings"),
            conteggio: d.avvisi.length,
            contenuto: d.avvisi.length === 0 ? (
              <StatoVuoto testId="hierarchy-levels-no-warnings" titolo={t("hierarchyLevels.noWarningsTitle")} motivo={t("hierarchyLevels.noWarningsDesc")} />
            ) : (
              <div className="overflow-x-auto rounded-card border border-border">
                <table className="w-full text-sm" data-testid="hierarchy-levels-warnings">
                  <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.unit")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.head")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.headLevel")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.subordinate")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.subordinateLevel")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.reason")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {d.avvisi.map((a) => (
                      <tr key={`${a.unitaId}-${a.sottopostoId}`} data-testid="hierarchy-levels-warning-row">
                        <td className="px-4 py-2 font-medium">
                          {d.oggetto === "TENANT" ? <Riferimento tipo="unita" id={a.unitaId}>{a.unitaNome}</Riferimento> : a.unitaNome}
                        </td>
                        <td className="px-4 py-2">{d.oggetto === "TENANT" ? <NomePersona nome={null} id={a.responsabileId} /> : "—"}</td>
                        <td className="px-4 py-2">{nomeLivello(a.responsabileLivello)}</td>
                        <td className="px-4 py-2">
                          {d.oggetto === "TENANT" ? <NomePersona nome={a.sottopostoPosto} id={a.sottopostoId} /> : a.sottopostoPosto}
                          {d.oggetto === "TENANT" && <div className="text-xs text-muted-foreground">{a.sottopostoPosto}</div>}
                        </td>
                        <td className="px-4 py-2">{nomeLivello(a.sottopostoLivello)}</td>
                        <td className="px-4 py-2 text-muted-foreground">{conNomi(a.motivazione, d.scala.dettagli)}</td>
                        <td className="px-4 py-2"><Badge variant="outline">{t("hierarchyLevels.toCheck")}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
          },
          {
            id: "scala",
            titolo: t("hierarchyLevels.tabs.scale"),
            conteggio: scala.length,
            contenuto: (
              <div className="overflow-x-auto rounded-card border border-border">
                <table className="w-full text-sm" data-testid="hierarchy-levels-scale">
                  <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 text-right">{t("hierarchyLevels.fields.rank")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.level")}</th>
                      <th className="px-4 py-2 text-right">{t("hierarchyLevels.fields.annualMinimum")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {scala.map((l, i) => (
                      <tr key={l.codice} data-testid="hierarchy-levels-scale-row">
                        <td className="px-4 py-2 text-right">{fmt.numero(i + 1)}</td>
                        <td className="px-4 py-2">
                          <div className="font-medium">{l.nome ?? l.codice}</div>
                        </td>
                        <td className="px-4 py-2 text-right">{l.minimoAnnuo === null ? "—" : fmt.importo(l.minimoAnnuo, "EUR", 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
          },
          {
            id: "non-valutabili",
            titolo: t("hierarchyLevels.tabs.unassessable"),
            conteggio: d.nonValutabili.length,
            contenuto: d.nonValutabili.length === 0 ? (
              <StatoVuoto testId="hierarchy-levels-all-assessable" titolo={t("hierarchyLevels.allAssessableTitle")} motivo={t("hierarchyLevels.allAssessableDesc")} />
            ) : (
              <div className="overflow-x-auto rounded-card border border-border">
                <table className="w-full text-sm" data-testid="hierarchy-levels-unassessable">
                  <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.person")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.post")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.level")}</th>
                      <th className="px-4 py-2">{t("hierarchyLevels.fields.why")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {d.nonValutabili.map((n) => (
                      <tr key={n.id} data-testid="hierarchy-levels-unassessable-row">
                        <td className="px-4 py-2">{d.oggetto === "TENANT" ? <NomePersona nome={null} id={n.id} /> : "—"}</td>
                        <td className="px-4 py-2">{n.posto}</td>
                        <td className="px-4 py-2">{n.livello ? nomeLivello(n.livello) : "—"}</td>
                        <td className="px-4 py-2">{t(`hierarchyLevels.why.${n.ragione}`)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

/**
 * Il nome del livello come lo chiama il contratto. Il dato della persona può portare il codice nel
 * vocabolario del tenant (QD3) mentre la scala ha quello del contratto (CCNL_CREDITO_QD3): si
 * riconosce anche per suffisso, come fa il controllo stesso; altrimenti resta il codice com'è.
 */
function useNomeLivello(dettagli: LivelloDellaScala[]) {
  return (codice: string): string => {
    const esatto = dettagli.find((l) => l.codice === codice);
    const perSuffisso = esatto ?? dettagli.find((l) => l.codice.endsWith(`_${codice}`));
    return perSuffisso?.nome ?? codice;
  };
}

/** La motivazione arriva scritta dal server con i codici dei livelli: a video vanno i loro nomi. */
function conNomi(testo: string, dettagli: LivelloDellaScala[]): string {
  let out = testo;
  for (const l of [...dettagli].sort((a, b) => b.codice.length - a.codice.length)) {
    if (l.nome) out = out.split(l.codice).join(l.nome);
  }
  return out;
}
