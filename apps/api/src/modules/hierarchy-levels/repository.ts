/**
 * apps/api/src/modules/hierarchy-levels/repository.ts
 * SQL di sola lettura per il principio gerarchia-livelli (#265). Due oggetti da controllare: un modello (versione di variante,
 * prima dell'attivazione) e l'organigramma di un tenant. L'ordine dei livelli viene sempre dal contratto collettivo caricato in un
 * modello (`sys_blueprint_content_ccnl_levels`, ordinati per minimo annuo): non è scritto nel codice.
 */
import type { DbConnector } from "../tenant-materialization/build-source.js";
import type { Scala, Unita } from "./logic.js";
import { VERSIONE_IN_VIGORE_SQL } from "../../lib/scope/profilo.js";
import { OGGI_A_ROMA_SQL } from "../../lib/date-only.js";

/** I livelli dei contratti collettivi di queste versioni di modello, dal più basso (minimo annuo) al più alto. */
export async function scalaDaVersioni(q: DbConnector, versionIds: readonly string[]): Promise<Scala> {
  if (versionIds.length === 0) return { ordine: [] };
  // L'avviso e' accessorio: se la tabella dei livelli del contratto (mig. 000454) non c'e' ancora su questo database, non c'e' un
  // ordine da cui giudicare e si risponde «nessuna scala», senza far fallire l'anteprima di attivazione che lo ospita.
  const presente = await q.query<{ ok: boolean }>(`SELECT to_regclass('sys.sys_blueprint_content_ccnl_levels') IS NOT NULL AS ok`);
  if (!presente.rows[0]?.ok) return { ordine: [] };
  const r = await q.query<{ code: string }>(
    `SELECT blueprint_content_ccnl_level_code AS code
       FROM sys.sys_blueprint_content_ccnl_levels
      WHERE blueprint_content_ccnl_level_version_id = ANY($1::uuid[])
        AND blueprint_content_ccnl_level_annual_minimum_eur IS NOT NULL
      GROUP BY blueprint_content_ccnl_level_code
      ORDER BY max(blueprint_content_ccnl_level_annual_minimum_eur), blueprint_content_ccnl_level_code`,
    [versionIds],
  );
  return { ordine: r.rows.map((x) => x.code) };
}

/** Nome e minimo annuo di ciascun livello delle versioni date (stesso perimetro di `scalaDaVersioni`). */
export async function dettagliDeiLivelli(
  q: DbConnector,
  versionIds: readonly string[],
): Promise<Map<string, { nome: string | null; minimoAnnuo: number | null }>> {
  const m = new Map<string, { nome: string | null; minimoAnnuo: number | null }>();
  if (versionIds.length === 0) return m;
  const r = await q.query<{ code: string; name: string | null; minimo: string | null }>(
    `SELECT blueprint_content_ccnl_level_code AS code,
            min(blueprint_content_ccnl_level_name) AS name,
            max(blueprint_content_ccnl_level_annual_minimum_eur)::text AS minimo
       FROM sys.sys_blueprint_content_ccnl_levels
      WHERE blueprint_content_ccnl_level_version_id = ANY($1::uuid[])
      GROUP BY blueprint_content_ccnl_level_code`,
    [versionIds],
  );
  for (const x of r.rows) m.set(x.code, { nome: x.name, minimoAnnuo: x.minimo === null ? null : Number(x.minimo) });
  return m;
}

/** Le versioni in vigore dei modelli che il tenant ha attivi oggi (stessa regola di `codiciDelProfilo`, C4). */
export async function versioniAttiveDelTenant(q: DbConnector, tenantId: string): Promise<string[]> {
  const r = await q.query<{ id: string }>(
    `SELECT DISTINCT vv.blueprint_variant_version_id AS id
       FROM sys.sys_blueprint_activations a
       JOIN sys.sys_blueprint_variant_versions vv
         ON ${VERSIONE_IN_VIGORE_SQL}
      WHERE a.blueprint_activation_tenant_id = $1
        AND a.blueprint_activation_status = 'ACTIVE'
        AND a.blueprint_activation_effective_from <= ${OGGI_A_ROMA_SQL}
        AND (a.blueprint_activation_effective_to IS NULL OR a.blueprint_activation_effective_to >= ${OGGI_A_ROMA_SQL})`,
    [tenantId],
  );
  return r.rows.map((x) => x.id);
}

