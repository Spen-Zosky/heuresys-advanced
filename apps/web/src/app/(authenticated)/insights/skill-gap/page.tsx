"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@heuresys/ui";
import type {
  SkillGapListResponse,
  SkillGapScore,
  SkillGapSegment,
  InsightsRecomputeResponse,
} from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { useCurrentUserPermissions } from "@/lib/api/auth";
import { DataTablePanel, type DataColumn } from "@/components/data-table-panel";
import { MaskedCell, isMasked } from "@/components/masked-cell";
import { EvidenceDrawer } from "@/components/evidence-drawer";
import { useFormat } from "@/lib/format";
import { NomeOppure } from "@/components/senza-nome";
import { LavoroInCorso } from "@/components/lavoro-in-corso";
import { DichiarazioneEquita } from "@/components/dichiarazione-equita";
import { SezioniPagina } from "@/components/sezioni-pagina";
import { LacuneFormative } from "./_components/lacune-formative";

// Higher value = larger gap = worse: ALIGNED → success, MAJOR_GAP → destructive.
// Only confirmed @heuresys/ui Badge variants + registered text tokens.
const SEGMENT_BADGE: Record<SkillGapSegment, "success" | "secondary" | "destructive"> = {
  ALIGNED: "success",
  MINOR_GAP: "secondary",
  MODERATE_GAP: "secondary",
  MAJOR_GAP: "destructive",
};
const SEGMENT_TEXT: Record<SkillGapSegment, string> = {
  ALIGNED: "text-success",
  MINOR_GAP: "text-foreground",
  MODERATE_GAP: "text-warning",
  MAJOR_GAP: "text-danger",
};

const positionLabel = (r: SkillGapScore, senzaNome: string) => r.positionTitle ?? r.positionCode ?? senzaNome;

