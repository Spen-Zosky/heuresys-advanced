"use client";

/**
 * Il catalogo degli indicatori (definizioni dei KPI e metrologia): sezione «Catalogo KPI» di
 * /admin/catalogo-kpi dal 2026-12-07 (prima la pagina /kpis, scheda senza voce nella barra;
 * decisione di Enzo: sezione interna della pagina madre, l'indirizzo vecchio porta qui).
 */

import { Codice } from "@/components/codice";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Button, Input } from "@heuresys/ui";
import type { KpiDefinition } from "@heuresys/shared";
import { usePaginatedList } from "@/lib/hooks/use-paginated-list";
import { apiFetch } from "@/lib/api/fetch";
import { DataTablePanel, type DataColumn } from "@/components/data-table-panel";
import { useHaMandatoPiattaforma } from "@/lib/scrive-in-piattaforma";
import { StatusPill } from "@/components/status-pill";
import { useEnumLabel, type EnumLabelFn } from "@/lib/enum-labels";
import { KpiMetrologyPanel } from "@/components/kpi-metrology-panel";
import { SchedePagina } from "@/components/schede-pagina";
import { KpiCreator, KpiEditor } from "./kpi-forms";

function buildColumns(
  t: TFunction,
  enumLabel: EnumLabelFn,
  onEdit: (id: string) => void,
  puoGlobali: boolean,
): DataColumn<KpiDefinition>[] {
  return [
    { header: t("shared.name"), cell: (k) => <span className="font-medium text-foreground">{k.name}</span> },
    // R2/C1: il codice non è la prima colonna né il dato da leggere; resta nel dettaglio della riga.
    { header: t("shared.code"), secondaria: true, cell: (k) => <Codice value={k.code} /> },
    { header: t("kpis.cols.unit"), cell: (k) => <span className="text-xs text-muted-foreground">{k.unit ? enumLabel("kpiUnit", k.unit) : "—"}</span> },
    { header: t("kpis.cols.polarity"), cell: (k) => <span className="text-xs text-muted-foreground">{enumLabel("kpiPolarity", k.polarity)}</span> },
    {
      header: t("shared.scope"),
      cell: (k) => (
        <StatusPill tone={k.isGlobal ? "info" : "neutral"}>
          {k.isGlobal ? t("shared.global") : t("shared.tenant")}
        </StatusPill>
      ),
    },
    {
      header: t("common:table.actions"),
      // Le voci globali le modifica solo il mandato di piattaforma: altrimenti il comando darebbe 403.
      cell: (k) => (k.isGlobal && !puoGlobali ? null : (
        <Button type="button" variant="outline" data-testid={`kpi-edit-${k.code}`} onClick={() => onEdit(k.kpiDefinitionId)}>
          {t("kpis.form.edit")}
        </Button>
      )),
    },
  ];
}

export function CatalogoIndicatori() {
  const { t } = useTranslation("hr");
  const enumLabel = useEnumLabel();
  // L'indicatore in lavorazione + il filtro testuale: senza cercare, un KPI
  // appena definito finisce oltre la prima pagina e non si può correggere (#43).
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cerca, setCerca] = useState("");
  const puoGlobali = useHaMandatoPiattaforma();
  const columns = useMemo(() => buildColumns(t, enumLabel, setEditingId, puoGlobali), [t, enumLabel, puoGlobali]);
  // C4 (#42): server-side pagination (was `?limit=200`).
  const kpis = usePaginatedList<KpiDefinition>({
    queryKey: ["kpi-definitions", "list"],
    path: "/v1/kpi-definitions",
    params: { search: cerca.trim() },
  });
  // #196 / E22 — le due specie di indicatori non si sommano in silenzio.
  // Un indicatore puo' essere DI PIATTAFORMA (catalogo comune, confrontabile) o
  // DELL'AZIENDA (E22: quelli di un'azienda sono suoi). Sono cose diverse, e un
  // numero unico ne darebbe una cifra plausibile che le somma: non un errore di
  // calcolo, ma una misura che non dice di che cosa parla. Finche' nessuna azienda
  // e' stata costruita da un fascicolo la seconda specie ha zero esemplari, quindi
  // il caso e' CIECO oggi e va letto sapendolo — non «a posto».
  // Costa una riga: `limit=1`, si legge solo `total`.
  const proprie = useQuery({
    queryKey: ["kpi-definitions", "conteggio-azienda", cerca.trim()],
    queryFn: () =>
      apiFetch<{ total: number }>(
        `/v1/kpi-definitions?isGlobal=false&limit=1${cerca.trim() ? `&search=${encodeURIComponent(cerca.trim())}` : ""}`,
      ),
  });

  return (
    <DataTablePanel<KpiDefinition>
      pageTestId="kpis-page"
      titleTestId="kpis-title"
      countTestId="kpis-count"
      title={t("kpis.title")}
      description={t("kpis.description")}
      count={
        kpis.query.data && proprie.data
          ? t("kpis.count", {
              count: kpis.total,
              piattaforma: kpis.total - proprie.data.total,
              azienda: proprie.data.total,
            })
          : undefined
      }
      isLoading={kpis.query.isLoading}
      isError={kpis.query.isError}
      error={kpis.query.error}
      errorMessage={t("kpis.errorMessage")}
      rows={kpis.rows}
      server={kpis.server}
      rowKey={(k) => k.kpiDefinitionId}
      rowTestId="kpis-row"
      columns={columns}
      emptyTestId="kpis-empty"
      emptyTitle={t("kpis.emptyTitle")}
      emptyDescription={t("kpis.emptyDescription")}
      caption={t("kpis.caption")}
    >
      {/* C5: catalogo e metrologia in due schede, invece di una pagina lunga. */}
      <SchedePagina
        schede={[
          { id: "catalogo", titolo: t("kpis.tabs.catalogue"), contenuto: (
      <div className="space-y-4">
      <div className="max-w-sm">
        <label htmlFor="kpis-search" className="mb-1 block text-sm font-medium text-foreground">
          {t("kpis.form.search")}
        </label>
        <Input
          id="kpis-search"
          data-testid="kpis-search"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
          placeholder={t("kpis.form.searchPlaceholder")}
        />
      </div>
      {/* #43: il catalogo si LEGGEVA soltanto; qui si definisce e si corregge. */}
      <KpiCreator />
      </div>
          ) },
          // #31 (S1018): metrology — assessment methods + weighting rules catalogs
          { id: "metrologia", titolo: t("kpis.tabs.metrology"), contenuto: <KpiMetrologyPanel /> },
        ]}
      />
      {editingId && <KpiEditor kpiId={editingId} onClose={() => setEditingId(null)} />}
    </DataTablePanel>
  );
}
