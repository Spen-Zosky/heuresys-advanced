#!/usr/bin/env bash
#
# scripts/prova-apertura-copia.sh [nome-copia] — prova che una copia di fase su Drive si apra.
# Importa la chiave privata in una cartella temporanea, chiede la passphrase SOLO al terminale
# (non la salva), scarica la copia, la decifra, confronta l'impronta SHA-256 del dump con quella
# registrata nella copia e ne legge l'indice. Non ripristina niente; alla fine cancella tutto.
#
# Esiti: 0 VERDE · 1 ROSSO
# Variabili (per le prove): COPIE_REMOTE, COPIE_CHIAVE (file o percorso rclone della chiave privata)
set -euo pipefail

REMOTE="${COPIE_REMOTE:-gdrive-hr:Heuresys/copie-fase}"
CHIAVE="${COPIE_CHIAVE:-gdrive-hr:Heuresys/30_cassaforte/copie-fase_chiave_privata_20261101.asc}"
COPIA="${1:-20261116-prima-applica-modello-ruoli}"

LAV=""
VERDE=0
fine() {
  if [ -n "$LAV" ]; then
    GNUPGHOME="$LAV/gnupg" gpgconf --kill gpg-agent >/dev/null 2>&1 || true
    rm -rf "$LAV"
  fi
  echo
  if [ "$VERDE" = 1 ]; then echo "VERDE: la copia si apre"; else echo "ROSSO: non cancellare, avvisa Claude"; exit 1; fi
}
trap fine EXIT
trap 'exit 1' INT TERM HUP

[ -t 0 ] || { echo "serve un terminale vero"; exit 1; }
LAV="$(mktemp -d)"
export GNUPGHOME="$LAV/gnupg"
mkdir -m 700 "$GNUPGHOME"
export GPG_TTY; GPG_TTY="$(tty)"

echo "1/3 Scarico da Drive (copia $COPIA)."
rclone cat "$CHIAVE" | gpg --batch --quiet --import
rclone cat "$REMOTE/$COPIA/database.dump.gpg" > "$LAV/database.dump.gpg"
atteso="$(rclone cat "$REMOTE/$COPIA/IMPRONTE.sha256" | awk '$2 == "database.dump" {print $1}')"
[ -n "$atteso" ] || { echo "nella copia manca l'impronta del database"; exit 1; }

echo "2/3 Scrivi la passphrase delle copie di fase e premi Invio (non si vede mentre scrivi)."
gpg --quiet --pinentry-mode loopback --no-symkey-cache -o "$LAV/database.dump" -d "$LAV/database.dump.gpg"

echo "3/3 Controllo il contenuto."
[ "$(sha256sum "$LAV/database.dump" | cut -d' ' -f1)" = "$atteso" ] || { echo "l'impronta del database non coincide"; exit 1; }
pg_restore -l "$LAV/database.dump" > "$LAV/indice.txt"
grep -q 'TABLE DATA' "$LAV/indice.txt" || { echo "il database non contiene tabelle"; exit 1; }
VERDE=1
