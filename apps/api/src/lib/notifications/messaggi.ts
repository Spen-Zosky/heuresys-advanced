/**
 * apps/api/src/lib/notifications/messaggi.ts
 * I testi degli avvisi che l'API scrive da se' (promemoria e scadenza di un'approvazione, gap di competenze)
 * e il loro significato strutturato: un codice e i parametri.
 *
 * PERCHE' (giudizio qa-web 16/11, T-LINGUA). Il testo si salva in italiano, perche' un avviso e' una riga
 * fissata nel tempo e puo' uscire anche fuori dall'interfaccia. Ma chi guarda in inglese vedeva una frase
 * italiana. L'inbox ora restituisce accanto al testo `message: { code, params }`, ricavato IN LETTURA da tipo,
 * oggetto e testo gia' salvati: nessuna riscrittura dei dati esistenti, e il web compone la frase con i18n.
 *
 * Una sola fonte: le funzioni `testo*` scrivono, `messaggioDellAvviso` riconosce, e il test le prova insieme.
 * Un testo che non e' quello atteso (scritto a mano, di un'altra versione) non si interpreta: resta com'e'.
 */

export interface MessaggioAvviso {
  code:
    | "APPROVAL_REMINDER"
    | "APPROVAL_OVERDUE"
    | "GAP_CLOSURE_DUE"
    | "AGENT_WEEKLY_SUMMARY"
    | "AGENT_SIGNAL_POSIZIONE_CRITICA_SENZA_SUCCESSORE"
    | "AGENT_SIGNAL_AMPIEZZA_DI_CONTROLLO"
    | "AGENT_SIGNAL_POSIZIONE_SCOPERTA"
    | "AGENT_SIGNAL_COMPETENZE_NON_RILEVATE"
    | "AGENT_SIGNAL_OBIETTIVO_DI_CARRIERA_IN_ATTESA"
    | "AGENT_SIGNAL_BUCO_A_CATENA"
    | "TRANSFER_CANCELLED_PERSONA"
    | "TRANSFER_CANCELLED_POSIZIONE"
    | "TRANSFER_CANCELLED_CHIUSURA"
    | "ASSIGNMENT_CANCELLED_PERSONA"
    | "ASSIGNMENT_CANCELLED_POSIZIONE"
    | "ASSIGNMENT_CANCELLED_INCARICO"
    | "TRANSFER_CANCELLED_FINITO"
    | "TRANSFER_CANCELLED_DATA"
    | "TRANSFER_CANCELLED_ANNULLATA"
    | "ASSIGNMENT_CANCELLED_SOVRAPPOSTO"
    | "ASSIGNMENT_CANCELLED_ANNULLATA"
    | "TERMINATION_CANCELLED_FINITO"
    | "TERMINATION_CANCELLED_SUPERATA"
    | "TERMINATION_CANCELLED_DATA"
    | "TERMINATION_CANCELLED_ANNULLATA"
    | "TERMINATION_EARLY"
    | "CANCELLATION_TOO_LATE"
    | "CANCELLATION_PERSON_LEFT"
    | "REQUEST_SUBJECT_GONE";
  params: Record<string, string | number>;
}

const PREFISSO_PROMEMORIA = "Approvazione in attesa: ";
const PREFISSO_SCADENZA = "Approvazione scaduta: ";
const CORPO_PROMEMORIA =
  "Una richiesta di approvazione assegnata a te ha superato la scadenza. Aprila per decidere.";
export const OGGETTO_GAP = "Gap di competenze da colmare";

/** Il segmento del gap in parole, per il testo italiano salvato. */
const GAP_IN_PAROLE: Record<string, string> = {
  MAJOR_GAP: "gap rilevante",
  MODERATE_GAP: "gap moderato",
  MINOR_GAP: "gap lieve",
  ALIGNED: "allineato",
};
const GAP_DA_VALUTARE = "gap da valutare";

