/**
 * Crescita di carriera (criterio PC-12, regola di Enzo del 7/12/2026): muovere, spostare o
 * proporre una carriera a una persona ha senso solo con una crescita professionale e retributiva
 * corrispondente. Questi frammenti SQL sono la sola definizione, usata da Obiettivo di carriera
 * (`me/repository.ts`) e dalle compatibilità (`semantic-matching`).
 *
 * Giro 3 del ragionamento (voce G3-11, `docs/piani/ragionamento-piattaforma_20261208/GIRO3.md`):
 * la definizione è una funzione del SOGGETTO e, se serve, della POSIZIONE di partenza, non più
 * della sola persona collegata. `crescitaPer({ soggetto: "$1" })` è la persona di cui si parla,
 * chiunque guardi (la persona stessa, il suo capo, l'HR, uno scenario, un agente); con
 * `posizione` la partenza è quella posizione invece della posizione primaria attiva («se fosse
 * lì»). Le costanti esportate più sotto sono `crescitaPer({ soggetto: "$1" })`, per i chiamanti
 * di prima.
 *
 * Il vincolo di indipendenza (ADR-0069 D6, giro 1: Barbieri, Esposito, Giuliani). Chi occupa
 * una posizione di una funzione di controllo (Compliance, Risk Management, Internal Audit,
 * Antiriciclaggio) non riceve come crescita una posizione fuori dalle funzioni di controllo: la
 * funzione si legge dalla posizione (`position_metadata.giro2_regolamentare.funzione_controllo`,
 * onda 2d) e, se manca, dalla sua unità (`organization_unit_control_function`, 000532).
 */

/** Dove si trova il soggetto e, facoltativa, la posizione di partenza: segnaposto SQL ($n). */
export interface SoggettoDiCrescita {
  soggetto: string;
  posizione?: string;
}

const SEGNAPOSTO = /^\$[1-9][0-9]?$/;

function segnaposto(s: string): string {
  // Solo segnaposto di parametro: nessun valore entra mai nel testo SQL.
  if (!SEGNAPOSTO.test(s)) throw new Error(`crescitaPer: «${s}» non è un segnaposto SQL`);
  return s;
}

/** Fascia retributiva (punto medio), livello di ruolo e funzione di controllo di ogni posizione. */
export const FASCE_SQL = `
  SELECT p.position_id, b.compensation_band_name AS nome, b.compensation_band_mid_eur AS mid,
         r.job_role_seniority_level AS sen,
         CASE r.job_role_seniority_level WHEN 'ENTRY' THEN 1 WHEN 'MID' THEN 2 WHEN 'SENIOR' THEN 3
              WHEN 'LEAD' THEN 4 WHEN 'EXECUTIVE' THEN 5 END AS sen_r,
         COALESCE(NULLIF(p.position_metadata -> 'giro2_regolamentare' ->> 'funzione_controllo', ''),
                  fu.organization_unit_control_function) AS cf
    FROM sys.sys_positions p
    LEFT JOIN sys.sys_position_compensation_profiles pcp ON pcp.position_id = p.position_id
    LEFT JOIN sys.sys_compensation_bands b ON b.compensation_band_id = pcp.compensation_band_id
    LEFT JOIN sys.sys_job_roles r ON r.job_role_id = p.position_job_role_id
    LEFT JOIN sys.sys_organization_units fu ON fu.organization_unit_id = p.position_organization_unit_id`;

export interface FrammentiDiCrescita {
  /** La posizione di partenza del soggetto: `pid`, `titolo`. */
  posizione: string;
  /** Apre un WITH con `fasce`, `prim` e `guida` (pid, titolo, sup, fascia, mid, sen_r, cf,
   *  leadership): chi lo usa aggiunge le sue CTE. */
  guida: string;
  /** La posizione `f` è una crescita per il soggetto `g`. */
  crescita: string;
  /** Fra le compatibili, quelle che si possono proporre al soggetto `g`. */
  ammessa: string;
}

