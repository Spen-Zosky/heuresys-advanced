"use client";

import { useTranslation } from "react-i18next";
import { VistaCarriera } from "../../career-succession/_vista";

/**
 * /succession/pools — le tavole di rimpiazzo: la tavola della successione (giro 3, G3-13), i bacini
 * di successione e i successori, voce della sidebar v7.
 */
export default function TavoleDiRimpiazzoPage() {
  const { t } = useTranslation("hr");
  return (
    <VistaCarriera
      schede={["tavola", "pools", "candidates"]}
      titolo={t("career.pagine.tavole.titolo")}
      descrizione={t("career.pagine.tavole.descrizione")}
    />
  );
}
