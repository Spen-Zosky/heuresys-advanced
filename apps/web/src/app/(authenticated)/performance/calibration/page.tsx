"use client";

import { useTranslation } from "react-i18next";
import { VistaPrestazioni } from "../_vista";

/** /performance/calibration — le sessioni di calibrazione, voce della sidebar v7. */
export default function CalibrazionePage() {
  const { t } = useTranslation("hr");
  return (
    <VistaPrestazioni
      sezioni={["calib"]}
      titolo={t("performance.pagine.calibrazione.titolo")}
      descrizione={t("performance.pagine.calibrazione.descrizione")}
    />
  );
}
