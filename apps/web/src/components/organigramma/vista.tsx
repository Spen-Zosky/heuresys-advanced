"use client";

/**
 * apps/web/src/components/organigramma/vista.tsx — l'organigramma di un cliente, in due viste.
 *
 * Piano docs/piani/PIANO_organigrammi-a-blocchi_20261114.md (V6). Lo usano le pagine che prima
 * mostravano il solo grafo a nodi salvato e la pagina di consolidamento. I dati vengono da
 * `GET /v1/me/organigramma`, calcolato a ogni chiamata: «Aggiorna» lo ricalcola e rinfresca
 * anche la rubrica delle schede, così nessuna vista resta ferma al giorno in cui fu scritta.
 *
 * Vista a blocchi (predefinita), come la tab Organizzazione del banco del datastore:
 * l'organigramma completo in panoramica, poi la sede centrale e le filiali con i nomi delle
 * persone in ogni riquadro. Vista a nodi: l'albero delle unità, leggibile (vedi `nodi.tsx`).
 * Un doppio clic su un'unità apre la scheda a cascata (`scheda-rapida.tsx`). Dal 15/11/2026 (piano
 * PIANO_organigrammi-navigazione_20261115.md) le due viste hanno la stessa struttura: al vertice il
 * Direttore Generale, la società come etichetta (`conVertice`), e la stessa navigazione.
 */
import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { Button } from "@heuresys/ui";
import { useFormat } from "@/lib/format";
import { sedeInParole } from "@/lib/enum-labels";
import { conVertice, gruppi, type Gruppo, type UnitaBlocco } from "@/lib/organigramma-blocchi";

/** Le unità di un tipo di livello con i padri che le portano, per i diagrammi di livello (Divisioni, Direzioni, Uffici). */
function perLivello(tutte: UnitaBlocco[], livello: "DIVISION" | "DEPARTMENT" | "OFFICE"): UnitaBlocco[] {
  const { unita } = conVertice(tutte);
  const perId = new Map(unita.map((u) => [u.id, u]));
  // Il vertice del gruppo filiali (la direzione da cui dipendono) è una unità di linea, non una filiale.
  const inFiliale = new Set(gruppi(tutte, "").flatMap((g) => (g.chiave === "filiali" ? g.unita.filter((u) => u.id !== g.vertice?.id).map((u) => u.id) : [])));
  const scelte = unita.filter((u) => u.tipo === livello && !u.staff && !u.filiale && !inFiliale.has(u.id));
  const radice = unita.find((u) => !u.padreId);
  const ids = new Set(scelte.map((u) => u.id));
  if (livello === "OFFICE") for (const u of scelte) { const p = u.padreId ? perId.get(u.padreId) : undefined; if (p && p !== radice) ids.add(p.id); }
  if (livello === "DEPARTMENT") for (const u of scelte) { const p = u.padreId ? perId.get(u.padreId) : undefined; if (p && p !== radice) ids.add(p.id); }
  if (livello === "DIVISION" && radice) ids.add(radice.id);
  return unita.filter((u) => ids.has(u.id)).map((u) => (u.padreId && ids.has(u.padreId) ? u : { ...u, padreId: null }));
}

/** Il vertice con il suo staff (Direzione Generale e staff). */
function soloStaff(tutte: UnitaBlocco[]): UnitaBlocco[] {
  const { unita } = conVertice(tutte);
  const radice = unita.find((u) => !u.padreId);
  return radice ? unita.filter((u) => u.id === radice.id || (u.staff && u.padreId === radice.id)) : [];
}
import { useOrganigramma, aBlocchi } from "./dati";
import { useScheda } from "@/components/scheda-rapida";
import { SchedePagina } from "@/components/schede-pagina";
import { isApiError } from "@/lib/api/errors";
import { StatoCaricamento, StatoErrore, StatoVuoto } from "@/components/stato-pagina";
import { OrganigrammaBlocchi } from "./blocchi";
import { OrganigrammaNodi } from "./nodi";

export { useOrganigramma, aBlocchi };

interface Sezione { chiave: string; titolo: string; unita: UnitaBlocco[]; riepilogo: string; nota?: string | undefined; etichetta?: string | null | undefined }