export function testoPromemoriaApprovazione(titolo: string): { subject: string; body: string } {
  return { subject: `${PREFISSO_PROMEMORIA}${titolo}`, body: CORPO_PROMEMORIA };
}

export function testoScadenzaApprovazione(titolo: string, cicli: number): { subject: string; body: string } {
  return {
    subject: `${PREFISSO_SCADENZA}${titolo}`,
    body: `Una richiesta che hai aperto è ferma da ${cicli} cicli senza decisione dell'approvatore.`,
  };
}

export function testoGapCompetenze(segmento: string): { subject: string; body: string } {
  return {
    subject: OGGETTO_GAP,
    body: `È stato rilevato un gap di competenze per la tua posizione (${GAP_IN_PAROLE[segmento] ?? GAP_DA_VALUTARE}).`,
  };
}

const PREFISSO_RIEPILOGO = "Riepilogo settimanale dell'assistente: ";
const RIEPILOGO_CORPO = /^Dal (\d{4}-\d{2}-\d{2}) al (\d{4}-\d{2}-\d{2}): (\d+) scritture confermate, (\d+) negate, (\d+) eseguite senza conferma\.$/;

/** ADR-0063 D3 (E5): il riepilogo settimanale delle scritture fatte con l'assistente, per la piattaforma. */
export function testoRiepilogoAgente(
  dal: string, al: string, confermate: number, negate: number, autonome: number,
): { subject: string; body: string } {
  return {
    subject: `${PREFISSO_RIEPILOGO}${dal}`,
    body: `Dal ${dal} al ${al}: ${confermate} scritture confermate, ${negate} negate, ${autonome} eseguite senza conferma.`,
  };
}

// ── I segnalatori (ADR-0063 E6, voce F4a): un oggetto fisso per segnalatore, il corpo con i numeri.
const OGGETTO_SUCCESSIONE = "Segnalazione: posizione critica senza successore pronto";
const OGGETTO_AMPIEZZA = "Segnalazione: ampiezza di controllo oltre la soglia";
const OGGETTO_SCOPERTA = "Segnalazione: posizione senza titolare";
const CORPO_SUCCESSIONE = /^La posizione critica «(.+)» dell'unità «(.+)» non ha un successore pronto ora: (\d+) candidati nel bacino, (\d+) pronti entro sei mesi\.$/;
const CORPO_AMPIEZZA = /^La posizione «(.+)» dell'unità «(.+)» ha (\d+) riporti diretti, oltre la soglia di (\d+)\.$/;
const CORPO_SCOPERTA = /^La posizione «(.+)» dell'unità «(.+)» è senza titolare da (\d+) giorni\.$/;

export function testoSegnalazioneSuccessione(
  posizione: string, unita: string, candidati: number, entroSeiMesi: number,
): { subject: string; body: string } {
  return {
    subject: OGGETTO_SUCCESSIONE,
    body: `La posizione critica «${posizione}» dell'unità «${unita}» non ha un successore pronto ora: ${candidati} candidati nel bacino, ${entroSeiMesi} pronti entro sei mesi.`,
  };
}

export function testoSegnalazioneAmpiezza(
  posizione: string, unita: string, riporti: number, soglia: number,
): { subject: string; body: string } {
  return {
    subject: OGGETTO_AMPIEZZA,
    body: `La posizione «${posizione}» dell'unità «${unita}» ha ${riporti} riporti diretti, oltre la soglia di ${soglia}.`,
  };
}

export function testoSegnalazioneScoperta(posizione: string, unita: string, giorni: number): { subject: string; body: string } {
  return {
    subject: OGGETTO_SCOPERTA,
    body: `La posizione «${posizione}» dell'unità «${unita}» è senza titolare da ${giorni} giorni.`,
  };
}

