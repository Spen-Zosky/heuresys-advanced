/**
 * Giudizio qa-web 16/11, T-LINGUA (API-NOTIF): gli avvisi salvati con testo italiano fisso
 * (promemoria e scadenza di un'approvazione, gap di competenze) portano anche un codice e i parametri,
 * ricavati in lettura dal dato esistente (niente riscrittura), cosi' il web compone il testo nella lingua
 * di chi guarda. Il testo che si scrive e quello che si riconosce vengono dalla stessa fonte.
 */
import { describe, it, expect } from "vitest";
import {
  messaggioDellAvviso,
  testoGapCompetenze,
  testoPromemoriaApprovazione,
  testoRiepilogoAgente,
  testoScadenzaApprovazione,
  testoSegnalazioneAmpiezza,
  testoSegnalazioneBuco,
  testoAnnullamentoImpossibile, testoAssegnazioneAnnullata, testoChiusuraAnnullata, testoChiusuraAnticipata,
  testoTrasferimentoAnnullato,
  testoSegnalazioneInAttesa,
  testoSegnalazioneNonRilevate,
  testoSegnalazioneScoperta,
  testoSegnalazioneSuccessione,
} from "../../src/lib/notifications/messaggi.js";

describe("messaggio strutturato degli avvisi", () => {
  it("promemoria di approvazione: codice e titolo", () => {
    const t = testoPromemoriaApprovazione("Adeguamento retributivo — 1.158 EUR");
    expect(messaggioDellAvviso("APPROVAL_REMINDER", t.subject, t.body)).toEqual({
      code: "APPROVAL_REMINDER",
      params: { title: "Adeguamento retributivo — 1.158 EUR" },
    });
  });

  it("scadenza di approvazione: codice, titolo e numero di cicli", () => {
    const t = testoScadenzaApprovazione("Richiesta di ferie — 9 giorni dal 16/08/2026", 3);
    expect(messaggioDellAvviso("APPROVAL_OVERDUE", t.subject, t.body)).toEqual({
      code: "APPROVAL_OVERDUE",
      params: { title: "Richiesta di ferie — 9 giorni dal 16/08/2026", cycles: 3 },
    });
  });

  it("gap di competenze: codice e segmento, anche per un segmento che non si conosce", () => {
    for (const segmento of ["MAJOR_GAP", "MODERATE_GAP", "MINOR_GAP", "ALIGNED"]) {
      const t = testoGapCompetenze(segmento);
      expect(messaggioDellAvviso("GAP_CLOSURE_DUE", t.subject, t.body)).toEqual({
        code: "GAP_CLOSURE_DUE",
        params: { segment: segmento },
      });
    }
    // il formato di prima, che portava il codice nella frase, esiste ancora nei dati salvati
    expect(
      messaggioDellAvviso(
        "GAP_CLOSURE_DUE",
        "Gap di competenze da colmare",
        "È stato rilevato un gap di competenze per la tua posizione (priorità MODERATE_GAP).",
      ),
    ).toEqual({ code: "GAP_CLOSURE_DUE", params: { segment: "MODERATE_GAP" } });
    const ignoto = testoGapCompetenze("BOH");
    expect(messaggioDellAvviso("GAP_CLOSURE_DUE", ignoto.subject, ignoto.body)).toEqual({
      code: "GAP_CLOSURE_DUE",
      params: { segment: "UNKNOWN" },
    });
  });

  it("il riepilogo settimanale dell'assistente (ADR-0063 D3) si riconosce con le sue cifre", () => {
    const t = testoRiepilogoAgente("2026-11-16", "2026-11-22", 7, 2, 0);
    expect(messaggioDellAvviso("SYSTEM", t.subject, t.body)).toEqual({
      code: "AGENT_WEEKLY_SUMMARY",
      params: { from: "2026-11-16", to: "2026-11-22", confirmed: 7, denied: 2, autonomous: 0 },
    });
    expect(messaggioDellAvviso("SYSTEM", t.subject, "testo cambiato a mano")).toBeNull();
  });

  it("le segnalazioni degli agenti (ADR-0063 E6) si riconoscono con titolo, unità e numeri", () => {
    const a = testoSegnalazioneSuccessione("Direttore Risorse Umane", "Divisione Risorse Umane e Organizzazione", 2, 1);
    expect(messaggioDellAvviso("SYSTEM", a.subject, a.body)).toEqual({
      code: "AGENT_SIGNAL_POSIZIONE_CRITICA_SENZA_SUCCESSORE",
      params: { position: "Direttore Risorse Umane", unit: "Divisione Risorse Umane e Organizzazione", candidates: 2, ready6Months: 1 },
    });
    const b = testoSegnalazioneAmpiezza("Direttore Generale", "Direzione Generale", 12, 10);
    expect(messaggioDellAvviso("SYSTEM", b.subject, b.body)).toEqual({
      code: "AGENT_SIGNAL_AMPIEZZA_DI_CONTROLLO",
      params: { position: "Direttore Generale", unit: "Direzione Generale", reports: 12, threshold: 10 },
    });
    const c = testoSegnalazioneScoperta("Cassiere", "Filiale Sesto San Giovanni", 94);
    expect(messaggioDellAvviso("SYSTEM", c.subject, c.body)).toEqual({
      code: "AGENT_SIGNAL_POSIZIONE_SCOPERTA",
      params: { position: "Cassiere", unit: "Filiale Sesto San Giovanni", count: 94 },
    });
    expect(messaggioDellAvviso("SYSTEM", c.subject, "testo cambiato a mano")).toBeNull();
  });

  it("i segnalatori del giro 3 (G3-14) si riconoscono con persona, posizione e numeri", () => {
    const a = testoSegnalazioneNonRilevate("Rossi, Alice", "Analista Rischio", 4, 12);
    expect(messaggioDellAvviso("SYSTEM", a.subject, a.body)).toEqual({
      code: "AGENT_SIGNAL_COMPETENZE_NON_RILEVATE",
      params: { person: "Rossi, Alice", position: "Analista Rischio", count: 4, required: 12 },
    });
    for (const n of [1, 3]) {
      const b = testoSegnalazioneInAttesa("Esposito, Alice", n, 95);
      expect(messaggioDellAvviso("SYSTEM", b.subject, b.body)).toEqual({
        code: "AGENT_SIGNAL_OBIETTIVO_DI_CARRIERA_IN_ATTESA", params: { person: "Esposito, Alice", count: n, days: 95 },
      });
    }
    const c = testoSegnalazioneBuco("Responsabile Gestione Rischi", "Direzione Rischi", "Responsabile della Funzione Risk Management");
    expect(messaggioDellAvviso("SYSTEM", c.subject, c.body)).toEqual({
      code: "AGENT_SIGNAL_BUCO_A_CATENA",
      params: { position: "Responsabile Gestione Rischi", unit: "Direzione Rischi", target: "Responsabile della Funzione Risk Management" },
    });
    expect(messaggioDellAvviso("SYSTEM", c.subject, "testo cambiato a mano")).toBeNull();
  });

  it("un trasferimento annullato si riconosce con la sua causa", () => {
    for (const causa of ["PERSONA", "POSIZIONE", "CHIUSURA", "FINITO", "DATA", "ANNULLATA"] as const) {
      const t = testoTrasferimentoAnnullato("Rossi, Alice", "Analista Rischio", "2027-02-01", causa);
      expect(messaggioDellAvviso("SYSTEM", t.subject, t.body)).toEqual({
        code: `TRANSFER_CANCELLED_${causa}`, params: { person: "Rossi, Alice", position: "Analista Rischio", from: "2027-02-01" },
      });
      expect(messaggioDellAvviso("SYSTEM", t.subject, `${t.body} aggiunta a mano`)).toBeNull();
    }
  });

  it("un'assegnazione annullata si riconosce con la sua causa", () => {
    for (const causa of ["PERSONA", "POSIZIONE", "INCARICO", "SOVRAPPOSTO", "ANNULLATA"] as const) {
      const t = testoAssegnazioneAnnullata("Rossi, Alice", "Analista Rischio", "2027-02-01", causa);
      expect(messaggioDellAvviso("SYSTEM", t.subject, t.body)).toEqual({
        code: `ASSIGNMENT_CANCELLED_${causa}`, params: { person: "Rossi, Alice", position: "Analista Rischio", from: "2027-02-01" },
      });
      expect(messaggioDellAvviso("SYSTEM", t.subject, `${t.body} aggiunta a mano`)).toBeNull();
    }
  });

  it("una chiusura annullata si riconosce con la sua causa, e un annullamento arrivato tardi anche", () => {
    for (const causa of ["FINITO", "SUPERATA", "DATA", "ANNULLATA"] as const) {
      const t = testoChiusuraAnnullata("Rossi, Alice", "Analista Rischio", "2027-02-01", causa);
      expect(messaggioDellAvviso("SYSTEM", t.subject, t.body)).toEqual({
        code: `TERMINATION_CANCELLED_${causa}`, params: { person: "Rossi, Alice", position: "Analista Rischio", from: "2027-02-01" },
      });
      expect(messaggioDellAvviso("SYSTEM", t.subject, `${t.body} aggiunta a mano`)).toBeNull();
    }
    for (const [causa, code] of [["TARDI", "CANCELLATION_TOO_LATE"], ["PERSONA", "CANCELLATION_PERSON_LEFT"]] as const) {
      const t = testoAnnullamentoImpossibile("Rossi, Alice", causa);
      expect(messaggioDellAvviso("SYSTEM", t.subject, t.body)).toEqual({ code, params: { person: "Rossi, Alice" } });
    }
  });

  it("una chiusura arrivata prima del suo giorno dice i due giorni, quello approvato e quello vero", () => {
    const t = testoChiusuraAnticipata("Rossi, Alice", "Analista Rischio", "2027-02-01", "2027-01-10");
    expect(messaggioDellAvviso("SYSTEM", t.subject, t.body)).toEqual({
      code: "TERMINATION_EARLY", params: { person: "Rossi, Alice", position: "Analista Rischio", from: "2027-02-01", to: "2027-01-10" },
    });
    expect(messaggioDellAvviso("SYSTEM", t.subject, `${t.body} aggiunta a mano`)).toBeNull();
  });

  it("un avviso di un altro tipo, o con un testo che non e' quello atteso, resta com'e' (null)", () => {
    expect(messaggioDellAvviso("SYSTEM", "Qualcosa", "altro")).toBeNull();
    expect(messaggioDellAvviso("APPROVAL_REMINDER", "Testo scritto a mano", null)).toBeNull();
    expect(messaggioDellAvviso("GAP_CLOSURE_DUE", "Gap di competenze da colmare", "testo libero")).toBeNull();
  });
});