/**
 * La versione di modello della corsa del tenant (registro `sys_blueprint_runs`, corse non superate; prima la definitiva, poi quella
 * in consolidamento, poi l'ultima solo caricata, e a parità la più recente) che porta i
 * livelli di un contratto collettivo. Serve quando i modelli attivi non hanno il contratto: la scala è un fatto del contratto
 * (minimi annui), non una scelta del tenant, e la corsa è il modello che il tenant sta consolidando. Vuoto se non ce n'è.
 */
export async function versioneDellUltimaCorsa(q: DbConnector, tenantId: string): Promise<string[]> {
  const presente = await q.query<{ ok: boolean }>(
    `SELECT to_regclass('sys.sys_blueprint_runs') IS NOT NULL AND to_regclass('sys.sys_blueprint_content_ccnl_levels') IS NOT NULL AS ok`,
  );
  if (!presente.rows[0]?.ok) return [];
  const r = await q.query<{ id: string }>(
    `SELECT r.blueprint_run_variant_version_id AS id
       FROM sys.sys_blueprint_runs r
      WHERE r.blueprint_run_tenant_id = $1
        AND r.blueprint_run_status <> 'SUPERATA'
        AND r.blueprint_run_variant_version_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM sys.sys_blueprint_content_ccnl_levels l
                     WHERE l.blueprint_content_ccnl_level_version_id = r.blueprint_run_variant_version_id
                       AND l.blueprint_content_ccnl_level_annual_minimum_eur IS NOT NULL)
      ORDER BY CASE r.blueprint_run_status WHEN 'DEFINITIVA' THEN 0 WHEN 'IN_CONSOLIDAMENTO' THEN 1 ELSE 2 END,
               r.blueprint_run_model_loaded_at DESC, r.blueprint_run_id
      LIMIT 1`,
    [tenantId],
  );
  return r.rows.map((x) => x.id);
}

/** La scala del tenant: dai modelli attivi; se non portano il contratto, dall'ultima corsa caricata (fonte dichiarata). */
export async function scalaDelTenant(
  q: DbConnector,
  tenantId: string,
): Promise<{ fonte: "ATTIVAZIONI" | "CORSA"; versioni: string[]; scala: Scala }> {
  const attive = await versioniAttiveDelTenant(q, tenantId);
  const scala = await scalaDaVersioni(q, attive);
  if (scala.ordine.length > 0) return { fonte: "ATTIVAZIONI", versioni: attive, scala };
  const corsa = await versioneDellUltimaCorsa(q, tenantId);
  if (corsa.length === 0) return { fonte: "ATTIVAZIONI", versioni: attive, scala };
  return { fonte: "CORSA", versioni: corsa, scala: await scalaDaVersioni(q, corsa) };
}

/**
 * Un modello come albero di unità. Il responsabile di un'unità è la posizione marcata `is_unit_head` (più d'una: la prima per codice);
 * le altre posizioni dell'unità sono le sue persone. Il livello è quello contrattuale della posizione, nel vocabolario del contratto.
 */
export async function unitaDelModello(q: DbConnector, versionId: string): Promise<Unita[]> {
  const unita = await q.query<{ code: string; name: string; parent_code: string | null }>(
    `SELECT blueprint_content_unit_code AS code, blueprint_content_unit_name AS name, blueprint_content_unit_parent_code AS parent_code
       FROM sys.sys_blueprint_content_units WHERE blueprint_content_unit_version_id = $1 ORDER BY blueprint_content_unit_code`,
    [versionId],
  );
  const pos = await q.query<{ code: string; title: string; unit_code: string; level: string | null; head: boolean | null }>(
    `SELECT blueprint_content_position_code AS code, blueprint_content_position_title AS title,
            blueprint_content_position_unit_code AS unit_code, blueprint_content_position_ccnl_level_code AS level,
            blueprint_content_position_is_unit_head AS head
       FROM sys.sys_blueprint_content_positions WHERE blueprint_content_position_version_id = $1 ORDER BY blueprint_content_position_code`,
    [versionId],
  );
  return unita.rows.map((u) => {
    const dellUnita = pos.rows.filter((p) => p.unit_code === u.code);
    const capo = dellUnita.find((p) => p.head === true) ?? null;
    return {
      id: u.code,
      nome: u.name,
      padreId: u.parent_code,
      responsabile: capo ? { id: capo.code, posto: capo.title, livello: capo.level } : null,
      persone: dellUnita.filter((p) => p !== capo).map((p) => ({ id: p.code, posto: p.title, livello: p.level })),
    };
  });
}