function DivarioCompetenze() {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<SkillGapScore | null>(null);
  const [evidenceFor, setEvidenceFor] = useState<SkillGapScore | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  const perms = useCurrentUserPermissions();
  const canAdmin = useMemo(() => new Set(perms.data?.permissions ?? []).has("insights:admin"), [perms.data]);

  const data = useQuery({
    queryKey: ["insights", "skill-gap"],
    queryFn: () => apiFetch<SkillGapListResponse>("/v1/insights/skill-gap"),
  });

  const recompute = useMutation({
    mutationFn: () => apiFetch<InsightsRecomputeResponse>("/v1/insights/skill-gap/recompute", { method: "POST" }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["insights", "skill-gap"] });
      setSelected(null);
      setFeedback({ kind: "ok", msg: t("insightsSkillGap.recomputeSuccess", { scored: r.scored }) });
    },
    onError: (err) => setFeedback({ kind: "err", msg: err instanceof Error ? err.message : t("insightsSkillGap.recomputeError") }),
  });

  const columns: DataColumn<SkillGapScore>[] = useMemo(
    () => [
      {
        header: t("insightsSkillGap.colSubject"),
        cell: (r) => (
          <button type="button" data-testid="skillgap-row-select" className="text-left font-medium text-foreground hover:underline" onClick={() => setSelected(r)}>
            <NomeOppure nome={r.displayName} id={r.userId} />
          </button>
        ),
      },
      { header: t("insightsSkillGap.colPosition"), cell: (r) => <span className="text-foreground">{positionLabel(r, t("common:unnamed"))}</span> },
      { header: t("insightsSkillGap.colValue"), align: "right", cell: (r) => (
        // #124 D6: assente e dichiarato, non «—».
        isMasked(r, "value") || r.value === undefined
          ? <MaskedCell />
          : <span className={`font-mono font-semibold ${r.segment ? SEGMENT_TEXT[r.segment] : ""}`}>{fmt.numeroFisso(r.value, 1)}</span>
      ) },
      { header: t("insightsSkillGap.colSegment"), cell: (r) => (
        isMasked(r, "segment") || r.segment === undefined
          ? <MaskedCell />
          : <Badge variant={SEGMENT_BADGE[r.segment]}>{t(`insightsSkillGap.segment.${r.segment}`)}</Badge>
      ) },
    ],
    [t, fmt],
  );

  return (
    <div className="space-y-6">
      <DataTablePanel<SkillGapScore> originPath={"/v1/insights/skill-gap"}
        pageTestId="skillgap-page"
        titleTestId="skillgap-title"
        countTestId="skillgap-count"
        title={t("insightsSkillGap.title")}
        description={data.data ? t("insightsSkillGap.descriptionScoped", { kind: data.data.scope.kind }) : t("insightsSkillGap.description")}
        count={data.data ? t("insightsSkillGap.count", { count: data.data.total }) : data.isError ? t("common:stato.nonDisponibile") : t("common:loading")}
        actions={
          canAdmin ? (
            <Button type="button" data-testid="skillgap-recompute" disabled={recompute.isPending} onClick={() => { setFeedback(null); recompute.mutate(); }}>
              {recompute.isPending ? t("insightsSkillGap.recomputing") : t("insightsSkillGap.recompute")}
            </Button>
          ) : undefined
        }
        isLoading={data.isLoading}
        isError={data.isError}
        error={data.error}
        errorMessage={t("insightsSkillGap.errorMessage")}
        rows={data.data?.items ?? []}
        rowKey={(r) => `${r.userId}:${r.positionId}`}
        rowTestId="skillgap-row"
        columns={columns}
        emptyTestId="skillgap-empty"
        emptyTitle={t("insightsSkillGap.emptyTitle")}
        emptyDescription={t("insightsSkillGap.emptyDescription")}
        caption={t("insightsSkillGap.caption")}
      />

      {/* E12 (F6b): ogni proposta sulle persone dichiara il suo controllo di equità. */}
      {data.data?.equita && (
        <div className="mx-auto max-w-7xl px-6">
          <DichiarazioneEquita equita={data.data.equita} />
        </div>
      )}

      <LavoroInCorso attivo={recompute.isPending} titolo={t("insightsSkillGap.recomputing")} dettaglio={t("common:attesa.siSbloccaAllaFine")} />

      {feedback && (
        <p
          data-testid={feedback.kind === "ok" ? "skillgap-recompute-success" : "skillgap-recompute-error"}
          className={`mx-auto max-w-7xl px-6 text-sm font-medium ${feedback.kind === "ok" ? "text-success" : "text-danger"}`}
          role={feedback.kind === "err" ? "alert" : undefined}
        >
          {feedback.msg}
        </p>
      )}

      {selected && (
        <div className="mx-auto max-w-7xl px-6">
          <Card data-testid="skillgap-explain">
            <CardHeader>
              <CardTitle as="h2">{t("insightsSkillGap.explainTitle", { name: selected.displayName ?? t("common:unnamed"), position: positionLabel(selected, t("common:unnamed")) })}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* #219 F2/B — QUI LA PAGINA SI ROMPEVA, e non per un test.
                  `selected.value!` è un'asserzione di TypeScript, che a runtime non
                  protegge niente: ADR-0032 / #124 D4 TOLGONO `value` e `segment` a chi
                  legge sotto il solo mandato di piattaforma, quindi `undefined.toFixed(1)`
                  lanciava e l'error boundary sostituiva l'intera sezione con «si è
                  verificato un errore imprevisto». Cioè: per un PLATFORM_ADMIN, aprire la
                  spiegazione ROMPEVA la pagina. La tabella il mask lo gestiva già
                  (`MaskedCell` è importato da sempre) — questo pannello se n'era scordato. */}
              {isMasked(selected, "value") ? (
                <MaskedCell />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t("insightsSkillGap.explainDesc", { value: fmt.numeroFisso(selected.value!, 1), segment: t(`insightsSkillGap.segment.${selected.segment}`), model: selected.modelVersion })}
                </p>
              )}
              <Button type="button" variant="outline" size="sm" data-testid="skillgap-evidence-open"
                      onClick={() => setEvidenceFor(selected)}>
                {t("insightsSkillGap.evidenceOpen")}
              </Button>
              {(selected.features ?? []).map((f) => (
                <div key={f.feature} data-testid="skillgap-feature" className="flex items-center gap-3 text-sm">
                  <span className="w-36 shrink-0 text-foreground">{t(`insightsSkillGap.feature.${f.feature}`, { defaultValue: f.feature })}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded bg-muted" aria-hidden="true">
                    <div className="h-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, f.normalized ?? 0))}%` }} />
                  </div>
                  <span className="w-48 shrink-0 text-right font-mono text-xs text-muted-foreground">
                    {t("insightsSkillGap.featureDetail", { normalized: fmt.numeroFisso(f.normalized ?? 0, 0), weight: fmt.numeroFisso(f.weight * 100, 0), contribution: fmt.numeroFisso(f.contribution, 1) })}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {evidenceFor && (
        <EvidenceDrawer
          subjectUserId={evidenceFor.userId}
          subjectName={evidenceFor.displayName ?? t("common:unnamed")}
          open={evidenceFor !== null}
          onOpenChange={(o) => { if (!o) setEvidenceFor(null); }}
        />
      )}
    </div>
  );
}

/**
 * Due sezioni (navigazione A + C, Enzo 2026-12-07): il divario di competenze per posizione e le
 * lacune formative delle persone con i piani per chiuderle, che erano la pagina /gaps. La seconda
 * c'è solo per chi legge le lacune (`gap_analysis:read`, come ogni rotta di /v1/learning-gaps).
 */
export default function SkillGapPage() {
  const { t } = useTranslation("admin");
  const { t: tHr } = useTranslation("hr");
  const perms = useCurrentUserPermissions().data?.permissions ?? [];
  return (
    <SezioniPagina
      sezioni={[
        { id: "divario", titolo: t("insightsSkillGap.title"), contenuto: <DivarioCompetenze /> },
        { id: "lacune", titolo: tHr("gaps.title"), contenuto: <LacuneFormative />, nascosta: !perms.includes("gap_analysis:read") },
      ]}
    />
  );
}
