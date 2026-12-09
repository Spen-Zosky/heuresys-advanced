"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Badge, Button } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import type { MeLearningCandidate, MeLearningCandidatesResponse, MeLearningResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { StatusPill } from "@/components/status-pill";

export default function MeLearningCataloguePage() {
  const { t } = useTranslation("ess");
  const qc = useQueryClient();
  const [lastEnrolled, setLastEnrolled] = useState<string | null>(null);

  // Il mio spazio (Enzo, 7/12/2026, scelta 2B «Solo per te»): i percorsi che la propria posizione
  // richiede e quelli che sviluppano le competenze che chiede. Niente ricerca nel resto del
  // catalogo.
  const paths = useQuery({
    queryKey: ["me", "learning", "catalogue"],
    queryFn: () => apiFetch<MeLearningCandidatesResponse>("/v1/me/learning/catalogue"),
  });

  // D2-21: un percorso gia' assegnato (anche completato) non si offre come «Iscriviti»
  const mine = useQuery({ queryKey: ["me", "learning"], queryFn: () => apiFetch<MeLearningResponse>("/v1/me/learning") });
  const assignedPathIds = new Set((mine.data?.items ?? []).map((a) => a.pathId).filter((x): x is string => !!x));

  const enroll = useMutation({
    mutationFn: (learningPathId: string) =>
      apiFetch("/v1/me/learning/enrollments", {
        method: "POST",
        body: { learningPathId },
      }),
    onSuccess: (_data, learningPathId) => {
      // Il nome del percorso, non il suo identificativo.
      setLastEnrolled(paths.data?.items.find((p) => p.learningPathId === learningPathId)?.name ?? learningPathId);
      qc.invalidateQueries({ queryKey: ["me", "learning"] });
    },
  });

  const columns: DataColumn<MeLearningCandidate>[] = [
    {
      header: t("catalogue.colPath"),
      cell: (p) => (
        <div>
          <p className="font-medium text-foreground">{p.name}</p>
          {p.description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>
          ) : null}
        </div>
      ),
    },
    { header: t("catalogue.colCode"), secondaria: true, cell: (p) => <span className="font-mono text-xs text-muted-foreground" data-grezzo="">{p.code}</span> },
    {
      // Il perché è la ragione per cui il percorso è qui: un requisito della mia posizione
      // (obbligatorio o consigliato) o le competenze della mia posizione che sviluppa.
      header: t("catalogue.colWhy"),
      cell: (p) => (
        <div className="space-y-1">
          {p.mandatory !== null ? (
            <StatusPill tone={p.mandatory ? "info" : "neutral"}>
              {p.mandatory ? t("catalogue.whyMandatory") : t("catalogue.whyRecommended")}
            </StatusPill>
          ) : null}
          {p.skills ? (
            <p className="text-xs text-muted-foreground">{t("catalogue.whySkills", { skills: p.skills })}</p>
          ) : null}
        </div>
      ),
    },
    {
      header: t("catalogue.colAction"),
      align: "right",
      cell: (p) => assignedPathIds.has(p.learningPathId) ? (
        <Badge variant="outline" data-testid="learning-catalogue-assigned">{t("catalogue.alreadyAssigned")}</Badge>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="learning-catalogue-enroll"
          disabled={enroll.isPending}
          onClick={() => void enroll.mutate(p.learningPathId)}
        >
          {enroll.isPending ? t("catalogue.enrolling") : t("catalogue.enroll")}
        </Button>
      ),
    },
  ];

  return (
    <div data-testid="learning-catalogue-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <Link
        href="/me/learning"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        data-testid="learning-catalogue-back"
      >
        {t("catalogue.back")}
      </Link>

      <PageHeader
        data-testid="learning-catalogue-title"
        title={t("catalogue.title")}
        description={t("catalogue.description")}
        badges={
          <Badge variant="secondary" data-testid="learning-catalogue-count">
            {paths.data ? t("catalogue.count", { count: paths.data.total }) : paths.isError ? t("common:stato.nonDisponibile") : t("common:loading")}
          </Badge>
        }
      />

      <p className="text-sm text-muted-foreground" data-testid="learning-catalogue-per-te">
        {paths.data?.fromPositionTitle
          ? t("catalogue.perTeDaPosizione", { posizione: paths.data.fromPositionTitle })
          : t("catalogue.perTeDesc")}
      </p>

      <div data-testid="learning-catalogue-list">
        <EntityTable<MeLearningCandidate>
          isLoading={paths.isLoading}
          isError={paths.isError}
          error={paths.error}
          errorMessage={t("catalogue.errorMessage")}
          rows={paths.data?.items ?? []}
          originPath="/v1/me/learning/catalogue"
          rowKey={(p) => p.learningPathId}
          rowTestId="learning-catalogue-row"
          columns={columns}
          emptyTestId="learning-catalogue-empty"
          emptyTitle={t("catalogue.emptyTitle")}
          emptyDescription={t("catalogue.emptyDesc")}
          caption={t("catalogue.caption")}
        />
      </div>

      {enroll.isError ? (
        <Badge variant="outline" className="border-danger text-danger" data-testid="learning-catalogue-error">
          {t("catalogue.errorEnroll")}
        </Badge>
      ) : null}
      {lastEnrolled ? (
        <Badge variant="outline" className="border-success text-success" data-testid="learning-catalogue-enrolled">
          {t("catalogue.enrolledConfirm", { path: lastEnrolled })}
        </Badge>
      ) : null}
    </div>
  );
}
