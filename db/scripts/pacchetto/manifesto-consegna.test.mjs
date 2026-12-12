// Prova del manifesto di consegna dal lato di advanced (consolidamento C1). Senza database.
//   node --test db/scripts/pacchetto/manifesto-consegna.test.mjs
// Il caso d'impronta è condiviso con il datastore (tests/dati/consegna/caso_impronta.json): se una delle due parti cambia la forma
// canonica, diventa rosso da quella parte. Il pacchetto di prova è il «pieno» delle prove del datastore (tests/_aiuto_v03.ts), con
// convertitoIl in forma canonica: è un pacchetto di prova, non il caso banca.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ALGORITMO, copieAllineate, improntaJson, jsonCanonico, verificaConsegna, verificaManifesto } from "./manifesto-consegna.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const leggi = (n) => JSON.parse(fs.readFileSync(path.join(AQUI, "contratto", "consegna", n), "utf8"));
const CASO = leggi("caso_impronta.json");
const P = () => leggi("pacchetto_di_prova_v03.json");
const manifesto = (p) => ({
  schema: "heuresys.fascicolo.consegna/1", prototipo: p.meta.prototipoId, versione: 1, contratto: p.meta.schema,
  impronta: { algoritmo: ALGORITMO, valore: improntaJson(p) }, fascicoloVersione: p.perimetro?.fascicoloVersione ?? null,
  edizioni: [{ schema: "ESCO_OCC", edizione: "1.2.1" }], correlazione: "0b5a3c1e-7d2f-4a8b-9c3d-2e1f0a9b8c7d",
  consegnatoIl: "2026-10-23T03:00:00.000Z", consegnatoDa: "Amministratore di Sistema", file: "pacchetto.json",
});
const cartelle = [];
after(() => cartelle.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const inCartella = (m, p) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "consegna-"));
  cartelle.push(d);
  fs.writeFileSync(path.join(d, "manifesto.json"), JSON.stringify(m));
  fs.writeFileSync(path.join(d, "pacchetto.json"), JSON.stringify(p));
  return d;
};

test("il caso d'impronta condiviso dà la stessa forma canonica e la stessa impronta del datastore", () => {
  assert.equal(CASO.algoritmo, ALGORITMO);
  assert.equal(jsonCanonico(CASO.oggetto), CASO.canonico);
  assert.equal(improntaJson(CASO.oggetto), CASO.impronta);
});

test("le copie dello schema e del caso hanno l'impronta dichiarata", () => {
  assert.deepEqual(copieAllineate(), []);
});

test("VERDE: una consegna intatta si verifica e il pacchetto passa la convalida", () => {
  const p = P();
  const r = verificaConsegna(inCartella(manifesto(p), p));
  assert.deepEqual(r.errori, []);
  assert.equal(r.ok, true);
});

test("ROSSO: un pacchetto cambiato dopo la consegna ha un'impronta diversa", () => {
  const p = P();
  const m = manifesto(p);
  p.contesto.descrizione.it = "altro";
  const r = verificaConsegna(inCartella(m, p));
  assert.equal(r.ok, false);
  assert.match(r.errori.join(" "), /impronta diversa/);
});

test("ROSSO: un manifesto fuori forma o di un altro prototipo è rifiutato", () => {
  const p = P();
  assert.match(verificaManifesto({ ...manifesto(p), extra: 1 }, p).join(" "), /manifesto/);
  assert.match(verificaManifesto({ ...manifesto(p), prototipo: "paltro000001" }, p).join(" "), /prototipo/);
});

// HEURESYS-AI-20261212, DA-D1 condizione (a): il consumatore legge /1 e /2, sceglie lo schema dal campo `schema`, dice quale ha
// validato; una /2 con edizioni d'origine o generatore sconosciuti si riceve ma non è adottabile senza una decisione.
const manifesto2 = (p, extra = {}) => ({
  ...manifesto(p), schema: "heuresys.fascicolo.consegna/2",
  edizioniOrigine: [{ schema: "ESCO_OCC", edizione: "1.2.1" }],
  generatoDa: { tipo: "corsa", riferimento: "corsa-prova-0001" },
  ...extra,
});

test("VERDE, /1: la consegna di oggi resta valida e dice che è stata validata con la /1", () => {
  const p = P();
  const r = verificaConsegna(inCartella(manifesto(p), p));
  assert.equal(r.ok, true);
  assert.equal(r.schemaValidato, "heuresys.fascicolo.consegna/1");
});

test("VERDE, /2 completa: validata con la /2, adottabile, nessun catalogo cambiato", () => {
  const p = P();
  const r = verificaConsegna(inCartella(manifesto2(p), p));
  assert.deepEqual(r.errori, []);
  assert.equal(r.schemaValidato, "heuresys.fascicolo.consegna/2");
  assert.equal(r.adozione.adottabile, true);
  assert.deepEqual(r.adozione.cataloghiCambiati, []);
});

