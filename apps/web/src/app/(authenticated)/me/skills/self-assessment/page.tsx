"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import type { MeSkillCandidate, MeSkillCandidatesResponse } from "@heuresys/shared";
import { StatusPill } from "@/components/status-pill";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { apiFetch } from "../../../../../lib/api/fetch";
import { limiteMassimo } from "../../../../../lib/contratto";
import { CreateMeSelfAssessmentBodySchema } from "@heuresys/shared";

// I limiti si leggono dal contratto `CreateMeSelfAssessmentBodySchema` (S1101): il form tiene
// solo cio' che gli e' proprio — il punteggio come testo del campo, prima della conversione.
const C = CreateMeSelfAssessmentBodySchema.shape;
const SelfAssessmentSchema = z.object({
  skillId: z.string().uuid(),
  declaredProficiency: z.string().min(1).max(limiteMassimo(C.declaredProficiency, "declaredProficiency")),
  score: z.string().regex(/^$|^\d+(\.\d+)?$/).optional(),
  comment: z.string().max(limiteMassimo(C.comment, "comment")).optional(),
});
type SelfAssessmentValues = z.infer<typeof SelfAssessmentSchema>;

const PROFICIENCY_LEVELS = ["NOVICE", "ADVANCED_BEGINNER", "COMPETENT", "PROFICIENT", "EXPERT"];

export default function MeSelfAssessmentPage() {
  const { t } = useTranslation("ess");
  const qc = useQueryClient();

  // Il mio spazio (Enzo, 7/12/2026, scelta 2B «Solo per te»): si autovalutano le competenze che
  // la propria posizione chiede (prima le più critiche) e quelle che già si hanno. Niente ricerca
  // nel resto della tassonomia.
  const candidati = useQuery({
    queryKey: ["me", "skills", "candidates"],
    queryFn: () => apiFetch<MeSkillCandidatesResponse>("/v1/me/skills/candidates"),
  });

  const create = useMutation({
    mutationFn: (body: SelfAssessmentValues) => {
      const payload: Record<string, unknown> = {
        skillId: body.skillId,
        declaredProficiency: body.declaredProficiency,
      };
      if (body.score && body.score.length > 0) payload.score = Number(body.score);
      if (body.comment) payload.comment = body.comment;
      return apiFetch("/v1/me/skills/self-assessments", { method: "POST", body: payload });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me", "skills"] }),
  });

  const { register, handleSubmit, setValue, control, formState: { isSubmitting, errors } } =
    useForm<SelfAssessmentValues>({
      resolver: zodResolver(SelfAssessmentSchema),
      defaultValues: { skillId: "", declaredProficiency: "COMPETENT" },
    });

  const onSubmit = handleSubmit(async (vals) => { await create.mutateAsync(vals); });
  const scelta = useWatch({ control, name: "skillId" });
  const livello = (code: string | null) => code === null
    ? <span className="text-muted-foreground">{t("selfAssessment.none")}</span>
    : <span className="text-foreground">{t(`common:enums.proficiency.${code}`, { defaultValue: code })}</span>;

  const columns: DataColumn<MeSkillCandidate>[] = [
    {
      header: t("selfAssessment.colChoose"),
      cell: (c) => (
        <input
          type="radio"
          value={c.skillId}
          aria-label={c.skillName}
          data-testid="self-assessment-choice"
          className="h-4 w-4 accent-foreground"
          {...register("skillId")}
        />
      ),
    },
    { header: t("selfAssessment.colSkill"), cell: (c) => <span className="font-medium text-foreground">{c.skillName}</span> },
    { header: t("selfAssessment.colRequired"), cell: (c) => livello(c.requiredProficiency) },
    { header: t("selfAssessment.colCurrent"), cell: (c) => livello(c.currentProficiency) },
  ];

  return (
    <div data-testid="self-assessment-page" className="mx-auto max-w-5xl space-y-6 px-6 pb-8">
      <div className="space-y-3">
        <Link
          href="/me/skills"
          data-testid="self-assessment-back"
          className="inline-flex text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          {t("selfAssessment.back")}
        </Link>
        <PageHeader
          data-testid="self-assessment-title"
          title={t("selfAssessment.title")}
          description={t("selfAssessment.description")}
        />
      </div>

      <Card>
        <CardHeader><CardTitle as="h2">{t("selfAssessment.perTe")}</CardTitle></CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => { void onSubmit(e); }}
            className="space-y-4"
            data-testid="self-assessment-form"
          >
            <div className="space-y-1.5" data-testid="self-assessment-skill">
              <p className="text-sm text-muted-foreground">
                {candidati.data?.fromPositionTitle
                  ? t("selfAssessment.perTeDaPosizione", { posizione: candidati.data.fromPositionTitle })
                  : t("selfAssessment.perTeDesc")}
              </p>
              <EntityTable<MeSkillCandidate>
                isLoading={candidati.isLoading}
                isError={candidati.isError}
                error={candidati.error}
                errorMessage={t("selfAssessment.errorLoad")}
                rows={candidati.data?.items ?? []}
                rowKey={(c) => c.skillId}
                rowTestId="self-assessment-row"
                onRowClick={(c) => setValue("skillId", c.skillId, { shouldValidate: true })}
                columns={columns}
                emptyTestId="self-assessment-empty"
                emptyTitle={t("selfAssessment.emptyTitle")}
                emptyDescription={t("selfAssessment.emptyDesc")}
                caption={t("selfAssessment.caption")}
                originPath="/v1/me/skills/candidates"
              />
              {errors.skillId && (
                <p className="mt-1 text-xs text-danger">{t("selfAssessment.skillRequired")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="declaredProficiency" className="text-sm font-medium text-foreground">{t("selfAssessment.levelLabel")}</label>
              <select
                id="declaredProficiency"
                data-testid="self-assessment-proficiency"
                className="w-full rounded-control border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register("declaredProficiency")}
              >
                {PROFICIENCY_LEVELS.map((l) => (
                  <option key={l} value={l}>{t(`selfAssessment.levels.${l}`, { defaultValue: l })}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="score" className="text-sm font-medium text-foreground">{t("selfAssessment.scoreLabel")}</label>
              <Input
                id="score"
                type="text"
                data-testid="self-assessment-score"
                placeholder={t("selfAssessment.scorePlaceholder")}
                {...register("score")}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="comment" className="text-sm font-medium text-foreground">{t("selfAssessment.commentLabel")}</label>
              <Input id="comment" data-testid="self-assessment-comment" {...register("comment")} />
            </div>

            {create.isError && (
              <p className="text-sm text-danger" data-testid="self-assessment-error">
                {t("selfAssessment.errorSubmit")}
              </p>
            )}
            {create.isSuccess && (
              <p data-testid="self-assessment-success">
                <StatusPill tone="success">{t("selfAssessment.success")}</StatusPill>
              </p>
            )}

            <Button
              type="submit"
              data-testid="self-assessment-submit"
              disabled={isSubmitting || create.isPending || !scelta}
            >
              {create.isPending ? t("selfAssessment.submitting") : t("selfAssessment.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
