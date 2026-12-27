"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useParams } from "next/navigation";
import { Card, CardHeader, CardTitle, CardContent, Badge } from "@heuresys/ui";
import { PageHeader } from "@/components/intestazione-pagina";
import { Crown } from "lucide-react";
import type { ProjectDetail } from "@heuresys/shared";
import { NomeOppure } from "@/components/senza-nome";
import { apiFetch } from "@/lib/api/fetch";
import { useFormat } from "@/lib/format";
import { StatoCaricamento, StatoErrore } from "@/components/stato-pagina";
import { GestioneProgetto, TogliMembro } from "../gestione-progetto";
import { PianoProgetto } from "../piano-progetto";

/**
 * `#143` F5 — il dettaglio di un progetto: il lavoro e chi lo fa.
 *
 * ⭐ QUESTA PAGINA E' LA DIMOSTRAZIONE DEL CONFINE I18, e va letta sapendolo.
 * Di ogni membro si mostrano nome, ruolo nel progetto e finestra di partecipazione —
 * e nient'altro. Non c'e' un collegamento al dossier, non c'e' la retribuzione, non ci
 * sono le valutazioni: l'autorita' di chi guida un progetto e' SUL LAVORO, NON SULLE
 * PERSONE. Un capo progetto gerarchicamente inferiore a un suo membro vede questa stessa
 * pagina, ed e' esattamente cio' che deve vedere.
 *
 * Il capo si riconosce dal RUOLO nell'appartenenza (`LEAD`), non da una colonna del
 * progetto: e' la decisione di F2, imposta dai dati.
 */
export default function ProjectDetailPage() {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const q = useQuery({
    queryKey: ["projects", "detail", id],
    queryFn: ({ signal }) => apiFetch<ProjectDetail>(`/v1/projects/${id}`, { signal }),
    enabled: Boolean(id),
    staleTime: 60_000,
    retry: 0,
  });

  if (q.isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-6 pb-8">
        <StatoCaricamento testId="project-detail-loading" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="mx-auto max-w-4xl px-6 pb-8">
        <StatoErrore
          errore={q.error}
          titolo={t("projects.detailError")}
          testId="project-detail-error"
          onRiprova={() => void q.refetch()}
        />
      </div>
    );
  }

  const p = q.data;
  const correnti = p.members.filter((m) => m.isCurrent);
  // Chi ha guidato fino a oggi può restare da domani con un altro ruolo.
  const ruoloDopo = (userId: string) => {
    const poi = p.members.find((m) => m.userId === userId && !m.isCurrent && m.endsOn === null);
    return poi ? ` · ${t("projects.thenRole", { date: fmt.data(poi.startsOn), role: t(`projects.role.${poi.role}`) })}` : "";
  };

  return (
    <div data-testid="project-detail-page" className="mx-auto max-w-6xl space-y-8 px-6 pb-8">
      <PageHeader title={p.name} description={p.code} />

      <Card>
        <CardHeader>
          <CardTitle as="h2">{t("projects.overview")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div data-testid="field-status">
            <p className="text-xs text-muted-foreground">{t("projects.statusLabel")}</p>
            <Badge>{t(`projects.status.${p.status}`)}</Badge>
          </div>
          <div data-testid="field-progress">
            <p className="text-xs text-muted-foreground">{t("projects.progressLabel")}</p>
            <p className="text-sm">
              {p.progressPct === null ? t("projects.progressUnset") : `${fmt.percento(p.progressPct, "0-100")}`}
            </p>
          </div>
          {p.purpose && (
            <div className="sm:col-span-2" data-testid="field-purpose">
              <p className="text-xs text-muted-foreground">{t("projects.purpose")}</p>
              <p className="text-sm">{p.purpose}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <GestioneProgetto key={`${p.status}-${p.progressPct}`} progetto={p} />

      <PianoProgetto projectId={p.projectId} />

      <Card>
        <CardHeader>
          <CardTitle as="h2">{t("projects.membersTitle", { count: correnti.length })}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y" data-testid="project-members-list">
            {correnti.map((m) => (
              <li key={m.memberId} className="flex items-center justify-between py-3"
                  data-testid="project-member-row">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium" data-testid="member-name">
                    <NomeOppure nome={m.fullName} id={m.userId} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("projects.since", { date: fmt.data(m.startsOn) })}
                    {m.isLastDay && ` · ${t("projects.lastDay")}${ruoloDopo(m.userId)}`}
                  </p>
                </div>
                <span className="flex items-center gap-2">
                  <Badge data-testid="member-role">
                    {m.role === "LEAD" && !m.isLastDay && <Crown className="mr-1 size-3" aria-hidden />}
                    {t(`projects.role.${m.role}`)}
                  </Badge>
                  <TogliMembro projectId={p.projectId} userId={m.userId} puoGestire={m.canRemove === true} />
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
