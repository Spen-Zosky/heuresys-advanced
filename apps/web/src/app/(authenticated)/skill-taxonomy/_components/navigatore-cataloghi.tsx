"use client";

/**
 * Il navigatore dei cataloghi di classificazione (settori, professioni, competenze): sezione
 * «Navigatore» di /skill-taxonomy dal 2026-12-07 (prima la pagina /tassonomie, scheda senza voce;
 * decisione di Enzo: sezione interna della pagina madre, l'indirizzo vecchio porta qui).
 *
 * Pagina NUOVA e additiva: legge solo endpoint che esistono già (`activity-classifications`,
 * `activity-classification-mappings`, `occupation-classifications`, `skills`,
 * `skill-taxonomy-edges`, ricerca per significato), quindi vede esattamente ciò che advanced
 * tiene per il tenant e non apre alcuna via verso il catalogo generale del datastore
 * (ADR-0043, regole 3 e 5). Se il perimetro dei cataloghi verrà ristretto lato API, questa
 * pagina si restringe da sola.
 *
 * Ogni scheda c'è solo per chi ne può leggere il catalogo (una scheda che porta a un 403 è un
 * difetto): settori con `enterprise_typing:read`, professioni con `occupation_classification:read`,
 * competenze e ricerca per significato con `skill:read`.
 */

import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { SemanticSearchPanel } from "@/components/semantic-search-panel";
import { useCurrentUserPermissions } from "@/lib/api/auth";
import { NavigatoreCodici, NavigatoreCompetenze } from "./navigatore";

/** I permessi delle schede, per chi chiama: la sezione c'è se almeno una scheda c'è. */
export const PERMESSI_NAVIGATORE = ["enterprise_typing:read", "occupation_classification:read", "skill:read"] as const;

export function NavigatoreCataloghi() {
  const { t } = useTranslation("hr");
  const perms = useCurrentUserPermissions().data?.permissions ?? [];
  const ha = (p: string) => perms.includes(p);
  return (
    <div data-testid="tassonomie-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader title={t("tassonomie.titolo")} description={t("tassonomie.descrizione")} />
      <SchedePagina
        schede={[
          {
            id: "settori",
            titolo: t("tassonomie.schede.settori"),
            contenuto: <NavigatoreCodici tipo="attivita" />,
            nascosta: !ha("enterprise_typing:read"),
          },
          {
            id: "professioni",
            titolo: t("tassonomie.schede.professioni"),
            contenuto: <NavigatoreCodici tipo="professione" />,
            nascosta: !ha("occupation_classification:read"),
          },
          {
            id: "competenze",
            titolo: t("tassonomie.schede.competenze"),
            contenuto: <NavigatoreCompetenze />,
            nascosta: !ha("skill:read"),
          },
          {
            id: "significato",
            titolo: t("tassonomie.schede.significato"),
            contenuto: <SemanticSearchPanel />,
            nascosta: !ha("skill:read"),
          },
        ]}
      />
    </div>
  );
}
