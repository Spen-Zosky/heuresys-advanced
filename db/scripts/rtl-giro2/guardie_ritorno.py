#!/usr/bin/env python3
"""Giro 3 del ragionamento, voce G3-6: le guardie dei ritorni del giro 2, generate dai ritorni stessi.

Uso:  python3 db/scripts/rtl-giro2/guardie_ritorno.py           # riscrive il blocco nei file *_ritorno.sql
      python3 db/scripts/rtl-giro2/guardie_ritorno.py --check   # esce 1 se un blocco non è quello generato

In ogni file <onda>_ritorno.sql il blocco fra le righe «-- >>> guardie» e «-- <<< guardie», subito dopo BEGIN, e i
blocchi davanti ai DELETE portano tre controlli che fermano il ritorno (RAISE EXCEPTION: il ritorno è una sola
transazione e si annulla per intero):

1. ordine (rilievo 5 della revisione di #820): il ritorno di 2a non parte se il giornale ha ancora righe di 2f
   (il seed della selezione si appoggia alle carriere di 2a), quello di 2b non parte se ha ancora righe di 2e
   (i testi delle valutazioni sono scritti sulle valutazioni di 2b); nessun ritorno del giro 2 parte se c'è
   ancora l'onda 3d del giro 3;
2. il «dopo»: per ogni UPDATE del ritorno, il valore attuale di ogni colonna deve essere quello che l'onda ha
   scritto. La guardia è la stessa assegnazione del ritorno letta sul «dopo» del giornale invece che sul «prima»:
   ROW(colonne) IS DISTINCT FROM ROW(espressioni con u.dopo, convertite al tipo della colonna). Se qualcuno ha cambiato il dato dopo l'onda, il
   ritorno lo cancellerebbe: si ferma e dice quante righe;
3. i riferimenti: subito prima di ogni DELETE di righe inserite dall'onda (blocco «-- >>> guardia dei
   riferimenti»), nessuna riga di un'altra tabella le riferisce con una chiave esterna che cancella o azzera a
   cascata (ON DELETE CASCADE, SET NULL, SET DEFAULT). Le chiavi senza azione fermano già il DELETE da sé. Le
   righe che lo stesso ritorno ha tolto prima (le foglie prima della radice) non ci sono più e non contano.
   Non contano nemmeno i vettori di ricerca delle mansioni (sys_job_role_embeddings): li calcola la piattaforma
   dal testo della mansione, non sono lavoro di nessuno, e senza la mansione non servono. Il 2/1/2027 fermavano
   il ritorno di 2c (10 vettori calcolati dopo l'onda).

Il blocco si rigenera con questo script dopo ogni modifica di un ritorno; la CI non lo lancia, la prova su copia sì
(prova-su-copia.sh esegue i ritorni così come sono committati).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

QUI = Path(__file__).resolve().parent
INIZIO, FINE = "-- >>> guardie (generate da guardie_ritorno.py, non scrivere a mano)", "-- <<< guardie"

# Un ritorno non parte finché il giornale ha righe dell'onda che si appoggia alla sua.
# L'onda 3d del giro 3 tocca tabelle che i ritorni del giro 2 riportano indietro (check-in, valutazioni, obiettivi
# di carriera, contratti): ogni ritorno del giro 2 aspetta quello di 3d.
ORDINE = {"2a": ["2f", "3d"], "2b": ["2e", "3d"], "2c": ["3d"], "2d": ["3d"], "2e": ["3d"], "2f": ["3d"]}

RE_UPDATE = re.compile(
    r"UPDATE\s+(?P<tab>sys\.\w+)\s+(?P<al>\w+)\s+SET\s+(?P<set>.*?)\s+FROM\s+staging\.rtl_giro2_undo\s+u\s+WHERE\s+(?P<dove>.*)",
    re.S | re.I,
)
RE_DELETE = re.compile(
    r"DELETE\s+FROM\s+(?P<tab>sys\.\w+)\s+(?P<al>\w+)\s+USING\s+staging\.rtl_giro2_undo\s+u\s+WHERE\s+(?P<dove>.*)",
    re.S | re.I,
)
RE_DELETE_TESTO = re.compile(
    r"^DELETE\s+FROM\s+sys\.\w+\s+\w+\s+USING\s+staging\.rtl_giro2_undo\s+u\b.*?;\n", re.S | re.M
)
INIZIO_R, FINE_R = "-- >>> guardia dei riferimenti (generata da guardie_ritorno.py)", "-- <<< guardia dei riferimenti"
RE_CHIAVE = re.compile(r"(?P<al>\w+)\.(?P<col>\w+)\s*=\s*u\.chiave\b")


def istruzioni(testo: str) -> list[str]:
    """Le istruzioni SQL del file, senza commenti e senza i blocchi DO (che non sono UPDATE né DELETE del giornale)."""
    righe = [r for r in testo.splitlines() if not r.lstrip().startswith("--") and not r.startswith("\\")]
    corpo = "\n".join(righe)
    corpo = re.sub(r"DO \$(\w*)\$.*?END \$\1\$;", "", corpo, flags=re.S)
    return [s.strip() for s in corpo.split(";") if s.strip()]


def dividi_virgole(s: str) -> list[str]:
    parti, prof, cur, i, apice = [], 0, [], 0, False
    while i < len(s):
        c = s[i]
        if c == "'":
            apice = not apice
        elif not apice and c == "(":
            prof += 1
        elif not apice and c == ")":
            prof -= 1
        elif not apice and prof == 0 and c == ",":
            parti.append("".join(cur).strip())
            cur = []
            i += 1
            continue
        cur.append(c)
        i += 1
    if "".join(cur).strip():
        parti.append("".join(cur).strip())
    return parti


def onda_del_file(nome: str) -> str:
    return nome.split("_", 1)[0]


def guardie(nome: str, testo: str) -> str:
    onda = onda_del_file(nome)
    blocchi: list[str] = []
    for dipende in ORDINE.get(onda, []):
        blocchi.append(
            f"  SELECT count(*) INTO n FROM staging.rtl_giro2_undo WHERE onda = '{dipende}';\n"
            f"  IF n > 0 THEN RAISE EXCEPTION 'ritorno {onda}: il giornale ha ancora % righe dell''onda {dipende}, che si appoggia a questa: prima il ritorno di {dipende}', n; END IF;"
        )
    k = 0
    for ist in istruzioni(testo):
        m = RE_UPDATE.match(ist)
        if m:
            k += 1
            assegna = [a.split("=", 1) for a in dividi_virgole(m["set"])]
            col = ", ".join(f"'{a[0].strip()}'" for a in assegna)
            esp = ", ".join("$e$" + a[1].strip().replace("u.prima", "u.dopo") + "$e$" for a in assegna)
            dove = " ".join(m["dove"].split())
            blocchi.append(
                f"  n := pg_temp.rtl_giro2_diversi('{m['tab']}', '{m['al']}', $e${dove}$e$,\n"
                f"         ARRAY[{col}],\n"
                f"         ARRAY[{esp}]);\n"
                f"  IF n > 0 THEN RAISE EXCEPTION 'ritorno {onda}, guardia D{k}: % righe di {m['tab']} non hanno più il valore scritto dall''onda: il ritorno cancellerebbe il lavoro di altri', n; END IF;"
            )
            continue
    if not blocchi and not RE_DELETE_TESTO.search(testo):
        return ""
    funzione = (FUNZIONE_DIVERSI if k else "") + (FUNZIONE_RIFERIMENTI if RE_DELETE_TESTO.search(testo) else "")
    return (
        f"{INIZIO}\n{funzione}DO $guardie$ DECLARE n bigint; r text; BEGIN\n"
        + "\n".join(blocchi)
        + f"\nEND $guardie$;\n{FINE}"
    )


# Conta le righe dell'onda il cui valore attuale non è quello scritto dall'onda. Ogni espressione del «dopo» si
# converte al tipo della sua colonna prima del confronto: il giornale conserva il valore che l'onda ha passato
# all'UPDATE, e la colonna lo ha arrotondato al suo tipo (2,91 in un numeric(3,1) diventa 2,9). Senza la
# conversione la guardia scatta su righe che nessuno ha toccato: è successo con D8 di 2b, 32 valutazioni
# (prova su copia del 14/12/2026).
FUNZIONE_DIVERSI = """CREATE FUNCTION pg_temp.rtl_giro2_diversi(tab regclass, al text, dove text, colonne text[], espressioni text[]) RETURNS bigint
LANGUAGE plpgsql AS $f$
DECLARE n bigint; sinistra text; destra text;
BEGIN
  SELECT string_agg(format('%I.%I', al, c.col), ', ' ORDER BY c.i),
         string_agg(format('(%s)::%s', espressioni[c.i], format_type(a.atttypid, a.atttypmod)), ', ' ORDER BY c.i)
    INTO sinistra, destra
    FROM unnest(colonne) WITH ORDINALITY AS c(col, i)
    JOIN pg_attribute a ON a.attrelid = tab AND a.attname = c.col AND NOT a.attisdropped;
  IF sinistra IS NULL OR array_length(colonne, 1) <> (SELECT count(*) FROM pg_attribute a WHERE a.attrelid = tab AND a.attname = ANY(colonne) AND NOT a.attisdropped) THEN
    RAISE EXCEPTION 'guardia del ritorno: % non ha tutte le colonne %', tab, colonne;
  END IF;
  EXECUTE format('SELECT count(*) FROM %s %I JOIN staging.rtl_giro2_undo u ON %s WHERE ROW(%s) IS DISTINCT FROM ROW(%s)',
                 tab, al, dove, sinistra, destra) INTO n;
  RETURN n;
