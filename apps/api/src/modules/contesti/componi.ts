/**
 * apps/api/src/modules/contesti/componi.ts — il calcolo della sezione «Risorse Umane», senza database.
 *
 * Dalle cinque letture del tenant (repository.ts) al perimetro del contesto, alle misure, al confronto
 * con l'azienda e alle scoperte. È separato dal service perché si possa provare su letture vere senza
 * un server: importa solo tipi.
 *
 * Le regole delle scoperte sono scritte una volta: soglie relative all'azienda (il doppio, una volta e
 * mezza) invece di soglie assolute, così una scoperta dice «qui è diverso dal resto», che è ciò che un
 * responsabile non vede da solo.
 */
import type { ContestoRu, RisorseUmaneQuery, RisorseUmaneResponse, RuScoperta } from "@heuresys/shared";
import type * as repo from "./repository.js";

const IN_RISCHIO = new Set(["MEDIUM", "HIGH", "CRITICAL"]);
const TALENTO = new Set(["HIGH_PERFORMER", "STAR"]);
/** Le certificazioni che una banca deve avere per legge o per vigilanza: una scaduta è un'esposizione. */
const REGOLAMENTARE = /\bRUI\b|MiFID|EFPA|IVASS|OAM|AML|antiriciclaggio|81\/08|sicurezza|preposti|primo soccorso|antincendio/i;

const uno = (v: number) => Math.round(v * 10) / 10;
const pct = (num: number, den: number): number | null => (den > 0 ? uno((num / den) * 100) : null);
const media = (xs: number[]): number | null => (xs.length ? uno(xs.reduce((s, x) => s + x, 0) / xs.length) : null);
const n = (v: string | null): number | null => (v === null ? null : Number(v));

