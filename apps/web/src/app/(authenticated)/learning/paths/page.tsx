"use client";

import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { StatoNegato } from "@/components/stato-pagina";
import { useCan } from "@/lib/api/auth";
import { LearningPathsPanel } from "../_components/learning-paths";

/**
 * Percorsi formativi (voce della barra laterale approvata il 28/11, piano
 * docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md, gruppo 2).
 *
 * La barra dà ai percorsi una voce propria nel ramo Formazione: la pagina è il pannello che già
 * vive come scheda di `/learning` (`/v1/learning-paths`, `learning:read`; creare e modificare
 * restano dietro `learning:create`/`learning:update`, e il pannello mostra i comandi solo a chi li ha).
 */
export default function LearningPathsPage() {
  const { t } = useTranslation("hr");
  const puo = useCan("learning:read");
  return (
    <div data-testid="learning-paths-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("learning.pathsPage.title")} description={t("learning.pathsPage.description")} />
      {puo ? <LearningPathsPanel /> : <StatoNegato testId="learning-paths-denied" />}
    </div>
  );
}