export function crescitaPer(s: SoggettoDiCrescita): FrammentiDiCrescita {
  const chi = segnaposto(s.soggetto);
  const posizione = s.posizione === undefined
    ? `
  SELECT a.user_position_assignment_position_id AS pid, p.position_title AS titolo
    FROM sys.sys_user_position_assignments a
    JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
   WHERE a.user_position_assignment_user_id = ${chi}
     AND a.user_position_assignment_kind = 'PRIMARY'
     AND a.user_position_assignment_status = 'ACTIVE'
   ORDER BY a.user_position_assignment_start_date DESC NULLS LAST
   LIMIT 1`
    : `
  SELECT p.position_id AS pid, p.position_title AS titolo
    FROM sys.sys_positions p
   WHERE p.position_id = ${segnaposto(s.posizione)}::uuid`;

  // Guida una struttura: capo di divisione, direzione, Direzione Generale o sede, oppure staff
  // della Direzione Generale con ruolo LEAD o EXECUTIVE. Il capo dell'unità è il soggetto se la
  // partenza è la sua posizione; in uno scenario («se fosse lì») è la posizione a decidere: chi
  // la occuperebbe guiderebbe l'unità se oggi la guida il titolare di quella posizione.
  const guidaUnita = s.posizione === undefined
    ? `ou.organization_unit_manager_user_id = ${chi}`
    : `ou.organization_unit_manager_user_id IN (
         SELECT a.user_position_assignment_user_id FROM sys.sys_user_position_assignments a
          WHERE a.user_position_assignment_position_id = prim.pid
            AND a.user_position_assignment_status = 'ACTIVE')`;

  const guida = `
  WITH fasce AS (${FASCE_SQL}),
       prim AS (${posizione}),
       guida AS (
         SELECT prim.pid, prim.titolo, p.position_reports_to_position_id AS sup,
                f.nome AS fascia, f.mid, f.sen_r, f.cf,
                (   (${guidaUnita}
                     AND ou.organization_unit_type IN ('DIVISION', 'DEPARTMENT', 'GENERAL_MANAGEMENT', 'HEADQUARTERS'))
                 OR (COALESCE(f.sen_r, 0) >= 4
                     AND (ou.organization_unit_type = 'GENERAL_MANAGEMENT'
                          OR (ou.organization_unit_type = 'DEPARTMENT' AND pou.organization_unit_type = 'GENERAL_MANAGEMENT')))
                ) IS TRUE AS leadership
           FROM prim
           JOIN sys.sys_positions p ON p.position_id = prim.pid
           JOIN fasce f ON f.position_id = prim.pid
           LEFT JOIN sys.sys_organization_units ou ON ou.organization_unit_id = p.position_organization_unit_id
           LEFT JOIN sys.sys_organization_units pou ON pou.organization_unit_id = ou.organization_unit_parent_id)`;

  // Fascia con punto medio più alto; nella stessa fascia solo un livello di ruolo più alto e solo
  // per chi non guida una struttura; se una delle due fasce manca, decide il livello di ruolo.
  // In più (ADR-0069 D6) chi sta in una funzione di controllo resta nelle funzioni di controllo.
  const crescita = `(
     (   (f.mid IS NOT NULL AND g.mid IS NOT NULL AND f.mid > g.mid)
      OR (f.mid IS NOT NULL AND g.mid IS NOT NULL AND f.mid = g.mid AND NOT g.leadership AND f.sen_r > g.sen_r)
      OR ((f.mid IS NULL OR g.mid IS NULL) AND f.sen_r > g.sen_r))
  AND (g.cf IS NULL OR f.cf IS NOT NULL))`;

  // Per chi guida una struttura, fra le posizioni compatibili restano solo il ruolo superiore e
  // quelle dei piani di successione in cui è candidato; per gli altri, niente oltre il 60% del
  // punto medio della propria fascia (un salto proposto deve essere raggiungibile).
  const ammessa = `(
     (g.leadership AND (p.position_id = g.sup OR p.position_id IN (
        SELECT sp.succession_pool_position_id FROM sys.sys_successor_candidates sc
          JOIN sys.sys_succession_pools sp ON sp.succession_pool_id = sc.successor_candidate_pool_id
         WHERE sc.successor_candidate_user_id = ${chi})))
  OR (NOT g.leadership AND (f.mid IS NULL OR g.mid IS NULL OR f.mid <= g.mid * 1.6)))`;

  return { posizione, guida, crescita, ammessa };
}

const PERSONA_COLLEGATA = crescitaPer({ soggetto: "$1" });

/** La posizione PRIMARY attiva della persona `$1`, la più recente. */
export const MIA_POSIZIONE_SQL = PERSONA_COLLEGATA.posizione;
/** Vedi `FrammentiDiCrescita.guida`, per la persona `$1`. */
export const GUIDA_CARRIERA_SQL = PERSONA_COLLEGATA.guida;
/** Vedi `FrammentiDiCrescita.crescita`. */
export const CRESCITA_SQL = PERSONA_COLLEGATA.crescita;
/** Vedi `FrammentiDiCrescita.ammessa`, per la persona `$1`. */
export const COMPATIBILE_AMMESSA_SQL = PERSONA_COLLEGATA.ammessa;