function mediana(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/* ---------- l'albero e i perimetri ---------- */

interface Albero {
  unita: Map<string, repo.UnitaRow>;
  figli: Map<string, string[]>;
}

function albero(rows: repo.UnitaRow[]): Albero {
  const unita = new Map(rows.map((u) => [u.id, u]));
  const figli = new Map<string, string[]>();
  for (const u of rows) {
    if (u.padre && unita.has(u.padre)) figli.set(u.padre, [...(figli.get(u.padre) ?? []), u.id]);
  }
  return { unita, figli };
}

function discendenti(a: Albero, radici: Iterable<string>): Set<string> {
  const out = new Set<string>();
  const coda = [...radici];
  while (coda.length) {
    const id = coda.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    coda.push(...(a.figli.get(id) ?? []));
  }
  return out;
}

/** Vero se l'unità o una che le sta sopra è una filiale. */
function sottoFiliale(a: Albero, id: string): boolean {
  const visti = new Set<string>();
  let cur: string | null = id;
  while (cur && !visti.has(cur)) {
    visti.add(cur);
    const u = a.unita.get(cur);
    if (!u) return false;
    if (u.tipo === "BRANCH") return true;
    cur = u.padre;
  }
  return false;
}

/** Le radici dell'albero, scendendo finché un livello ha una sola unità (il tenant, poi la direzione generale). */
function primoLivelloUtile(a: Albero, da: string[]): string[] {
  let livello = da;
  for (let i = 0; i < 4 && livello.length === 1; i++) {
    const sotto = a.figli.get(livello[0]!) ?? [];
    if (sotto.length === 0) break;
    livello = sotto;
  }
  return livello;
}

/**
 * Il perimetro del contesto: le unità che conta e le unità «riga» con cui confrontarle.
 * Le righe sono le unità del tipo del contesto (ognuna con le sue sotto-unità), oppure il primo
 * livello utile sotto il contesto quando il contesto è uno solo (Generale, Sede, un'unità).
 */
function perimetro(a: Albero, contesto: ContestoRu, unitaId: string | undefined): { unita: Set<string>; righe: string[] } {
  const tutte = [...a.unita.keys()];
  const tipo = (t: string) => tutte.filter((id) => a.unita.get(id)!.tipo === t);
  switch (contesto) {
    case "generale": {
      const radici = tutte.filter((id) => !a.unita.get(id)!.padre || !a.unita.has(a.unita.get(id)!.padre!));
      return { unita: new Set(tutte), righe: primoLivelloUtile(a, radici) };
    }
    case "sede": {
      const sede = new Set(tutte.filter((id) => !sottoFiliale(a, id)));
      const radici = [...sede].filter((id) => { const p = a.unita.get(id)!.padre; return !p || !sede.has(p); });
      return { unita: sede, righe: primoLivelloUtile(a, radici).filter((id) => sede.has(id)) };
    }
    case "staff": {
      const r = tutte.filter((id) => a.unita.get(id)!.relazione === "STAFF");
      return { unita: discendenti(a, r), righe: r };
    }
    case "divisioni": return { unita: discendenti(a, tipo("DIVISION")), righe: tipo("DIVISION") };
    case "direzioni": return { unita: discendenti(a, tipo("DEPARTMENT")), righe: tipo("DEPARTMENT") };
    case "filiali": return { unita: discendenti(a, tipo("BRANCH")), righe: tipo("BRANCH") };
    case "unita": {
      if (!unitaId || !a.unita.has(unitaId)) throw new Error("unità fuori dal tenant: il service la controlla prima");
      return { unita: discendenti(a, [unitaId]), righe: a.figli.get(unitaId) ?? [] };
    }
  }
}

/* ---------- le misure di un insieme di persone ---------- */

interface Dati {
  persone: repo.PersonaRow[];
  cert: repo.CertificazioneRow[];
  posizioni: repo.PosizioneRow[];
  uscite: repo.UscitaRow[];
  /** Le uscite dell'anno prima (da 24 a 12 mesi fa): solo per la tendenza. */
  uscitePrec: repo.UscitaRow[];
}

function misure(d: Dati, mediane: Map<string, number>) {
  const P = d.persone;
  const persone = P.length;
  const aRischio = P.filter((p) => p.rischio && IN_RISCHIO.has(p.rischio));
  const talenti = P.filter((p) => p.talento && TALENTO.has(p.talento));
  const talentiARischio = talenti.filter((p) => p.rischio && IN_RISCHIO.has(p.rischio));
  const obblig = P.filter((p) => Number(p.obblig_scaduti) > 0);
  const certPersone = new Set(d.cert.map((c) => c.chi));
  const sum = (f: (p: repo.PersonaRow) => number) => P.reduce((s, p) => s + f(p), 0);
  const giorni365 = sum((p) => Number(p.giorni_365));
  const giorni90 = sum((p) => Number(p.giorni_90));
  const ore90 = sum((p) => Number(p.ore_str_90));
  const orePrec90 = sum((p) => Number(p.ore_str_prec_90));
  const valutati = P.filter((p) => p.voto !== null);
  const conLordo = P.filter((p) => p.lordo !== null);
  return {
    persone, aRischio, talenti, talentiARischio, obblig, certPersone, valutati, conLordo,
    etaMedia: media(P.map((p) => n(p.eta)).filter((x): x is number => x !== null)),
    anzianitaMedia: media(P.map((p) => n(p.anzianita)).filter((x): x is number => x !== null)),
    quotaDonne: (() => {
      const g = P.filter((p) => p.genere && ["M", "MALE", "F", "FEMALE"].includes(p.genere));
      return pct(g.filter((p) => p.genere === "F" || p.genere === "FEMALE").length, g.length);
    })(),
    malattiaPct: pct(sum((p) => Number(p.malattia_365)), giorni365),
    malattiaPctPrec: pct(sum((p) => Number(p.malattia_prec_365)), sum((p) => Number(p.giorni_prec_365))),
    remotoPct: pct(sum((p) => Number(p.remoto_90)), giorni90),
    ore90,
    oreProCapite90: persone > 0 ? uno(ore90 / persone) : null,
    oreProCapitePrec90: persone > 0 ? uno(orePrec90 / persone) : null,
    votoMedio: valutati.length ? Math.round((valutati.reduce((s, p) => s + Number(p.voto), 0) / valutati.length) * 100) / 100 : null,
    altoSotto: valutati.filter((p) => p.lordo !== null && p.livello && Number(p.voto) >= 4
      && mediane.has(p.livello) && Number(p.lordo) < mediane.get(p.livello)!),
    bassoSopra: valutati.filter((p) => p.lordo !== null && p.livello && Number(p.voto) < 3
      && mediane.has(p.livello) && Number(p.lordo) > mediane.get(p.livello)!),
  };
}

type Misure = ReturnType<typeof misure>;

function divarioGenere(P: repo.PersonaRow[]): number | null {
  const perLivello = new Map<string, { m: number[]; f: number[] }>();
  for (const p of P) {
    if (p.lordo === null || !p.livello || !p.genere) continue;
    const r = perLivello.get(p.livello) ?? { m: [], f: [] };
    if (p.genere === "M" || p.genere === "MALE") r.m.push(Number(p.lordo));
    else if (p.genere === "F" || p.genere === "FEMALE") r.f.push(Number(p.lordo));
    else continue;
    perLivello.set(p.livello, r);
  }
  let num = 0; let den = 0;
  for (const { m, f } of perLivello.values()) {
    if (!m.length || !f.length) continue;
    const mm = m.reduce((s, x) => s + x, 0) / m.length;
    const ff = f.reduce((s, x) => s + x, 0) / f.length;
    const k = m.length + f.length;
    num += ((mm - ff) / mm) * 100 * k; den += k;
  }
  return den > 0 ? uno(num / den) : null;
}

function quotaTop10(P: repo.PersonaRow[]): number | null {
  const ore = P.map((p) => Number(p.ore_str_365)).sort((a, b) => b - a);
  const tot = ore.reduce((s, x) => s + x, 0);
  if (tot <= 0) return null;
  const k = Math.max(1, Math.ceil(ore.length / 10));
  return pct(ore.slice(0, k).reduce((s, x) => s + x, 0), tot);
}

function tipoUscita(motivo: string | null): "dimissioni" | "pensionamenti" | "altre" {
  if (motivo && /dimission|resign|voluntar|volontar/i.test(motivo)) return "dimissioni";
  if (motivo && /pension|retire/i.test(motivo)) return "pensionamenti";
  return "altre";
}

function tassoUscite(persone: number, assunti: number, uscite: number): number | null {
  const inizio = persone - assunti + uscite;
  return pct(uscite, (persone + inizio) / 2);
}

/* ---------- le scoperte ---------- */

interface Riga { id: string; nome: string; m: Misure; obbligQuota: number | null; rischioQuota: number | null }

function scoperte(
  contesto: ContestoRu, m: Misure, az: Misure, dati: Dati, righe: Riga[], conformitaPerTipo: { nome: string; scadute: number; regolamentare: boolean }[],
  posizioni: { critiche: number; senzaProntoOra: number; vacantiOltre90: number; vacanti: number; richiesteAperte: number },
  tempo: { ferieMeno10: number; climaUltimaData: string | null; quotaTop10: number | null },
  mascherati: { retribuzioni: boolean; valutazioni: boolean }, uscite: { dimissioni: number; tasso: number | null; tassoAzienda: number | null },
  sospettiAzienda: Set<string>,
): RuScoperta[] {
  const out: RuScoperta[] = [];
  const add = (s: RuScoperta) => out.push(s);
  const confronto = contesto !== "generale";

  const regolamentari = conformitaPerTipo.filter((c) => c.regolamentare && c.scadute > 0);
  const totReg = regolamentari.reduce((s, c) => s + c.scadute, 0);
  // Un tipo scaduto per quasi tutta l'azienda è più probabilmente un dato da verificare che un'inadempienza:
  // si giudica sull'azienda, non sul contesto (in una filiale di sette persone tutte senza RUI è un fatto).
  const sospetti = conformitaPerTipo.filter((c) => sospettiAzienda.has(c.nome) && c.scadute > 0);
  if (sospetti.length) {
    const primo = [...sospetti].sort((x, y) => y.scadute - x.scadute)[0]!;
    add({ codice: "DATO_DA_VERIFICARE", gravita: "MEDIA", riquadro: "conformita",
      parametri: { primo: primo.nome, primoScadute: primo.scadute, persone: m.persone, altri: sospetti.length - 1 }, elenco: null, azione: "certificazioni" });
  }
  const regAffidabili = regolamentari.filter((c) => !sospetti.includes(c));
  if (regAffidabili.length) {
    const primo = [...regAffidabili].sort((a, b) => b.scadute - a.scadute)[0]!;
    add({ codice: "CERT_REGOLAMENTARI", gravita: "ALTA", riquadro: "conformita",
      parametri: { scadute: regAffidabili.reduce((s, c) => s + c.scadute, 0), tipi: regAffidabili.length, primo: primo.nome, primoScadute: primo.scadute },
      elenco: "certCritiche", azione: "certificazioni" });
  } else if (totReg === 0 && m.certPersone.size > 0) {
    add({ codice: "CERT_IN_SCADENZA", gravita: "INFO", riquadro: "conformita",
      parametri: { persone: m.certPersone.size }, elenco: "certCritiche", azione: "certificazioni" });
  }

  if (posizioni.critiche > 0 && posizioni.senzaProntoOra > 0) {
    add({ codice: "SUCCESSIONE", gravita: posizioni.senzaProntoOra === posizioni.critiche ? "ALTA" : "MEDIA", riquadro: "continuita",
      parametri: { critiche: posizioni.critiche, senzaProntoOra: posizioni.senzaProntoOra }, elenco: null, azione: "successione" });
  }
  if (!mascherati.valutazioni && m.talentiARischio.length > 0) {
    add({ codice: "TALENTI_A_RISCHIO", gravita: "ALTA", riquadro: "uscite",
      parametri: { talentiARischio: m.talentiARischio.length, talenti: m.talenti.length }, elenco: "talentiARischio", azione: "talenti" });
  }

  // Dove il rischio d'uscita si concentra: l'unità con la quota più alta, se è almeno il doppio dell'azienda.
  const qAz = mascherati.valutazioni ? null : pct(az.aRischio.length, az.persone);
  const conc = righe.filter((r) => r.m.persone >= 4 && r.rischioQuota !== null && qAz !== null && r.rischioQuota >= 2 * qAz && r.m.aRischio.length >= 2)
    .sort((a, b) => b.rischioQuota! - a.rischioQuota!)[0];
  if (conc) {
    add({ codice: "RISCHIO_CONCENTRATO", gravita: "MEDIA", riquadro: "uscite",
      parametri: { unita: conc.nome, aRischio: conc.m.aRischio.length, persone: conc.m.persone, quota: conc.rischioQuota!, quotaAzienda: qAz! },
      elenco: "aRischio", azione: "talenti" });
  } else if (confronto) {
    const q = pct(m.aRischio.length, m.persone);
    if (q !== null && qAz !== null && m.aRischio.length >= 2 && q >= 2 * qAz) {
      add({ codice: "RISCHIO_SOPRA_AZIENDA", gravita: "MEDIA", riquadro: "uscite",
        parametri: { aRischio: m.aRischio.length, persone: m.persone, quota: q, quotaAzienda: qAz }, elenco: "aRischio", azione: "talenti" });
    }
  }
  if (confronto && uscite.tasso !== null && uscite.tassoAzienda !== null && uscite.dimissioni >= 2 && uscite.tasso >= 1.5 * uscite.tassoAzienda) {
    add({ codice: "USCITE_SOPRA_AZIENDA", gravita: "MEDIA", riquadro: "uscite",
      parametri: { tasso: uscite.tasso, tassoAzienda: uscite.tassoAzienda }, elenco: null, azione: "talenti" });
  }

  if (!mascherati.retribuzioni && !mascherati.valutazioni && m.altoSotto.length > 0) {
    add({ codice: "MERITO_PAGA", gravita: "MEDIA", riquadro: "merito",
      parametri: { altoSotto: m.altoSotto.length, bassoSopra: m.bassoSopra.length }, elenco: "altoSottoMediana", azione: "retribuzioni" });
  }
  if (!mascherati.retribuzioni) {
    const g = divarioGenere(dati.persone);
    if (g !== null) {
      add({ codice: Math.abs(g) <= 5 ? "GENERE_EQUO" : "GENERE_DIVARIO", gravita: Math.abs(g) <= 5 ? "INFO" : "MEDIA", riquadro: "merito",
        parametri: { divario: g }, elenco: null, azione: "retribuzioni" });
    }
  }

  if (m.obblig.length > 0) {
    const qObAz = pct(az.obblig.length, az.persone);
    const peggiore = righe.filter((r) => r.m.persone >= 4 && r.obbligQuota !== null && qObAz !== null && r.obbligQuota >= 2 * qObAz)
      .sort((a, b) => b.obbligQuota! - a.obbligQuota!)[0];
    add({ codice: peggiore ? "OBBLIGATORI_CONCENTRATI" : "OBBLIGATORI", gravita: peggiore ? "ALTA" : "MEDIA", riquadro: "conformita",
      parametri: peggiore
        ? { persone: m.obblig.length, unita: peggiore.nome, unitaPersone: peggiore.m.obblig.length, unitaTotale: peggiore.m.persone }
        : { persone: m.obblig.length },
      elenco: "obbligScaduti", azione: "obbligatori" });
  }

  if (tempo.ferieMeno10 > 0) {
    add({ codice: "FERIE", gravita: "MEDIA", riquadro: "tempo", parametri: { persone: tempo.ferieMeno10 }, elenco: "ferieMeno10", azione: "ferie" });
  }
  if (tempo.climaUltimaData) {
    const giorni = Math.floor((Date.now() - Date.parse(tempo.climaUltimaData)) / 86_400_000);
    if (giorni > 90) {
      add({ codice: "CLIMA_FERMO", gravita: "MEDIA", riquadro: "tempo", parametri: { data: tempo.climaUltimaData, giorni }, elenco: null, azione: "clima" });
    }
  }
  if (tempo.quotaTop10 !== null) {
    add({ codice: tempo.quotaTop10 > 40 ? "STRAORDINARI_CONCENTRATI" : "STRAORDINARI_DISTRIBUITI", gravita: tempo.quotaTop10 > 40 ? "MEDIA" : "INFO",
      riquadro: "tempo", parametri: { quota: tempo.quotaTop10 }, elenco: tempo.quotaTop10 > 40 ? "straordinariTop" : null, azione: "presenze" });
  }
  const malAz = az.malattiaPct;
  const malRiga = righe.filter((r) => r.m.persone >= 4 && r.m.malattiaPct !== null && malAz !== null && malAz > 0 && r.m.malattiaPct >= 1.3 * malAz)
    .sort((a, b) => b.m.malattiaPct! - a.m.malattiaPct!)[0];
  if (malRiga) {
    add({ codice: "MALATTIA_SOPRA", gravita: "MEDIA", riquadro: "tempo",
      parametri: { unita: malRiga.nome, quota: malRiga.m.malattiaPct!, quotaAzienda: malAz! }, elenco: null, azione: "presenze" });
  }
  if (posizioni.vacantiOltre90 > 0) {
    add({ codice: "VACANTI_OLTRE_90", gravita: "MEDIA", riquadro: "organico",
      parametri: { vacantiOltre90: posizioni.vacantiOltre90, vacanti: posizioni.vacanti, richiesteAperte: posizioni.richiesteAperte },
      elenco: null, azione: "assunzioni" });
  }

  const ordine = { ALTA: 0, MEDIA: 1, INFO: 2 } as const;
  return out.sort((a, b) => ordine[a.gravita] - ordine[b.gravita]);
}

export interface Ingressi {
  q: RisorseUmaneQuery; t: string; cliente: string;
  /** Le unità della catena di chi guarda, o `null` se vede il tenant intero. */
  catena: Set<string> | null;
  aperte: { EVALUATION: boolean; SKILL: boolean; ACTIVITY: boolean };
  mascherati: { retribuzioni: boolean; valutazioni: boolean };
  unitaRows: repo.UnitaRow[]; persone: repo.PersonaRow[]; cert: repo.CertificazioneRow[];
  posizioni: repo.PosizioneRow[]; uscite: repo.UscitaRow[]; ultimoClima: string | null;
}

/** Il calcolo, senza database: dalle letture del tenant alla sezione del contesto. */
export function componi(x: Ingressi): RisorseUmaneResponse {
    const { q, t, cliente, catena, aperte, mascherati, unitaRows, persone, cert, posizioni, uscite, ultimoClima } = x;
    const a = albero(unitaRows);
    const per = perimetro(a, q.contesto, q.unitaId);
    const limitatoAllaCatena = catena !== null;
    const unitaDentro = catena ? new Set([...per.unita].filter((id) => catena.has(id))) : per.unita;
    // Chi non ha un incarico in un'unità conta solo nel tenant intero, e solo per chi lo vede tutto.
    const tuttoIlTenant = q.contesto === "generale" && !limitatoAllaCatena;
    const dentro = (unita: string | null) => (unita === null ? tuttoIlTenant : unitaDentro.has(unita));

    const nomeUnita = (id: string | null) => (id ? a.unita.get(id)?.nome ?? null : null);
    const datiDi = (filtro: (u: string | null) => boolean): Dati => {
      const P = persone.filter((p) => filtro(p.unita));
      const ids = new Set(P.map((p) => p.id));
      return {
        persone: P,
        cert: cert.filter((c) => ids.has(c.chi)),
        posizioni: posizioni.filter((p) => filtro(p.unita)),
        uscite: uscite.filter((u) => u.recente && filtro(u.unita)),
        uscitePrec: uscite.filter((u) => !u.recente && filtro(u.unita)),
      };
    };
    const lordiPerLivello = new Map<string, number[]>();
    for (const p of persone) {
      if (p.lordo !== null && p.livello) lordiPerLivello.set(p.livello, [...(lordiPerLivello.get(p.livello) ?? []), Number(p.lordo)]);
    }
    const mediane = new Map([...lordiPerLivello].map(([k, v]) => [k, mediana(v)!] as const));

    const dati = datiDi(dentro);
    const datiAz = datiDi(() => true);
    const m = misure(dati, mediane);
    const az = misure(datiAz, mediane);

    const assunti = (d: Dati) => d.persone.filter((p) => p.assunto_12m).length;
    const perTipoUscita = { dimissioni: 0, pensionamenti: 0, altre: 0 };
    for (const u of dati.uscite) perTipoUscita[tipoUscita(u.motivo)]++;
    const tasso = tassoUscite(m.persone, assunti(dati), dati.uscite.length);
    const tassoAz = tassoUscite(az.persone, assunti(datiAz), datiAz.uscite.length);

    const oggi = Date.now();
    const vacanti = dati.posizioni.filter((p) => p.vacante);
    const vacantiOltre90 = vacanti.filter((p) => p.vacante_dal && oggi - Date.parse(p.vacante_dal) > 90 * 86_400_000).length;
    const critiche = dati.posizioni.filter((p) => p.critica);
    const conRiporti = dati.posizioni.filter((p) => !p.vacante && Number(p.riporti) > 0);
    const posizioniSintesi = {
      critiche: critiche.length,
      senzaProntoOra: critiche.filter((p) => !p.pronto_ora).length,
      vacanti: vacanti.length,
      vacantiOltre90,
      richiesteAperte: dati.posizioni.filter((p) => p.richiesta_aperta).length,
    };

    const perTipo = new Map<string, { nome: string; scadute: number; inScadenza: number; regolamentare: boolean }>();
    for (const c of dati.cert) {
      const r = perTipo.get(c.nome) ?? { nome: c.nome, scadute: 0, inScadenza: 0, regolamentare: REGOLAMENTARE.test(c.nome) };
      if (c.scaduta) r.scadute++; else r.inScadenza++;
      perTipo.set(c.nome, r);
    }
    const conformitaPerTipo = [...perTipo.values()].sort((x, y) => y.scadute - x.scadute || y.inScadenza - x.inScadenza || x.nome.localeCompare(y.nome, "it"));
    const scadutePerTipoAzienda = new Map<string, number>();
    for (const c of datiAz.cert) if (c.scaduta) scadutePerTipoAzienda.set(c.nome, (scadutePerTipoAzienda.get(c.nome) ?? 0) + 1);
    const sospettiAzienda = new Set([...scadutePerTipoAzienda].filter(([, k]) => az.persone >= 5 && k >= 0.6 * az.persone).map(([nome]) => nome));

    const ferieMeno10 = dati.persone.filter((p) => Number(p.ferie_365) < 10 && (n(p.anzianita) ?? 0) >= 1);
    const clima = dati.persone.filter((p) => Number(p.clima_risposte) > 0 && p.umore !== null);
    const pesata = (f: (p: repo.PersonaRow) => number | null) => {
      let s = 0; let k = 0;
      for (const p of clima) { const v = f(p); if (v === null) continue; const w = Number(p.clima_risposte); s += v * w; k += w; }
      return k > 0 ? Math.round((s / k) * 100) / 100 : null;
    };
    const quota10 = quotaTop10(dati.persone);
    const oreOrdinate = [...dati.persone].sort((x, y) => Number(y.ore_str_365) - Number(x.ore_str_365));
    const straordinariTop = oreOrdinate.slice(0, Math.max(1, Math.ceil(oreOrdinate.length / 10))).filter((p) => Number(p.ore_str_365) > 0);

    // Le righe del confronto: se una sola unità tiene quasi tutte le persone (la Direzione Generale sotto
    // il tenant), si scende di un livello, altrimenti il confronto sarebbe fra una e le briciole.
    const personeSotto = (id: string) => { const sotto = discendenti(a, [id]); return persone.filter((p) => p.unita !== null && sotto.has(p.unita) && unitaDentro.has(p.unita)).length; };
    let idRighe = per.righe;
    if (q.contesto === "generale" || q.contesto === "sede" || q.contesto === "unita") {
      for (let i = 0; i < 4; i++) {
        const tot = idRighe.reduce((s, id) => s + personeSotto(id), 0);
        const grande = idRighe.find((id) => tot > 0 && personeSotto(id) > 0.6 * tot && (a.figli.get(id) ?? []).some((f) => unitaDentro.has(f)));
        if (!grande) break;
        idRighe = [...idRighe.filter((id) => id !== grande), ...(a.figli.get(grande) ?? []).filter((f) => unitaDentro.has(f))];
      }
    }
    const righe: Riga[] = idRighe
      .map((id) => {
        const sotto = discendenti(a, [id]);
        const d = datiDi((u) => u !== null && sotto.has(u) && unitaDentro.has(u));
        const mm = misure(d, mediane);
        return { id, nome: a.unita.get(id)!.nome, m: mm, obbligQuota: pct(mm.obblig.length, mm.persone), rischioQuota: pct(mm.aRischio.length, mm.persone) };
      })
      .filter((r) => r.m.persone > 0)
      .sort((x, y) => y.m.persone - x.m.persone || x.nome.localeCompare(y.nome, "it"));

    // Ogni persona porta il perché è nell'elenco (Enzo, 7/12/2026: una finestra che ripete il numero non spiega niente).
    type Dettaglio = { valore?: number | null; riferimento?: number | null; codice?: string | null; testo?: string | null; voto?: number | null };
    const elencoDi = (P: repo.PersonaRow[], det: (p: repo.PersonaRow) => Dettaglio, ordine?: (x: repo.PersonaRow, y: repo.PersonaRow) => number) =>
      [...P].sort((x, y) => (ordine ? ordine(x, y) : 0) || x.etichetta.localeCompare(y.etichetta, "it")).map((p) => {
        const d = det(p);
        return { id: p.id, etichetta: p.etichetta, unita: nomeUnita(p.unita),
          valore: d.valore ?? null, riferimento: d.riferimento ?? null, codice: d.codice ?? null, testo: d.testo ?? null, voto: d.voto ?? null };
      });
    const gravitaRischio = (b: string | null) => ({ CRITICAL: 0, HIGH: 1, MEDIUM: 2 } as Record<string, number>)[b ?? ""] ?? 3;
    const certDi = new Map<string, repo.CertificazioneRow[]>();
    for (const c of dati.cert) certDi.set(c.chi, [...(certDi.get(c.chi) ?? []), c]);
    const merito = (p: repo.PersonaRow): Dettaglio => ({ valore: n(p.lordo), riferimento: p.livello ? mediane.get(p.livello) ?? null : null, voto: n(p.voto) });
    // I nomi dietro un numero escono solo se la classe del dato è aperta a chi guarda (M1): rischio e
    // talento sono valutazioni, certificazioni e obbligatori competenze, ferie e ore attività.
    const elenchi: Record<string, ReturnType<typeof elencoDi>> = {};
    if (aperte.EVALUATION) {
      const rischio = (p: repo.PersonaRow): Dettaglio => ({ codice: p.rischio });
      const perGravita = (x: repo.PersonaRow, y: repo.PersonaRow) => gravitaRischio(x.rischio) - gravitaRischio(y.rischio);
      elenchi.aRischio = elencoDi(m.aRischio, rischio, perGravita);
      elenchi.talentiARischio = elencoDi(m.talentiARischio, rischio, perGravita);
    }
    if (aperte.SKILL) {
      elenchi.obbligScaduti = elencoDi(m.obblig, (p) => ({ valore: Number(p.obblig_scaduti) }), (x, y) => Number(y.obblig_scaduti) - Number(x.obblig_scaduti));
      elenchi.certCritiche = elencoDi(dati.persone.filter((p) => m.certPersone.has(p.id)), (p) => {
        const c = certDi.get(p.id) ?? [];
        const nomi = [...new Set([...c].sort((x, y) => Number(y.scaduta) - Number(x.scaduta)).map((x) => x.nome))];
        return { valore: c.filter((x) => x.scaduta).length, riferimento: c.filter((x) => !x.scaduta).length, testo: nomi.join("; ") };
      }, (x, y) => (certDi.get(y.id)?.filter((c) => c.scaduta).length ?? 0) - (certDi.get(x.id)?.filter((c) => c.scaduta).length ?? 0));
    }
    if (aperte.ACTIVITY) {
      elenchi.ferieMeno10 = elencoDi(ferieMeno10, (p) => ({ valore: Number(p.ferie_365) }), (x, y) => Number(x.ferie_365) - Number(y.ferie_365));
      elenchi.straordinariTop = elencoDi(straordinariTop, (p) => ({ valore: uno(Number(p.ore_str_365)) }), (x, y) => Number(y.ore_str_365) - Number(x.ore_str_365));
    }
    if (!mascherati.retribuzioni && !mascherati.valutazioni) {
      elenchi.altoSottoMediana = elencoDi(m.altoSotto, merito, (x, y) => (n(y.voto) ?? 0) - (n(x.voto) ?? 0));
      elenchi.bassoSopraMediana = elencoDi(m.bassoSopra, merito, (x, y) => (n(x.voto) ?? 0) - (n(y.voto) ?? 0));
    }

    const distribuzione = [1, 2, 3, 4, 5].map((voto) => ({ voto, persone: m.valutati.filter((p) => Math.round(Number(p.voto)) === voto).length }));
    const rischioIl = dati.persone.map((p) => p.rischio_il).filter((x): x is string => x !== null).sort().at(-1) ?? null;

    return {
      tenantId: t,
      cliente,
      contesto: q.contesto,
      nome: q.contesto === "unita" && q.unitaId ? nomeUnita(q.unitaId) : null,
      unitaNelPerimetro: unitaDentro.size,
      limitatoAllaCatena,
      mascherati,
      calcolatoIl: new Date().toISOString(),
      organico: {
        persone: m.persone,
        posizioni: dati.posizioni.length,
        vacanti: vacanti.length,
        vacantiOltre90,
        etaMedia: m.etaMedia,
        anzianitaMedia: m.anzianitaMedia,
        quotaDonne: m.quotaDonne,
        responsabili: conRiporti.length,
        riportiMedi: media(conRiporti.map((p) => Number(p.riporti))),
        riportiMax: conRiporti.length ? Math.max(...conRiporti.map((p) => Number(p.riporti))) : null,
      },
      uscite: {
        uscite12m: dati.uscite.length,
        ...perTipoUscita,
        tasso12m: tasso,
        assunti12m: assunti(dati),
        uscitePrec12m: dati.uscitePrec.length,
        aRischio: mascherati.valutazioni ? null : m.aRischio.length,
        talenti: mascherati.valutazioni ? null : m.talenti.length,
        talentiARischio: mascherati.valutazioni ? null : m.talentiARischio.length,
        rischioCalcolatoIl: rischioIl,
      },
      continuita: {
        critiche: critiche.length,
        senzaProntoOra: posizioniSintesi.senzaProntoOra,
        senzaCandidati: critiche.filter((p) => Number(p.candidati) === 0).length,
        richiesteAperte: posizioniSintesi.richiesteAperte,
        segnaliAperti: dati.posizioni.reduce((s, p) => s + Number(p.segnali), 0),
      },
      merito: mascherati.valutazioni ? null : {
        valutati: m.valutati.length,
        votoMedio: m.votoMedio,
        distribuzione,
        altoSottoMediana: mascherati.retribuzioni ? null : m.altoSotto.length,
        bassoSopraMediana: mascherati.retribuzioni ? null : m.bassoSopra.length,
        divarioGenere: mascherati.retribuzioni ? null : divarioGenere(dati.persone),
        retribuzioneMedia: mascherati.retribuzioni ? null : media(m.conLordo.map((p) => Number(p.lordo))),
      },
      conformita: {
        certScadute: dati.cert.filter((c) => c.scaduta).length,
        certInScadenza: dati.cert.filter((c) => !c.scaduta).length,
        personeCertCritiche: m.certPersone.size,
        perTipo: conformitaPerTipo,
        obbligScaduti: dati.persone.reduce((s, p) => s + Number(p.obblig_scaduti), 0),
        personeObbligScaduti: m.obblig.length,
        lacuneRilevanti: dati.persone.filter((p) => p.lacuna_rilevante).length,
      },
      tempo: {
        oreStraordinario90: uno(m.ore90),
        oreProCapite90: m.oreProCapite90,
        quotaTop10: quota10,
        malattiaPct: m.malattiaPct,
        malattiaPctPrec: m.malattiaPctPrec,
        oreProCapitePrec90: m.oreProCapitePrec90,
        remotoPct: m.remotoPct,
        ferieMeno10: ferieMeno10.length,
        climaUmore: pesata((p) => n(p.umore)),
        climaCarico: pesata((p) => n(p.carico)),
        climaRisposte: clima.reduce((s, p) => s + Number(p.clima_risposte), 0),
        climaUltimaData: ultimoClima,
      },
      azienda: {
        persone: az.persone,
        quotaRischio: mascherati.valutazioni ? null : pct(az.aRischio.length, az.persone),
        quotaObbligScaduti: pct(az.obblig.length, az.persone),
        quotaCertCritiche: pct(az.certPersone.size, az.persone),
        malattiaPct: az.malattiaPct,
        remotoPct: az.remotoPct,
        oreProCapite90: az.oreProCapite90,
        votoMedio: mascherati.valutazioni ? null : az.votoMedio,
        tasso12m: tassoAz,
        etaMedia: az.etaMedia,
        quotaDonne: az.quotaDonne,
      },
      scoperte: scoperte(q.contesto, m, az, dati, righe, conformitaPerTipo, posizioniSintesi,
        { ferieMeno10: ferieMeno10.length, climaUltimaData: ultimoClima, quotaTop10: quota10 }, mascherati,
        { dimissioni: perTipoUscita.dimissioni, tasso, tassoAzienda: tassoAz }, sospettiAzienda),
      unita: righe.map((r) => ({
        id: r.id,
        nome: r.nome,
        persone: r.m.persone,
        aRischio: mascherati.valutazioni ? null : r.m.aRischio.length,
        talentiARischio: mascherati.valutazioni ? null : r.m.talentiARischio.length,
        personeObbligScaduti: r.m.obblig.length,
        personeCertCritiche: r.m.certPersone.size,
        malattiaPct: r.m.malattiaPct,
        oreProCapite90: r.m.oreProCapite90,
        votoMedio: mascherati.valutazioni ? null : r.m.votoMedio,
      })),
      persone: elenchi,
    };
}
