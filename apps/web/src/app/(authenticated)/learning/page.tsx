"use client";

import { Codice } from "@/components/codice";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { Button, Input } from "@heuresys/ui";
import type { LearningModule } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { usePaginatedList } from "@/lib/hooks/use-paginated-list";
import { DataTablePanel, type DataColumn } from "@/components/data-table-panel";
import { useHaMandatoPiattaforma } from "@/lib/scrive-in-piattaforma";
import { StatusPill } from "@/components/status-pill";
import { LearningModuleCreator, LearningModuleEditor } from "./_components/learning-forms";
import { LearningPathsPanel } from "./_components/learning-paths";
import { SchedePagina } from "@/components/schede-pagina";

function buildColumns(t: TFunction, onEdit: (id: string) => void, puoGlobali: boolean): DataColumn<LearningModule>[] {
  return [
    { header: t("shared.name"), cell: (m) => <span className="font-medium text-foreground">{m.title}</span> },
    // R2/C1: il codice resta nel dettaglio della riga, non in testa alla tabella.
    { header: t("shared.code"), secondaria: true, cell: (m) => <Codice value={m.code} /> },
    {
      header: t("learning.cols.duration"),
      cell: (m) => <span className="text-xs text-muted-foreground">{m.durationMinutes ?? "—"}</span>,
    },
    {
      header: t("shared.scope"),
      cell: (m) => (
        <StatusPill tone={m.isGlobal ? "info" : "neutral"}>
          {m.isGlobal ? t("shared.global") : t("shared.tenant")}
        </StatusPill>
      ),
    },
    {
      header: t("common:table.actions"),
      // Le voci globali le modifica solo il mandato di piattaforma: altrimenti il comando darebbe 403.
      cell: (m) => (m.isGlobal && !puoGlobali ? null : (
        <Button type="button" variant="outline" data-testid={`learning-edit-${m.code}`} onClick={() => onEdit(m.learningModuleId)}>
          {t("learning.form.edit")}
        </Button>
      )),
    },
  ];
}

export default function LearningCataloguePage() {
  const { t } = useTranslation("hr");
  // Il modulo in lavorazione + il filtro testuale: senza cercare, un corso
  // appena inserito finisce oltre la prima pagina e non si puo' correggere (#43).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cerca, setCerca] = useState("");
  const puoGlobali = useHaMandatoPiattaforma();
  const columns = useMemo(() => buildColumns(t, setEditingId, puoGlobali), [t, puoGlobali]);
  // C4 (#42): server-side pagination (was `?limit=200`).
  const modules = usePaginatedList<LearningModule>({
    queryKey: ["learning-modules", "list"],
    path: "/v1/learning-modules",
    params: { search: cerca.trim() },
  });
  // #210 — qui le due specie convivono GIA', e da prima che qualcuno se ne accorgesse.
  // Misurato sul database il 2026-08-17: 92 moduli = 77 di piattaforma + 15 dell'azienda.
  // «92 moduli» non e' ne' l'uno ne' l'altro numero: e' una cifra plausibile che li somma,
  // e chi la legge non sa di che cosa parla. A differenza di /kpis (#196), dove la seconda
  // specie ha zero esemplari e la prova e' cieca, qui il caso e' VIVO: si vede subito se il
  // conteggio mente. Costa una riga: `limit=1`, si legge solo `total`.
  const proprie = useQuery({
    queryKey: ["learning-modules", "conteggio-azienda", cerca.trim()],
    queryFn: () =>
      apiFetch<{ total: number }>(
        `/v1/learning-modules?isGlobal=false&limit=1${cerca.trim() ? `&search=${encodeURIComponent(cerca.trim())}` : ""}`,
      ),
  });

  return (
    <DataTablePanel<LearningModule>
      pageTestId="learning-page"
      titleTestId="learning-title"
      countTestId="learning-count"
      title={t("learning.title")}
      description={t("learning.description")}
      count={
        modules.query.data && proprie.data
          ? t("learning.count", {
              count: modules.total,
              piattaforma: modules.total - proprie.data.total,
              azienda: proprie.data.total,
            })
          : undefined
      }
      isLoading={modules.query.isLoading}
      isError={modules.query.isError}
      error={modules.query.error}
      errorMessage={t("learning.errorMessage")}
      rows={modules.rows}
      server={modules.server}
      rowKey={(m) => m.learningModuleId}
      rowTestId="learning-row"
      columns={columns}
      emptyTestId="learning-empty"
      emptyTitle={t("learning.emptyTitle")}
      emptyDescription={t("learning.emptyDescription")}
      caption={t("learning.caption")}
    >
      {/* C5: moduli e percorsi in due schede, invece di una pagina lunga. */}
      <SchedePagina
        schede={[
          { id: "moduli", titolo: t("learning.tabs.modules"), contenuto: (
      <div className="space-y-4">
      <div className="max-w-sm">
        <label htmlFor="learning-search" className="mb-1 block text-sm font-medium text-foreground">
          {t("learning.form.search")}
        </label>
        <Input
          id="learning-search"
          data-testid="learning-search"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
          placeholder={t("learning.form.searchPlaceholder")}
        />
      </div>
      {/* #43: il catalogo si LEGGEVA soltanto; qui si inserisce e si corregge. */}
      <LearningModuleCreator />
      </div>
          ) },
          // I percorsi compongono i moduli in una sequenza che porta a un risultato (#43).
          { id: "percorsi", titolo: t("learning.tabs.paths"), contenuto: <LearningPathsPanel /> },
        ]}
      />
      {editingId && <LearningModuleEditor moduleId={editingId} onClose={() => setEditingId(null)} />}
    </DataTablePanel>
  );
}
