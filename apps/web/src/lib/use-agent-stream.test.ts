/**
 * apps/web/src/lib/use-agent-stream.test.ts — #159 F2, S1092.
 *
 * La prova dinamica che l'estrazione del canale non aveva. S1091 ha portato lo stream
 * dell'agente fuori dalla pagina e lo ha lasciato coperto dai soli cancelli **statici**,
 * scrivendolo apertamente: *«due cancelli statici verdi non sono una prova che il canale si
 * comporti come prima»*. Questo file prova la parte che si può provare senza montare nulla.
 *
 * ⚠ **Il perimetro è dichiarato, o il verde mentirebbe.** Qui si prova `parseSseBlock`, che
 * è una funzione **pura**: dato un blocco di testo SSE, restituisce tipo e dati. NON si prova
 * `useAgentStream`, che è un hook React e pretende un renderer — cioè dipendenze nuove e
 * infrastruttura ulteriore. Un file verde qui significa «l'interprete dei blocchi si comporta
 * come deve», non «il canale funziona»: sono due affermazioni diverse e la seconda resta
 * senza prova automatica.
 *
 * I casi sono scritti a partire dal **protocollo**, non dall'implementazione: è il modo in
 * cui una prova può ancora fallire quando l'implementazione cambia in silenzio.
 */

import { describe, it, expect } from "vitest";

import { lineaDaEvento, motoreNonRaggiungibile, parseApprovalPayload, parseConversationPayload, parseNota, parseSseBlock } from "./use-agent-stream.js";

describe("parseSseBlock — l'interprete dei blocchi SSE", () => {
  it("legge tipo e dati da un blocco completo", () => {
    const r = parseSseBlock('event: chunk\ndata: {"text":"ciao"}');
    expect(r.kind).toBe("chunk");
    expect(r.data).toBe('{"text":"ciao"}');
  });

  it("senza `event:` il tipo è `message` — è il default del protocollo, non un caso limite", () => {
    // Un server che manda solo `data:` sta mandando un messaggio: lo dice la specifica SSE,
    // e un interprete che restituisse stringa vuota romperebbe uno smistamento per tipo.
    const r = parseSseBlock('data: {"text":"senza tipo"}');
    expect(r.kind).toBe("message");
    expect(r.data).toBe('{"text":"senza tipo"}');
  });

  it("⭐ unisce le righe `data:` multiple con un a-capo, non concatenandole", () => {
    // È la regola SSE che un interprete ingenuo sbaglia più spesso: un payload lungo arriva
    // spezzato su più righe `data:`, e unirle senza a-capo produce un JSON incollato che non
    // si riesce più a leggere. Il difetto sarebbe invisibile finché i payload restano corti.
    const r = parseSseBlock("event: chunk\ndata: prima\ndata: seconda\ndata: terza");
    expect(r.data).toBe("prima\nseconda\nterza");
  });

  it("tollera il ritorno a capo di Windows senza portarselo dentro i dati", () => {
    // Lo stream attraversa la rete: un `\r` residuo finirebbe dentro il valore e farebbe
    // fallire un confronto di tipo che a occhio sembra giusto.
    const r = parseSseBlock("event: done\r\ndata: fine\r\n");
    expect(r.kind).toBe("done");
    expect(r.data).toBe("fine");
  });

  it("un blocco vuoto non è un errore: tipo di default e dati vuoti", () => {
    const r = parseSseBlock("");
    expect(r.kind).toBe("message");
    expect(r.data).toBe("");
  });

  it("ignora le righe che non sono né `event:` né `data:` — i commenti SSE compresi", () => {
    // Le righe che iniziano con `:` sono commenti di keep-alive: un interprete che le
    // scambiasse per dati inietterebbe rumore nella conversazione.
    const r = parseSseBlock("event: chunk\n: keep-alive\nid: 42\ndata: vero");
    expect(r.kind).toBe("chunk");
    expect(r.data).toBe("vero");
  });

  it("⭐ non taglia i due punti che stanno DENTRO al valore", () => {
    // `slice` sulla lunghezza del prefisso, non uno `split(":")`: un JSON contiene due punti
    // a ogni chiave, e tagliare sul primo separatore trovato distruggerebbe ogni payload.
    const r = parseSseBlock('event: chunk\ndata: {"ora":"12:30","dove":"qui"}');
    expect(r.data).toBe('{"ora":"12:30","dove":"qui"}');
  });
});