export function VistaOrganigramma({
  tenantId, evidenzia, testId = "organigramma",
}: {
  tenantId?: string | null;
  /** Unità da mettere in risalto (per esempio la propria). */
  evidenzia?: ReadonlySet<string>;
  testId?: string;
}) {
  const { t } = useTranslation("common");
  const fmt = useFormat();
  const qc = useQueryClient();
  const q = useOrganigramma(tenantId);
  const schede = useScheda();
  const apri = schede ? (id: string) => schede.apri("unita", id) : undefined;
  const blocchi = useMemo(() => aBlocchi(q.data), [q.data]);
  const gr = useMemo(() => gruppi(blocchi, t("organigramma.filiali")), [blocchi, t]);

  const aggiorna = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["me", "organigramma"] }),
      qc.invalidateQueries({ queryKey: ["me", "rubrica"] }),
    ]);
  };

  if (q.isLoading) return <StatoCaricamento />;
  // 404 = nessun cliente nel perimetro di chi guarda (un mandato di piattaforma senza clienti assegnati): non è un guasto.
  if (q.isError && isApiError(q.error) && q.error.status === 404)
    return <StatoVuoto titolo={t("organigramma.senzaCliente")} motivo={t("organigramma.senzaClienteMotivo")} testId={`${testId}-senza-cliente`} />;
  if (q.isError) return <StatoErrore errore={q.error} titolo={t("organigramma.errore")} testId={`${testId}-errore`} onRiprova={() => void q.refetch()} />;
  const d = q.data!;
  if (d.senzaCliente) return <StatoVuoto titolo={t("organigramma.senzaCliente")} motivo={t("organigramma.senzaClienteMotivo")} testId={`${testId}-senza-cliente`} />;
  if (!d.unita.length) return <StatoVuoto titolo={t("organigramma.vuoto")} testId={`${testId}-vuoto`} />;

  const persone = d.unita.reduce((s, u) => s + u.persone.length, 0);
  const avvisi = [
    d.avvisi.unitaSenzaResponsabile ? t("organigramma.avvisi.unitaSenzaResponsabile", { count: d.avvisi.unitaSenzaResponsabile }) : null,
    d.avvisi.riportiFuoriCliente ? t("organigramma.avvisi.riportiFuoriCliente", { count: d.avvisi.riportiFuoriCliente }) : null,
  ].filter(Boolean);
  const nome = d.cliente.replace(/[^\p{L}\p{N}]+/gu, "_");
  // Una sede che non è né la centrale né una filiale (per esempio un centro operativo) si chiama
  // con il suo codice del modello, scritto in parole.
  const titolo = (g: Gruppo) => (g.sede ? sedeInParole(g.sede, t) : t(`organigramma.${g.chiave}`));
  // Le unità contate sono i riquadri disegnati: la società, quando è l'etichetta del disegno, non lo è.
  // Ogni unità attiva conta, compresa la società (che nel disegno è l'etichetta): i totali coincidono con le altre pagine.
  const quante = (us: UnitaBlocco[]) => us.length;
  const societa = conVertice(blocchi).etichetta;

  // Diagrammi presentati di default, in quest'ordine (Enzo, 2/12/2026): completo, Direzione Generale e
  // staff, sede centrale, divisioni, direzioni, uffici, filiali. Lo staff è sempre un cluster a lato.
  // La sede centrale è tutto ciò che non è una filiale: la sede dichiarata da un'unità (per esempio un'unità
  // «Ufficio») non crea un diagramma in più fra i sette.
  const nonFiliali = gr.filter((g) => g.chiave !== "filiali");
  const centrale: Gruppo | undefined = nonFiliali.length
    ? { chiave: "centrale", unita: nonFiliali.flatMap((g) => g.unita), vertice: null, sedi: 1, addetti: nonFiliali.reduce((a, g) => a + g.addetti, 0) }
    : undefined;
  const filiali = gr.find((g) => g.chiave === "filiali");
  const somma = (us: UnitaBlocco[]) => us.reduce((s, u) => s + u.persone.length, 0);
  // Il riepilogo di un livello conta le unità di quel livello (le altre, mostrate come intestazione, no).
  const daLista = (chiave: string, titoloX: string, us: UnitaBlocco[], riepilogo: string, nota?: string): Sezione | null =>
    us.length > 1 ? { chiave, titolo: titoloX, unita: us, riepilogo, nota, etichetta: societa } : null;
  const diTipo = (us: UnitaBlocco[], tipo: string) => us.filter((u) => u.tipo === tipo && !u.staff);
  const dg = soloStaff(blocchi), div = perLivello(blocchi, "DIVISION"), dir = perLivello(blocchi, "DEPARTMENT"), uff = perLivello(blocchi, "OFFICE");
  const nStaff = dg.filter((u) => u.staff).length;
  const daGruppo = (g: Gruppo): Sezione => ({
    chiave: g.chiave, titolo: titolo(g), unita: g.unita,
    riepilogo: g.chiave === "filiali" ? t("organigramma.riepilogoFiliali", { sedi: g.sedi, unita: g.unita.length - 1, persone: g.addetti }) : t("organigramma.riepilogo", { unita: quante(g.unita), persone: g.addetti }),
  });
  const sezioni: Sezione[] = [
    daLista("dg-staff", t("organigramma.dgStaff"), dg, t("organigramma.riepilogoStaff", { staff: nStaff, persone: somma(dg) }), t("organigramma.dgStaffNota")),
    centrale ? daGruppo(centrale) : null,
    daLista("divisioni", t("organigramma.divisioni"), div, t("organigramma.riepilogoDivisioni", { count: diTipo(div, "DIVISION").length, persone: somma(diTipo(div, "DIVISION")) }), t("organigramma.divisioniNota")),
    daLista("direzioni", t("organigramma.direzioni"), dir, t("organigramma.riepilogoDirezioni", { count: diTipo(dir, "DEPARTMENT").length, staff: nStaff, persone: somma(diTipo(dir, "DEPARTMENT")) }), t("organigramma.direzioniNota")),
    daLista("uffici", t("organigramma.uffici"), uff, t("organigramma.riepilogoUffici", { count: diTipo(uff, "OFFICE").length, persone: somma(diTipo(uff, "OFFICE")) })),
    filiali ? daGruppo(filiali) : null,
  ].filter((x): x is Sezione => x !== null);

  const vistaBlocchi = (
    <div className="space-y-6" data-testid={`${testId}-blocchi`}>
      <p className="text-xs text-muted-foreground">{t("organigramma.legenda")}{societa ? ` ${t("organigramma.legendaSocieta", { societa })}` : ""}</p>
      <section className="space-y-1">
        <h3 className="text-sm font-semibold">{t("organigramma.completo")} <span className="font-normal text-muted-foreground">— {t("organigramma.riepilogo", { unita: quante(blocchi), persone })}</span></h3>
        <p className="text-xs text-muted-foreground">{t("organigramma.completoNota")}</p>
        <OrganigrammaBlocchi unita={blocchi} conPersone={false} {...(apri ? { onApri: apri } : {})} {...(evidenzia ? { evidenzia } : {})} nomeFile={`organigramma_${nome}`} ariaLabel={t("organigramma.aria", { cliente: d.cliente })} altezzaMax="45vh" />
      </section>
      {sezioni.map((x) => (
        <section key={x.chiave} className="space-y-1" data-testid={`${testId}-gruppo-${x.chiave}`}>
          <h3 className="text-sm font-semibold">
            {x.titolo}{" "}
            <span className="font-normal text-muted-foreground">— {x.riepilogo}</span>
          </h3>
          {x.nota ? <p className="text-xs text-muted-foreground">{x.nota}</p> : null}
          <OrganigrammaBlocchi unita={x.unita} {...(x.etichetta ? { etichetta: x.etichetta } : {})} {...(apri ? { onApri: apri } : {})} {...(evidenzia ? { evidenzia } : {})} nomeFile={`organigramma_${nome}_${x.chiave}`} ariaLabel={x.titolo} />
        </section>
      ))}
    </div>
  );

  return (
    <div className="space-y-3" data-testid={testId}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">
          <span className="font-semibold">{d.cliente}</span>{" "}
          <span className="text-muted-foreground">— {t("organigramma.riepilogo", { unita: quante(blocchi), persone })}</span>
        </p>
        <span className="ml-auto text-xs text-muted-foreground" data-testid={`${testId}-calcolato`}>
          {t("organigramma.calcolato", { quando: fmt.dataOra(d.calcolatoIl) })}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => void aggiorna()} disabled={q.isFetching} data-testid={`${testId}-aggiorna`}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />
          {q.isFetching ? t("organigramma.aggiornando") : t("organigramma.aggiorna")}
        </Button>
      </div>
      {avvisi.length ? <p className="text-xs text-warning">{avvisi.join(" · ")}</p> : null}
      <SchedePagina
        chiave="vista"
        schede={[
          { id: "blocchi", titolo: t("organigramma.viste.blocchi"), contenuto: vistaBlocchi },
          {
            id: "nodi", titolo: t("organigramma.viste.nodi"),
            contenuto: (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">{t("organigramma.legendaNodi")}</p>
                <OrganigrammaNodi unita={blocchi}{...(apri ? { onApri: apri } : {})} {...(evidenzia ? { evidenzia } : {})} ariaLabel={t("organigramma.ariaNodi", { cliente: d.cliente })} testId={`${testId}-nodi`} />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
