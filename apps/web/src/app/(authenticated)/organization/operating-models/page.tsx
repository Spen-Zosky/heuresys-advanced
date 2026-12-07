"use client";

import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { ModelliOperativi } from "../../admin/tassonomie/cataloghi-impresa";

/**
 * /organization/operating-models — il catalogo dei modelli operativi, voce della sidebar v7.
 * Stessa API e stesso riquadro delle tassonomie (/v1/operating-models): qui a pagina intera,
 * dentro Organizzazione. Correggere e aggiungere restano a chi scrive in piattaforma.
 */
export default function ModelliOperativiPage() {
  const { t } = useTranslation("admin");
  return (
    <div data-testid="operating-models-page" className="mx-auto max-w-6xl space-y-6 px-6 pb-8">
      <PageHeader title={t("modelliOperativiPagina.titolo")} description={t("modelliOperativiPagina.descrizione")} />
      <ModelliOperativi />
    </div>
  );
}
