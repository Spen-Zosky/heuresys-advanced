"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Badge, Button, Input } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import type { OccupationMatch, PositionMatch, JobRoleMatch } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { useFormat } from "@/lib/format";

/**
 * Mirrors the *ListResponseSchema envelopes in @heuresys/shared. Those schemas'
 * inferred response types are not re-exported (only the row types are), so we
 * declare the envelopes locally — same convention as other /me pages.
 */
interface OccupationMatchListResponse {
  items: OccupationMatch[];
  total: number;
  evidenceCount: number;
}
interface PositionMatchListResponse {
  items: PositionMatch[];
  total: number;
  evidenceCount: number;
}
interface JobRoleMatchListResponse {
  items: JobRoleMatch[];
  total: number;
  evidenceCount: number;
}

/** Last path segment of an ESCO URI, used as a human-ish fallback when label is null. */
function escoUriTail(uri: string): string {
  const trimmed = uri.replace(/\/+$/, "");
  const idx = trimmed.lastIndexOf("/");
  return idx >= 0 ? trimmed.slice(idx + 1) : trimmed;
}

/** Una riga trovata dalla ricerca: sempre una delle compatibilità della persona. */
interface Trovato {
  chiave: string;
  nome: string;
  tipo: "occupazione" | "posizione" | "ruolo";
  score: number;
}

