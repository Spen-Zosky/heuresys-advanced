/**
 * db/scripts/provision-derived-access.ts
 * Z-262 — dà un accesso reale a OGNI utente attivo, con credenziali DERIVATE
 * dalla chiave madre (.secrets/dev-access-master.key).
 *
 * Perché esiste: 13 utenti su 162 avevano un accesso. Gli altri 149 non avevano
 * né identità né password, quindi non era possibile né impersonarli nel browser
 * né far girare i test sull'intera popolazione — e una popolazione di 7 personas
 * fisse nasconde difetti (misurato: il test di Z-259 era verde solo perché
 * girava su una persona che, per combinazione, non aveva i dati che perdevano).
 *
 * Perché non l'invito via email: `rtl-bank.org` NON ESISTE come dominio
 * (nslookup → Non-existent domain), quindi 158 indirizzi su 162 non sono
 * recapitabili. L'invito non è una strada, non un'alternativa più lenta.
 *
 * NON tocca i domini di persone reali (REAL_PERSON_EMAILS): le loro password
 * le scelgono loro. Decisione di Enzo, S1032.
 *
 * Idempotente: ri-eseguibile: crea ciò che manca, riallinea ciò che c'è.
 *   pnpm db:provision-access --dry-run     # non scrive nulla, dice cosa farebbe
 *   pnpm db:provision-access               # esegue
 */
import { Client } from "pg";
import argon2 from "argon2";
import { config as dotenvConfig } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { hostname } from "node:os";
import {
  readMaster,
  derivePassword,
  segretoTotpCasuale,
  isRealPerson,
  REAL_PERSON_EMAILS,
} from "../../apps/api/scripts/derive-access.mjs";
import { encryptSecret, decryptSecret } from "../../apps/api/src/modules/auth/secret-crypto.js";
import { eDiCollaudoDa, esigiCollaudoPerRotazioneMfa } from "../../apps/api/scripts/collaudo-guard.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
dotenvConfig({ path: resolve(repoRoot, ".env"), quiet: true });

/**
 * STESSA GUARDIA di provision-collaudo-access.ts (import da collaudo-guard.mjs): distingue la
 * MACCHINA, non il solo nome del database. Qui serve a decidere se è ammesso RUOTARE un fattore
 * derived-access che non si decifra con la chiave di questa corsa (vedi il ramo MFA più sotto).
 */
function eDiCollaudo(): boolean {
  return eDiCollaudoDa({
    nodeEnv: process.env.NODE_ENV,
    postgresDb: process.env.POSTGRES_DB,
    hostname: hostname(),
    postgresHost: process.env.POSTGRES_HOST,
    postgresPort: process.env.POSTGRES_PORT,
  });
}

/** Stessi parametri del server (ADR-0005). Non "simili": gli stessi. */
const ARGON2_PARAMS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
  hashLength: 32,
} as const;

const FIXTURE_LABEL = "derived-access";
const DRY = process.argv.includes("--dry-run");
/** Riscrive la password anche di chi ne ha gia' una. Serve per i 13 utenti
 *  preesistenti, la cui credenziale veniva da TEST_ADMIN_PASSWORD: senza questo
 *  i test che derivano la password fallirebbero proprio sulle vecchie personas. */
const REALIGN = process.argv.includes("--realign");
/**
 * `--solo a@x,b@y` — agisce **solo** su quegli indirizzi (Enzo, 2026-08-31).
 *
 * Nasce da un caso vero: in produzione le 158 personas entrano gia' (misurato con
 * `verify-derived-login`), e a non entrare erano le **tre utenze di collaudo**. Senza questa
 * opzione l'unico modo di ripararle era `--realign`, che riscrive la password di TUTTI per
 * costruzione — cioe' un intervento da 162 righe per un guasto da 3. Un rimedio piu' largo
 * del guasto e' un guasto a sua volta.
 *
 * Si combina con `--realign`: `--solo` sceglie CHI, `--realign` dice di riscrivere anche a
 * chi una credenziale ce l'ha gia' (che e' esattamente il caso delle tre).
 */
