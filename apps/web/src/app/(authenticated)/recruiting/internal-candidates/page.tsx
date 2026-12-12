"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge } from "@heuresys/ui";
import Link from "next/link";
import {
  USER_TARGET_POSITION_HORIZON_VALUES,
  type CandidateApplicationListResponse,
  type CandidateListResponse,
  type JobPostingListResponse,
  USER_TARGET_POSITION_REVIEW_STATUS_VALUES,
  type UserTargetPositionListResponse,
} from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { NomePersona } from "@/components/nome-persona";
import { Riferimento } from "@/components/scheda-rapida";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { useRubrica } from "@/lib/leggibile";
import { candidateName } from "@/lib/recruiting";
import { SELECT_CLASS, TD, TH } from "../../lifecycle/_comune";

/**
 * Le posizioni obiettivo: le persone del tenant che puntano a una posizione, gli obiettivi di carriera
 * (`/v1/user-target-positions`, `career_succession:read`), con la posizione obiettivo, la sua unità
 * e chi la occupa oggi, l'orizzonte, chi revisiona e lo stato della revisione. È la riserva da cui
 * la selezione interna parte prima di cercare fuori. La revisione si fa dove già si fa (la scheda
 * di carriera), qui si legge.
 */
function PosizioniObiettivo() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puo = useCan("career_succession:read");
  const rubrica = useRubrica();
  const [stato, setStato] = useState("");
  const [orizzonte, setOrizzonte] = useState("");
  const parametri = new URLSearchParams({ limit: "200" });
  if (stato) parametri.set("reviewStatus", stato);
  if (orizzonte) parametri.set("horizon", orizzonte);
  const q = useQuery({
    queryKey: ["user-target-positions", "candidati-interni", stato, orizzonte],
    queryFn: ({ signal }) => apiFetch<UserTargetPositionListResponse>(`/v1/user-target-positions?${parametri.toString()}`, { signal }),
    enabled: puo,
    retry: 0,
    staleTime: 60_000,
  });

  const posizioni = useMemo(() => new Map((rubrica.data?.posizioni ?? []).map((p) => [p.id, p] as const)), [rubrica.data]);
  const persone = useMemo(() => new Map((rubrica.data?.persone ?? []).map((p) => [p.id, p.etichetta] as const)), [rubrica.data]);
  const righe = useMemo(
    () => [...(q.data?.items ?? [])].sort((a, b) =>
      (persone.get(a.userId) ?? "~").localeCompare(persone.get(b.userId) ?? "~", "it")),
    [q.data, persone],
  );

  return (
    <div className="space-y-6">
      {!puo ? null : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm">
              <span className="block">{t("internalCandidates.fields.status")}</span>
              <select data-testid="internal-candidates-filter-status" className={SELECT_CLASS} value={stato} onChange={(e) => setStato(e.target.value)}>
                <option value="">{t("internalCandidates.all")}</option>
                {USER_TARGET_POSITION_REVIEW_STATUS_VALUES.map((s) => <option key={s} value={s}>{t(`internalCandidates.status.${s}`)}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="block">{t("internalCandidates.fields.horizon")}</span>
              <select data-testid="internal-candidates-filter-horizon" className={SELECT_CLASS} value={orizzonte} onChange={(e) => setOrizzonte(e.target.value)}>
                <option value="">{t("internalCandidates.all")}</option>
                {USER_TARGET_POSITION_HORIZON_VALUES.map((h) => <option key={h} value={h}>{t(`internalCandidates.horizon.${h}`)}</option>)}
              </select>
            </label>
            {q.data ? (
              <p className="text-sm text-muted-foreground" data-testid="internal-candidates-count">
                {t("internalCandidates.count", { count: q.data.total, n: fmt.numero(righe.length), totale: fmt.numero(q.data.total) })}
              </p>
            ) : null}
          </div>
          {q.isLoading || rubrica.isLoading ? (
            <StatoCaricamento />
          ) : q.isError ? (
            <StatoErrore errore={q.error} titolo={t("internalCandidates.error")} testId="internal-candidates-error" onRiprova={() => void q.refetch()} />
          ) : righe.length === 0 ? (
            <StatoVuoto testId="internal-candidates-empty" titolo={t("internalCandidates.emptyTitle")} motivo={t("internalCandidates.emptyDesc")} />
          ) : (
            <div className="overflow-x-auto rounded-card border border-border">
              <table className="w-full text-sm" data-testid="internal-candidates-table">
                <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className={TH}>{t("internalCandidates.fields.person")}</th>
                    <th className={TH}>{t("internalCandidates.fields.target")}</th>
                    <th className={TH}>{t("internalCandidates.fields.unit")}</th>
                    <th className={TH}>{t("internalCandidates.fields.holder")}</th>
                    <th className={TH}>{t("internalCandidates.fields.horizon")}</th>
                    <th className={TH}>{t("internalCandidates.fields.reviewer")}</th>
                    <th className={TH}>{t("internalCandidates.fields.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {righe.map((r) => {
                    const p = posizioni.get(r.positionId);
                    return (
                      <tr key={r.userTargetPositionId} data-testid="internal-candidate-row">
                        <td className={`${TD} font-medium`}><NomePersona nome={null} id={r.userId} /></td>
                        <td className={TD}><Riferimento tipo="posizione" id={r.positionId}>{p?.titolo ?? t("internalCandidates.positionNotVisible")}</Riferimento></td>
                        <td className={TD}>{p?.unitaId ? <Riferimento tipo="unita" id={p.unitaId}>{p.unita ?? "—"}</Riferimento> : "—"}</td>
                        <td className={TD}>{p?.titolareId ? <NomePersona nome={p.titolare} id={p.titolareId} /> : t("internalCandidates.vacant")}</td>
                        <td className={TD}>{r.horizon ? t(`internalCandidates.horizon.${r.horizon}`) : "—"}</td>
                        <td className={TD}>{r.reviewerUserId ? <NomePersona nome={null} id={r.reviewerUserId} /> : "—"}</td>
                        <td className={TD}>
                          <Badge variant={r.reviewStatus === "APPROVED" ? "default" : "outline"} data-testid="internal-candidate-status">
                            {t(`internalCandidates.status.${r.reviewStatus}`)}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Le candidature interne agli annunci: le candidature (`/v1/candidate-applications`,
 * `candidate:read`) dei candidati con provenienza interna (`/v1/candidates`, source INTERNAL),
 * con l'annuncio, il giorno e lo stadio in ultima colonna. La candidatura si apre dal nome.
 */
function CandidatureAgliAnnunci() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const puoAnnunci = useCan("requisition:read");
  const candidature = useQuery({
    queryKey: ["candidate-applications", "elenco", 200],
    queryFn: ({ signal }) => apiFetch<CandidateApplicationListResponse>("/v1/candidate-applications?limit=200", { signal }),
    retry: 0,
    staleTime: 60_000,
  });
  const candidati = useQuery({
    queryKey: ["candidates", "interni"],
    queryFn: ({ signal }) => apiFetch<CandidateListResponse>("/v1/candidates?source=INTERNAL&limit=200", { signal }),
    retry: 0,
    staleTime: 60_000,
  });
  const annunci = useQuery({
    queryKey: ["job-postings", "elenco", 200],
    queryFn: ({ signal }) => apiFetch<JobPostingListResponse>("/v1/job-postings?limit=200", { signal }),
    enabled: puoAnnunci,
    retry: 0,
    staleTime: 60_000,
  });
  const righe = useMemo(() => {
    const persone = new Map((candidati.data?.items ?? []).map((c) => [c.candidateId, c] as const));
    const titoli = new Map((annunci.data?.items ?? []).map((p) => [p.postingId, p.title] as const));
    return (candidature.data?.items ?? []).flatMap((a) => {
      const c = persone.get(a.candidateId);
      if (!c) return [];
      return [{ a, nome: candidateName(c), chiave: `${c.lastName} ${c.firstName}`.toLocaleLowerCase("it"), annuncio: titoli.get(a.postingId) ?? null }];
    }).sort((x, y) => x.chiave.localeCompare(y.chiave, "it"));
  }, [candidature.data, candidati.data, annunci.data]);

  if (candidature.isLoading || candidati.isLoading) return <StatoCaricamento />;
  if (candidature.isError || candidati.isError) {
    return (
      <StatoErrore errore={candidature.error ?? candidati.error} titolo={t("internalCandidates.error")} testId="internal-applications-error"
        onRiprova={() => { void candidature.refetch(); void candidati.refetch(); }} />
    );
  }
  if (righe.length === 0) {
    return <StatoVuoto testId="internal-applications-empty" titolo={t("internalCandidates.applications.emptyTitle")} motivo={t("internalCandidates.applications.emptyDesc")} />;
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground" data-testid="internal-applications-count">
        {t("internalCandidates.applications.count", { count: righe.length, n: fmt.numero(righe.length) })}
      </p>
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm" data-testid="internal-applications-table">
          <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className={TH}>{t("recruiting.fields.candidate")}</th>
              <th className={TH}>{t("recruiting.fields.posting")}</th>
              <th className={TH}>{t("recruiting.fields.appliedOn")}</th>
              <th className={TH}>{t("recruiting.fields.stage")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {righe.map(({ a, nome, annuncio }) => (
              <tr key={a.applicationId} data-testid="internal-application-row">
                <td className={`${TD} font-medium`}>
                  <Link href={`/recruiting/applications/${a.applicationId}`} className="hover:underline">{nome}</Link>
                </td>
                <td className={TD}>{annuncio ?? t("internalCandidates.applications.postingNotVisible")}</td>
                <td className={`${TD} tabular-nums`}>{fmt.data(a.appliedOn)}</td>
                <td className={TD}>
                  <Badge variant={a.stage === "HIRED" ? "default" : "outline"}>{t(`recruiting.stage.${a.stage}`)}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Candidature interne (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 3): la selezione interna vista dai
 * due lati. Le candidature dei dipendenti agli annunci aperti, per chi gestisce i candidati
 * (`candidate:read`), e le posizioni obiettivo, per chi legge la carriera e successione
 * (`career_succession:read`). Una scheda compare solo a chi ha il suo permesso: nessuna porta a 403.
 */
export default function InternalCandidatesPage() {
  const { t } = useTranslation("hr");
  const puoCandidature = useCan("candidate:read");
  const puoObiettivi = useCan("career_succession:read");
  return (
    <div data-testid="internal-candidates-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("internalCandidates.title")} description={t("internalCandidates.description")} />
      {!puoCandidature && !puoObiettivi ? (
        <StatoNegato testId="internal-candidates-denied" />
      ) : (
        <SchedePagina
          schede={[
            { id: "candidature", titolo: t("internalCandidates.tabs.applications"), nascosta: !puoCandidature, contenuto: <CandidatureAgliAnnunci /> },
            { id: "obiettivi", titolo: t("internalCandidates.tabs.targets"), nascosta: !puoObiettivi, contenuto: <PosizioniObiettivo /> },
          ]}
        />
      )}
    </div>
  );
}