// Giro 3 del ragionamento (G3-14): l'agenda del Capo HR ghost sulle domande D01, D02 e D07.
const OGGETTO_NON_RILEVATE = "Segnalazione: competenze richieste mai rilevate";
const OGGETTO_IN_ATTESA = "Segnalazione: obiettivo di carriera in attesa di risposta";
const OGGETTO_BUCO = "Segnalazione: buco a catena nella successione";
const CORPO_NON_RILEVATE = /^Di «(.+)» \(posizione «(.+)»\) non sono mai state rilevate (\d+) delle (\d+) competenze richieste: prima di parlare di divario, vanno rilevate\.$/;
const CORPO_IN_ATTESA = /^«(.+)» ha dichiarato (\d+) obiettiv[oi] di carriera che aspetta(?:no)? una risposta da (\d+) giorni\.$/;
const CORPO_BUCO = /^Chi occupa «(.+)» dell'unità «(.+)» è candidato alla posizione critica «(.+)», ma per «\1» non c'è nessun candidato: se sale, il posto resta scoperto\.$/;

export function testoSegnalazioneNonRilevate(
  persona: string, posizione: string, mancanti: number, richieste: number,
): { subject: string; body: string } {
  return {
    subject: OGGETTO_NON_RILEVATE,
    body: `Di «${persona}» (posizione «${posizione}») non sono mai state rilevate ${mancanti} delle ${richieste} competenze richieste: prima di parlare di divario, vanno rilevate.`,
  };
}

export function testoSegnalazioneInAttesa(persona: string, quanti: number, giorni: number): { subject: string; body: string } {
  return {
    subject: OGGETTO_IN_ATTESA,
    body: `«${persona}» ha dichiarato ${quanti} ${quanti === 1 ? "obiettivo di carriera che aspetta" : "obiettivi di carriera che aspettano"} una risposta da ${giorni} giorni.`,
  };
}

export function testoSegnalazioneBuco(posizione: string, unita: string, critica: string): { subject: string; body: string } {
  return {
    subject: OGGETTO_BUCO,
    body: `Chi occupa «${posizione}» dell'unità «${unita}» è candidato alla posizione critica «${critica}», ma per «${posizione}» non c'è nessun candidato: se sale, il posto resta scoperto.`,
  };
}

// Un trasferimento approvato in anticipo che non si farà (`approvals/effects/position-assignment.ts`).
const OGGETTO_TRASFERIMENTO = "Trasferimento annullato";
const CAUSE_TRASFERIMENTO = {
  PERSONA: "la persona non è più in forza. La posizione che lasciava è libera.",
  POSIZIONE: "la posizione non è più attiva. La persona resta dov'è.",
  CHIUSURA: "l'incarico che la persona lasciava ha ora una chiusura approvata.",
  FINITO: "l'incarico che la persona lasciava è già finito.",
  DATA: "deve cominciare dopo il primo giorno dell'incarico che la persona lascia.",
  ANNULLATA: "la decisione è stata annullata. La persona resta dov'è.",
} as const;
export type CausaTrasferimentoAnnullato = keyof typeof CAUSE_TRASFERIMENTO;
const CORPO_TRASFERIMENTO = /^Il trasferimento di «(.*)» sulla posizione «(.*)», previsto dal (\d{4}-\d{2}-\d{2}), non si fa: (.+)$/;

export function testoTrasferimentoAnnullato(
  persona: string, posizione: string, dal: string, causa: CausaTrasferimentoAnnullato,
): { subject: string; body: string } {
  return {
    subject: OGGETTO_TRASFERIMENTO,
    body: `Il trasferimento di «${persona}» sulla posizione «${posizione}», previsto dal ${dal}, non si fa: ${CAUSE_TRASFERIMENTO[causa]}`,
  };
}

function messaggioTrasferimento(body: string): MessaggioAvviso | null {
  const m = CORPO_TRASFERIMENTO.exec(body);
  const causa = (Object.keys(CAUSE_TRASFERIMENTO) as CausaTrasferimentoAnnullato[]).find((c) => CAUSE_TRASFERIMENTO[c] === m?.[4]);
  return m && causa
    ? { code: `TRANSFER_CANCELLED_${causa}`, params: { person: m[1]!, position: m[2]!, from: m[3]! } }
    : null;
}

