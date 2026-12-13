"use client";

/**
 * /skill-taxonomy — l'ossatura del catalogo competenze (#43, linea C2).
 *
 * Pagina NUOVA. Tre moduli API — `skill-families`, `skill-categories`,
 * `skill-proficiency-levels` — avevano endpoint completi e nessuna interfaccia:
 * la struttura sotto le 14.000 competenze si governava solo da database.
 *
 * Sta su una pagina propria e non dentro `/skills` perché quella è già densa
 * (ricerca semantica, ricerca testuale, creazione, modifica, 14k righe) e
 * perché sono due mestieri diversi: là si cura il CATALOGO, qui la sua FORMA.
 *
 * La voce nel menù è una riga del registro sul database (migrazione `000220`).
 *
 * Due sezioni (navigazione A + C, Enzo 2026-12-07): la tassonomia delle competenze e il navigatore
 * dei cataloghi di classificazione, che era la pagina /tassonomie (scheda senza voce nella barra).
 */

import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/intestazione-pagina";
import { SchedePagina } from "@/components/schede-pagina";
import { SezioniPagina } from "@/components/sezioni-pagina";
import { useCurrentUserPermissions } from "@/lib/api/auth";
import { NavigatoreCataloghi, PERMESSI_NAVIGATORE } from "./_components/navigatore-cataloghi";
import {
  ProficiencyLevelsPanel,
  SkillCategoriesPanel,
  SkillFamiliesPanel,
} from "./_components/taxonomy-panels";

function TassonomiaCompetenze() {
  const { t } = useTranslation("hr");

  return (
    <div data-testid="skill-taxonomy-page" className="mx-auto max-w-7xl space-y-6 px-6 pb-8">
      <PageHeader
        data-testid="skill-taxonomy-title"
        title={t("taxonomy.title")}
        description={t("taxonomy.description_page")}
      />
      {/* Ordine = gerarchia: le famiglie contengono le categorie, che
          classificano le competenze; i livelli chiudono come riferimento. */}
      {/* C5: tre schede invece di una pagina lunga, nello stesso ordine. */}
      <SchedePagina
        schede={[
          { id: "famiglie", titolo: t("taxonomy.families.title"), contenuto: <SkillFamiliesPanel /> },
          { id: "categorie", titolo: t("taxonomy.categories.title"), contenuto: <SkillCategoriesPanel /> },
          { id: "livelli", titolo: t("taxonomy.levels.title"), contenuto: <ProficiencyLevelsPanel /> },
        ]}
      />
    </div>
  );
}

export default function SkillTaxonomyPage() {
  const { t } = useTranslation("hr");
  const perms = useCurrentUserPermissions().data?.permissions ?? [];
  return (
    <SezioniPagina
      sezioni={[
        { id: "tassonomia", titolo: t("taxonomy.title"), contenuto: <TassonomiaCompetenze /> },
        {
          id: "navigatore",
          titolo: t("tassonomie.titolo"),
          contenuto: <NavigatoreCataloghi />,
          nascosta: !PERMESSI_NAVIGATORE.some((p) => perms.includes(p)),
        },
      ]}
    />
  );
}
