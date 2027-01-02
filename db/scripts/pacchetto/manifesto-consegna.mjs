// Il manifesto di una consegna del datastore, letto dal lato di advanced (consolidamento C1; `.programmi/consolidamento/03_PIANO.md`).
// Una consegna è una cartella `<prototipo>/<versione>/` con `pacchetto.json` e `manifesto.json`, scritta dal verbo
// POST /v1/fascicoli/:prototipo/consegna del datastore. Qui si verifica senza toccare il database:
//  1. le copie dello schema del manifesto e del caso d'impronta hanno l'impronta dichiarata in `contratto/consegna/ORIGINE.json`;
//  2. il manifesto passa il suo schema (Ajv 8, dialetto 2020-12, lo stesso del datastore);
//  3. prototipo e contratto del manifesto coincidono con `meta` del pacchetto;
//  4. l'impronta ricalcolata qui (sha256-json-canonico) coincide con quella del manifesto;
//  5. il pacchetto passa `convalida` (schema della sua versione e limiti delle colonne).
// Limite dichiarato: l'impronta dice che il file non è cambiato dopo la consegna, non chi l'ha scritto. Non è una firma.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { convalida, trovaAjv } from "./convalida-pacchetto.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const CONSEGNA = path.join(AQUI, "contratto", "consegna");
export const ALGORITMO = "sha256-json-canonico";

// La stessa forma canonica del datastore (src/contratto/impronta.ts): chiavi in ordine, chiavi con valore undefined tolte,
// elenchi nel loro ordine, scalari come li scrive JSON.stringify. Il caso condiviso la tiene allineata.
export function jsonCanonico(x) {
  if (Array.isArray(x)) return `[${x.map(jsonCanonico).join(",")}]`;
  if (typeof x === "object" && x !== null) {
    return `{${Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => `${JSON.stringify(k)}:${jsonCanonico(x[k])}`).join(",")}}`;
  }
  return JSON.stringify(x);
}
export const improntaJson = (x) => crypto.createHash("sha256").update(jsonCanonico(x)).digest("hex");

