"use client";

import { useTranslation } from "react-i18next";
import { VistaPrestazioni } from "../_vista";

/** /performance/cycles — i cicli di valutazione, voce della sidebar v7. */
export default function CicliDiValutazionePage() {
  const { t } = useTranslation("hr");
  return (
    <VistaPrestazioni
      sezioni={["cycles"]}
      titolo={t("performance.pagine.cicli.titolo")}
      descrizione={t("performance.pagine.cicli.descrizione")}
    />
  );
}
