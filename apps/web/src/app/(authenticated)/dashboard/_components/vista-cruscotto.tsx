"use client";

/**
 * Una vista di un cruscotto di famiglia, disegnata per forma (contatori, andamento, elenco). Spostata
 * qui da `[famiglia]/page.tsx` il 6/12/2026 perché la usa anche la Panoramica, che mostra le viste
 * del cruscotto Azienda dentro la pagina unificata.
 */
import { formati } from "@/lib/format";
import { useTranslation } from "react-i18next";
import { Badge, Card, CardContent, CardHeader, CardTitle, Sparkline } from "@heuresys/ui";
import { StatsCard } from "@/components/indicatori-leggibili";
import { StatoVuoto } from "@/components/stato-pagina";
import { Lock, EyeOff } from "lucide-react";
import type { DashboardBlockData } from "@heuresys/shared";
import { EntityTable } from "@/components/data-table-panel";
import { testoLeggibile } from "@/lib/i18n";
import { useEnumLabel } from "@/lib/enum-labels";

/** Le viste con valori si disegnano per forma; le altre dicono perché non li hanno. */
/** `titolo`: h2 nella pagina del cruscotto, h3 dentro una sezione che ha già il suo h2 (la Panoramica). */
export function Vista({ v, t, famiglia, titolo = "h2" }: { v: DashboardBlockData; t: (k: string) => string; famiglia: string; titolo?: "h2" | "h3" }) {
  const { i18n, t: tx } = useTranslation("admin");
  const enumLabel = useEnumLabel();
  const lingua = i18n.language;
  // C22: nome, intestazioni ed etichette del catalogo sono dati scritti in italiano nel database;
  // si traducono per codice nella lingua di chi guarda, e il testo dell'API resta il ripiego.
  const nome = tx(`dashboard.catalogo.viste.${famiglia}.${v.code}`, { defaultValue: v.name });
  const intestazione = (campo: "label" | "detail" | "value", ripiego: string | undefined): string | undefined =>
    ripiego === undefined ? undefined : tx(`dashboard.catalogo.colonne.${famiglia}.${v.code}.${campo}`, { defaultValue: ripiego });
  if (v.content === null) {
    const negata = v.access === "denied";
    return (
      <Card data-testid={`vista-${v.code}`} data-access={v.access}>
        <CardHeader>
          <CardTitle as={titolo} className="flex items-center gap-2">
            {negata ? <Lock className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            {nome}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* K26: il motivo dell'API è scritto in italiano; per le due modalità note (mascherata,
              negata) la frase si scrive nella lingua di chi guarda, e il testo dell'API resta il
              ripiego per gli altri casi. */}
          <p
            data-testid={`motivo-${v.code}`}
            className={negata ? "text-sm text-danger" : "text-sm text-warning"}
          >
            {v.access === "masked" ? t("dashboard.famiglie.motivoMasked") : negata ? t("dashboard.famiglie.motivoDenied") : (v.withheldReason ?? t("dashboard.famiglie.senzaValori"))}
          </p>
          {v.dataClasses.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {v.dataClasses.map((c) => (
                <Badge key={c} variant="outline">
                  {enumLabel("dataClass", c)}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (v.content.kind === "counters") {
    return (
      <Card data-testid={`vista-${v.code}`} data-access={v.access}>
        <CardHeader>
          <CardTitle as={titolo}>{nome}</CardTitle>
        </CardHeader>
        <CardContent>
          {v.content.counters.length === 0 ? (
            <StatoVuoto titolo={t("dashboard.famiglie.vuotoValori")} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {v.content.counters.map((c) => (
                <StatsCard key={c.key} label={testoLeggibile(tx(`dashboard.catalogo.contatori.${c.key}`, { defaultValue: c.label }))} value={c.value} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (v.content.kind === "series") {
    const punti = v.content.points;
    return (
      <Card data-testid={`vista-${v.code}`} data-access={v.access}>
        <CardHeader>
          <CardTitle as={titolo}>{nome}</CardTitle>
        </CardHeader>
        <CardContent>
          {punti.length === 0 ? (
            <StatoVuoto titolo={t("dashboard.famiglie.vuotoAndamento")} />
          ) : (
            <>
              <Sparkline data={punti.map((p) => p.value)} />
              <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                <span>{punti[0]?.bucket}</span>
                <span>{punti[punti.length - 1]?.bucket}</span>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  const righe = v.content.rows;
  return (
    <Card data-testid={`vista-${v.code}`} data-access={v.access}>
      <CardHeader>
        <CardTitle as={titolo}>{nome}</CardTitle>
      </CardHeader>
      <CardContent>
        {righe.length === 0 ? (
          // D9: la dashboard delle filiali, per chi non governa nessuna filiale, non e' «senza dati»:
          // riguarda un'altra cosa, e lo dice.
          <StatoVuoto
            titolo={famiglia === "branch" ? t("dashboard.famiglie.vuotoFiliali") : t("dashboard.famiglie.vuotoRighe")}
            {...(famiglia === "branch" ? { motivo: t("dashboard.famiglie.vuotoFilialiMotivo") } : {})}
          />
        ) : (
          // V-9: la tabella del pacchetto UI scrive la paginazione in inglese; EntityTable la
          // scrive nella lingua della persona.
          <EntityTable originPath={"/v1/dashboard/catalog"}
            isLoading={false}
            isError={false}
            rows={righe}
            rowKey={(r) => r.id}
            caption={nome}
            columns={[
              // R2: le intestazioni le dà la vista; le generiche restano solo come ripiego.
              {
                header: intestazione("label", v.content.columns?.label) ?? t("dashboard.famiglie.colonnaVoce"),
                // C22: un evento arriva come tipo e soggetto, e la frase si compone nella lingua di chi guarda.
                cell: (r) => (r.kind && r.subject
                  ? tx(`dashboard.catalogo.evento.${r.kind}`, { subject: r.subject, defaultValue: r.label })
                  : testoLeggibile(r.label)),
              },
              // C14: una colonna senza niente su tutte le righe (il tipo che ripeteva la frase, il valore
              // assente) non si disegna.
              ...(righe.some((r) => r.detail || r.occurredAt)
                ? [{
                    header: intestazione("detail", v.content.columns?.detail) ?? t("dashboard.famiglie.colonnaDettaglio"),
                    // il giorno dell'evento si scrive nel formato della lingua, non in quello del server
                    cell: (r: (typeof righe)[number]) => (r.occurredAt ? formati(lingua).data(r.occurredAt) : r.detail ? testoLeggibile(r.detail) : "—"),
                  }]
                : []),
              ...(righe.some((r) => r.value !== null)
                ? [{ header: intestazione("value", v.content.columns?.value) ?? t("dashboard.famiglie.colonnaValore"), align: "right" as const, cell: (r: (typeof righe)[number]) => (r.value === null ? "—" : formati(lingua).numero(r.value, 2)) }]
                : []),
            ]}
          />
        )}
      </CardContent>
    </Card>
  );
}

