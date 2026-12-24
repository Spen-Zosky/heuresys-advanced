"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { Riferimento } from "@/components/scheda-rapida";
import { useTranslation } from "react-i18next";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import type { ContestoPersona, CreateMeCareerTargetBody, MeCareerCandidate, MeCareerCandidatesResponse } from "@heuresys/shared";
import { CAREER_TARGET_HORIZON_VALUES, CareerTargetHorizonSchema, CreateMeCareerTargetBodySchema } from "@heuresys/shared";
import { StatusPill } from "@/components/status-pill";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { useFormat } from "@/lib/format";
import { apiFetch } from "../../../../../lib/api/fetch";
import { DoveSei, PrimoPasso, SuCheCosaPoggia } from "./_contesto";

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

  // Il mio spazio (Enzo, 7/12/2026, scelta 2B «Solo per te»): si sceglie solo fra le posizioni
  // che per la persona sono una crescita (PC-12): il ruolo superiore, i piani di successione, i
  // passi successivi dei suoi percorsi e le posizioni compatibili di fascia più alta. Niente
  // ricerca nel resto del catalogo.
  const candidati = useQuery({
    queryKey: ["me", "career", "candidates"],
    queryFn: () => apiFetch<MeCareerCandidatesResponse>("/v1/me/career/target-candidates"),
  });

  // Giro 3, G3-13 (vista 1): dove sei, il primo passo e su che cosa poggia, con l'età di ogni dato.
  const contesto = useQuery({
    queryKey: ["me", "contesto"],
    queryFn: () => apiFetch<ContestoPersona>("/v1/me/contesto"),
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

  // Una proposta di carriera è una crescita (criterio PC-12, Enzo 7/12/2026, scelte A e R2): per
  // ogni posizione il motivo, il salto di fascia con l'aumento percentuale sul punto medio (mai
  // gli importi), la distanza in competenze e il primo passo.
  const fascia = (nome: string | null) => (nome ?? "").replace(/^Fascia\s+/i, "");
  const perche = (c: MeCareerCandidate) => {
    switch (c.reason) {
      case "SUPERIORE": return c.readiness
        ? t("careerTarget.whySuperiorSuccession", { prontezza: t(`common:enums.horizon.${c.readiness}`) })
        : t("careerTarget.whySuperior");
      case "SUCCESSIONE": return c.readiness
        ? t("careerTarget.whySuccessionReady", { prontezza: t(`common:enums.horizon.${c.readiness}`) })
        : t("careerTarget.whySuccession");
      case "PASSO": return c.pathName
        ? t("careerTarget.whyStepPath", { step: c.pathStep, percorso: c.pathName })
        : t("careerTarget.whyStep", { step: c.pathStep });
      default: return t("careerTarget.whyCompatible");
    }
  };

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
          <p className="font-medium text-foreground"><Riferimento tipo="posizione" id={c.positionId}>{c.positionTitle}</Riferimento></p>
          {c.unitName ? <p className="mt-0.5 text-xs text-muted-foreground">{c.unitName}</p> : null}
        </div>
      ),
    },
    {
      header: t("careerTarget.colWhy"),
      cell: (c) => (
        <span data-testid="career-target-why" data-reason={c.reason}>
          <StatusPill tone="neutral">{perche(c)}</StatusPill>
        </span>
      ),
    },
    {
      header: t("careerTarget.colJump"),
      cell: (c) => (
        <div data-testid="career-target-jump">
          {c.toBandName ? (
            <p className="text-foreground">
              {fascia(candidati.data?.fromBandName ?? null)
                ? <>{fascia(candidati.data?.fromBandName ?? null)} → </>
                : null}
              <span className="font-medium">{fascia(c.toBandName)}</span>
            </p>
          ) : null}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {c.payIncreasePct !== null && c.payIncreasePct > 0
              ? t("careerTarget.jumpPct", { pct: fmt.percento(c.payIncreasePct, "0-100", 0) })
              : t("careerTarget.jumpRole")}
          </p>
        </div>
      ),
    },
    {
      header: t("careerTarget.colDistance"),
      cell: (c) => c.skillsRequired === 0 ? (
        <span className="text-muted-foreground">{t("careerTarget.distanceNone")}</span>
      ) : (
        <div data-testid="career-target-distance">
          <p className="tabular-nums text-foreground">
            {t("careerTarget.distance", { coperte: fmt.numero(c.skillsCovered), richieste: fmt.numero(c.skillsRequired) })}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("careerTarget.distanceDesc")}</p>
          {c.skillsNotAssessed > 0 ? (
            <p data-testid="career-target-not-assessed" className="mt-0.5 text-xs text-muted-foreground">
              {t("careerTarget.notAssessed", { count: c.skillsNotAssessed, n: fmt.numero(c.skillsNotAssessed) })}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      header: t("careerTarget.colFirstStep"),
      cell: (c) => c.firstStepSkill ? (
        <span data-testid="career-target-first-step" className="text-foreground">
          {c.firstStepProficiency
            ? t("careerTarget.firstStep", {
                competenza: c.firstStepSkill,
                livello: t(`common:enums.proficiency.${c.firstStepProficiency}`),
              })
            : c.firstStepSkill}
        </span>
      ) : (
        <span className="text-muted-foreground">
          {c.skillsRequired === 0
            ? t("careerTarget.distanceNone")
            : c.skillsNotAssessed > 0
              ? t("careerTarget.firstStepNotAssessed")
              : t("careerTarget.firstStepNone")}
        </span>
      ),
    },
  ];

  return (
    <div data-testid="career-target-page" className="mx-auto max-w-6xl space-y-6 px-6 pb-8">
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

      {contesto.data ? <DoveSei c={contesto.data} /> : null}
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
                  ? t("careerTarget.perTeDaPosizione", {
                      posizione: [candidati.data.fromPositionTitle, candidati.data.fromBandName]
                        .filter(Boolean).join(" · "),
                    })
                  : t("careerTarget.perTeDesc")}
              </p>
              {/* Guida di una struttura e funzione di controllo stanno in «Dove sei» (G3-13); qui solo se il
                  contesto non è arrivato, perché la regola che filtra le proposte va detta comunque. */}
              {!contesto.data && candidati.data?.leadership ? (
                <p className="text-sm text-muted-foreground" data-testid="career-target-leadership">
                  {t("careerTarget.leadership")}
                </p>
              ) : null}
              {!contesto.data && candidati.data?.controlFunction ? (
                <p className="text-sm text-muted-foreground" data-testid="career-target-controllo">
                  {t("careerTarget.funzioneControllo")}
                </p>
              ) : null}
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
      {contesto.data && candidati.data ? <PrimoPasso c={contesto.data} candidati={candidati.data.items} /> : null}
      {contesto.data ? <SuCheCosaPoggia c={contesto.data} /> : null}
    </div>
  );
}
