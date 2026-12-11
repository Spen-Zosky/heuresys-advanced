-- 000562 — L'amministratore delegato vede gli Insights (navigazione A + C, decisione di Enzo del 2026-12-07).
--
-- IL FATTO, misurato il 2026-12-07 in produzione (sola lettura, /mnt/project-files/navigazione/attuazione/
-- misura_permessi_sezioni_esito.txt): con la navigazione a schede la vecchia vista /gaps (Lacune formative)
-- diventa una sezione della pagina madre /insights/skill-gap, che si apre con `insights:view`. Fra le 12
-- persone attive con `gap_analysis:read`, una sola non ha `insights:view`: chi ha il ruolo `CEO`, che
-- perderebbe la vista. Le altre due viste spostate (/kpis, /tassonomie) non fanno perdere nessuno.
--
-- LA DECISIONE (Enzo, 2026-12-07 18:39Z, thread «Applicare la nuova navigazione a schede»): il CEO riceve
-- `insights:view`. Supera l'esclusione scritta in 000494 («NON si concede insights:view»): il CEO e' a capo
-- dell'intera catena e per I16-I20 vede cio' che le sta sotto. Enzo ha confermato (18:41Z) sapendo che il CEO
-- vede cosi' anche il rischio di abbandono di ogni persona, escluso il 15/11. Si concede la sola LETTURA: `insights:admin`
-- (ricalcolo) resta ai mandati che lo hanno. Che cosa il CEO veda DENTRO le pagine lo decidono ancora il
-- perimetro gerarchico e la mascheratura per classe di dato (ADR-0032), invariati.
--
-- IDEMPOTENTE: `ON CONFLICT DO NOTHING`; il permesso esiste gia' (000083), nessuna riga di catalogo nuova.
-- NESSUNA CANCELLAZIONE: per tornare indietro si toglie questo file (ADR-0035) e si revoca la concessione.
-- ALLOWLIST: riguarda solo TENANT_ADMIN (000210); qui nessun permesso va a TENANT_ADMIN.
-- SENTINELLE: 000418 vieta ai non plenipotenziari `insights:admin`, non `insights:view`.
-- EFFETTO: requirePermission legge una mappa caricata all'avvio (auth/cache-loader.ts): vale dal riavvio
-- dell'API, che il deploy fa da se'.
-- ============================================================================================

\set ON_ERROR_STOP on

BEGIN;

INSERT INTO sys.sys_auth_role_permissions (auth_role_id, auth_permission_id)
SELECT r.auth_role_id, p.auth_permission_id
  FROM sys.sys_auth_roles r
  CROSS JOIN sys.sys_auth_permissions p
 WHERE r.auth_role_code = 'CEO'
   AND p.auth_permission_code = 'insights:view'
ON CONFLICT (auth_role_id, auth_permission_id) DO NOTHING;

-- Una concessione ritirata in passato resterebbe ritirata con il solo ON CONFLICT: la decisione del
-- 2026-12-07 la vuole attiva, quindi si riattiva (nessun effetto se non c'e').
UPDATE sys.sys_auth_role_permissions rp
   SET revoked_at = NULL, revoked_by_migration = NULL
  FROM sys.sys_auth_roles r, sys.sys_auth_permissions p
 WHERE rp.auth_role_id = r.auth_role_id AND rp.auth_permission_id = p.auth_permission_id
   AND r.auth_role_code = 'CEO' AND p.auth_permission_code = 'insights:view'
   AND rp.revoked_at IS NOT NULL;

COMMIT;

-- ============================================================================================
-- LE POST-CONDIZIONI
-- ============================================================================================
DO $post$
DECLARE n_view bigint; n_admin bigint;
BEGIN
  -- Dove il CEO esiste ha la lettura, non ritirata, e NON ha il ricalcolo (su un database nuovo senza
  -- il ruolo non c'e' nulla da verificare, e la catena non deve fermarsi qui).
  IF EXISTS (SELECT 1 FROM sys.sys_auth_roles WHERE auth_role_code = 'CEO') THEN
    SELECT count(*) FILTER (WHERE p.auth_permission_code = 'insights:view'),
           count(*) FILTER (WHERE p.auth_permission_code = 'insights:admin')
      INTO n_view, n_admin
      FROM sys.sys_auth_role_permissions rp
      JOIN sys.sys_auth_roles r ON r.auth_role_id = rp.auth_role_id
      JOIN sys.sys_auth_permissions p ON p.auth_permission_id = rp.auth_permission_id
     WHERE r.auth_role_code = 'CEO' AND rp.revoked_at IS NULL;
    IF n_view <> 1 THEN
      RAISE EXCEPTION '000562: il CEO non ha insights:view (concessioni attive: %)', n_view;
    END IF;
    IF n_admin <> 0 THEN
      RAISE EXCEPTION '000562: il CEO ha insights:admin, che questo file non concede';
    END IF;
  END IF;
  RAISE NOTICE '000562 ok — il CEO vede gli Insights in sola lettura.';
END
$post$;
