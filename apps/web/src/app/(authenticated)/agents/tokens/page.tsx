"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import { AGENT_ACCESS_WINDOW_DAYS, type AgentAccessKind, type AgentAccessResponse } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { NomePersona } from "@/components/nome-persona";
import { SchedePagina } from "@/components/schede-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { SELECT_CLASS, TD, TH } from "../../lifecycle/_comune";

const TUTTI = "";

/**
 * Accessi degli agenti (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md).
 *
 * Un gettone d'agente non si salva: di ogni accesso resta la decisione del cancello, una riga per
 * strumento che l'agente ha chiamato per conto di una persona (`/v1/agent-access`,
 * `agent_capability:read`; la piattaforma vede tutti i tenant, il Direttore HR il suo). Per persona:
 * quante letture e scritture sono passate e quante il cancello ne ha fermate; per decisione:
 * l'operazione con il nome del permesso, la ragione in parole, l'esito in ultima colonna.
 */
export default function AgentAccessPage() {
  const { t, i18n } = useTranslation("hr");
  const fmt = useFormat();
  const inglese = (i18n.language ?? "it").startsWith("en");
  const puo = useCan("agent_capability:read");
  const [giorni, setGiorni] = useState(7);
  const [tenant, setTenant] = useState(TUTTI);
  const [tipo, setTipo] = useState<AgentAccessKind | "">("");
  const q = useQuery({
    queryKey: ["agent-access", giorni],
    queryFn: ({ signal }) => apiFetch<AgentAccessResponse>(`/v1/agent-access?days=${giorni}`, { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });

  const tenants = useMemo(
    () => [...new Set((q.data?.people ?? []).map((p) => p.tenantName))].sort((a, b) => a.localeCompare(b, "it")),
    [q.data],
  );
  const persone = (q.data?.people ?? []).filter((p) => tenant === TUTTI || p.tenantName === tenant);
  const decisioni = (q.data?.decisions ?? []).filter(
    (d) => (tenant === TUTTI || d.tenantName === tenant) && (tipo === "" || d.kind === tipo),
  );
  const piuTenant = tenants.length > 1;

  return (
    <div data-testid="agent-access-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("agentAccess.title")} description={t("agentAccess.description")} />
      {!puo ? (
        <StatoNegato testId="agent-access-denied" />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("lifecycle.window")}</span>
              <select data-testid="agent-access-window" className={SELECT_CLASS} value={giorni} onChange={(e) => setGiorni(Number(e.target.value))}>
                {AGENT_ACCESS_WINDOW_DAYS.map((d) => <option key={d} value={d}>{t("agentAccess.windowOption", { count: d })}</option>)}
              </select>
              {q.data ? <span className="block text-xs text-muted-foreground">{t("lifecycle.period", { da: fmt.data(q.data.from), a: fmt.data(q.data.to) })}</span> : null}
            </label>
            {piuTenant ? (
              <label className="space-y-1 text-sm">
                <span className="block">{t("agentAccess.fields.tenant")}</span>
                <select data-testid="agent-access-tenant" className={SELECT_CLASS} value={tenant} onChange={(e) => setTenant(e.target.value)}>
                  <option value={TUTTI}>{t("agentAccess.all")}</option>
                  {tenants.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </label>
            ) : null}
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="agent-access-count">
                {t("agentAccess.totals", {
                  count: q.data.totals.decisions, n: fmt.numero(q.data.totals.decisions),
                  passate: fmt.numero(q.data.totals.allowed), fermate: fmt.numero(q.data.totals.refused),
                  persone: fmt.numero(q.data.totals.people),
                })}
              </p>
            ) : null}
          </div>
          {q.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("agentAccess.error")} testId="agent-access-error" onRiprova={() => void q.refetch()} />
          ) : (q.data?.totals.decisions ?? 0) === 0 ? (
            <StatoVuoto testId="agent-access-empty" titolo={t("agentAccess.emptyTitle")} motivo={t("agentAccess.emptyDesc")} />
          ) : (
            <SchedePagina
              schede={[
                {
                  id: "persone", titolo: t("agentAccess.tabs.people"), conteggio: persone.length,
                  contenuto: (
                    <div className="overflow-x-auto rounded-card border border-border">
                      <table className="w-full text-sm" data-testid="agent-access-people">
                        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className={TH}>{t("agentAccess.fields.person")}</th>
                            {piuTenant ? <th className={TH}>{t("agentAccess.fields.tenant")}</th> : null}
                            <th className={`${TH} text-right`}>{t("agentAccess.fields.reads")}</th>
                            <th className={`${TH} text-right`}>{t("agentAccess.fields.writes")}</th>
                            <th className={`${TH} text-right`}>{t("agentAccess.fields.conversations")}</th>
                            <th className={TH}>{t("agentAccess.fields.lastAt")}</th>
                            <th className={`${TH} text-right`}>{t("agentAccess.fields.refused")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {persone.map((p) => (
                            <tr key={`${p.userId ?? "?"}-${p.tenantName}`} data-testid="agent-access-person-row">
                              <td className={`${TD} font-medium`}>{p.userId ? <NomePersona nome={p.personName} id={p.userId} /> : t("agentAccess.unknownPerson")}</td>
                              {piuTenant ? <td className={TD}>{p.tenantName}</td> : null}
                              <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.reads)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.writes)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.conversations)}</td>
                              <td className={`${TD} tabular-nums`}>{fmt.dataOra(p.lastAt)}</td>
                              <td className={`${TD} text-right tabular-nums`}>{fmt.numero(p.refused)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                },
                {
                  id: "decisioni", titolo: t("agentAccess.tabs.decisions"), conteggio: decisioni.length,
                  contenuto: (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-end gap-4">
                        <label className="space-y-1 text-sm">
                          <span className="block">{t("agentAccess.fields.kind")}</span>
                          <select data-testid="agent-access-kind" className={SELECT_CLASS} value={tipo} onChange={(e) => setTipo(e.target.value as AgentAccessKind | "")}>
                            <option value="">{t("agentAccess.all")}</option>
                            {(["READ", "WRITE", "VIEW", "REFUSED"] as const).map((k) => <option key={k} value={k}>{t(`agentAccess.kind.${k}`)}</option>)}
                          </select>
                        </label>
                        {q.data && q.data.decisionsTotal > q.data.decisions.length ? (
                          <p className="text-sm text-muted-foreground" data-testid="agent-access-truncated">
                            {t("agentAccess.truncated", { n: fmt.numero(q.data.decisions.length), totale: fmt.numero(q.data.decisionsTotal) })}
                          </p>
                        ) : null}
                      </div>
                      {decisioni.length === 0 ? (
                        <StatoVuoto testId="agent-access-decisions-empty" titolo={t("agentAccess.emptyFilter")} />
                      ) : (
                        <div className="overflow-x-auto rounded-card border border-border">
                          <table className="w-full text-sm" data-testid="agent-access-decisions">
                            <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                              <tr>
                                <th className={TH}>{t("agentAccess.fields.at")}</th>
                                <th className={TH}>{t("agentAccess.fields.person")}</th>
                                {piuTenant ? <th className={TH}>{t("agentAccess.fields.tenant")}</th> : null}
                                <th className={TH}>{t("agentAccess.fields.kind")}</th>
                                <th className={TH}>{t("agentAccess.fields.operation")}</th>
                                <th className={TH}>{t("agentAccess.fields.reason")}</th>
                                <th className={TH}>{t("agentAccess.fields.outcome")}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {decisioni.map((d) => (
                                <tr key={d.id} data-testid="agent-access-decision-row">
                                  <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmt.dataOra(d.at)}</td>
                                  <td className={TD}>{d.userId ? <NomePersona nome={d.personName} id={d.userId} /> : t("agentAccess.unknownPerson")}</td>
                                  {piuTenant ? <td className={TD}>{d.tenantName}</td> : null}
                                  <td className={TD}>{t(`agentAccess.kind.${d.kind}`)}</td>
                                  <td className={TD}>{d.operationLabel ? (inglese ? d.operationLabel.en : d.operationLabel.it) : t("agentAccess.operationWithoutName")}</td>
                                  <td className={TD}>{t(`agentAccess.reason.${d.reason}`)}</td>
                                  <td className={TD}>
                                    <Badge variant={d.allowed ? "default" : "outline"}>{d.allowed ? t("agentAccess.allowed") : t("agentAccess.refused")}</Badge>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
