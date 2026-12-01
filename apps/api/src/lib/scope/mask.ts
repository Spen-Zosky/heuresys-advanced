/**
 * apps/api/src/lib/scope/mask.ts — the fourth authorization state (#124).
 *
 * The system had two states, `read` and `403`. The domain matrix needs four —
 * `edit`, `read`, `mask`, `none` — and `mask` had no implementation, which is
 * why the matrix stayed a document. This module is `mask`.
 *
 * WHAT IT IMPLEMENTS. Enzo's decision of 2026-08-04: **the technical
 * administrator stops seeing salaries and evaluations, but still knows they
 * exist.** Not the same as `none`: hiding the row would tell the administrator
 * nothing exists, and diagnosing a payroll handoff means being able to see that
 * July's record IS there. So the ROW survives and the FIELD goes.
 *
 * WHERE IT SITS. Between the service (which has already read the true value)
 * and the Zod response serializer. Never in the frontend: masking in the client
 * means the true value already crossed the network, and the mask is then
 * cosmetic. Never in the database either — the same row serves actors with
 * different rights, and a view per domain multiplies views by domains. And
 * never via RLS, which invariant **I5** excludes project-wide.
 *
 * THE FOUR PROPERTIES the masked value must have (project constraints 2-5):
 *  - per FIELD, not per row — the period stays, the amount goes;
 *  - DECLARED — an amount replaced by `0` or `null` is a lie, because the
 *    client cannot tell "you may not see this" from "there is nothing here".
 *    The field is ABSENT and its name is listed in `masked`, so the interface
 *    can say «nascosto per il tuo profilo» instead of rendering a zero;
 *  - STABLE and NON-INVERTIBLE — same row, same actor, same outcome, and no
 *    order-preserving truncation. Absence is the strongest form of both: there
 *    is no residue to difference against and nothing left to sort by;
 *  - AGGREGATES FOLLOW THE DATA — hiding individual salaries while publishing
 *    the mean of a three-person unit is an arithmetic leak. Any aggregate over
 *    a masked class must pass through the same gate or be suppressed.
 *
 * WHY THE MANDATE IS READ FROM ROLES HERE, when #116/#119 exist precisely to
 * stop deriving behaviour from role lists: because the mandate IS a role.
 * ADR-0027 §2.5 defines the HR mandate by explicit grant, "not via the axes" —
 * `HR_MANDATED_ROLES` in resolver.ts is that definition, and this module reuses
 * it rather than restating it. The platform mandate likewise: `PLATFORM_ADMIN`
 * is the only role carrying `auth_role_is_platform` (verified on the live map
 * 2026-08-04), so `isPlatform` reads a property of the role, not a name in a
 * hand-written set.
 */

import { isPlatform, type ActorContext } from "../actor.js";
import { HR_MANDATED_ROLES, haPerimetroTenantMascherato } from "./resolver.js";
import type { DataClass } from "./data-classes.js";
import { classiMascherateDa } from "./matrix.js";

/**
 * The classes the platform mandate alone does NOT open.
 *
 * ⚠ **DERIVATA da M1 dal 2026-08-15 (#99 F7), non più dichiarata.** Prima era un `Set`
 * scritto a mano che ripeteva due celle della matrice: due dichiarazioni dello stesso fatto
 * in due file, e la seconda sarebbe invecchiata da sola il giorno in cui la matrice fosse
 * cambiata — senza che niente fallisse. Ora la riga `platform_mandate` di M1 è l'unica
 * sorgente, e un test prova che le due coincidono ancora.
 *
 * `PERSONAL` e `SKILL` restano fuori — non perché siano stati omessi qui, ma perché in M1
 * quelle celle valgono `edit` e `read`: la decisione di Enzo nominava stipendi e valutazioni,
 * e allargarla in silenzio sarebbe inventare una decisione.
 */
export const MASKED_UNDER_PLATFORM_MANDATE: ReadonlySet<DataClass> =
  classiMascherateDa("platform_mandate");

/**
 * Does this actor read this class under the platform mandate ALONE?
 *
 * Three ways the answer is no, in order of precedence:
 *  1. the row is the actor's own — **I17**, the universal ESS floor: self-scope
 *     overrides every axis, and a person always sees their own pay;
 *  2. the actor holds an HR mandate (`HR_MANDATED_ROLES`) — **I20**
 *     keeps those tenant-wide by explicit mandate, and holding one alongside
 *     PLATFORM_ADMIN means the read is authorized by the HR mandate, not by the
 *     platform one;
 *  3. the actor is not a platform actor at all, in which case the organizational
 *     axis already decided whether they see the row (I18) and masking would be
 *     answering a question that was never asked.
 *
 * @param subjectUserId the person the row is ABOUT. Pass null for a row with no
 *   single subject (an aggregate) — the self-exemption cannot apply there.
 */
