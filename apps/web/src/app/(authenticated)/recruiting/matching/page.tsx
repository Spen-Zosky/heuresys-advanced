"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button, Input } from "@heuresys/ui";
import type { JobRoleMatch, PositionMatch, RubricaPersona } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { Riferimento } from "@/components/scheda-rapida";
import { SchedePagina } from "@/components/schede-pagina";
import { StatoCaricamento, StatoErrore, StatoNegato, StatoVuoto } from "@/components/stato-pagina";
import { apiFetch } from "@/lib/api/fetch";
import { useCan } from "@/lib/api/auth";
import { useFormat } from "@/lib/format";
import { useRubrica } from "@/lib/leggibile";

const LETTERE_MINIME = 3;

interface Abbinamenti<T> { items: T[]; total: number; evidenceCount: number }

/**
 * Abbinamento interno (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2).
 *
 * Per una persona del perimetro, le posizioni e i ruoli a cui il suo profilo di competenze somiglia
 * di più (`/v1/matching/users/:id/positions` e `/job-roles`, `matching:read`; il servizio nega chi
 * sta fuori dal perimetro di chi guarda). È la vista che la selezione interna usa prima di aprire
 * un annuncio: l'agente propone, la persona sceglie. La persona si cerca nella rubrica aziendale.
 */
export default function RecruitingMatchingPage() {
  const { t } = useTranslation("hr");
  const puo = useCan("matching:read");
  const rubrica = useRubrica();
  const [testo, setTesto] = useState("");
  const [scelta, setScelta] = useState<RubricaPersona | null>(null);

  const proposte = useMemo(() => {
    const s = testo.trim().toLocaleLowerCase("it");
    if (s.length < LETTERE_MINIME) return [];
    return (rubrica.data?.persone ?? [])
      .filter((p) => p.attiva && p.etichetta.toLocaleLowerCase("it").includes(s))
      .sort((a, b) => a.etichetta.localeCompare(b.etichetta, "it"))
      .slice(0, 20);
  }, [testo, rubrica.data]);

  return (
    <div data-testid="recruiting-matching-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("recruitingMatching.title")} description={t("recruitingMatching.description")} />
      {!puo ? (
        <StatoNegato testId="recruiting-matching-denied" />
      ) : (
        <>
          <div className="space-y-2">
            <label className="block space-y-1 text-sm">
              <span className="block">{t("recruitingMatching.searchLabel")}</span>
              <Input
                data-testid="recruiting-matching-search"
                value={testo}
                placeholder={t("recruitingMatching.searchPlaceholder", { n: LETTERE_MINIME })}
                onChange={(e) => setTesto(e.target.value)}
              />
            </label>
            {proposte.length > 0 && (
              <ul className="flex flex-wrap gap-2" data-testid="recruiting-matching-proposals">
                {proposte.map((p) => (
                  <li key={p.id}>
                    <Button type="button" variant={scelta?.id === p.id ? "default" : "outline"} onClick={() => setScelta(p)} data-testid="recruiting-matching-person">
                      {p.etichetta}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!scelta ? (
            <StatoVuoto testId="recruiting-matching-choose" titolo={t("recruitingMatching.chooseTitle")} motivo={t("recruitingMatching.chooseDesc")} />
          ) : (
            <Risultati persona={scelta} />
          )}
        </>
      )}
    </div>
  );
}

function Risultati({ persona }: { persona: RubricaPersona }) {
  const { t } = useTranslation("hr");
  const posizioni = useQuery({
    queryKey: ["matching", "utente", persona.id, "posizioni"],
    queryFn: ({ signal }) => apiFetch<Abbinamenti<PositionMatch>>(`/v1/matching/users/${persona.id}/positions?limit=20`, { signal }),
    retry: 0,
  });
  const ruoli = useQuery({
    queryKey: ["matching", "utente", persona.id, "ruoli"],
    queryFn: ({ signal }) => apiFetch<Abbinamenti<JobRoleMatch>>(`/v1/matching/users/${persona.id}/job-roles?limit=20`, { signal }),
    retry: 0,
  });
  return (
    <div className="space-y-3">
      <p className="text-sm" data-testid="recruiting-matching-chosen">
        {t("recruitingMatching.forPerson")}{" "}
        <Riferimento tipo="persona" id={persona.id}>{persona.etichetta}</Riferimento>
        {persona.posizione ? <span className="text-muted-foreground"> · {persona.posizione}</span> : null}
      </p>
      <SchedePagina
        schede={[
          {
            id: "posizioni",
            titolo: t("recruitingMatching.tabs.positions"),
            conteggio: posizioni.data?.total ?? null,
            contenuto: (
              <Tabella
                q={posizioni}
                testId="recruiting-matching-positions"
                intestazione={t("recruitingMatching.fields.position")}
                riga={(p) => ({ chiave: p.positionId, nome: <Riferimento tipo="posizione" id={p.positionId}>{p.positionTitle ?? t("recruitingMatching.untitled")}</Riferimento>, punteggio: p.score })}
              />
            ),
          },
          {
            id: "ruoli",
            titolo: t("recruitingMatching.tabs.jobRoles"),
            conteggio: ruoli.data?.total ?? null,
            contenuto: (
              <Tabella
                q={ruoli}
                testId="recruiting-matching-job-roles"
                intestazione={t("recruitingMatching.fields.jobRole")}
                riga={(r) => ({ chiave: r.jobRoleId, nome: r.jobRoleName ?? t("recruitingMatching.untitled"), punteggio: r.score })}
              />
            ),
          },
        ]}
      />
    </div>
  );
}

function Tabella<T>({
  q,
  testId,
  intestazione,
  riga,
}: {
  q: { isLoading: boolean; isError: boolean; error: unknown; data?: Abbinamenti<T>; refetch: () => unknown };
  testId: string;
  intestazione: string;
  riga: (x: T) => { chiave: string; nome: React.ReactNode; punteggio: number };
}) {
  const { t } = useTranslation("hr");
  const fmt = useFormat();
  if (q.isLoading) return <StatoCaricamento />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("recruitingMatching.error")} testId={`${testId}-error`} onRiprova={() => void q.refetch()} />;
  const items = q.data?.items ?? [];
  if (items.length === 0) {
    const senzaProfilo = q.data?.evidenceCount === 0;
    return (
      <StatoVuoto
        testId={`${testId}-empty`}
        titolo={senzaProfilo ? t("recruitingMatching.noEvidenceTitle") : t("recruitingMatching.emptyTitle")}
        motivo={senzaProfilo ? t("recruitingMatching.noEvidenceDesc") : t("recruitingMatching.emptyDesc")}
      />
    );
  }
  return (
    <div className="overflow-x-auto rounded-card border border-border">
      <table className="w-full text-sm" data-testid={testId}>
        <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-2">{intestazione}</th>
            <th className="px-4 py-2 text-right">{t("recruitingMatching.fields.score")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((x) => {
            const r = riga(x);
            return (
              <tr key={r.chiave} data-testid={`${testId}-row`}>
                <td className="px-4 py-2 font-medium">{r.nome}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmt.percento(r.punteggio, "0-1", 0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