END $f$;
"""


# Conta le righe che riferiscono, con una chiave esterna a una colonna sola che cancella o azzera a cascata,
# le righe della tabella con la colonna in elenco. Escluse le righe che fanno parte dello stesso elenco
# (una tabella che riferisce se stessa) e le tabelle del solo giornale. NULL se non ce n'è nessuna.
FUNZIONE_RIFERIMENTI = """CREATE FUNCTION pg_temp.rtl_giro2_riferimenti(tab regclass, col text, chiavi uuid[]) RETURNS text
LANGUAGE plpgsql AS $f$
DECLARE k record; n bigint; esito text;
BEGIN
  IF coalesce(cardinality(chiavi), 0) = 0 THEN RETURN NULL; END IF;
  FOR k IN
    SELECT c.conrelid::regclass AS figlia, a.attname AS fk, c.confdeltype AS azione
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      JOIN pg_attribute b ON b.attrelid = c.confrelid AND b.attnum = c.confkey[1]
     WHERE c.contype = 'f' AND c.confrelid = tab AND cardinality(c.conkey) = 1 AND b.attname = col
       AND c.confdeltype IN ('c', 'n', 'd')
       AND c.conrelid <> ALL (ARRAY['sys.sys_job_role_embeddings']::regclass[])
  LOOP
    IF k.figlia = tab THEN
      EXECUTE format('SELECT count(*) FROM %s x WHERE x.%I = ANY($1) AND NOT (x.%I = ANY($1))', k.figlia, k.fk, col) INTO n USING chiavi;
    ELSE
      EXECUTE format('SELECT count(*) FROM %s x WHERE x.%I = ANY($1)', k.figlia, k.fk) INTO n USING chiavi;
    END IF;
    IF n > 0 THEN esito := concat_ws(', ', esito, format('%s righe di %s.%s, azione %s', n, k.figlia, k.fk, k.azione)); END IF;
  END LOOP;
  RETURN esito;