export function masksUnderPlatformMandate(
  actor: ActorContext,
  dataClass: DataClass,
  subjectUserId: string | null,
): boolean {
  if (!MASKED_UNDER_PLATFORM_MANDATE.has(dataClass)) return false;
  if (subjectUserId !== null && subjectUserId === actor.userId) return false; // I17
  if (actor.roles.some((r) => HR_MANDATED_ROLES.has(r))) return false; // I20
  return isPlatform(actor);
}

/**
 * ⭐ D11 — la stessa mascheratura, per il perimetro tenant-wide mascherato.
 *
 * Mandato K, D11 (Enzo, 2026-09-24, opzione A): il DPO legge il dossier di chiunque nel
 * proprio tenant, e `COMPENSATION`/`EVALUATION` gli arrivano assenti e dichiarate in
 * `masked` — esattamente come a `PLATFORM_ADMIN` senza mandato HR (I20, ADR-0032). La
 * sola differenza fra i due è il PERIMETRO, e il perimetro non si decide qui: lo decide
 * `resolver.ts` (`TENANT_WIDE_MASKED_ROLES`). Qui si decide solo COSA arriva.
 *
 * L'insieme delle classi è lo stesso — `MASKED_UNDER_PLATFORM_MANDATE`, derivato dalla
 * riga `platform_mandate` di M1 — e non una seconda lista: due liste dello stesso fatto
 * divergono, e la seconda invecchia senza che niente fallisca (è la ragione per cui la
 * prima fu derivata dalla matrice, #99 F7). Se un domani il trattamento delle due dovesse
 * distinguersi, serve una riga NUOVA in M1, non un `Set` scritto a mano qui.
 *
 * Le due precedenze di `masksUnderPlatformMandate` valgono identiche, e per le stesse
 * ragioni: la riga propria non si maschera mai (**I17**), e un mandato HR posseduto
 * ACCANTO al ruolo mascherato apre in chiaro (**I20**) — quest'ultima è già dentro
 * `haPerimetroTenantMascherato`, che per chi ha un mandato HR risponde `false`.
 */
export function masksUnderTenantWideMandate(
  actor: ActorContext,
  dataClass: DataClass,
  subjectUserId: string | null,
): boolean {
  if (!MASKED_UNDER_PLATFORM_MANDATE.has(dataClass)) return false;
  if (subjectUserId !== null && subjectUserId === actor.userId) return false; // I17
  return haPerimetroTenantMascherato(actor);
}

/**
 * Il predicato da chiamare nei moduli: «questa classe sensibile va mascherata a questo
 * attore, per uno QUALSIASI dei mandati che la mascherano?».
 *
 * Esiste perché un modulo non deve sapere QUALE mandato sta mascherando — deve sapere SE.
 * I due predicati sotto restano esportati e provati singolarmente (una prova che non sa
 * distinguere i due casi non saprebbe dire quale dei due si è rotto), ma un chiamante che
 * ne usa uno solo è, da oggi, un chiamante che maschera a metà.
 *
 * ⚠ I moduli che oggi chiamano ancora `masksUnderPlatformMandate` direttamente NON sono
 * stati convertiti in blocco: il mandato di D11 dice che devono cambiare **solo** le
 * superfici in cui il DPO legge un'altra persona, e oggi l'unica raggiungibile è il
 * dossier (misurato: il DPO non porta nessuno degli altri permessi RBAC che aprono quei
 * moduli). Convertirli tutti sarebbe stato invisibile nel comportamento e visibile in 19
 * file. Chi concede al DPO un permesso nuovo converta il modulo che apre, e questo commento
 * gli dice perché.
 */
export function masksSensitiveClass(
  actor: ActorContext,
  dataClass: DataClass,
  subjectUserId: string | null,
): boolean {
  return (
    masksUnderPlatformMandate(actor, dataClass, subjectUserId) ||
    masksUnderTenantWideMandate(actor, dataClass, subjectUserId)
  );
}

/** A row that has been through the mask carries the list of what was taken. */
export type Masked<T> = Omit<T, never> & { masked?: string[] };

/**
 * Remove `fields` from `row` and declare them in `masked`.
 *
 * Deletion, not substitution: the key is absent from the serialized object, so
 * there is no placeholder to mistake for a value and no residue to invert. The
 * `masked` list is sorted so the same row always serializes identically —
 * "stable" in constraint 4 means the client cannot learn anything from the
 * shape of the response either.
 *
 * Fields already absent are still declared: the caller asked for them to be
 * hidden, and the client must not have to distinguish "hidden" from "null in
 * the database" by their absence from the list.
 */