// Un'assegnazione approvata in anticipo che quel giorno non si è potuta fare.
const OGGETTO_ASSEGNAZIONE = "Assegnazione annullata";
const CAUSE_ASSEGNAZIONE = {
  PERSONA: "la persona non è più in forza.",
  POSIZIONE: "la posizione non è più attiva.",
  INCARICO: "la persona ha già un altro incarico principale.",
  SOVRAPPOSTO: "in quei giorni la persona ha già avuto un altro incarico principale.",
  ANNULLATA: "la decisione è stata annullata.",
} as const;
export type CausaAssegnazioneAnnullata = keyof typeof CAUSE_ASSEGNAZIONE;
const CORPO_ASSEGNAZIONE = /^L'assegnazione di «(.*)» alla posizione «(.*)», prevista dal (\d{4}-\d{2}-\d{2}), non si fa: (.+)$/;

export function testoAssegnazioneAnnullata(
  persona: string, posizione: string, dal: string, causa: CausaAssegnazioneAnnullata,
): { subject: string; body: string } {
  return {
    subject: OGGETTO_ASSEGNAZIONE,
    body: `L'assegnazione di «${persona}» alla posizione «${posizione}», prevista dal ${dal}, non si fa: ${CAUSE_ASSEGNAZIONE[causa]}`,
  };
}

function messaggioAssegnazione(body: string): MessaggioAvviso | null {
  const m = CORPO_ASSEGNAZIONE.exec(body);
  const causa = (Object.keys(CAUSE_ASSEGNAZIONE) as CausaAssegnazioneAnnullata[]).find((c) => CAUSE_ASSEGNAZIONE[c] === m?.[4]);
  return m && causa
    ? { code: `ASSIGNMENT_CANCELLED_${causa}`, params: { person: m[1]!, position: m[2]!, from: m[3]! } }
    : null;
}

// Una chiusura approvata che non si farà: l'incarico era già finito, o qualcuno l'ha annullata.
const OGGETTO_CHIUSURA = "Chiusura annullata";
const CAUSE_CHIUSURA = {
  FINITO: "l'incarico è già finito.",
  SUPERATA: "un'altra chiusura, proposta dopo, è già approvata.",
  DATA: "l'incarico comincia dopo quel giorno.",
  ANNULLATA: "la decisione è stata annullata. L'incarico continua.",
} as const;
export type CausaChiusuraAnnullata = keyof typeof CAUSE_CHIUSURA;
const CORPO_CHIUSURA = /^La chiusura dell'incarico di «(.*)» sulla posizione «(.*)», con ultimo giorno (\d{4}-\d{2}-\d{2}), non si fa: (.+)$/;

export function testoChiusuraAnnullata(
  persona: string, posizione: string, al: string, causa: CausaChiusuraAnnullata,
): { subject: string; body: string } {
  return {
    subject: OGGETTO_CHIUSURA,
    body: `La chiusura dell'incarico di «${persona}» sulla posizione «${posizione}», con ultimo giorno ${al}, non si fa: ${CAUSE_CHIUSURA[causa]}`,
  };
}

function messaggioChiusura(body: string): MessaggioAvviso | null {
  const m = CORPO_CHIUSURA.exec(body);
  const causa = (Object.keys(CAUSE_CHIUSURA) as CausaChiusuraAnnullata[]).find((c) => CAUSE_CHIUSURA[c] === m?.[4]);
  return m && causa
    ? { code: `TERMINATION_CANCELLED_${causa}`, params: { person: m[1]!, position: m[2]!, from: m[3]! } }
    : null;
}

// Una chiusura approvata che è arrivata prima del suo giorno, perché l'utenza è stata disattivata.
const OGGETTO_ANTICIPATA = "Incarico chiuso prima della data approvata";
const CORPO_ANTICIPATA = /^L'incarico di «(.*)» sulla posizione «(.*)», con ultimo giorno approvato (\d{4}-\d{2}-\d{2}), è finito il (\d{4}-\d{2}-\d{2}): l'utenza della persona è stata disattivata\.$/;