const SOLO = (() => {
  const a = process.argv.find((x) => x.startsWith("--solo="));
  const set = new Set(
    (a ? a.slice("--solo=".length) : "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  );
  return set.size > 0 ? set : null;
})();

interface Row {
  user_id: string;
  user_email: string;
  user_type: string;
}

async function main(): Promise<void> {
  const master = readMaster();

  const db = new Client({
    host: process.env.POSTGRES_HOST ?? "localhost",
    port: Number(process.env.POSTGRES_PORT ?? 5433),
    user: process.env.POSTGRES_USER ?? "heuresys",
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB ?? "heuresys_advanced",
  });
  await db.connect();

  const stats = { visti: 0, esclusi: 0, service: 0, identita: 0, credenziali: 0, fattori: 0, fattoriRuotati: 0, fattoriTolti: 0, invariati: 0 };

  // Siamo in collaudo? (macchina + nome del database). Decide se il ramo MFA può RUOTARE
  // un fattore non decifrabile con la chiave di questa corsa. In produzione resta false:
  // i fattori esistenti non si toccano mai.
  const ambienteDiCollaudo = eDiCollaudo();

  try {
    // Giornale di rollback, condiviso con provision-collaudo-access.ts (stessa meccanica,
    // popolazioni disgiunte: SERVICE là, persone-sintetiche qui). CREATE IF NOT EXISTS, solo
    // in collaudo e non in dry-run: su un database che non ruota mai nasce e resta vuoto.
    if (!DRY && ambienteDiCollaudo) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS staging.collaudo_riallineo_undo (
          undo_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          undo_email   varchar(255) NOT NULL,
          undo_specie  varchar(64)  NOT NULL,
          undo_valore  text         NOT NULL,
          undo_ragione text         NOT NULL,
          undo_at      timestamptz  NOT NULL DEFAULT now()
        )`);
    }

    const { rows } = await db.query<Row>(
      `SELECT user_id, user_email, user_type FROM sys.sys_users
        WHERE user_status = 'ACTIVE' ORDER BY user_email`,
    );

    for (const u of rows) {
      // `--solo` filtra PRIMA di ogni altra cosa: chi non e' nell'elenco non viene nemmeno
      // contato fra i visti, cosi' il riepilogo finale parla solo di cio' che si e' toccato.
      if (SOLO && !SOLO.has(u.user_email.toLowerCase())) continue;
      // ⛔ LA GUARDIA STRUTTURALE (#169 F3b, S1091 — 2026-09-07). Un'utenza SERVICE non
      // riceve MAI una credenziale derivata dalla chiave madre, e la guardia sta QUI —
      // DOPO `--solo` — apposta: cosi' nemmeno un elenco esplicito puo' raggiungerla.
      //
      // Perche' esiste. Misurato in produzione oggi: le tre utenze di collaudo entravano
      // con la password derivata dalla CHIAVE MADRE (HTTP 200) e non con la propria
      // (HTTP 401) — il rovescio esatto di cio' che #169 F2 aveva provato il 2026-08-25.
      // La causa non e' un difetto di questo file: e' che il 2026-08-31 le tre sono state
      // «riparate» con `--solo=` proprio da qui (lo dice il commento di SOLO qui sopra),
      // e cosi' facendo hanno perso la credenziale derivata dalla loro chiave propria.
      // Il risultato era il rischio che #169 F4 dichiara debba essere IMPOSSIBILE: chi
      // possiede la chiave madre completa un accesso come `piattaforma@collaudo.invalid`,
      // che e' PLATFORM_ADMIN ed e' esente dal secondo fattore (mig 000118).
      //
      // La guardia e' su `user_type`, cioe' una proprieta' del MODELLO, e non
      // sull'elenco `isRealPerson`: quello e' una lista chiusa di PERSONE, e un'utenza di
      // servizio non vi ha posto per definizione — protetta da una lista in cui non puo'
      // stare, non era protetta da niente. Le credenziali delle SERVICE le governa
      // `provision-collaudo-access.ts`, che deriva dalla chiave PROPRIA
      // (.secrets/collaudo-access.key).
      if (u.user_type === "SERVICE") {
        stats.service++;
        continue;
      }
      stats.visti++;
      if (isRealPerson(u.user_email)) {
        stats.esclusi++;
        continue;
      }

      const password = derivePassword(master, u.user_email);
      // ⭐ #169 F3c — il segreto di un fattore NUOVO è CASUALE, non derivato. Un segreto
      // ricavato dalla stessa chiave della password non è un secondo fattore: è lo stesso
      // fattore contato due volte. Le password restano derivate — non erano loro il difetto.
      // ⚠ Vale solo per i fattori che nascono qui: quelli esistenti non si toccano (il
      // guard `n === "0"` più sotto), e i 159 già in produzione sono stati resi casuali da
      // `pnpm db:stop-deriving-totp`.
      const totpSecret = segretoTotpCasuale();
      let touched = false;

      // 1. identità di accesso (LOCAL)
      const ident = await db.query<{ auth_identity_id: string }>(
        `SELECT auth_identity_id FROM sys.sys_auth_identities
          WHERE auth_identity_user_id = $1 AND auth_identity_provider = 'LOCAL'`,
        [u.user_id],
      );
      let identityId = ident.rows[0]?.auth_identity_id;
      if (!identityId) {
        stats.identita++;
        touched = true;
        if (!DRY) {
          const ins = await db.query<{ auth_identity_id: string }>(
            `INSERT INTO sys.sys_auth_identities
               (auth_identity_user_id, auth_identity_provider, auth_identity_provider_subject,
                auth_identity_email_verified, auth_identity_is_active)
             VALUES ($1, 'LOCAL', $2, true, true)
             RETURNING auth_identity_id`,
            [u.user_id, u.user_email.toLowerCase()],
          );
          identityId = ins.rows[0]!.auth_identity_id;
        }
      }

      // 2. credenziale: l'impronta della password derivata.
      //    In dry-run l'identità non è stata creata, quindi identityId è vuoto:
      //    senza questo ramo il conteggio direbbe 0 credenziali e poi ne
      //    creerebbe 147. Un giro a vuoto che sottostima è peggio che inutile.
      if (!identityId && DRY) {
        stats.credenziali++;
        touched = true;
      } else if (identityId) {
        const cred = await db.query<{ n: string }>(
          `SELECT count(*)::text AS n FROM sys.sys_auth_credentials
            WHERE auth_credential_identity_id = $1 AND auth_credential_is_current`,
          [identityId],
        );
        if (cred.rows[0]!.n === "0" || REALIGN) {
          stats.credenziali++;
          touched = true;
          if (!DRY) {
            const hash = await argon2.hash(password, ARGON2_PARAMS);
            // La credenziale corrente e' UNA: le precedenti restano come storia.
            await db.query(
              `UPDATE sys.sys_auth_credentials SET auth_credential_is_current = false, rotated_at = now()
                WHERE auth_credential_identity_id = $1 AND auth_credential_is_current`,
              [identityId],
            );
            await db.query(
              `INSERT INTO sys.sys_auth_credentials
                 (auth_credential_identity_id, auth_credential_algorithm, auth_credential_hash,
                  auth_credential_is_current, auth_credential_must_rotate)
               VALUES ($1, 'ARGON2ID', $2, true, false)`,
              [identityId, hash],
            );
          }
        }
      }

      // 3. fattore TOTP verificato, con il segreto CIFRATO (la cifratura è
      //    attiva in produzione: i fattori del 2026-07-22 sono enc:v1…)
      const fac = await db.query<{ n: string; secret: string | null }>(
        `SELECT count(*)::text AS n, max(auth_mfa_factor_secret) AS secret
           FROM sys.sys_auth_mfa_factors
          WHERE auth_mfa_factor_user_id = $1 AND auth_mfa_factor_kind = 'TOTP'
            AND auth_mfa_factor_metadata->>'label' = $2`,
        [u.user_id, FIXTURE_LABEL],
      );
      if (fac.rows[0]!.n === "0") {
        stats.fattori++;
        touched = true;
        if (!DRY) {
          await db.query(
            `INSERT INTO sys.sys_auth_mfa_factors
               (auth_mfa_factor_user_id, auth_mfa_factor_kind, auth_mfa_factor_secret,
                auth_mfa_factor_metadata, auth_mfa_factor_verified)
             VALUES ($1, 'TOTP', $2, jsonb_build_object('label', $3::text), true)`,
            [u.user_id, encryptSecret(totpSecret), FIXTURE_LABEL],
          );
        }
      } else if (fac.rows[0]!.secret) {
        // Il fattore ESISTE. Di norma si decifra con la stessa chiave del server e non si
        // tocca (idempotente — è il caso del gemello, che ha la chiave del modello). Ma una
        // copia usa-e-getta di CI nasce da un modello cifrato ALTROVE, e il runner non ha
        // quella MFA_ENCRYPTION_KEY: la lettura che il setup di vitest fa in
        // test/helpers/mfa-fixture-secrets.ts fallirebbe su TUTTA la popolazione (191/191).
        // Qui — STESSA MECCANICA di provision-collaudo-access.ts, popolazione disgiunta — si
        // RUOTA: segreto fresco per corsa, così la CI è indipendente dal runner.
        try {
          decryptSecret(fac.rows[0]!.secret);
        } catch (e) {
          // GUARDIA DURA: esigiCollaudoPerRotazioneMfa LANCIA se NON siamo in collaudo (la
          // guardia distingue la macchina, non solo il nome del DB) — mai rigenerare un
          // secondo fattore in produzione.
          esigiCollaudoPerRotazioneMfa(ambienteDiCollaudo, u.user_email, e instanceof Error ? e.message : String(e));
          stats.fattoriRuotati++;
          touched = true;
          if (!DRY) {
            // Doctrine delle scritture distruttive (CLAUDE.md): il segreto rimosso va nel
            // giornale PRIMA della cancellazione — è cifrato con una chiave che qui non si ha,
            // ma resta lo stato precedente, l'unica cosa che lo rende ricostruibile.
            await db.query(
              `INSERT INTO staging.collaudo_riallineo_undo
                 (undo_email, undo_specie, undo_valore, undo_ragione)
               SELECT $1, 'fattore-' || lower(auth_mfa_factor_kind), auth_mfa_factor_secret, $2
                 FROM sys.sys_auth_mfa_factors
                WHERE auth_mfa_factor_user_id = $3 AND auth_mfa_factor_kind = 'TOTP'
                  AND auth_mfa_factor_metadata->>'label' = $4`,
              [u.user_email, "fattore MFA non decifrabile con la chiave di questa corsa (modello cifrato altrove): rigenerato, solo in collaudo", u.user_id, FIXTURE_LABEL],
            );
            await db.query(
              `DELETE FROM sys.sys_auth_mfa_factors
                WHERE auth_mfa_factor_user_id = $1 AND auth_mfa_factor_kind = 'TOTP'
                  AND auth_mfa_factor_metadata->>'label' = $2`,
              [u.user_id, FIXTURE_LABEL],
            );
            await db.query(
              `INSERT INTO sys.sys_auth_mfa_factors
                 (auth_mfa_factor_user_id, auth_mfa_factor_kind, auth_mfa_factor_secret,
                  auth_mfa_factor_metadata, auth_mfa_factor_verified)
               VALUES ($1, 'TOTP', $2, jsonb_build_object('label', $3::text), true)`,
              [u.user_id, encryptSecret(segretoTotpCasuale()), FIXTURE_LABEL],
            );
          }
        }
      }

      // Come CLASSE, non per etichetta: la rotta di login elenca e decifra TUTTI i fattori
      // TOTP verificati dell'utente (listVerifiedMfaFactorsForUser) — non solo il fixture. Una
      // persona può portarsi dietro un fattore di produzione VERO (altra etichetta/nessuna),
      // cifrato con la chiave del modello: sul runner che non ha quella chiave è malformed e il
      // login dà 500 (caso valentina.conti, suite cockpit/ghost-units/ui-structure). Qui, per
      // OGNI fattore verificato NON-fixture che non si decifra con la chiave di questa corsa, lo
      // si TOGLIE (il fixture resta l'unico, e il login usa quello). Solo in collaudo, guardia
      // dura + giornale. Non si ricrea: non è un fattore di test e non deve esistere in CI.
      const altriFattori = await db.query<{ id: string; secret: string | null }>(
        `SELECT auth_mfa_factor_id AS id, auth_mfa_factor_secret AS secret
           FROM sys.sys_auth_mfa_factors
          WHERE auth_mfa_factor_user_id = $1 AND auth_mfa_factor_kind = 'TOTP'
            AND auth_mfa_factor_verified = true
            AND coalesce(auth_mfa_factor_metadata->>'label', '') <> $2`,
        [u.user_id, FIXTURE_LABEL],
      );
      for (const f of altriFattori.rows) {
        if (!f.secret) continue;
        try {
          decryptSecret(f.secret);
          continue; // si decifra: fattore legittimo per questa corsa, non si tocca.
        } catch (e) {
          esigiCollaudoPerRotazioneMfa(ambienteDiCollaudo, u.user_email, e instanceof Error ? e.message : String(e));
          stats.fattoriTolti++;
          touched = true;
          if (!DRY) {
            await db.query(
              `INSERT INTO staging.collaudo_riallineo_undo
                 (undo_email, undo_specie, undo_valore, undo_ragione)
               SELECT $1, 'fattore-' || lower(auth_mfa_factor_kind), auth_mfa_factor_secret, $2
                 FROM sys.sys_auth_mfa_factors WHERE auth_mfa_factor_id = $3`,
              [u.user_email, "fattore MFA verificato NON-fixture non decifrabile con la chiave di questa corsa (modello cifrato altrove): tolto, solo in collaudo", f.id],
            );
            await db.query(
              `DELETE FROM sys.sys_auth_mfa_factors WHERE auth_mfa_factor_id = $1`,
              [f.id],
            );
          }
        }
      }

      if (!touched) stats.invariati++;
    }
  } finally {
    await db.end();
  }

  const mode = DRY ? "DRY-RUN (nessuna scrittura)" : "ESEGUITO";
  console.log(`
${mode}
  utenti ACTIVE esaminati ....... ${stats.visti}
  esclusi (persone reali) ....... ${stats.esclusi}   [${REAL_PERSON_EMAILS.join(", ")}]
  esclusi (utenze SERVICE) ...... ${stats.service}   [#169 F3b: le governa provision-collaudo-access, chiave propria]
  identita' create .............. ${stats.identita}
  credenziali create ............ ${stats.credenziali}
  fattori TOTP creati ........... ${stats.fattori}
  fattori TOTP ruotati (CI) ..... ${stats.fattoriRuotati}   [fixture non decifrabili con la chiave della corsa: solo in collaudo]
  fattori TOTP NON-fixture tolti  ${stats.fattoriTolti}   [verificati e non decifrabili: tolti, solo in collaudo]
  gia' a posto (invariati) ...... ${stats.invariati}
`);
}

main().catch((e: unknown) => {
  console.error(`\n${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
