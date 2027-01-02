"""Dagli elenchi di questa cartella ai VALUES della migrazione 000568.

Uso (sulla VM, in sola lettura):
    psql ... -XAt -F'|' -c "select label_text, esco_uri from sys.sys_esco_occupation_embeddings" > occ.txt
    psql ... -XAt -F'|' -c "select skill_name, skill_esco_uri from sys.sys_skills where skill_tenant_id is null" > sk.txt
    python3 genera_valori.py occ.txt sk.txt

Stampa tre blocchi: le professioni (ambito, uri, etichetta), le competenze escluse e quelle trasversali (uri, nome).
Si ferma se un'etichetta non corrisponde a una voce sola.
"""
import collections
import pathlib
import sys

QUI = pathlib.Path(__file__).resolve().parent
AMBITI = [("*", "professioni-comuni.txt"), ("FIN_BANKING", "professioni-banca.txt"), ("MGMT_CONSULTING", "professioni-consulenza.txt")]


def mappa(percorso):
    m = collections.defaultdict(list)
    for riga in open(percorso, encoding="utf-8"):
        if "|" in riga:
            nome, uri = riga.rstrip("\n").rsplit("|", 1)
            m[nome].append(uri)
    return m


def righe(nome):
    return [r.strip() for r in open(QUI / nome, encoding="utf-8") if r.strip()]


def uno(m, nome):
    if len(m[nome]) != 1:
        sys.exit(f"«{nome}»: {len(m[nome])} voci, ne serve una")
    return m[nome][0]


def q(t):
    return "'" + t.replace("'", "''") + "'"


occ, sk = mappa(sys.argv[1]), mappa(sys.argv[2])
prof = [f"  ({q(a)}, {q(uno(occ, n))}, {q(n)})" for a, f in AMBITI for n in righe(f)]
escl = [f"  ({q(uno(sk, n))}, {q(n)})" for n in righe("competenze-di-altri-settori.txt")]
tras = [f"  ({q(uno(sk, n))}, {q(n)})" for n in righe("competenze-trasversali.txt")]
print("-- PROFESSIONI\n" + ",\n".join(prof) + ";")
print("-- ESCLUSE\n" + ",\n".join(escl) + ";")
print("-- TRASVERSALI\n" + ",\n".join(tras) + ";")
