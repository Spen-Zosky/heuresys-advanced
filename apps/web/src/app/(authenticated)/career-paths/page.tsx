"use client";

import { useTranslation } from "react-i18next";
import { VistaCarriera } from "../career-succession/_vista";

/** /career-paths — i percorsi di carriera fra mansioni, voce della sidebar v7. */
export default function PercorsiDiCarrieraPage() {
  const { t } = useTranslation("hr");
  return (
    <VistaCarriera
      schede={["paths"]}
      titolo={t("career.pagine.percorsi.titolo")}
      descrizione={t("career.pagine.percorsi.descrizione")}
    />
  );
}