const shaFile = (p) => crypto.createHash("sha256").update(fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n")).digest("hex");
export function copieAllineate() {
  const origine = JSON.parse(fs.readFileSync(path.join(CONSEGNA, "ORIGINE.json"), "utf8"));
  return Object.entries(origine.impronte).flatMap(([nome, { sha256 }]) =>
    shaFile(path.join(CONSEGNA, nome)) === sha256 ? [] : [`${nome}: la copia non ha l'impronta dichiarata in ORIGINE.json, va ricopiata dal datastore`]);
}

// Le versioni del manifesto che advanced sa leggere (mandato HEURESYS-AI-20261212, DA-D1 condizione a). Lo schema si sceglie
// dal campo `schema` del manifesto, mai indovinandolo: una versione che qui non c'è si rifiuta. La /2 è ancora una BOZZA del
// datastore, che oggi emette solo la /1; leggerla prima che il produttore la emetta è l'ordine voluto (consumatore prima).
export const SCHEMI_DEL_MANIFESTO = {
  "heuresys.fascicolo.consegna/1": "manifesto.schema.json",
  "heuresys.fascicolo.consegna/2": "manifesto.v2.schema.json",
};
const validatori = new Map();
function validaManifesto(m) {
  const file = SCHEMI_DEL_MANIFESTO[m?.schema];
  if (!file) return [`schema del manifesto sconosciuto: ${JSON.stringify(m?.schema ?? null)}; advanced legge ${Object.keys(SCHEMI_DEL_MANIFESTO).join(", ")}`];
  if (!validatori.has(file)) {
    validatori.set(file, new (trovaAjv())({ allErrors: true, strict: false }).compile(JSON.parse(fs.readFileSync(path.join(CONSEGNA, file), "utf8"))));
  }
  const valida = validatori.get(file);
  return valida(m) ? [] : (valida.errors ?? []).map((e) => `manifesto${e.instancePath}: ${e.message}`);
}

// Ricevere non è adottare (ADR-0043/0059). Per una /2 dice se l'origine del contenuto è nota e quali cataloghi sono cambiati fra
// la generazione e la consegna; per una /1 l'origine non è dichiarata e la decisione resta quella di sempre. Non blocca la
// ricezione: lo legge chi decide l'adozione.
// Revisione A di D-I3: un catalogo della consegna che manca fra le edizioni d'origine (R-3) e un catalogo d'origine dichiarato
// due volte (R-5) sono origini ignote per quel catalogo: si nominano e l'adozione chiede una decisione, senza indovinare.
export function esitoDiAdozione(m) {
  if (m.schema !== "heuresys.fascicolo.consegna/2") {
    return { adottabile: null, motivo: "manifesto /1: l'origine del contenuto non è dichiarata", cataloghiCambiati: [], cataloghiSenzaOrigine: [] };
  }
  const ignoti = [m.edizioniOrigine === null && "edizioniOrigine", m.generatoDa === null && "generatoDa"].filter(Boolean);
  const visti = new Set();
  const doppi = [...new Set((m.edizioniOrigine ?? []).map((e) => e.schema).filter((s) => visti.has(s) || !visti.add(s)))];
  const origine = new Map((m.edizioniOrigine ?? []).filter((e) => !doppi.includes(e.schema)).map((e) => [e.schema, e.edizione]));
  const cataloghiCambiati = (m.edizioni ?? [])
    .filter((e) => origine.has(e.schema) && origine.get(e.schema) !== e.edizione)
    .map((e) => ({ schema: e.schema, origine: origine.get(e.schema), consegna: e.edizione }));
  const cataloghiSenzaOrigine = m.edizioniOrigine === null ? [] : (m.edizioni ?? []).map((e) => e.schema).filter((s) => !origine.has(s) && !doppi.includes(s));
  const motivi = [
    ignoti.length > 0 && `${ignoti.join(" e ")} sconosciut${ignoti.length > 1 ? "i" : "o"}: ${m.motivoLacune}`,
    cataloghiSenzaOrigine.length > 0 && `cataloghi della consegna senza edizione d'origine: ${cataloghiSenzaOrigine.join(", ")}`,
    doppi.length > 0 && `cataloghi con più di un'edizione d'origine: ${doppi.join(", ")}`,
  ].filter(Boolean);
  return motivi.length > 0
    ? { adottabile: false, motivo: motivi.join("; "), cataloghiCambiati, cataloghiSenzaOrigine }
    : { adottabile: true, motivo: null, cataloghiCambiati, cataloghiSenzaOrigine };
}

// esito: { ok, errori, manifesto, pacchetto }. Mai un'eccezione per una consegna sbagliata: l'errore è il dato.
export function verificaManifesto(manifesto, pacchetto) {
  const copie = copieAllineate();
  if (copie.length > 0) return copie;
  const forma = validaManifesto(manifesto);
  if (forma.length > 0) return forma;
  const e = [];
  const meta = pacchetto?.meta ?? {};
  if (meta.prototipoId !== manifesto.prototipo) e.push(`il pacchetto è del prototipo ${meta.prototipoId}, il manifesto dice ${manifesto.prototipo}`);
  if (meta.schema !== manifesto.contratto) e.push(`il pacchetto è ${meta.schema}, il manifesto dice ${manifesto.contratto}`);
  const ricalcolata = improntaJson(pacchetto);
  if (ricalcolata !== manifesto.impronta.valore) e.push(`impronta diversa: il manifesto dice ${manifesto.impronta.valore}, il pacchetto ricalcolato dà ${ricalcolata}`);
  return e;
}

export function verificaConsegna(cartella) {
  const leggi = (nome) => { try { return JSON.parse(fs.readFileSync(path.join(cartella, nome), "utf8")); } catch (x) { return { _errore: `${nome}: ${x.message}` }; } };
  const manifesto = leggi("manifesto.json");
  if (manifesto._errore) return { ok: false, errori: [manifesto._errore] };
  const pacchetto = leggi(manifesto.file ?? "pacchetto.json");
  if (pacchetto._errore) return { ok: false, errori: [pacchetto._errore], manifesto };
  const errori = verificaManifesto(manifesto, pacchetto);
  if (errori.length === 0) errori.push(...convalida(pacchetto).errori);
  const ok = errori.length === 0;
  return { ok, errori, manifesto, pacchetto, ...(ok ? { schemaValidato: manifesto.schema, adozione: esitoDiAdozione(manifesto) } : {}) };
}

// Da terminale: node db/scripts/pacchetto/manifesto-consegna.mjs <cartella della consegna>
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cartella = process.argv[2];
  if (!cartella) { console.error("uso: node db/scripts/pacchetto/manifesto-consegna.mjs <cartella con manifesto.json e pacchetto.json>"); process.exit(2); }
  const r = verificaConsegna(cartella);
  console.log(JSON.stringify({ ok: r.ok, prototipo: r.manifesto?.prototipo, versione: r.manifesto?.versione, schemaValidato: r.schemaValidato, adozione: r.adozione, errori: r.errori }, null, 2));
  process.exit(r.ok ? 0 : 1);
}