END $f$;
"""


def guardia_delete(onda: str, k: int, ist: str) -> str:
    """Guardia R, scritta subito prima del suo DELETE: le righe che il ritorno ha già tolto non la fanno scattare."""
    m = RE_DELETE.match(ist.strip().rstrip(";"))
    if not m:
        raise SystemExit(f"DELETE non riconosciuto: {ist[:80]}")
    c = RE_CHIAVE.search(m["dove"])
    if not c or c["al"] != m["al"]:
        raise SystemExit(f"DELETE su {m['tab']} senza «{m['al']}.<colonna> = u.chiave»")
    dove = " ".join(m["dove"].split())
    return (
        f"{INIZIO_R}\nDO $guardia$ DECLARE r text; BEGIN\n"
        f"  SELECT pg_temp.rtl_giro2_riferimenti('{m['tab']}', '{c['col']}',\n"
        f"           ARRAY(SELECT {m['al']}.{c['col']} FROM {m['tab']} {m['al']} JOIN staging.rtl_giro2_undo u ON {dove})) INTO r;\n"
        f"  IF r IS NOT NULL THEN RAISE EXCEPTION 'ritorno {onda}, guardia R{k}: righe di altri riferiscono le righe di {m['tab']} da togliere (%)', r; END IF;\n"
        f"END $guardia$;\n{FINE_R}\n"
    )


def applica(percorso: Path, controlla: bool) -> bool:
    testo = percorso.read_text(encoding="utf-8")
    senza = re.sub(re.escape(INIZIO) + r".*?" + re.escape(FINE) + r"\n", "", testo, flags=re.S)
    senza = re.sub(re.escape(INIZIO_R) + r".*?" + re.escape(FINE_R) + r"\n", "", senza, flags=re.S)
    blocco = guardie(percorso.name, senza)
    onda, contatore = onda_del_file(percorso.name), iter(range(1, 1000))
    senza = RE_DELETE_TESTO.sub(lambda m: guardia_delete(onda, next(contatore), m.group(0)) + m.group(0), senza)
    if not blocco:
        nuovo = senza
    else:
        if "\nBEGIN;\n" not in senza:
            raise SystemExit(f"{percorso.name}: manca la riga BEGIN;")
        nuovo = senza.replace("\nBEGIN;\n", f"\nBEGIN;\n{blocco}\n", 1)
    if nuovo == testo:
        return True
    if controlla:
        print(f"[STALE] {percorso.name}: il blocco delle guardie non è quello generato")
        return False
    percorso.write_text(nuovo, encoding="utf-8")
    print(f"scritto {percorso.name}")
    return True


def main() -> int:
    controlla = "--check" in sys.argv
    ok = True
    for p in sorted(QUI.glob("[23]*_ritorno.sql")):
        if p.name.startswith("2c_traduzioni"):
            continue  # ritorno della sola correzione del 14/12: cancella per elenco esplicito, senza giornale
        ok = applica(p, controlla) and ok
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
