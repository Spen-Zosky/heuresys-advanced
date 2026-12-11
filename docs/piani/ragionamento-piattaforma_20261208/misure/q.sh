#!/bin/bash
# Stampa il comando PowerShell da passare a Desktop_Commander start_process per eseguire in SOLA LETTURA un file .sql sul DB di produzione advanced.
f="$1"; b=$(base64 -w0 < "$f")
echo "ssh -o BatchMode=yes oracle-vm-default \"echo $b | base64 -d | (cd ~/heuresys-advanced && . deploy/postgres/env-agenti.sh >/dev/null && PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=120000' psql -h localhost -d heuresys_advanced -XA -F'|' -P footer=off -f -)\""
