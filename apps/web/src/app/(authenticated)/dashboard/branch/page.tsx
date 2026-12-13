"use client";

/**
 * /dashboard/branch — le Filiali dei Contesti (Enzo, 2026-12-07). Prima la serviva la pagina generica delle
 * famiglie del catalogo; ora è la Dashboard per tipo di unità con la sezione Risorse Umane della rete, e le
 * viste della famiglia `branch` restano in una scheda (components/cruscotto-unita.tsx).
 */
import { useTranslation } from "react-i18next";
import { CruscottoUnita } from "@/components/cruscotto-unita";
import { CruscottoDiFamiglia } from "../_components/cruscotto-di-famiglia";

export default function Pagina() {
  const { t } = useTranslation("admin");
  return (
    <CruscottoUnita
      tipo="filiali"
      altreSchede={[{ id: "viste", titolo: t("cruscottoUnita.viste"), contenuto: <CruscottoDiFamiglia percorso="/dashboard/branch" senzaIntestazione /> }]}
    />
  );
}