/**
 * L'organigramma di un tenant. Il responsabile è l'utente indicato dall'unità; le persone sono quelle con un'assegnazione attiva a una
 * posizione dell'unità. Il livello è quello del contratto attivo. Del posto si dice il titolo, mai il nome della persona.
 */
export async function unitaDelTenant(q: DbConnector, tenantId: string): Promise<Unita[]> {
  const unita = await q.query<{ id: string; name: string; parent_id: string | null; manager: string | null }>(
    `SELECT organization_unit_id AS id, organization_unit_name AS name, organization_unit_parent_id AS parent_id,
            organization_unit_manager_user_id AS manager
       FROM sys.sys_organization_units
      WHERE organization_unit_tenant_id = $1 AND organization_unit_is_active = true
      ORDER BY organization_unit_code`,
    [tenantId],
  );
  const persone = await q.query<{ unit_id: string; user_id: string; title: string; level: string | null }>(
    `SELECT p.position_organization_unit_id AS unit_id, a.user_position_assignment_user_id AS user_id, p.position_title AS title,
            (SELECT c.user_contract_ccnl_level FROM sys.sys_user_contracts c
              WHERE c.user_contract_user_id = a.user_position_assignment_user_id AND c.user_contract_status = 'ACTIVE'
              ORDER BY c.user_contract_start_date DESC LIMIT 1) AS level
       FROM sys.sys_user_position_assignments a
       JOIN sys.sys_positions p ON p.position_id = a.user_position_assignment_position_id
      WHERE a.user_position_assignment_tenant_id = $1 AND a.user_position_assignment_status = 'ACTIVE' AND p.position_is_active = true`,
    [tenantId],
  );
  const livelloUtente = new Map<string, { title: string; level: string | null }>();
  for (const p of persone.rows) if (!livelloUtente.has(p.user_id)) livelloUtente.set(p.user_id, { title: p.title, level: p.level });
  const livelloManager = async (ids: string[]): Promise<Map<string, string | null>> => {
    const r = await q.query<{ user_id: string; level: string | null }>(
      `SELECT u.user_id AS user_id,
              (SELECT c.user_contract_ccnl_level FROM sys.sys_user_contracts c
                WHERE c.user_contract_user_id = u.user_id AND c.user_contract_status = 'ACTIVE'
                ORDER BY c.user_contract_start_date DESC LIMIT 1) AS level
         FROM sys.sys_users u WHERE u.user_id = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(r.rows.map((x) => [x.user_id, x.level]));
  };
  const managers = [...new Set(unita.rows.map((u) => u.manager).filter((m): m is string => m !== null))];
  const livelli = managers.length > 0 ? await livelloManager(managers) : new Map<string, string | null>();
  return unita.rows.map((u) => {
    const capo = u.manager;
    return {
      id: u.id,
      nome: u.name,
      padreId: u.parent_id,
      responsabile: capo
        ? { id: capo, posto: livelloUtente.get(capo)?.title ?? `responsabile di ${u.name}`, livello: livelli.get(capo) ?? null }
        : null,
      persone: persone.rows
        .filter((p) => p.unit_id === u.id && p.user_id !== capo)
        .map((p) => ({ id: p.user_id, posto: p.title, livello: p.level })),
    };
  });
}

/**
 * Il posto in cui una persona verrebbe messa da un'assegnazione proposta: titolo della posizione, unità, e il livello del contratto
 * attivo della persona (letto, mai scritto: i dati contrattuali restano importati, ADR-0045). Null se la posizione non è del tenant.
 */
export async function postoPerAssegnazione(
  q: DbConnector,
  tenantId: string,
  userId: string,
  positionId: string,
): Promise<{ unitaId: string | null; posto: string; livello: string | null } | null> {
  const r = await q.query<{ unit_id: string | null; title: string; level: string | null }>(
    `SELECT p.position_organization_unit_id AS unit_id, p.position_title AS title,
            (SELECT c.user_contract_ccnl_level FROM sys.sys_user_contracts c
              WHERE c.user_contract_user_id = $2 AND c.user_contract_status = 'ACTIVE'
              ORDER BY c.user_contract_start_date DESC LIMIT 1) AS level
       FROM sys.sys_positions p
      WHERE p.position_id = $3 AND p.position_tenant_id = $1`,
    [tenantId, userId, positionId],
  );
  const riga = r.rows[0];
  return riga ? { unitaId: riga.unit_id, posto: riga.title, livello: riga.level } : null;
}