/**
 * #252 — la richiesta di conferma porta ora anche PERCHÉ si sta chiedendo: la classe della
 * chiamata, quante persone distinte la conversazione ha toccato, e in quale livello cade.
 *
 * Il caso che questa suite esiste per impedire è il più silenzioso di tutti: un payload che non
 * dichiara il numero, e un pannello che scrive «0 persone». «Non l'ho misurato» e «nessuna
 * persona» sono due frasi diverse, e la prima detta come la seconda è una bugia dello strumento.
 */
describe("parseApprovalPayload — la richiesta di conferma, e i suoi tre campi nuovi", () => {
  it("porta classe, numero e livello quando il gateway li dichiara", () => {
    const r = parseApprovalPayload(
      '{"approvalId":"a1","tool":"hrx_positions_list","input":{"limit":100},' +
        '"classe":"read","personeDistinte":55,"livello":"confermato"}',
    );
    expect(r).toEqual({
      approvalId: "a1",
      tool: "hrx_positions_list",
      input: { limit: 100 },
      classe: "read",
      personeDistinte: 55,
      livello: "confermato",
    });
  });

  it("una scrittura resta una scrittura: `classe` arriva, e il numero c'è comunque", () => {
    const r = parseApprovalPayload(
      '{"approvalId":"a2","tool":"hrx_positions_upsert","classe":"write","personeDistinte":3,"livello":"silenzioso"}',
    );
    expect(r?.classe).toBe("write");
    expect(r?.personeDistinte).toBe(3);
  });

  it("⭐ ASSENTE NON È ZERO: un gateway che non dichiara il numero non lo inventa", () => {
    const r = parseApprovalPayload('{"approvalId":"a3","tool":"hrx_org_units_upsert"}');
    expect(r?.approvalId).toBe("a3");
    expect(r?.personeDistinte).toBeUndefined();
    expect(r?.classe).toBeUndefined();
    expect(r?.livello).toBeUndefined();
  });

  it("un numero che non è un numero si scarta, non si mostra", () => {
    const r = parseApprovalPayload('{"approvalId":"a4","personeDistinte":"molte","classe":"read"}');
    expect(r?.personeDistinte).toBeUndefined();
    expect(r?.classe).toBe("read");
  });

  it("un numero non finito (NaN/Infinity via JSON) non passa", () => {
    // `JSON.parse('{"n":1e999}')` dà `Infinity`: un valore numerico per `typeof`, inutile da
    // mostrare a un umano. Il controllo su `Number.isFinite` esiste per questo.
    const r = parseApprovalPayload('{"approvalId":"a5","personeDistinte":1e999}');
    expect(r?.personeDistinte).toBeUndefined();
  });

  it("una classe inventata si scarta: il pannello non deve parlare di casi che non esistono", () => {
    const r = parseApprovalPayload('{"approvalId":"a6","classe":"qualcosa"}');
    expect(r?.classe).toBeUndefined();
  });

  it("senza `approvalId` non c'è richiesta: `null`, perché non ci sarebbe niente da risolvere", () => {
    expect(parseApprovalPayload('{"tool":"x","classe":"read","personeDistinte":99}')).toBeNull();
    expect(parseApprovalPayload('{"approvalId":""}')).toBeNull();
    expect(parseApprovalPayload('{"approvalId":42}')).toBeNull();
  });

  it("un payload malformato non alza: `null`, e la riga resta visibile nello stream", () => {
    expect(parseApprovalPayload("{non-json")).toBeNull();
    expect(parseApprovalPayload("")).toBeNull();
  });
});