export function testoChiusuraAnticipata(persona: string, posizione: string, approvato: string, finito: string): { subject: string; body: string } {
  return {
    subject: OGGETTO_ANTICIPATA,
    body: `L'incarico di «${persona}» sulla posizione «${posizione}», con ultimo giorno approvato ${approvato}, è finito il ${finito}: l'utenza della persona è stata disattivata.`,
  };
}

function messaggioAnticipata(body: string): MessaggioAvviso | null {
  const m = CORPO_ANTICIPATA.exec(body);
  return m ? { code: "TERMINATION_EARLY", params: { person: m[1]!, position: m[2]!, from: m[3]!, to: m[4]! } } : null;
}

// Un annullamento approvato che non si può fare: la decisione non aspetta più, o la persona intanto è uscita.
const OGGETTO_TARDI = "Annullamento non riuscito";
const CAUSE_TARDI = {
  TARDI: { code: "CANCELLATION_TOO_LATE", testo: "non è in attesa della sua data." },
  PERSONA: { code: "CANCELLATION_PERSON_LEFT", testo: "la persona non è più in forza." },
} as const;
const CORPO_TARDI = /^La decisione su «(.*)» non si può più annullare: (.+)$/;

export function testoAnnullamentoImpossibile(persona: string, causa: keyof typeof CAUSE_TARDI): { subject: string; body: string } {
  return { subject: OGGETTO_TARDI, body: `La decisione su «${persona}» non si può più annullare: ${CAUSE_TARDI[causa].testo}` };
}

function messaggioTardi(body: string): MessaggioAvviso | null {
  const m = CORPO_TARDI.exec(body);
  const causa = Object.values(CAUSE_TARDI).find((c) => c.testo === m?.[2]);
  return m && causa ? { code: causa.code, params: { person: m[1]! } } : null;
}

// Una richiesta chiusa da sola, perché ciò di cui parlava è stato cancellato.
const SENZA_OGGETTO = {
  subject: "Richiesta chiusa",
  body: "Ciò che si doveva approvare non esiste più: la richiesta si è chiusa senza una decisione.",
};
export function testoRichiestaSenzaOggetto(): { subject: string; body: string } {
  return SENZA_OGGETTO;
}

function messaggioSegnalazione(subject: string, body: string): MessaggioAvviso | null {
  if (subject === OGGETTO_NON_RILEVATE) {
    const m = CORPO_NON_RILEVATE.exec(body);
    return m
      ? { code: "AGENT_SIGNAL_COMPETENZE_NON_RILEVATE",
          params: { person: m[1]!, position: m[2]!, count: Number(m[3]), required: Number(m[4]) } }
      : null;
  }
  if (subject === OGGETTO_IN_ATTESA) {
    const m = CORPO_IN_ATTESA.exec(body);
    return m
      ? { code: "AGENT_SIGNAL_OBIETTIVO_DI_CARRIERA_IN_ATTESA", params: { person: m[1]!, count: Number(m[2]), days: Number(m[3]) } }
      : null;
  }
  if (subject === OGGETTO_BUCO) {
    const m = CORPO_BUCO.exec(body);
    return m
      ? { code: "AGENT_SIGNAL_BUCO_A_CATENA", params: { position: m[1]!, unit: m[2]!, target: m[3]! } }
      : null;
  }
  if (subject === OGGETTO_SUCCESSIONE) {
    const m = CORPO_SUCCESSIONE.exec(body);
    return m
      ? { code: "AGENT_SIGNAL_POSIZIONE_CRITICA_SENZA_SUCCESSORE",
          params: { position: m[1]!, unit: m[2]!, candidates: Number(m[3]), ready6Months: Number(m[4]) } }
      : null;
  }
  if (subject === OGGETTO_AMPIEZZA) {
    const m = CORPO_AMPIEZZA.exec(body);
    return m
      ? { code: "AGENT_SIGNAL_AMPIEZZA_DI_CONTROLLO",
          params: { position: m[1]!, unit: m[2]!, reports: Number(m[3]), threshold: Number(m[4]) } }
      : null;
  }
  if (subject === OGGETTO_SCOPERTA) {
    const m = CORPO_SCOPERTA.exec(body);
    return m
      ? { code: "AGENT_SIGNAL_POSIZIONE_SCOPERTA", params: { position: m[1]!, unit: m[2]!, count: Number(m[3]) } }
      : null;
  }
  return null;
}

