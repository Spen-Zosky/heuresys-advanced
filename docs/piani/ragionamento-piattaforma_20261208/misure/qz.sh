#!/bin/bash
# come q.sh ma comprime la query (gzip) per accorciare il comando; stessa sessione in sola lettura
f="$1"; b=$(gzip -9c < "$f" | base64 -w0)
echo "ssh -o BatchMode=yes oracle-vm-default \"echo $b | base64 -d | gunzip | (cd ~/heuresys-advanced && . deploy/postgres/env-agenti.sh >/dev/null && PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=120000' psql -h localhost -d heuresys_advanced -XA -F'|' -P footer=off -f -)\""
