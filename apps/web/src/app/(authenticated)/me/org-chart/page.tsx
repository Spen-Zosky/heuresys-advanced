import { redirect } from "next/navigation";

/**
 * /me/org-chart era un doppione di /organization/org-chart (Enzo, 2026-12-05): stesso organigramma vivo,
 * con in più la propria unità in risalto, che ora c'è anche nella pagina di Struttura. La voce è tolta da
 * Il mio spazio; questo indirizzo resta solo perché i vecchi collegamenti portino alla pagina giusta.
 */
export default function MeOrgChartPage() {
  redirect("/organization/org-chart");
}
