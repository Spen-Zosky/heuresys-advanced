"use client";

import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import type { AgentActivity } from "@heuresys/shared/schemas/agent-conversations";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { elencoConversazioni, leggiConversazione } from "@/lib/agente/conversazioni";
import { useFormat } from "@/lib/format";

/** Gli agenti che oggi aprono conversazioni, con il loro nome; un codice nuovo si legge come «Agente». */
const AGENTI_NOTI = new Set(["assistente-hr"]);

/**
 * Conversazioni con gli agenti (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2; ADR-0056 D4, ADR-0063).
 *
 * Le conversazioni della persona con l'assistente (`/v1/agent-conversations`,
 * `agent_conversation:use:self`: ognuno vede solo le sue): il titolo, l'agente, quando è iniziata
 * e lo stato dell'ultimo giro. Una conversazione si apre sulla riga e mostra i giri, cioè la
 * richiesta, l'esito e quante proposte di scrittura aspettano ancora la conferma della persona.
 * Le decisioni sulle proposte restano nella finestra dell'assistente, dove passano dal gateway.
 */
export default function AgentConversationsPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("agent_conversation:use:self");
  const [aperta, setAperta] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["agent-conversations", "elenco"],
    queryFn: () => elencoConversazioni(),
    enabled: puo,
    retry: 0,
    staleTime: 30_000,
  });
  const righe = useMemo(() => [...(q.data ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [q.data]);
  const agente = (codice: string) => (AGENTI_NOTI.has(codice) ? t(`agentConversations.agent.${codice}`) : t("agentConversations.agent.other"));

  return (
    <div data-testid="agent-conversations-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("agentConversations.title")} description={t("agentConversations.description")} />
      {!puo ? (
        <StatoNegato testId="agent-conversations-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("agentConversations.error")} testId="agent-conversations-error" onRiprova={() => void q.refetch()} />
      ) : righe.length === 0 ? (
        <StatoVuoto testId="agent-conversations-empty" titolo={t("agentConversations.emptyTitle")} motivo={t("agentConversations.emptyDesc")} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" data-testid="agent-conversations-count">
            {t("agentConversations.count", { count: righe.length, n: fmt.numero(righe.length) })}
          </p>
          <div className="overflow-x-auto rounded-card border border-border">
            <table className="w-full text-sm" data-testid="agent-conversations-table">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">{t("agentConversations.fields.title")}</th>
                  <th className="px-4 py-2">{t("agentConversations.fields.agent")}</th>
                  <th className="px-4 py-2">{t("agentConversations.fields.startedAt")}</th>
                  <th className="px-4 py-2">{t("agentConversations.fields.updatedAt")}</th>
                  <th className="px-4 py-2">{t("agentConversations.fields.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {righe.map((c) => {
                  const espansa = aperta === c.id;
                  return (
                    <Fragment key={c.id}>
                      <tr data-testid="agent-conversation-row">
                        <td className="px-4 py-2">
                          <button
                            type="button"
                            aria-expanded={espansa}
                            data-testid="agent-conversation-row-open"
                            className="text-left font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
                            onClick={() => setAperta(espansa ? null : c.id)}
                          >
                            {c.title}
                          </button>
                        </td>
                        <td className="px-4 py-2">{agente(c.agentCode)}</td>
                        <td className="px-4 py-2">{fmt.dataOra(c.createdAt)}</td>
                        <td className="px-4 py-2">{fmt.dataOra(c.updatedAt)}</td>
                        <td className="px-4 py-2">
                          <Badge variant="outline" data-testid="agent-conversation-row-status">
                            {c.lastActivityStatus ? t(`agentConversations.activityStatus.${c.lastActivityStatus}`) : t("agentConversations.noActivity")}
                          </Badge>
                        </td>
                      </tr>
                      {espansa && (
                        <tr>
                          <td colSpan={5} className="bg-muted/20 px-4 py-3">
                            <Giri id={c.id} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Giri({ id }: { id: string }) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const q = useQuery({ queryKey: ["agent-conversations", "dettaglio", id], queryFn: () => leggiConversazione(id), retry: 0 });
  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("agentConversations.error")} testId="agent-conversation-detail-error" onRiprova={() => void q.refetch()} />;
  const giri: AgentActivity[] = [...(q.data?.activities ?? [])].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (giri.length === 0) return <p className="text-sm text-muted-foreground">{t("agentConversations.noActivity")}</p>;
  return (
    <ol className="space-y-2" data-testid="agent-conversation-activities">
      {giri.map((g) => (
        <li key={g.id} className="space-y-1 rounded-control border border-border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{g.prompt}</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {fmt.dataOra(g.startedAt)}
              <Badge variant="outline">{t(`agentConversations.activityStatus.${g.status}`)}</Badge>
            </span>
          </div>
          {g.result && <p className="whitespace-pre-line text-muted-foreground">{g.result}</p>}
          {g.pendingProposals > 0 && (
            <p className="text-xs font-medium text-foreground">{t("agentConversations.pending", { count: g.pendingProposals, n: fmt.numero(g.pendingProposals) })}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
