#!/usr/bin/env python3
"""Giudizio per gruppi di un giro qa-web.

Uso:
  giudizio-gruppi.py gruppi <giro> <cartella-uscita> [righe-per-parte]
      Raggruppa le righe da giudicare (esito_auto='GIUDIZIO' e senza verdetto) per
      (indirizzo, persona, formato, lingua, controllo, tipo, nodo, dettaglio) e scrive
      gruppi.tsv, parte-NN.tsv (senza intestazione: id, righe, unità, url, persona, formato,
      lingua, controllo, tipo, nodo, dettaglio, schermata) e membri.tsv (id del gruppo, id delle righe).
  giudizio-gruppi.py applica <giro> <cartella-uscita>
      Legge verdetti-NN.tsv (id, verdetto, causa), li estende a tutte le righe del gruppo e li
      scrive nel registro (da='giudizio'). Le righe già giudicate non si toccano.
"""
import glob, os, sqlite3, sys
from datetime import datetime, timezone

VALIDI = {'OK', 'DIFETTO', 'NON-APPLICABILE', 'BLOCCATO', 'APERTO'}
modo, giro, out = sys.argv[1], sys.argv[2], sys.argv[3]
db = sqlite3.connect(os.path.join(giro, 'registro.sqlite'))
os.makedirs(out, exist_ok=True)
pulisci = lambda s: (s or '').replace('\t', ' ').replace('\n', ' ').replace('\r', ' ')

if modo == 'gruppi':
    per = int(sys.argv[4]) if len(sys.argv) > 4 else 55
    righe = db.execute("""select v.id, v.unita_id, u.url, u.persona, u.viewport, u.lingua, v.controllo,
        v.nodo_tipo, v.nodo_nome, v.dettaglio, u.screenshot
        from verifica v join unita u on u.id = v.unita_id
        where v.esito_auto = 'GIUDIZIO' and v.verdetto is null order by v.id""").fetchall()
    # le righe dovute al carico dello strumento (tempo finito, Timeout) non si giudicano: si rifanno con `qa-web rifai`
    sotto_carico = lambda d: bool(d) and (d.startswith('tempo del giro finito') or 'Timeout' in d)
    rifare = [r for r in righe if sotto_carico(r[9])]
    righe = [r for r in righe if not sotto_carico(r[9])]
    with open(os.path.join(out, 'da-rifare.tsv'), 'w') as f:
        for r in rifare:
            f.write(f'{r[0]}\n')
    gruppi = {}
    for r in righe:
        gruppi.setdefault((r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]), []).append(r)
    elenco = []
    for k, m in gruppi.items():
        sc = next((x[10] for x in m if x[10]), '')
        elenco.append((m[0][0], len(m), len({x[1] for x in m}), *[pulisci(x) for x in k[:2]], pulisci(k[2]),
                       pulisci(k[3]), pulisci(k[4]), pulisci(k[5]), pulisci(k[6]), pulisci(k[7]), sc, [x[0] for x in m]))
    # ordine: per indirizzo, così un giudice vede pagine vicine
    elenco.sort(key=lambda e: (e[3], e[4], e[5], e[6], e[8]))
    # l'indirizzo e la persona vanno in colonne nell'ordine del file di istruzioni
    with open(os.path.join(out, 'gruppi.tsv'), 'w', encoding='utf-8') as f, open(os.path.join(out, 'membri.tsv'), 'w') as mm:
        for e in elenco:
            id_, n, nu, url, pers, fmt, lng, ctl, tipo, nodo, det, sc, ids = e
            f.write('\t'.join(map(str, [id_, n, nu, url, pers, fmt, lng, ctl, tipo, nodo, det, sc])) + '\n')
            mm.write(f'{id_}\t{",".join(map(str, ids))}\n')
    for i in range(0, len(elenco), per):
        with open(os.path.join(out, f'parte-{i // per:02d}.tsv'), 'w', encoding='utf-8') as f:
            for e in elenco[i:i + per]:
                id_, n, nu, url, pers, fmt, lng, ctl, tipo, nodo, det, sc, ids = e
                f.write('\t'.join(map(str, [id_, n, nu, url, pers, fmt, lng, ctl, tipo, nodo, det, sc])) + '\n')
    print(f'{giro}: {len(righe)} righe, {len(elenco)} gruppi, {(len(elenco) + per - 1) // per} parti, {len(rifare)} righe da rifare (carico dello strumento)')
elif modo == 'applica':
    membri = {}
    with open(os.path.join(out, 'membri.tsv')) as f:
        for l in f:
            a, b = l.rstrip('\n').split('\t')
            membri[a] = b.split(',')
    ora = datetime.now(timezone.utc).isoformat()
    n = tot = mancanti = 0
    visti = set()
    for p in sorted(glob.glob(os.path.join(out, 'verdetti-*.tsv'))):
        for l in open(p, encoding='utf-8'):
            c = l.rstrip('\n').split('\t')
            if len(c) < 2 or c[0] not in membri:
                continue
            v = c[1].strip().upper()
            if v not in VALIDI:
                print('verdetto non valido', p, c[:2]); continue
            visti.add(c[0])
            for rid in membri[c[0]]:
                cur = db.execute("update verifica set verdetto=?, causa=?, da='giudizio', quando=? where id=? and verdetto is null",
                                 (v, c[2] if len(c) > 2 else '', ora, int(rid)))
                tot += cur.rowcount
            n += 1
    mancanti = len(set(membri) - visti)
    db.commit()
    print(f'{giro}: {n} gruppi applicati, {tot} righe scritte, {mancanti} gruppi senza verdetto')