describe("ADR-0056 D4 (T6c) — la conversazione salvata vista dalla finestra", () => {
  it("l'evento conversation porta i due identificativi; senza uno dei due non c'è niente da riprendere", () => {
    expect(parseConversationPayload('{"conversationId":"c-1","activityId":"a-1"}')).toEqual({ conversationId: "c-1", activityId: "a-1" });
    expect(parseConversationPayload('{"conversationId":"c-1"}')).toBeNull();
    expect(parseConversationPayload("non json")).toBeNull();
  });

  it("la scadenza dell'approvazione si accetta solo se è una data", () => {
    expect(parseApprovalPayload('{"approvalId":"a","expiresAt":"2026-11-08T10:00:00.000Z"}')?.expiresAt).toBe("2026-11-08T10:00:00.000Z");
    expect(parseApprovalPayload('{"approvalId":"a","expiresAt":"domani"}')).not.toHaveProperty("expiresAt");
  });

  it("gli eventi salvati tornano righe dello stream con il genere che lo stream dal vivo usa", () => {
    expect(lineaDaEvento({ kind: "TESTO", payload: { testo: "ciao" } })).toEqual({ kind: "message", text: "ciao" });
    expect(lineaDaEvento({ kind: "STRUMENTO", payload: { strumento: "hrx_x" } })).toEqual({ kind: "tool", text: "hrx_x" });
    expect(lineaDaEvento({ kind: "PROPOSTA", payload: { strumento: "hrx_y" } })).toEqual({ kind: "approval_required", text: "hrx_y" });
    expect(lineaDaEvento({ kind: "LIMITE", payload: { limite: "GETTONE" } })).toEqual({ kind: "limit", text: "GETTONE" });
    expect(lineaDaEvento({ kind: "FINE", payload: { esito: "success", risultato: "fatto" } })).toEqual({ kind: "done", text: "fatto" });
    // un campo dal tipo sbagliato non diventa testo: la riga resta vuota, non «[object Object]»
    expect(lineaDaEvento({ kind: "TESTO", payload: { testo: { x: 1 } } })).toEqual({ kind: "message", text: "" });
  });
});

describe("parseNota (blocco I4)", () => {
  it("legge il testo della nota del gateway, e scarta ciò che non ne ha la forma", () => {
    expect(parseNota(JSON.stringify({ testo: "Nota della piattaforma: tabella.filtra non fatto." }))).toBe(
      "Nota della piattaforma: tabella.filtra non fatto.",
    );
    expect(parseNota(JSON.stringify({ testo: "  " }))).toBeNull();
    expect(parseNota(JSON.stringify({ altro: 1 }))).toBeNull();
    expect(parseNota("non json")).toBeNull();
  });
});

describe("motoreNonRaggiungibile (anteprima del 7/12)", () => {
  it("il proxy di Next con il gateway spento: 500 «Internal Server Error» in testo", () => {
    expect(motoreNonRaggiungibile(500, "text/plain; charset=utf-8", "Internal Server Error")).toBe(true);
    expect(motoreNonRaggiungibile(502, null, "")).toBe(true);
    expect(motoreNonRaggiungibile(503, null, "")).toBe(true);
    expect(motoreNonRaggiungibile(504, null, "")).toBe(true);
  });
  it("un errore vero del gateway, in JSON, resta «Esecuzione fallita»", () => {
    expect(motoreNonRaggiungibile(500, "application/json", '{"error":"X"}')).toBe(false);
    expect(motoreNonRaggiungibile(500, null, '{"error":"X"}')).toBe(false);
    expect(motoreNonRaggiungibile(400, "text/plain", "bad")).toBe(false);
  });
});
