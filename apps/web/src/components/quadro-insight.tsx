"use client";

/**
 * apps/web/src/components/quadro-insight.tsx — il quadro degli insight in testa alla pagina
 * (classe C15 del piano docs/piani/PIANO_interfaccia-sistematica_20261111.md).
 *
 * Enzo, 2026-11-11: «Dove sono gli insight che dovrebbero caratterizzare un prodotto smart?».
 * Sotto il titolo di ogni pagina, le cose che contano sul perimetro di chi guarda, in ordine di
 * gravità: rischi, cose da guardare, andamenti, buone notizie, ognuna con il posto dove si agisce.
 * Si monta da `PageHeader`, quindi ogni pagina che ha un titolo lo riceve; le aree vengono dalla
 * rotta (`lib/quadro-aree.ts`). Al massimo quattro voci in vista, il resto a un clic.
 */
import { useFormat } from "@/lib/format";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, CheckCircle2, Eye, Info, TrendingDown, TrendingUp } from "lucide-react";
import type { Insight, QuadroResponse } from "@heuresys/shared";
import { apiFetch } from "@/lib/api/fetch";
import { areeDellaRotta } from "@/lib/quadro-aree";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@heuresys/ui";
import { MODALE } from "@/lib/modale";
import { PercorsoAvviso } from "@/components/percorso-risoluzione";

const STILE: Record<Insight["tono"], { icona: typeof Info; classe: string }> = {
  rischio: { icona: AlertTriangle, classe: "border-danger/40 bg-danger/5 text-danger" },
  attenzione: { icona: Eye, classe: "border-warning/40 bg-warning/5 text-warning" },
  informazione: { icona: Info, classe: "border-info/30 bg-info/5 text-info" },
  positivo: { icona: CheckCircle2, classe: "border-success/30 bg-success/5 text-success" },
};

function Voce({ i }: { i: Insight }) {
  const [aperta, setAperta] = useState(false);
  const fmt = useFormat();
  const { t } = useTranslation("common");
  const s = STILE[i.tono];
  const Icona = s.icona;
  return (
    <li className={`flex min-w-0 flex-col gap-1 rounded-lg border px-3 py-2 ${s.classe}`} data-insight={i.chiave} data-tono={i.tono}>
      <div className="flex items-start gap-2">
        <Icona className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p className="text-sm font-semibold leading-snug text-foreground">{i.titolo}</p>
        {i.andamento !== null ? (
          <span className="ml-auto flex shrink-0 items-center gap-0.5 text-xs font-medium">
            {i.andamento >= 0 ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden />}
            {`${i.andamento > 0 ? "+" : ""}${fmt.numero(i.andamento, 1)}%`}
          </span>
        ) : null}
      </div>
      <p className="pl-6 text-xs leading-snug text-muted-foreground">{i.dettaglio}</p>
      {i.tono !== "positivo" ? (
        <>
          <button type="button" onClick={() => setAperta(true)} data-testid="insight-risolvi" className="ml-6 inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline">
            {t("risoluzione.risolvi")}
            <ArrowRight className="h-3 w-3" aria-hidden />
          </button>
          <Dialog open={aperta} onOpenChange={setAperta}>
            <DialogContent className={MODALE.media} data-testid="insight-risoluzione">
              <DialogTitle>{i.titolo}</DialogTitle>
              <DialogDescription>{i.dettaglio}</DialogDescription>
              <div className="mt-3">
                <PercorsoAvviso chiave={i.chiave} hrefAzione={i.azione?.href ?? null} etichettaAzione={i.azione?.etichetta ?? null} />
              </div>
            </DialogContent>
          </Dialog>
        </>
      ) : i.azione ? (
        <Link href={i.azione.href} className="ml-6 inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:underline">
          {i.azione.etichetta}
          <ArrowRight className="h-3 w-3" aria-hidden />
        </Link>
      ) : null}
    </li>
  );
}

export function QuadroInsight() {
  const { t, i18n } = useTranslation("common");
  const lingua = i18n.language?.toLowerCase().startsWith("en") ? "en" : "it";
  const pathname = usePathname();
  const aree = areeDellaRotta(pathname);
  const [tutte, setTutte] = useState(false);
  const q = useQuery({
    queryKey: ["me", "quadro", aree.join(","), lingua],
    queryFn: ({ signal }) => apiFetch<QuadroResponse>(`/v1/me/quadro?aree=${aree.join(",")}&lingua=${lingua}`, { signal }),
    enabled: aree.length > 0,
    staleTime: 5 * 60_000,
    retry: 0,
  });
  const voci = q.data?.insight ?? [];
  if (aree.length === 0 || !q.data) return null;
  if (voci.length === 0) {
    // C15: anche «niente da segnalare» è un'informazione, se le verifiche sono state fatte
    return q.data.verifiche > 0 ? (
      <p data-testid="quadro-insight" className="mt-1 pl-4 text-xs text-success">
        {t("quadroInsight.nessunaAnomalia", { count: q.data.verifiche })}
      </p>
    ) : null;
  }
  const visibili = tutte ? voci : voci.slice(0, 4);
  return (
    <section aria-label={t("quadroInsight.daGuardare")} data-testid="quadro-insight" className="mt-1">
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {visibili.map((i) => (
          <Voce key={i.chiave} i={i} />
        ))}
      </ul>
      {voci.length > 4 ? (
        <button type="button" onClick={() => setTutte((x) => !x)} className="mt-1 text-xs font-medium text-primary hover:underline">
          {tutte ? t("quadroInsight.mostraMeno") : t("quadroInsight.altre", { count: voci.length - 4 })}
        </button>
      ) : null}
    </section>
  );
}
