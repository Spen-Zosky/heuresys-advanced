"""Controlli di completezza e coerenza sui fascicoli <giro>/fatti/*.json. Scrive <giro>/qualita_fatti.tsv (persona, controllo, esito, dettaglio).
Ogni controllo è una regola scritta qui; l'esito è 'difetto', 'manca' o 'ok'. Sola lettura dei file."""
import json
from datetime import date
from pathlib import Path

D = Path(__file__).resolve().parents[1]
OGGI = date.today()
LIV = {"BASIC": 1, "NOVICE": 1, "BEGINNER": 1, "ELEMENTARY": 1, "INTERMEDIATE": 2, "COMPETENT": 2, "PROFICIENT": 3, "ADVANCED": 3, "EXPERT": 4, "MASTER": 4}
d = lambda s: date.fromisoformat(s[:10]) if s else None
righe = []


def esito(p, cod, cosa, difetto, dettaglio="", tipo="difetto"):
    righe.append((p, cod, cosa, tipo if difetto else "ok", dettaglio if difetto else ""))


for f in sorted((D / "fatti").glob("*.json")):
    x = json.loads(f.read_text()); p = x["nome"]
    imp = x.get("impiego") or {}; con = [c for c in (x.get("contratti") or []) if c.get("stato") == "ACTIVE"]; k = con[-1] if con else {}
    pos = x.get("posizione") or {}; fa = pos.get("fascia") or {}
    esito(p, "Q01", "rapporto di impiego presente", not imp, "nessuna riga in sys_user_employment", "manca")
    esito(p, "Q02", "contratto attivo presente", not k, "nessun contratto ACTIVE", "manca")
    esito(p, "Q03", "livello del contratto = livello dell'impiego", k and imp and k.get("livello") != imp.get("livello_impiego"), f"contratto {k.get('livello')} / impiego {imp.get('livello_impiego')}")
    ral, rimp = k.get("ral"), imp.get("retribuzione_impiego")
    esito(p, "Q04", "RAL del contratto = retribuzione dell'impiego", ral and rimp and abs(ral - rimp) > 0.01 * ral, f"{ral} / {rimp}")
    esito(p, "Q05", "fascia retributiva della posizione presente", not fa, "posizione senza profilo retributivo", "manca")
    if fa and ral:
        esito(p, "Q06", "RAL dentro la fascia della posizione", not (fa["min"] <= ral <= fa["max"]), f"RAL {ral:.0f} fuori da {fa['codice']} {fa['min']:.0f}-{fa['max']:.0f} (punto medio {fa['punto_medio']:.0f})")
    bp = x.get("buste_paga_12_mesi") or {}
    if ral and bp.get("lordo"):
        r = bp["lordo"] / ral
        esito(p, "Q07", "lordo delle buste paga di 12 mesi coerente con la RAL (0,85-1,30)", not (0.85 <= r <= 1.30), f"lordo {bp['lordo']:.0f} su {bp['n']} buste = {r:.2f} volte la RAL")
    esito(p, "Q08", "mansione del contratto = titolo della posizione", k and pos and (k.get("mansione") or "").strip().lower() != (pos.get("titolo") or "").strip().lower(), f"contratto «{k.get('mansione')}» / posizione «{pos.get('titolo')}»")
    inc = x.get("incarichi") or []; ass = d(imp.get("assunzione"))
    primo = min((d(i["dal"]) for i in inc if i.get("dal")), default=None)
    esito(p, "Q09", "nessun incarico prima dell'assunzione", ass and primo and primo < ass, f"primo incarico {primo}, assunzione {ass}")
    pri = sorted([i for i in inc if i.get("tipo") == "PRIMARY"], key=lambda i: i["dal"])
    buchi = [(a["al"], b["dal"]) for a, b in zip(pri, pri[1:]) if a.get("al") and (d(b["dal"]) - d(a["al"])).days > 31]
    sovr = [(a["al"], b["dal"]) for a, b in zip(pri, pri[1:]) if a.get("al") and d(b["dal"]) <= d(a["al"])]
    esito(p, "Q10", "storia degli incarichi senza buchi né sovrapposizioni", buchi or sovr, f"buchi {buchi} sovrapposizioni {sovr}")
    if pri and len(pri) <= 2 and ass and (OGGI - ass).days > 3650:
        esito(p, "Q11", "storia degli incarichi con profondità coerente con l'anzianità", True, f"{len(pri)} incarichi in {(OGGI - ass).days // 365} anni di servizio", "povero")
    esito(p, "Q12", "peso economico della posizione presente", pos and pos.get("peso_economico") is None and fa.get("peso_profilo") is None, "né sulla posizione né sul profilo", "manca")
    esito(p, "Q13", "la posizione di riporto ha un titolare", pos and pos.get("riporta_a_posizione") and not pos.get("titolare_riporto"), f"«{pos.get('riporta_a_posizione')}» senza titolare attivo")
    val = x.get("valutazioni") or []
    esito(p, "Q14", "valutazioni presenti", not val, "nessuna valutazione", "manca")
    if val:
        ult = d(val[-1]["al"])
        esito(p, "Q15", "ultima valutazione entro 12 mesi", ult and (OGGI - ult).days > 400, f"ultima chiusa il {ult}")
        esito(p, "Q16", "valutazioni legate a un ciclo", any(v.get("ciclo") is None for v in val), f"{sum(v.get('ciclo') is None for v in val)}/{len(val)} senza ciclo")
        esito(p, "Q17", "aspirazioni di carriera dichiarate in almeno una valutazione", not any(v.get("aspirazioni") for v in val), f"0/{len(val)}", "manca")
        esito(p, "Q18", "piano di sviluppo in almeno una valutazione", not any(v.get("piano_sviluppo") for v in val), f"0/{len(val)}", "manca")
        esito(p, "Q19", "commento della persona in almeno una valutazione", not any(v.get("commento_persona") for v in val), f"0/{len(val)}", "manca")
        testi = [v.get("punti_di_forza") for v in val if v.get("punti_di_forza")]
        esito(p, "Q20", "testi delle valutazioni non ripetuti", len(testi) > 1 and len(set(testi)) < len(testi), f"{len(testi) - len(set(testi))} punti di forza ripetuti identici")
    ob = x.get("obiettivi") or []
    esito(p, "Q21", "obiettivi presenti", not ob, "nessun obiettivo", "manca")
    sc = [o["titolo"] for o in ob if o.get("scaduto_aperto")]
    esito(p, "Q22", "nessun obiettivo scaduto ancora aperto", sc, f"{len(sc)}: {'; '.join(sc[:3])}")
    inc_ob = [o["titolo"] for o in ob if o.get("stato") == "COMPLETED" and ((o.get("avanzamento") or 0) < 100 or not o.get("completato_il"))]
    esito(p, "Q23", "obiettivi completati con avanzamento 100 e data", inc_ob, f"{len(inc_ob)}: {'; '.join(inc_ob[:3])}")
    esito(p, "Q24", "obiettivi dell'anno in corso presenti", not any((o.get("scadenza") or "")[:4] == str(OGGI.year) for o in ob), f"nessun obiettivo con scadenza {OGGI.year}", "manca")
    km = x.get("kpi_misure") or []
    esito(p, "Q25", "KPI misurati nell'ultimo anno", not any(d(m["al"]) and (OGGI - d(m["al"])).days < 400 for m in km), f"{len(km)} misure, l'ultima chiusa il {max((m['al'] for m in km), default=None)}", "manca")
    esito(p, "Q26", "KPI con unità di misura", any(m.get("unita_misura") is None for m in km), f"{sum(m.get('unita_misura') is None for m in km)}/{len(km)} senza unità")
    esito(p, "Q27", "KPI misurati con obiettivo", any(m.get("obiettivo") is None for m in km), f"{sum(m.get('obiettivo') is None for m in km)}/{len(km)} senza obiettivo", "manca")
    req = x.get("requisiti_posizione") or []
    esito(p, "Q28", "requisiti di competenza della posizione presenti", not req, "posizione senza requisiti", "manca")
    if req:
        nc = [r["competenza"] for r in req if r.get("livello_persona") is None]
        esito(p, "Q29", "ogni requisito della posizione ha un livello rilevato sulla persona", nc, f"{len(nc)}/{len(req)} senza rilevazione: {'; '.join(nc[:4])}", "manca")
        sotto = [f"{r['competenza']} {r['livello_persona']}<{r['livello_richiesto']}" for r in req if r.get("livello_persona") and LIV.get(r["livello_persona"], 0) < LIV.get(r["livello_richiesto"], 0)]
        lac = x.get("lacune_registrate") or []
        esito(p, "Q30", "le lacune registrate corrispondono ai requisiti sotto livello", len(sotto) != len([l for l in lac if l.get("competenza")]), f"sotto livello dal confronto {len(sotto)}, lacune registrate con competenza {len([l for l in lac if l.get('competenza')])} (su {len(lac)})")
    lac = x.get("lacune_registrate") or []
    esito(p, "Q31", "lacune registrate con la competenza", any(not l.get("competenza") for l in lac), f"{sum(not l.get('competenza') for l in lac)}/{len(lac)} senza competenza né livelli")
    comp = x.get("competenze") or []
    esito(p, "Q32", "competenze con data di ultimo uso", comp and all(c.get("ultimo_uso") is None for c in comp), f"0/{len(comp)}", "manca")
    fo = x.get("formazione_assegnata") or []
    so = [a["modulo"] for a in fo if a.get("scaduta_aperta") and a.get("obbligatoria")]
    esito(p, "Q33", "nessuna formazione obbligatoria scaduta e aperta", so, f"{len(so)}: {'; '.join(str(s) for s in so[:3])}")
    esito(p, "Q34", "formazione assegnata con il nome del modulo", any(not a.get("modulo") and not a.get("percorso") for a in fo), f"{sum(not a.get('modulo') and not a.get('percorso') for a in fo)}/{len(fo)} senza modulo né percorso")
    ce = [c["nome"] for c in (x.get("certificazioni") or []) if c.get("scaduta")]
    esito(p, "Q35", "nessuna certificazione scaduta", ce, f"{len(ce)}: {'; '.join(ce[:3])}")
    oc = x.get("obiettivo_di_carriera") or []
    esito(p, "Q36", "obiettivo di carriera senza duplicati", len(oc) != len({(o["posizione"], o["orizzonte"]) for o in oc}), f"{len(oc)} righe, {len({(o['posizione'], o['orizzonte']) for o in oc})} distinte")
    pr = x.get("presenze_12_mesi") or {}
    esito(p, "Q37", "presenze di 12 mesi plausibili (200-262 giorni registrati)", not (200 <= (pr.get("giorni") or 0) <= 262), f"{pr.get('giorni')} giorni")
    st = x.get("straordinari_12_mesi") or {}
    if pr.get("ore_straordinario") is not None or st.get("ore"):
        a, b = float(pr.get("ore_straordinario") or 0), float(st.get("ore") or 0)
        esito(p, "Q38", "ore di straordinario uguali fra presenze e richieste", abs(a - b) > max(1, 0.1 * max(a, b)), f"presenze {a} / richieste {b}")
        esito(p, "Q39", "straordinari con importo", st.get("richieste") and st.get("importo") is None, f"{st.get('richieste')} richieste senza importo", "manca")
    g = x.get("guida")
    if g:
        esito(p, "Q40", "chi guida un'unità ha persone nella sua catena", not g.get("persone_in_catena"), f"unità {g.get('unita_guidate')}, dirette {g.get('persone_dirette')}, in catena {g.get('persone_in_catena')}")
    der = x.get("derivati_salvati") or {}; pc = der.get("prontezze_calcolate") or []
    propria = [q for q in pc if q.get("position_id") == pos.get("position_id")]
    esito(p, "Q41", "nessuna prontezza calcolata verso la propria posizione", propria, f"{len(propria)} righe verso «{pos.get('titolo')}»")
    salti = [q["posizione"] for q in pc if (imp.get("livello_impiego") or "").startswith("3A") and "Responsabile della" in (q.get("posizione") or "") and q.get("orizzonte") in ("READY_NOW", "READY_6_MONTHS", "READY_1_YEAR")]
    esito(p, "Q42", "nessuna prontezza a breve verso la guida di una struttura per un'area professionale", salti, f"{len(salti)}: {'; '.join(salti[:3])}")
    ta = der.get("talento") or {}
    if ta and val:
        o = val[-1].get("complessivo")
        esito(p, "Q43", "fascia di talento coerente con l'ultima valutazione", o is not None and ((ta.get("fascia") == "STAR" and o < 3) or (ta.get("fascia") in ("LOW", "UNDERPERFORMER") and o >= 4)), f"{ta.get('fascia')} con valutazione {o}")
        ct = d(ta.get("calcolato_il"));
        esito(p, "Q44", "talento ricalcolato dopo l'ultima valutazione", ct and d(val[-1]["al"]) and ct < d(val[-1]["al"]), f"talento del {ct}, valutazione chiusa il {val[-1]['al']}")

out = D / "qualita_fatti.tsv"
out.write_text("persona\tcontrollo\tdescrizione\tesito\tdettaglio\n" + "".join("\t".join(map(str, r)) + "\n" for r in righe))
from collections import Counter
cnt = Counter((r[1], r[2], r[3]) for r in righe)
for (c, s, e), n in sorted(cnt.items()):
    if e != "ok": print(f"{c}\t{e}\t{n}\t{s}")
