"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, Button, Input } from "@heuresys/ui";
import {
  ME_CERTIFICATE_TYPES,
  ME_EXPENSE_CATEGORIES,
  ME_REQUEST_KINDS,
  type CreateMeRequestBody,
  type MeRequestKind,
  type MeRequestItem,
  type MeRequestListResponse,
  type MeRequestSubmitted,
} from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { isApiError } from "@/lib/api/errors";
import { useCan } from "@/lib/api/auth";
import { useEnumLabel } from "@/lib/enum-labels";
import { useFormat } from "@/lib/format";
import { oggiARoma } from "@/lib/oggi-a-roma";
import { SELECT_CLASS, TD, TH } from "../../lifecycle/_comune";

/**
 * Le mie richieste (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 4b).
 *
 * Certificati, note spese e richieste generiche all'azienda, con le ferie e i permessi nello stesso elenco
 * (`/v1/me/requests`, `user_profile:read:self`). Una richiesta nuova parte solo quando la persona preme
 * «Invia» (`user_profile:update:self`) e diventa una richiesta di approvazione: la nota spese per il
 * responsabile diretto, il resto per la Direzione HR. Le ferie si chiedono dalla loro pagina.
 */

export default function MeRequestsPage() {
  const { t } = useTranslation("ess");
  const fmt = useFormat();
  const enumLabel = useEnumLabel();
  const qc = useQueryClient();
  const puo = useCan("user_profile:read:self");
  const puoInviare = useCan("user_profile:update:self");
  const q = useQuery({
    queryKey: ["me", "requests"],
    queryFn: ({ signal }) => apiFetch<MeRequestListResponse>("/v1/me/requests", { signal }),
    enabled: puo,
    retry: 0,
  });

  const [tipo, setTipo] = useState<MeRequestKind>("CERTIFICATO");
  const [certificato, setCertificato] = useState<(typeof ME_CERTIFICATE_TYPES)[number]>("SERVIZIO");
  const [categoria, setCategoria] = useState<(typeof ME_EXPENSE_CATEGORIES)[number]>("TRASFERTA");
  const [data, setData] = useState(oggiARoma());
  const [importo, setImporto] = useState("");
  const [oggetto, setOggetto] = useState("");
  const [testo, setTesto] = useState("");

  const corpo = (): CreateMeRequestBody | null => {
    if (tipo === "CERTIFICATO") return { kind: "CERTIFICATO", certificate: certificato, ...(testo.trim() ? { note: testo.trim() } : {}) };
    if (tipo === "NOTA_SPESE") {
      const n = Number(importo.replace(",", "."));
      if (!(n > 0) || n > 10_000 || testo.trim().length < 3 || !data || data > oggiARoma()) return null;
      return { kind: "NOTA_SPESE", expenseDate: data, category: categoria, amountEur: n, description: testo.trim() };
    }
    if (oggetto.trim().length < 3 || testo.trim().length < 3) return null;
    return { kind: "RICHIESTA_GENERICA", subject: oggetto.trim(), description: testo.trim() };
  };

  const invia = useMutation({
    mutationFn: (body: CreateMeRequestBody) => apiFetch<MeRequestSubmitted>("/v1/me/requests", { method: "POST", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["me", "requests"] });
      setImporto(""); setOggetto(""); setTesto("");
    },
  });
  const pronto = corpo();
  const erroreInvio = invia.error
    ? isApiError(invia.error) && invia.error.code === "NO_APPROVER_RESOLVABLE" ? t("meRequests.noApprover") : t("meRequests.submitError")
    : null;

  const righe = q.data?.items ?? [];
  /** La descrizione nella lingua della pagina, dai dettagli della richiesta; il titolo registrato solo se mancano. */
  const descrizione = (r: MeRequestItem): string => {
    if (r.kind === "CERTIFICATO" && r.certificate) return t(`meRequests.certificates.${r.certificate}`);
    if (r.kind === "NOTA_SPESE" && r.category) {
      return r.expenseDate ? t("meRequests.expenseOf", { category: t(`meRequests.categories.${r.category}`), date: fmt.data(r.expenseDate) }) : t(`meRequests.categories.${r.category}`);
    }
    if (r.kind === "RICHIESTA_GENERICA" && r.subject) return r.subject;
    if (r.kind === "FERIE_PERMESSI" && r.leaveType && r.startDate && r.endDate) {
      return t("meRequests.leaveOf", { type: enumLabel("leaveType", r.leaveType), from: fmt.data(r.startDate), to: fmt.data(r.endDate) });
    }
    return r.title;
  };

  return (
    <div data-testid="me-requests-page" className="mx-auto max-w-6xl space-y-6 px-6 pb-8">
      <PageHeader title={t("meRequests.title")} description={t("meRequests.description")} />
      {!puo ? (
        <StatoNegato testId="me-requests-denied" />
      ) : q.isLoading ? (
        <StatoCaricamento />
      ) : q.isError ? (
        <StatoErrore errore={q.error} titolo={t("meRequests.error")} testId="me-requests-error" onRiprova={() => void q.refetch()} />
      ) : (
        <SchedePagina
          schede={[
            {
              id: "elenco",
              titolo: t("meRequests.tabs.list"),
              conteggio: righe.length,
              contenuto: righe.length === 0 ? (
                <StatoVuoto testId="me-requests-empty" titolo={t("meRequests.emptyTitle")} motivo={t("meRequests.emptyDesc")} />
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground" data-testid="me-requests-count">
                    {t("meRequests.count", { count: q.data!.totals.all, n: fmt.numero(q.data!.totals.all), aperte: fmt.numero(q.data!.totals.pending) })}
                  </p>
                  <div className="overflow-x-auto rounded-card border border-border">
                    <table className="w-full text-sm" data-testid="me-requests-table">
                      <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className={TH}>{t("meRequests.fields.request")}</th>
                          <th className={TH}>{t("meRequests.fields.kind")}</th>
                          <th className={TH}>{t("meRequests.fields.sent")}</th>
                          <th className={`${TH} text-right`}>{t("meRequests.fields.amount")}</th>
                          <th className={TH}>{t("meRequests.fields.decides")}</th>
                          <th className={TH}>{t("meRequests.fields.status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {righe.map((r) => (
                          <tr key={r.approvalRequestId} data-testid="me-requests-row">
                            <td className={`${TD} font-medium`}>{descrizione(r)}</td>
                            <td className={TD}>{t(`meRequests.kinds.${r.kind}`)}</td>
                            <td className={`${TD} tabular-nums`}>{fmt.data(r.createdAt)}</td>
                            <td className={`${TD} text-right tabular-nums`}>{r.amountEur === null ? "—" : fmt.importo(r.amountEur, "EUR", 2)}</td>
                            <td className={TD}>{r.pendingApprovers.length === 0 ? "—" : r.pendingApprovers.length > 2
                              ? t("meRequests.manyApprovers", { first: r.pendingApprovers[0], count: r.pendingApprovers.length - 1, n: fmt.numero(r.pendingApprovers.length - 1) })
                              : r.pendingApprovers.join("; ")}</td>
                            <td className={TD}>
                              <Badge variant={r.status === "REJECTED" ? "destructive" : r.status === "PENDING" ? "secondary" : "default"}>
                                {enumLabel("approvalStatus", r.status)}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ),
            },
            ...(puoInviare ? [{
              id: "nuova",
              titolo: t("meRequests.tabs.new"),
              contenuto: (
                <form data-testid="me-requests-form" className="max-w-2xl space-y-4"
                  onSubmit={(e) => { e.preventDefault(); if (pronto) invia.mutate(pronto); }}>
                  <label className="block space-y-1 text-sm">
                    <span className="block font-medium">{t("meRequests.fields.kind")}</span>
                    <select data-testid="me-requests-kind" className={SELECT_CLASS} value={tipo} onChange={(e) => { setTipo(e.target.value as MeRequestKind); invia.reset(); }}>
                      {ME_REQUEST_KINDS.map((k) => <option key={k} value={k}>{t(`meRequests.kinds.${k}`)}</option>)}
                    </select>
                    <span className="block text-xs text-muted-foreground">{t(`meRequests.routing.${tipo}`)}</span>
                  </label>
                  {tipo === "CERTIFICATO" ? (
                    <label className="block space-y-1 text-sm">
                      <span className="block font-medium">{t("meRequests.fields.certificate")}</span>
                      <select data-testid="me-requests-certificate" className={SELECT_CLASS} value={certificato} onChange={(e) => setCertificato(e.target.value as typeof certificato)}>
                        {ME_CERTIFICATE_TYPES.map((c) => <option key={c} value={c}>{t(`meRequests.certificates.${c}`)}</option>)}
                      </select>
                    </label>
                  ) : null}
                  {tipo === "NOTA_SPESE" ? (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <label className="block space-y-1 text-sm">
                        <span className="block font-medium">{t("meRequests.fields.expenseDate")}</span>
                        <Input type="date" data-testid="me-requests-date" value={data} max={oggiARoma()} onChange={(e) => setData(e.target.value)} />
                      </label>
                      <label className="block space-y-1 text-sm">
                        <span className="block font-medium">{t("meRequests.fields.category")}</span>
                        <select data-testid="me-requests-category" className={SELECT_CLASS} value={categoria} onChange={(e) => setCategoria(e.target.value as typeof categoria)}>
                          {ME_EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`meRequests.categories.${c}`)}</option>)}
                        </select>
                      </label>
                      <label className="block space-y-1 text-sm">
                        <span className="block font-medium">{t("meRequests.fields.amountEur")}</span>
                        <Input inputMode="decimal" data-testid="me-requests-amount" value={importo} onChange={(e) => setImporto(e.target.value)} placeholder="0,00" />
                      </label>
                    </div>
                  ) : null}
                  {tipo === "RICHIESTA_GENERICA" ? (
                    <label className="block space-y-1 text-sm">
                      <span className="block font-medium">{t("meRequests.fields.subject")}</span>
                      <Input data-testid="me-requests-subject" value={oggetto} maxLength={200} onChange={(e) => setOggetto(e.target.value)} />
                    </label>
                  ) : null}
                  <label className="block space-y-1 text-sm">
                    <span className="block font-medium">{t(tipo === "CERTIFICATO" ? "meRequests.fields.note" : "meRequests.fields.description")}</span>
                    <textarea data-testid="me-requests-text" rows={4} maxLength={2000} value={testo} onChange={(e) => setTesto(e.target.value)}
                      className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  </label>
                  {erroreInvio ? <p className="text-sm text-danger" data-testid="me-requests-submit-error">{erroreInvio}</p> : null}
                  {invia.isSuccess ? (
                    <p className="text-sm text-success" data-testid="me-requests-success">
                      {t("meRequests.submitted", { approvers: invia.data.approverNames.slice(0, 3).join("; ") })}{" "}
                      <Link href="/me/approvals" className="underline underline-offset-2">{t("meRequests.trackLink")}</Link>
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {t("meRequests.timeOffHint")}{" "}
                    <Link href="/me/time-off" className="underline underline-offset-2">{t("meRequests.timeOffLink")}</Link>
                  </p>
                  <Button type="submit" data-testid="me-requests-submit" disabled={!pronto || invia.isPending}>
                    {invia.isPending ? t("meRequests.submitting") : t("meRequests.submit")}
                  </Button>
                </form>
              ),
            }] : []),
          ]}
        />
      )}
    </div>
  );
}
