"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import type { CreateMeCareerTargetBody, MeCareerCandidate, MeCareerCandidatesResponse } from "@heuresys/shared";
import { CAREER_TARGET_HORIZON_VALUES, CareerTargetHorizonSchema, CreateMeCareerTargetBodySchema } from "@heuresys/shared";
import { StatusPill } from "@/components/status-pill";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { useFormat } from "@/lib/format";
import { apiFetch } from "../../../../../lib/api/fetch";

// Derivato dal contratto (S1101, 2026-09-14). Prima il form aveva `targetDate` e `notes`, che il
// contratto `CreateMeCareerTargetBodySchema` non dichiara: l'API scartava le due chiavi in silenzio
// e l'utente scriveva una nota che non veniva salvata. La tabella ha `horizon` (tre valori, CHECK).
const CareerTargetSchema = CreateMeCareerTargetBodySchema.extend({
  positionId: z.string().uuid(),
  horizon: z.union([CareerTargetHorizonSchema, z.literal("")]),
});
type CareerTargetValues = z.infer<typeof CareerTargetSchema>;

export default function MeCareerTargetPage() {
  const { t } = useTranslation("ess");
  const qc = useQueryClient();
  const fmt = useFormat();

  // Il mio spazio (Enzo, 7/12/2026, scelta 2B «Solo per te»): si sceglie fra le posizioni dei
  // percorsi di carriera della propria posizione e quelle della propria azienda più compatibili
  // con il proprio profilo. Niente ricerca nel resto del catalogo.
  const candidati = useQuery({
    queryKey: ["me", "career", "candidates"],
    queryFn: () => apiFetch<MeCareerCandidatesResponse>("/v1/me/career/target-candidates"),
  });

  const create = useMutation({
    mutationFn: (body: CareerTargetValues) => {
      const payload: CreateMeCareerTargetBody = {
        positionId: body.positionId,
        horizon: body.horizon === "" ? null : body.horizon,
      };
      return apiFetch("/v1/me/career/target-positions", { method: "POST", body: payload });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me", "career"] }),
  });

  const { register, handleSubmit, setValue, control, formState: { isSubmitting, errors } } =
    useForm<CareerTargetValues>({
      resolver: zodResolver(CareerTargetSchema),
      defaultValues: { positionId: "", horizon: "" },
    });

  const onSubmit = handleSubmit(async (vals) => { await create.mutateAsync(vals); });
  const scelta = useWatch({ control, name: "positionId" });

  const columns: DataColumn<MeCareerCandidate>[] = [
    {
      header: t("careerTarget.colChoose"),
      cell: (c) => (
        <input
          type="radio"
          value={c.positionId}
          aria-label={c.positionTitle}
          data-testid="career-target-choice"
          className="h-4 w-4 accent-foreground"
          {...register("positionId")}
        />
      ),
    },
    {
      header: t("careerTarget.colPosition"),
      cell: (c) => (
        <div>
          <p className="font-medium text-foreground">{c.positionTitle}</p>
          {c.unitName ? <p className="mt-0.5 text-xs text-muted-foreground">{c.unitName}</p> : null}
        </div>
      ),
    },
    {
      header: t("careerTarget.colWhy"),
      cell: (c) => (
        <StatusPill tone="neutral">
          {c.pathStep !== null ? t("careerTarget.whyStep", { step: c.pathStep }) : t("careerTarget.whyCompatible")}
        </StatusPill>
      ),
    },
    {
      header: t("careerTarget.colScore"),
      cell: (c) => c.score === null ? (
        <span className="text-muted-foreground">{t("common:stato.nonDisponibile")}</span>
      ) : (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-2 w-24 overflow-hidden rounded-full bg-muted">
            <span className="block h-full bg-foreground/60" style={{ width: `${Math.max(0, Math.min(1, c.score)) * 100}%` }} />
          </span>
          <span className="font-medium tabular-nums text-foreground">{fmt.percento(c.score, "0-1", 0)}</span>
        </span>
      ),
    },
  ];

  return (
    <div data-testid="career-target-page" className="mx-auto max-w-5xl space-y-6 px-6 pb-8">
      <div className="space-y-3">
        <Link
          href="/me/career"
          data-testid="career-target-back"
          className="inline-flex text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          {t("careerTarget.back")}
        </Link>
        <PageHeader
          data-testid="career-target-title"
          title={t("careerTarget.title")}
          description={t("careerTarget.description")}
        />
      </div>

      <Card>
        <CardHeader><CardTitle as="h2">{t("careerTarget.perTe")}</CardTitle></CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => { void onSubmit(e); }}
            className="space-y-4"
            data-testid="career-target-form"
          >
            <div className="space-y-1.5" data-testid="career-target-position">
              <p className="text-sm text-muted-foreground">
                {candidati.data?.fromPositionTitle
                  ? t("careerTarget.perTeDaPosizione", { posizione: candidati.data.fromPositionTitle })
                  : t("careerTarget.perTeDesc")}
              </p>
              <EntityTable<MeCareerCandidate>
                isLoading={candidati.isLoading}
                isError={candidati.isError}
                error={candidati.error}
                errorMessage={t("careerTarget.errorLoad")}
                rows={candidati.data?.items ?? []}
                rowKey={(c) => c.positionId}
                rowTestId="career-target-row"
                onRowClick={(c) => setValue("positionId", c.positionId, { shouldValidate: true })}
                columns={columns}
                emptyTestId="career-target-empty"
                emptyTitle={t("careerTarget.emptyTitle")}
                emptyDescription={t("careerTarget.emptyDesc")}
                caption={t("careerTarget.caption")}
                originPath="/v1/me/career/target-candidates"
              />
              {errors.positionId && (
                <p className="mt-1 text-xs text-danger">{t("careerTarget.positionRequired")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="horizon" className="text-sm font-medium text-foreground">{t("careerTarget.horizonLabel")}</label>
              <select
                id="horizon"
                data-testid="career-target-horizon"
                className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register("horizon")}
              >
                <option value="">{t("careerTarget.horizonNone")}</option>
                {CAREER_TARGET_HORIZON_VALUES.map((h) => (
                  <option key={h} value={h}>{t(`careerTarget.horizon.${h}`)}</option>
                ))}
              </select>
            </div>

            {create.isError && (
              <p className="text-sm text-danger" data-testid="career-target-error">
                {t("careerTarget.errorSubmit")}
              </p>
            )}
            {create.isSuccess && (
              <p data-testid="career-target-success">
                <StatusPill tone="success">
                  {t("careerTarget.success")}
                </StatusPill>
              </p>
            )}

            <Button
              type="submit"
              data-testid="career-target-submit"
              disabled={isSubmitting || create.isPending || !scelta}
            >
              {create.isPending ? t("careerTarget.submitting") : t("careerTarget.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
