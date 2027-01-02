#!/usr/bin/env python3
"""
check_perimetro_tenant.py — quanto vede ogni tenant di ogni catalogo, e chi è ancora «transitorio».

Perché esiste
-------------
Dentro un'azienda gli elenchi mostrano solo le voci del suo tipo (ADR-0046, migrazione 000568). Un tenant la
cui versione del modello non dichiara un perimetro vede il catalogo intero: è uno stato ammesso ma da sapere,
perché nasce in silenzio, per esempio quando si adotta una versione nuova del modello senza perimetro.

Che cosa controlla
------------------
  - stampa, per tenant e catalogo, quante voci comuni vede sul totale, e segna TRANSITORIO dove sono tutte;
  - ROSSO solo se una competenza usata da un tenant resta fuori dal suo perimetro: la regola lo esclude per
    costruzione, quindi un rosso qui vuol dire che la regola è stata cambiata male.

Uso:
    PGPORT=5432 python3 docs/kb/tools/check_perimetro_tenant.py     (sulla VM)
    python docs/kb/tools/check_perimetro_tenant.py                  (da Windows, via tunnel)
"""
from __future__ import annotations

import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _pg_agenti  # noqa: E402,F401  B2: il database si legge come heuresys_agenti

PSQL = ["psql", "-h", os.environ.get("PGHOST", "localhost"), "-p", os.environ.get("PGPORT", "5433"),
        "-U", os.environ.get("PGUSER", "heuresys"), "-d", os.environ.get("PGDATABASE", "heuresys_advanced"),
        "-w", "-XAt", "-F", "\t", "-v", "ON_ERROR_STOP=1"]

# catalogo → (funzione, chiave, tabella, condizione delle voci comuni)
CATALOGHI = {
    "competenze": ("fn_perimetro_competenze", "skill_id", "sys_skills", "skill_is_global"),
    "professioni ESCO": ("fn_perimetro_professioni_esco", "esco_uri", "sys_esco_occupation_embeddings", "true"),
    "professioni ISCO e CP": ("fn_perimetro_classi_professione", "occupation_classification_id", "sys_occupation_classifications", "true"),
    "attività economiche": ("fn_perimetro_classi_attivita", "activity_classification_id", "sys_activity_classifications", "true"),
    "indicatori": ("fn_perimetro_indicatori", "kpi_definition_id", "sys_kpi_definitions", "kpi_definition_is_global"),
    "famiglie di competenze": ("fn_perimetro_famiglie_competenze", "skill_family_id", "sys_skill_families", "true"),
    "corsi": ("fn_perimetro_corsi", "learning_module_id", "sys_learning_modules", "learning_module_is_global"),
}


def righe(sql: str) -> list[list[str]]:
    r = subprocess.run(PSQL + ["-c", sql], capture_output=True, text=True, encoding="utf-8", timeout=120)
    if r.returncode != 0:
        print(f"[NON MISURATO] {r.stderr.strip()}", file=sys.stderr)
        sys.exit(2)
    return [x.split("\t") for x in r.stdout.splitlines() if x]


def main() -> int:
    parti = [
        f"SELECT t.tenant_code, '{nome}', "
        f"(SELECT count(*) FROM sys.{tab} c WHERE {com} AND c.{chiave} IN (SELECT p.{chiave} FROM sys.{fn}(t.tenant_id) p)), "
        f"(SELECT count(*) FROM sys.{tab} c WHERE {com}) FROM sys.sys_tenancies t WHERE t.tenant_status = 'ACTIVE'"
        for nome, (fn, chiave, tab, com) in CATALOGHI.items()
    ]
    for tenant, nome, vede, tutte in righe(" UNION ALL ".join(parti) + " ORDER BY 1, 2"):
        stato = "  TRANSITORIO (catalogo intero)" if vede == tutte and int(tutte) > 0 else ""
        print(f"  {tenant:<12} {nome:<22} {int(vede):>6} su {int(tutte):>6}{stato}")
    perse = righe(
        "SELECT t.tenant_code, s.skill_name FROM sys.sys_tenancies t "
        "JOIN LATERAL (SELECT user_skill_skill_id AS id FROM sys.sys_user_skills WHERE user_skill_tenant_id = t.tenant_id "
        "UNION SELECT skill_id FROM sys.sys_position_skill_requirements WHERE position_skill_requirement_tenant_id = t.tenant_id) u ON true "
        "JOIN sys.sys_skills s ON s.skill_id = u.id "
        "WHERE u.id NOT IN (SELECT p.skill_id FROM sys.fn_perimetro_competenze(t.tenant_id) p)")
    for tenant, nome in perse:
        print(f"  [!!] {tenant}: «{nome}» è in uso e non si vede")
    print(f"ESITO: {'ROSSO' if perse else 'VERDE'} — {len(perse)} competenze in uso fuori dal perimetro")
    return 1 if perse else 0


if __name__ == "__main__":
    sys.exit(main())
