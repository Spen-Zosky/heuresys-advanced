-- ============================================================================
-- 000541 — Un UPDATE che non cambia niente non muove updated_at.
--
-- IL DIFETTO (classe). La catena di migrazioni si riapplica a ogni rilascio e molte righe
-- (UPDATE che reimpongono un valore, INSERT ... ON CONFLICT DO UPDATE, prove che riscrivono
-- la riga) toccano righe già allineate. Il trigger comune `sys.sys_set_updated_at()` metteva
-- `updated_at = now()` a ogni UPDATE, anche identico: a ogni rilascio si muovevano le date di
-- modifica di righe che non erano cambiate (visto su sys_tenant_blueprint_versions, 000323).
--
-- LA CORREZIONE. Se, esclusa `updated_at`, la riga nuova è uguale alla vecchia, la funzione
-- restituisce OLD: la riga resta com'era, `updated_at` compreso, anche quando il chiamante lo
-- scrive a mano (`updated_at = now()` esplicito). Non si restituisce NULL: il numero di righe
-- toccate resta quello (una rotta che controlla il rowCount per rispondere 404 non cambia).
-- Il confronto è sul testo della riga (updated_at esclusa): regge ogni tipo e non scarta scritture che cambiano solo la forma (scala di un numeric, spazi di un json).
--
-- COSA CAMBIA PER CHI SCRIVE. Un UPDATE davvero cambiato muove updated_at come prima. Un UPDATE
-- identico non lo muove più: chi voleva «toccare» la riga per altro scopo deve cambiare un valore.
-- Idempotente (CREATE OR REPLACE). Emenda anche il file che crea la funzione (000002, ADR-0035).
--
-- ROLLBACK: rimettere in 000002 e qui il corpo `NEW.updated_at := now(); RETURN NEW;`.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION sys.sys_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  -- Confronto sulla rappresentazione testuale della riga, con updated_at riportata a
  -- quella vecchia: conserva scala dei numeric e forma dei json (una scrittura che cambia
  -- solo la forma NON è scartata) e regge ogni tipo di colonna. Le colonne GENERATED in un
  -- BEFORE trigger valgono ancora NULL in NEW: lì il confronto risulta «diverso» e
  -- updated_at si muove come prima (ripiego sicuro). Vincolo sui nomi: il trigger che
  -- aggiorna updated_at deve scattare DOPO gli altri BEFORE che modificano NEW
  -- (convenzione <tabella>_set_updated_at, ordine alfabetico), o non li vede.
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := OLD.updated_at;
    IF NEW::text = OLD::text THEN
      RETURN OLD;  -- nessun cambiamento reale: la riga resta com'era
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$func$;

-- PROVA SUL VIVO, su una tabella temporanea (non tocca nessuna riga vera).
DO $$
DECLARE v_prima timestamptz; v_dopo timestamptz; v_n int;
BEGIN
  CREATE TEMP TABLE _prova_000541 (id int PRIMARY KEY, v text, j json, updated_at timestamptz NOT NULL DEFAULT now())
    ON COMMIT DROP;
  CREATE TRIGGER _prova_000541_tg BEFORE UPDATE ON _prova_000541
    FOR EACH ROW EXECUTE FUNCTION sys.sys_set_updated_at();
  INSERT INTO _prova_000541 VALUES (1, 'a', '{"x":1}', '2020-01-01 00:00+00');
  v_prima := '2020-01-01 00:00+00';

  -- (1) UPDATE identico, anche con updated_at scritto a mano: la data non si muove, la riga è contata
  UPDATE _prova_000541 SET v = 'a', updated_at = now() WHERE id = 1;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  SELECT updated_at INTO v_dopo FROM _prova_000541 WHERE id = 1;
  IF v_n <> 1 OR v_dopo <> v_prima THEN
    RAISE EXCEPTION '000541: un UPDATE identico ha mosso updated_at (%) o cambiato il rowcount (%)', v_dopo, v_n;
  END IF;

  -- (2) UPDATE che cambia davvero: la data si muove
  UPDATE _prova_000541 SET v = 'b' WHERE id = 1;
  SELECT updated_at INTO v_dopo FROM _prova_000541 WHERE id = 1;
  IF v_dopo = v_prima THEN
    RAISE EXCEPTION '000541: un UPDATE che cambia un valore NON ha mosso updated_at';
  END IF;
  RAISE NOTICE '000541: UPDATE identico fermo, UPDATE reale mosso, rowcount invariato';
END $$;

COMMIT;