/** Il significato strutturato di un avviso salvato, o null se non e' uno di quelli che l'API scrive da se'. */
export function messaggioDellAvviso(type: string, subject: string, body: string | null): MessaggioAvviso | null {
  if (type === "APPROVAL_REMINDER" && subject.startsWith(PREFISSO_PROMEMORIA) && body === CORPO_PROMEMORIA) {
    return { code: "APPROVAL_REMINDER", params: { title: subject.slice(PREFISSO_PROMEMORIA.length) } };
  }
  if (type === "APPROVAL_OVERDUE" && subject.startsWith(PREFISSO_SCADENZA) && body !== null) {
    const m = /^Una richiesta che hai aperto è ferma da (\d+) cicli senza decisione dell'approvatore\.$/.exec(body);
    if (m) {
      return {
        code: "APPROVAL_OVERDUE",
        params: { title: subject.slice(PREFISSO_SCADENZA.length), cycles: Number(m[1]) },
      };
    }
    return null;
  }
  if (type === "SYSTEM" && subject === OGGETTO_TRASFERIMENTO && body !== null) return messaggioTrasferimento(body);
  if (type === "SYSTEM" && subject === OGGETTO_ASSEGNAZIONE && body !== null) return messaggioAssegnazione(body);
  if (type === "SYSTEM" && subject === OGGETTO_CHIUSURA && body !== null) return messaggioChiusura(body);
  if (type === "SYSTEM" && subject === OGGETTO_ANTICIPATA && body !== null) return messaggioAnticipata(body);
  if (type === "SYSTEM" && subject === OGGETTO_TARDI && body !== null) return messaggioTardi(body);
  if (type === "SYSTEM" && subject === SENZA_OGGETTO.subject && body === SENZA_OGGETTO.body) return { code: "REQUEST_SUBJECT_GONE", params: {} };
  if (type === "SYSTEM" && subject.startsWith("Segnalazione: ") && body !== null) {
    return messaggioSegnalazione(subject, body);
  }
  if (type === "SYSTEM" && subject.startsWith(PREFISSO_RIEPILOGO) && body !== null) {
    const m = RIEPILOGO_CORPO.exec(body);
    if (m) {
      return {
        code: "AGENT_WEEKLY_SUMMARY",
        params: { from: m[1]!, to: m[2]!, confirmed: Number(m[3]), denied: Number(m[4]), autonomous: Number(m[5]) },
      };
    }
    return null;
  }
  if (type === "GAP_CLOSURE_DUE" && subject === OGGETTO_GAP && body !== null) {
    // Il formato scritto prima di C1 portava il codice del segmento nella frase: «(priorità MODERATE_GAP)».
    const vecchio = /^È stato rilevato un gap di competenze per la tua posizione \(priorità ([A-Z_]+)\)\.$/.exec(body);
    if (vecchio && vecchio[1] && vecchio[1] in GAP_IN_PAROLE) {
      return { code: "GAP_CLOSURE_DUE", params: { segment: vecchio[1] } };
    }
    for (const segmento of [...Object.keys(GAP_IN_PAROLE), "UNKNOWN"]) {
      if (body === testoGapCompetenze(segmento).body) {
        return { code: "GAP_CLOSURE_DUE", params: { segment: segmento } };
      }
    }
  }
  return null;
}
