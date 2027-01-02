/**
 * I giudizi SPENTI per tutti (giro 1 del ripensamento del ragionamento, piano
 * docs/piani/ragionamento-piattaforma_20261208/GIRO1.md).
 *
 * Decisione di Enzo dell'8/12/2026, 03:28 UTC: rischio di uscita calcolato, prontezza calcolata e
 * previsioni di prestazione si spengono per la persona, il capo e l'HR finché non superano una
 * prova sui dati; 03:27 UTC: le Occupazioni compatibili non sono più una proposta di carriera
 * (scelta B). Il divario che misura la scarsità di dati si spegne con loro (PROPOSTA.md, sezione 7).
 * Voce G1-18 (rimisura del giro 1, giro1/ESITO.md): le posizioni e i ruoli compatibili di una persona visti
 * da HR e capo proponevano posti senza crescita in 11 domande su 15 ancora in errore; si spengono fino al
 * giro 3, quando tornano filtrati dalla funzione unica di crescita.
 *
 * Fonte UNICA: la leggono l'API (le rotte rispondono 410 attraverso `lib/rotte-ritirate.ts`), le
 * voci della barra laterale (`/v1/me/interfaces`) e le pagine (che mostrano il motivo invece dei
 * numeri). Riaccendere un giudizio è togliere la sua riga da qui, dopo la prova.
 * Nessuna riga del database si tocca (ADR-0035): si spengono il gesto e il ricalcolo, non la storia.
 */

export type GiudizioSpentoId = "RISCHIO_USCITA" | "PRONTEZZA_CALCOLATA" | "PREVISIONI" | "DIVARIO_COMPETENZE" | "OCCUPAZIONI_COMPATIBILI" | "COMPATIBILI_DI_ALTRI";

export interface GiudizioSpento {
  id: GiudizioSpentoId;
  /** Perché è spento, detto a chi apre la pagina o chiama la rotta. */
  motivo: string;
  /** Rotte API (metodo e percorso completo, come lo registra Fastify). */
  rotte: ReadonlyArray<{ metodo: "GET" | "POST"; percorso: string }>;
  /** Pagine del frontend che esistono solo per questo giudizio. */
  pagine: readonly string[];
}

const PROVA = "Si riaccende solo dopo una prova sui dati (giro 5 del piano).";

export const GIUDIZI_SPENTI: readonly GiudizioSpento[] = Object.freeze([
  {
    id: "RISCHIO_USCITA",
    motivo: `Il rischio di uscita calcolato è spento per tutti dall'8/12/2026: non arrivava mai ad «alto» mentre sette persone sono uscite in dodici mesi, e penalizzava i livelli bassi. ${PROVA}`,
    rotte: [
      { metodo: "GET", percorso: "/v1/insights/flight-risk" },
      { metodo: "GET", percorso: "/v1/insights/users/:userId/flight-risk" },
      { metodo: "POST", percorso: "/v1/insights/recompute" },
      { metodo: "GET", percorso: "/v1/me/risk" },
    ],
    pagine: ["/insights"],
  },
  {
    id: "PRONTEZZA_CALCOLATA",
    motivo: `La prontezza calcolata è spenta per tutti dall'8/12/2026: era una somiglianza, diceva «pronto» al 98,7% delle coppie e indicava posti inferiori a chi guida una struttura. Restano le tavole di successione dichiarate. ${PROVA}`,
    rotte: [
      { metodo: "GET", percorso: "/v1/insights/succession-readiness" },
      { metodo: "POST", percorso: "/v1/insights/succession-readiness/recompute" },
      // Giro 3, G3-1: le stesse misure lette dalla revisione dei talenti erano righe importate dal
      // sistema vecchio con valori di comodo (db/seeds/reconciliation/22-23), non la tavola dichiarata.
      { metodo: "GET", percorso: "/v1/talent-review/readiness" },
      { metodo: "GET", percorso: "/v1/talent-review/succession" },
    ],
    pagine: ["/insights/succession-readiness"],
  },
  {
    id: "PREVISIONI",
    motivo: `Le previsioni di prestazione sono spente per tutti dall'8/12/2026: erano righe importate, in gran parte scadute, senza relazione con i voti veri e con le metriche di un modello che non esiste. ${PROVA}`,
    rotte: [
      { metodo: "GET", percorso: "/v1/predictions/models" },
      { metodo: "GET", percorso: "/v1/predictions/models/:id" },
      { metodo: "GET", percorso: "/v1/predictions" },
      { metodo: "GET", percorso: "/v1/predictions/:id" },
      { metodo: "GET", percorso: "/v1/me/predictions" },
    ],
    pagine: ["/analytics/predictions"],
  },
  {
    id: "DIVARIO_COMPETENZE",
    motivo: `Il punteggio del divario di competenze è spento per tutti dall'8/12/2026: misurava quante prove mancano, non quali competenze mancano. ${PROVA}`,
    rotte: [
      { metodo: "GET", percorso: "/v1/insights/skill-gap" },
      { metodo: "POST", percorso: "/v1/insights/skill-gap/recompute" },
      { metodo: "GET", percorso: "/v1/me/skill-gap-scores" },
    ],
    pagine: ["/insights/skill-gap"],
  },
  {
    id: "OCCUPAZIONI_COMPATIBILI",
    motivo: "Le occupazioni del catalogo europeo non sono più una proposta di carriera dall'8/12/2026 (scelta di Enzo): un mestiere di catalogo non è un posto in azienda. Restano le posizioni e i ruoli della propria crescita, e il catalogo europeo come descrizione di mercato di ogni posizione.",
    rotte: [
      { metodo: "GET", percorso: "/v1/matching/me/occupations" },
      { metodo: "GET", percorso: "/v1/matching/users/:userId/occupations" },
    ],
    pagine: [],
  },
  {
    id: "COMPATIBILI_DI_ALTRI",
    motivo: "Le posizioni e i ruoli compatibili di un'altra persona sono spenti dall'8/12/2026: misuravano solo la somiglianza delle competenze e proponevano a chi guida una struttura posti sotto il suo, e a chi lavora in una funzione di controllo posti di business senza dirlo. Tornano quando mostreranno solo posti di crescita (giro 3 del piano). Restano le tavole di successione dichiarate e le posizioni della propria crescita.",
    rotte: [
      { metodo: "GET", percorso: "/v1/matching/users/:userId/positions" },
      { metodo: "GET", percorso: "/v1/matching/users/:userId/job-roles" },
    ],
    pagine: ["/recruiting/matching"],
  },
]);

/** Le pagine spente, per la barra laterale e per il controllo delle pagine. */
export const PAGINE_SPENTE: ReadonlySet<string> = new Set(GIUDIZI_SPENTI.flatMap((g) => g.pagine));

/** Il giudizio spento a cui appartiene una pagina, se c'è. */
export function giudizioSpentoDellaPagina(percorso: string): GiudizioSpento | undefined {
  return GIUDIZI_SPENTI.find((g) => g.pagine.includes(percorso));
}