/** Minuscole e senza accenti: «paghe» trova «Paghe», «attivita» trova «attività». */
function piano(testo: string): string {
  return testo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export default function MeMatchingPage() {
  const { t, i18n } = useTranslation("ess");
  const lingua = i18n.language === "en" ? "en" : "it";
  const fmt = useFormat();

  const occupations = useQuery({
    queryKey: ["me", "matching", "occupations", lingua],
    queryFn: () => apiFetch<OccupationMatchListResponse>(`/v1/matching/me/occupations?lingua=${lingua}`),
  });
  const positions = useQuery({
    queryKey: ["me", "matching", "positions"],
    queryFn: () => apiFetch<PositionMatchListResponse>("/v1/matching/me/positions"),
  });
  const jobRoles = useQuery({
    queryKey: ["me", "matching", "job-roles"],
    queryFn: () => apiFetch<JobRoleMatchListResponse>("/v1/matching/me/job-roles"),
  });

  const occColumns = useMemo<DataColumn<OccupationMatch>[]>(
    () => [
      {
        header: t("matching.colOccupation"),
        cell: (m) => (
          <span className="font-medium text-foreground">{m.label ?? escoUriTail(m.escoUri)}</span>
        ),
      },
      {
        header: t("matching.colIsco"),
        // K19: il codice ISCO è un identificativo: resta testo («2411», non «2.411») e sta nella
        // scheda della riga in tutte e due le lingue, non solo dove l'intestazione dice «Codice».
        secondaria: true,
        cell: (m) => <span className="text-xs text-muted-foreground" data-grezzo>{m.iscoCode ?? "—"}</span>,
      },
      {
        header: t("matching.colScore"),
        align: "right",
        cell: (m) => (
          <span className="font-medium tabular-nums text-foreground">{`${fmt.percento(m.score, "0-1", 0)}`}</span>
        ),
      },
    ],
    [t, fmt],
  );

  const posColumns = useMemo<DataColumn<PositionMatch>[]>(
    () => [
      {
        header: t("matching.positions.colPosition"),
        cell: (p) => (
          <span className="font-medium text-foreground">{p.positionTitle ?? p.positionCode}</span>
        ),
      },
      {
        header: t("matching.positions.colScore"),
        align: "right",
        cell: (p) => (
          <span className="font-medium tabular-nums text-foreground">{`${fmt.percento(p.score, "0-1", 0)}`}</span>
        ),
      },
    ],
    [t, fmt],
  );

  const roleColumns = useMemo<DataColumn<JobRoleMatch>[]>(
    () => [
      {
        header: t("matching.jobRoles.colRole"),
        cell: (jr) => (
          <span className="font-medium text-foreground">{jr.jobRoleName ?? jr.jobRoleCode}</span>
        ),
      },
      {
        header: t("matching.jobRoles.colSeniority"),
        cell: (jr) => <span className="text-xs text-muted-foreground">{jr.seniorityLevel ?? "—"}</span>,
      },
      {
        header: t("matching.jobRoles.colScore"),
        align: "right",
        cell: (jr) => (
          <span className="font-medium tabular-nums text-foreground">{`${fmt.percento(jr.score, "0-1", 0)}`}</span>
        ),
      },
    ],
    [t, fmt],
  );

  // Il mio spazio (Enzo, 7/12/2026, scelta 1B): la ricerca guarda solo fra le compatibilità della
  // persona già caricate qui sotto, mai nel catalogo di tutti (prima: /v1/matching/search su ESCO).
  const [testo, setTesto] = useState("");
  const [cercato, setCercato] = useState("");
  const tipi = useMemo<Record<Trovato["tipo"], string>>(
    () => ({
      occupazione: t("matching.ricerca.tipoOccupazione"),
      posizione: t("matching.ricerca.tipoPosizione"),
      ruolo: t("matching.ricerca.tipoRuolo"),
    }),
    [t],
  );
  const trovati = useMemo<Trovato[]>(() => {
    const ago = piano(cercato.trim());
    if (ago.length < 2) return [];
    const tutti: Trovato[] = [
      ...(occupations.data?.items ?? []).map((m) => ({ chiave: `o:${m.escoUri}`, nome: m.label ?? escoUriTail(m.escoUri), tipo: "occupazione" as const, score: m.score })),
      ...(positions.data?.items ?? []).map((p) => ({ chiave: `p:${p.positionId}`, nome: p.positionTitle ?? p.positionCode, tipo: "posizione" as const, score: p.score })),
      ...(jobRoles.data?.items ?? []).map((jr) => ({ chiave: `r:${jr.jobRoleId}`, nome: jr.jobRoleName ?? jr.jobRoleCode, tipo: "ruolo" as const, score: jr.score })),
    ];
    return tutti.filter((x) => piano(x.nome).includes(ago)).sort((a, b) => b.score - a.score);
  }, [cercato, occupations.data, positions.data, jobRoles.data]);
  const trovatiColumns = useMemo<DataColumn<Trovato>[]>(
    () => [
      { header: t("matching.ricerca.colTrovato"), cell: (x) => <span className="font-medium text-foreground">{x.nome}</span> },
      { header: t("matching.ricerca.colTipo"), cell: (x) => <span className="text-xs text-muted-foreground">{tipi[x.tipo]}</span> },
      {
        header: t("matching.ricerca.colAffinita"),
        align: "right",
        cell: (x) => <span className="font-medium tabular-nums text-foreground">{`${fmt.percento(x.score, "0-1", 0)}`}</span>,
      },
    ],
    [t, fmt, tipi],
  );
  const onCerca = (e: FormEvent) => {
    e.preventDefault();
    setCercato(testo.trim());
  };

  const noOccEvidence = occupations.data?.evidenceCount === 0;
  const noPosEvidence = positions.data?.evidenceCount === 0;
  const noRoleEvidence = jobRoles.data?.evidenceCount === 0;

  return (
    <div data-testid="me-matching-page" className="mx-auto max-w-7xl space-y-8 px-6 pb-8">
      <section data-testid="me-matching-ricerca" className="space-y-4 rounded-card border border-border bg-card p-4 shadow-card">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{t("matching.ricerca.titolo")}</h2>
          <p className="text-xs text-muted-foreground">{t("matching.ricerca.sottotitolo")}</p>
        </div>
        <form onSubmit={onCerca} className="flex flex-wrap items-center gap-2">
          <Input
            data-testid="me-matching-ricerca-input"
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            placeholder={t("matching.ricerca.segnaposto")}
            aria-label={t("matching.ricerca.titolo")}
            className="max-w-md flex-1"
          />
          <Button type="submit" data-testid="me-matching-ricerca-cerca" disabled={testo.trim().length < 2}>
            {t("matching.ricerca.cerca")}
          </Button>
        </form>
        {cercato.length >= 2 ? (
          <EntityTable<Trovato>
            originPath="/v1/matching/me/occupations"
            isLoading={false}
            isError={false}
            rows={trovati}
            rowKey={(x) => x.chiave}
            rowTestId="me-matching-ricerca-riga"
            columns={trovatiColumns}
            emptyTestId="me-matching-ricerca-vuoto"
            emptyTitle={t("matching.ricerca.vuotoTitolo")}
            emptyDescription={t("matching.ricerca.vuotoDesc", { testo: cercato })}
            caption={t("matching.ricerca.didascalia")}
          />
        ) : null}
      </section>
      <section className="space-y-6">
        <PageHeader
          data-testid="me-matching-title"
          title={t("matching.title")}
          description={t("matching.description")}
          badges={
            occupations.data != null ? (
              <Badge variant="secondary" data-testid="me-matching-count">
                {t("matching.count", { count: occupations.data.total })}
              </Badge>
            ) : undefined
          }
        />
        <EntityTable<OccupationMatch> originPath={"/v1/matching/me/occupations"}
          isLoading={occupations.isLoading}
          isError={occupations.isError}
          error={occupations.error}
          errorMessage={t("matching.errorMessage")}
          rows={occupations.data?.items ?? []}
          rowKey={(m) => m.escoUri}
          rowTestId="me-match-row"
          columns={occColumns}
          emptyTestId="me-matching-empty"
          emptyTitle={noOccEvidence ? t("matching.emptyEvidenceTitle") : t("matching.emptyTitle")}
          emptyDescription={noOccEvidence ? t("matching.emptyEvidenceDesc") : t("matching.emptyDesc")}
          caption={t("matching.caption")}
        />
      </section>

      <section data-testid="me-matching-positions" className="space-y-6">
        <PageHeader
          data-testid="me-matching-positions-title"
          title={t("matching.positions.title")}
          description={t("matching.positions.sottotitolo")}
          badges={
            positions.data != null ? (
              <Badge variant="secondary" data-testid="me-matching-positions-count">
                {t("matching.count", { count: positions.data.total })}
              </Badge>
            ) : undefined
          }
        />
        <EntityTable<PositionMatch> originPath={"/v1/matching/me/positions"}
          isLoading={positions.isLoading}
          isError={positions.isError}
          error={positions.error}
          errorMessage={t("matching.errorMessage")}
          rows={positions.data?.items ?? []}
          rowKey={(p) => p.positionId}
          rowTestId="me-position-row"
          columns={posColumns}
          emptyTestId="me-matching-positions-empty"
          emptyTitle={noPosEvidence ? t("matching.emptyEvidenceTitle") : t("matching.positions.title")}
          emptyDescription={noPosEvidence ? t("matching.emptyEvidenceDesc") : t("matching.positions.emptyDesc")}
          caption={t("matching.positions.title")}
        />
      </section>

      <section data-testid="me-matching-job-roles" className="space-y-6">
        <PageHeader
          data-testid="me-matching-job-roles-title"
          title={t("matching.jobRoles.title")}
          description={t("matching.jobRoles.sottotitolo")}
          badges={
            jobRoles.data != null ? (
              <Badge variant="secondary" data-testid="me-matching-job-roles-count">
                {t("matching.count", { count: jobRoles.data.total })}
              </Badge>
            ) : undefined
          }
        />
        <EntityTable<JobRoleMatch> originPath={"/v1/matching/me/job-roles"}
          isLoading={jobRoles.isLoading}
          isError={jobRoles.isError}
          error={jobRoles.error}
          errorMessage={t("matching.errorMessage")}
          rows={jobRoles.data?.items ?? []}
          rowKey={(jr) => jr.jobRoleId}
          rowTestId="me-job-role-row"
          columns={roleColumns}
          emptyTestId="me-matching-job-roles-empty"
          emptyTitle={noRoleEvidence ? t("matching.emptyEvidenceTitle") : t("matching.jobRoles.title")}
          emptyDescription={noRoleEvidence ? t("matching.emptyEvidenceDesc") : t("matching.jobRoles.emptyDesc")}
          caption={t("matching.jobRoles.title")}
        />
      </section>
    </div>
  );
}