test("VERDE ma NON adottabile, /2 con origine sconosciuta: si riceve, l'adozione chiede una decisione e dice il motivo", () => {
  const p = P();
  const r = verificaConsegna(inCartella(manifesto2(p, { edizioniOrigine: null, motivoLacune: "pacchetto scritto prima della registrazione delle edizioni" }), p));
  assert.equal(r.ok, true);
  assert.equal(r.adozione.adottabile, false);
  assert.match(r.adozione.motivo, /prima della registrazione/);
});

test("VERDE ma segnalata, /2 con catalogo cambiato dopo la generazione: il catalogo cambiato si nomina", () => {
  const p = P();
  const m = manifesto2(p, { edizioni: [{ schema: "ESCO_OCC", edizione: "1.2.2" }] });
  const r = verificaConsegna(inCartella(m, p));
  assert.equal(r.ok, true);
  assert.deepEqual(r.adozione.cataloghiCambiati, [{ schema: "ESCO_OCC", origine: "1.2.1", consegna: "1.2.2" }]);
});

// Revisione A di D-I3, riserva R-3: lo schema /2 accetta edizioniOrigine: [] anche quando la consegna dichiara cataloghi. Un
// catalogo della consegna senza edizione d'origine è un'origine ignota per quel catalogo, non un «niente è cambiato».
test("VERDE ma NON adottabile, /2 con un catalogo della consegna senza edizione d'origine: si nomina e si chiede una decisione", () => {
  const p = P();
  const r = verificaConsegna(inCartella(manifesto2(p, { edizioniOrigine: [], edizioni: [{ schema: "ESCO_OCC", edizione: "1.2.1" }] }), p));
  assert.equal(r.ok, true);
  assert.equal(r.adozione.adottabile, false);
  assert.deepEqual(r.adozione.cataloghiSenzaOrigine, ["ESCO_OCC"]);
  assert.match(r.adozione.motivo, /ESCO_OCC/);
});

// Riserva R-5: lo stesso catalogo due volte fra le edizioni d'origine non dice quale vale; non si sceglie l'ultima.
test("VERDE ma NON adottabile, /2 con lo stesso catalogo due volte fra le edizioni d'origine", () => {
  const p = P();
  const doppie = [{ schema: "ESCO_OCC", edizione: "1.2.0" }, { schema: "ESCO_OCC", edizione: "1.2.1" }];
  const r = verificaConsegna(inCartella(manifesto2(p, { edizioniOrigine: doppie }), p));
  assert.equal(r.ok, true);
  assert.equal(r.adozione.adottabile, false);
  assert.match(r.adozione.motivo, /ESCO_OCC/);
});

// R-4, chiusa dal datastore in D-I4 (2727672c): una conversione senza l'impronta del pacchetto di partenza non passa lo schema.
test("ROSSO, /2: una conversione senza impronta del pacchetto di partenza non passa", () => {
  const p = P();
  const conv = { tipo: "conversione", riferimento: "heuresys-datastore/converti_v03" };
  assert.match(verificaManifesto(manifesto2(p, { generatoDa: conv }), p).join(" "), /manifesto/);
  assert.deepEqual(verificaManifesto(manifesto2(p, { generatoDa: { ...conv, impronta: "a".repeat(64) } }), p), []);
});

test("ROSSO, /2: un null senza motivo, o i campi d'origine omessi, non passano", () => {
  const p = P();
  assert.match(verificaManifesto(manifesto2(p, { generatoDa: null }), p).join(" "), /manifesto/);
  const { edizioniOrigine: _e, generatoDa: _g, ...senza } = manifesto2(p);
  assert.match(verificaManifesto(senza, p).join(" "), /manifesto/);
});

test("ROSSO: la /1 resta congelata (G-6) e uno schema sconosciuto non si indovina", () => {
  const p = P();
  assert.match(verificaManifesto({ ...manifesto(p), edizioniOrigine: [] }, p).join(" "), /manifesto/);
  assert.match(verificaManifesto({ ...manifesto(p), schema: "heuresys.fascicolo.consegna/3" }, p).join(" "), /schema del manifesto sconosciuto/);
});

test("ROSSO, R-54: un istante senza millisecondi passa lo schema del datastore ma non i limiti di advanced, e la consegna intatta è rifiutata", () => {
  const p = P();
  p.meta.origine.convertitoIl = "2026-10-17T00:00:00Z";
  const r = verificaConsegna(inCartella(manifesto(p), p));
  assert.equal(r.ok, false);
  assert.match(r.errori.join(" "), /convertitoIl/);
});