export function maskFields<T extends Record<string, unknown>>(
  row: T,
  fields: readonly string[],
): Masked<T> {
  if (fields.length === 0) return row;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (!fields.includes(k)) out[k] = v;
  }
  out["masked"] = [...fields].sort();
  return out as Masked<T>;
}

/* ── mandato K, R-6 s2 — DATA_STEWARD legge le corse di importazione, mascherate ── */

/**
 * Chi legge gia' i candidati di una corsa di importazione IN CHIARO per un mandato
 * diverso da DATA_STEWARD — un plenipotenziario, o IMPLEMENTATION_CONSULTANT che
 * avvia l'azienda. Portare ANCHE il ruolo DATA_STEWARD non deve togliere visibilita'
 * a chi gia' ce l'ha da un altro mandato (stesso principio di `masksUnderPlatformMandate`:
 * la mascheratura risponde a una domanda che, per loro, non e' mai stata posta).
 */
const VEDONO_I_CANDIDATI_IMPORTATI_IN_CHIARO: ReadonlySet<ActorContext["roles"][number]> = new Set([
  "PLATFORM_ADMIN",
  // ADR-0067 D3: TENANT_ADMIN vede lo stato delle importazioni, non le persone che portano.
  "HRMS_MANAGER",
  "IMPLEMENTATION_CONSULTANT",
]);

/**
 * DATA_STEWARD (mandato K, R-6 s2, passo 57) legge una corsa di importazione
 * `tenant-import-runs` (stato, referto, conteggi) ma NON i candidati: email,
 * displayName e le sei regole di validazione (PERSON_EMAIL, POSITION_VACANT...)
 * portano dati personali anche nei loro `message`/`payload`. Mascherare i soli
 * campi non basterebbe — si maschera l'intero campo `candidates` (per-FIELD:
 * l'unita' qui e' il campo del contratto, non la singola colonna).
 */
export function masksTenantImportCandidates(actor: ActorContext): boolean {
  if (!actor.roles.includes("DATA_STEWARD")) return false;
  return !actor.roles.some((r) => VEDONO_I_CANDIDATI_IMPORTATI_IN_CHIARO.has(r));
}

/* ── #99 F4 — secondo qualificatore di cella: la SOGLIA DI CATENA ──────────── */

/**
 * Fino a che profondità dell'albero delle unità una persona è un «vertice».
 *
 * Due, e non è un numero scelto a tavolino: misurato sull'organigramma reale il
 * 2026-08-14, il livello 1 sono le due radici d'azienda e il livello 2 le otto divisioni
 * e direzioni generali — insieme 19 persone. Dal livello 3 in giù si entra nelle
 * direzioni operative, dove la retribuzione è materia HR ordinaria.
 */
export const LIVELLO_VERTICE = 2;

/**
 * La retribuzione di un vertice va nascosta a questo attore?
 *
 * ADR-0036 §5, terza eccezione al mandato HR: **visibile solo a pari livello o
 * superiore**. È il qualificatore che delimita perfino `HRMS_MANAGER`, che I22 dichiara
 * plenipotenziario sui dati business — «plenipotenziario» con cinque eccezioni, e
 * questa è una di esse. Effetto reale, misurato: il direttore HR sta al livello 3 e
 * smette di vedere lo stipendio del CEO e dei direttori di divisione; il CEO, al
 * livello 1, continua a vedere tutto.
 *
 * Tre modi in cui la risposta è no, nell'ordine:
 *  1. la riga è dell'attore stesso — **I17**, il pavimento ESS: la propria retribuzione
 *     si vede sempre, e un vertice non è nascosto a sé stesso;
 *  2. il soggetto non è un vertice (livello oltre la soglia): la soglia non si applica
 *     ai più, si applica a chi sta in cima;
 *  3. l'attore sta a livello uguale o più alto (numero minore o uguale).
 *
 * Chi è FUORI dall'albero — nessuna posizione attiva — non ha livello, quindi non può
 * essere «pari o superiore» a nessuno: la soglia lo esclude. È la scelta prudente, e la
 * sola coerente con una regola che parla di catena.
 *
 * @param actorLevel   profondità dell'attore (`chainLevelOf`), null se fuori dall'albero
 * @param subjectLevel profondità del soggetto della riga, null se fuori dall'albero
 */
export function masksTopOfChainPay(
  actor: ActorContext,
  subjectUserId: string | null,
  actorLevel: number | null,
  subjectLevel: number | null,
): boolean {
  if (subjectUserId !== null && subjectUserId === actor.userId) return false; // I17
  if (subjectLevel === null || subjectLevel > LIVELLO_VERTICE) return false;
  if (actorLevel === null) return true;
  return actorLevel > subjectLevel;
}
