"use client";

/**
 * /project-approvals — le approvazioni legate ai progetti (ramo Progetti della sidebar v7).
 * Le stesse richieste di /approvals, filtrate sul server per tipo di risorsa `PROJECT`
 * (`GET /v1/approvals?resourceType=PROJECT`). Il dettaglio e la decisione restano in /approvals/[id].
 */
import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { ApprovalRequestListItem } from "@heuresys/shared";
import { PageHeader } from "@/components/intestazione-pagina";
import { EntityTable, type DataColumn } from "@/components/data-table-panel";
import { usePaginatedList } from "@/lib/hooks/use-paginated-list";
import { useFormat } from "@/lib/format";

export default function ApprovazioniProgettiPage() {
  const { t } = useTranslation("admin");
  const fmt = useFormat();
  const lista = usePaginatedList<ApprovalRequestListItem>({
    queryKey: ["approvals", "list", "PROJECT"],
    path: "/v1/approvals",
    params: { resourceType: "PROJECT" },
  });
  const colonne: DataColumn<ApprovalRequestListItem>[] = [
    {
      header: t("approvals.columns.title"),
      cell: (r) => (
        <Link href={`/approvals/${r.approvalRequestId}`} className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary">
          {r.title}
        </Link>
      ),
    },
    { header: t("approvals.columns.requester"), cell: (r) => <span className="text-xs">{r.requesterName ?? "—"}</span> },
    { header: t("approvals.columns.priority"), cell: (r) => <span className="text-xs">{t(`approvals.priority.${r.priority}`)}</span> },
    { header: t("approvals.columns.created"), cell: (r) => <span className="text-xs">{fmt.data(r.createdAt)}</span> },
    { header: t("approvals.columns.status"), cell: (r) => <span className="text-xs">{t(`approvals.status.${r.status}`)}</span> },
  ];
  return (
    <div data-testid="project-approvals-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("approvazioniProgetti.titolo")} description={t("approvazioniProgetti.descrizione")} />
      <EntityTable<ApprovalRequestListItem>
        isLoading={lista.query.isLoading}
        isError={lista.query.isError}
        error={lista.query.error}
        rows={lista.rows}
        server={lista.server}
        rowKey={(r) => r.approvalRequestId}
        rowTestId="project-approvals-row"
        columns={colonne}
        emptyTitle={t("approvazioniProgetti.vuoto")}
        emptyDescription={t("approvazioniProgetti.vuotoPerche")}
        originPath="/v1/approvals"
        caption={t("approvazioniProgetti.titolo")}
      />
    </div>
  );
}
