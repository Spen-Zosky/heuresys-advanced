---
dominio: catalogo
natura: misura
stato: fotografia del 2026-12-07
aggiornato_il: 2026-12-08
sintesi: Misure in sola lettura su RTL Bank (produzione advanced) e censimento dal codice dei lettori di catalogo e delle proposte di carriera, a sostegno di PROPOSTA.md.
---

# Misure del 7 dicembre 2026

I numeri qui sotto sono una fotografia e invecchiano: si rifanno con le query di `misure/`, eseguite in sola lettura sulla VM. Comando (dal PC, via ssh), per ogni file `mNN_*.sql` del ramo:

`ssh oracle-vm-default "cd ~/heuresys-advanced && git fetch -q origin <ramo> && git show FETCH_HEAD:docs/piani/coerenza-tenant_20261207/misure/<file> | (. deploy/postgres/env-agenti.sh >/dev/null && PGOPTIONS='-c default_transaction_read_only=on' psql -h localhost -d heuresys_advanced -XAt -F'|' -f -)"`

Eseguite fra le 21:05 e le 21:12 UTC del 2026-12-07.

## Profilo di RTL (`sys.sys_tenancies.tenant_metadata`)

Settore «Banche e Assicurazioni», ATECO 64.19, variante `REGIONAL_RETAIL_BANK_MEDIUM`, `regulatory_intensity` HIGH. Attivazione ACTIVE con versione fissata, ma la versione non ha un pacchetto con perimetro (stato «transitorio» di ADR-0046). `sys.v_tenant_industry_incoerente`: 0 righe.

## Perimetro dichiarato dal datastore (m01, m02)

Un solo pacchetto con perimetro `DICHIARATO`: famiglia `PACCHETTO_DATASTORE`, variante `p20261010010521tjb` (la corsa di RTL del 10/10), versione DRAFT, non collegata a RTL. Righe per schema: APQC_PCF 200, ATECO_2025 39, CCNL_CNEL 2, ESCO_COMPETENZA 1.982 (443 usate dal modello), ESCO_OCCUPAZIONE 155, INDICATORE_DATASTORE 1.196, NACE_2_1 14.

## Cataloghi contro uso di RTL (m01, m02, m05)

| catalogo | comuni | di RTL | usati da RTL | nel perimetro |
|---|---|---|---|---|
| competenze | 14.003 | 29 | 292 (290 comuni) | 277 delle 290 comuni |
| ruoli professionali | 176 | 0 | 51 | profilo RTL 142; 0 usati fuori profilo |
| moduli formativi | 77 | 45 | - | - |
| percorsi formativi | 0 | 50 (66 in tutto con HEURESYS) | - | - |
| percorsi di carriera | 0 | 15 | - | - |
| indicatori | 233 | 327 | - | - |
| occupazioni ESCO con vettore | 3.045 | - | - | 155 |

Le 13 competenze comuni usate da RTL e fuori perimetro: Adattabilità, Analisi dei dati, Gestione del rischio, Gestione del tempo, capacità di negoziazione, conformità al GDPR, gestione della compliance, gestione di database SQL, gestione progetti, pensare in modo analitico, problem solving, regolamentazione della sosta, risolvere problemi.

## Voci di altri settori e ricerche (m03)

Competenze comuni con parole di edilizia, agricoltura, pasticceria, cucina, saldatura, carpenteria, zootecnia, pesca, macelleria e simili: 334, di cui 8 nel perimetro di banca. Ricerca simulata (stessa condizione `ILIKE` di `/v1/skills`) sulle sole voci comuni: «analisi» 76 (29 nel perimetro), «client» 216 (68), «gestion» 211 (79), «rischi» 93 (37), «vendit» 78 (28). Ruoli fuori profilo: fra gli altri cioccolatiere, tostatore di caffè, operatore di reattore nucleare, ingegnere geotermico, tecnico di impianti di biogas.

## Occupazioni proposte (m05)

Stesso ordinamento di `/v1/matching/me/occupations`, primi 10 per ognuna delle 156 persone con profilo: 1.560 proposte, 1.020 nel perimetro. Le più frequenti fuori perimetro: product and services manager 54, data analyst 49, ICT change and configuration manager 49, business service manager 48, project manager 31, financial manager 28.

## Crescita (m04, m05)

Livello di una posizione: fascia (`compensation_band_mid_eur`) e anzianità del ruolo (ENTRY 1 ... EXECUTIVE 5).

| proposta | sale | alla pari | scende | senza misura |
|---|---|---|---|---|
| posizioni compatibili, primi 10 per persona, per fascia (1.560) | 375 | 550 | 564 | 71 |
| stesse, per anzianità del ruolo | 415 | 814 | 331 | 0 |
| passi dei percorsi di carriera di RTL (59) | 10 | 5 | 2 | 42 |
| candidati alla successione (22) | 18 | 2 | 0 | 2 |

I 113 piani di carriera delle persone hanno un percorso ma nessuna posizione bersaglio: non si misurano.

## Censimento dal codice (sola lettura, 7/12)

Lettori di catalogo nell'API e filtro applicato:

- profilo del tenant (`lib/scope/profilo.ts`): `/v1/job-roles` e il matching dei ruoli (`semantic-matching`);
- «comuni più propri»: `/v1/skills` (`skills/repository.ts:66-69`), `skill-aliases`, `skill-taxonomy-edges`, `learning-modules`, `learning-paths`, `career-paths`, `kpi-definitions`, la ricerca delle competenze simili;
- nessun filtro: `skill-categories`, `skill-families`, `job-families`, `occupation-classifications`, `activity-classifications`, `operating-models`, `process-kpi-templates`, il matching delle occupazioni ESCO (`semantic-matching/repository.ts:160-170`), la ricerca per significato `/v1/matching/search`, i moduli formativi di una posizione (`positions/repository.ts:742-745`);
- conteggi del catalogo intero: blocco «Competenze a catalogo» (`dashboard/blocchi.ts:641`), `public-stats`, `analytics/skills-group-share` per la piattaforma.

Cancello di avvio: l'asse del catalogo copre 4 risorse (`job_role`, `blueprint`, `enterprise_typing`, `operating_model`, `lib/scope/gate.ts:71-76`). Il risolutore `lib/scope/perimetro.ts` di ADR-0046 non esiste.

Agenti e assistente: gli strumenti `hrx_*` del gateway leggono con le rotte della persona e ne ereditano i filtri (`agent-gateway/src/mcp-tools.ts:287-317`); l'indice dell'assistente tiene solo ruoli e indicatori propri del tenant (`assistant-knowledge/carica-tenant.ts:176`, `:197`).

Proposte di spostamento senza nessun confronto di fascia, livello o anzianità: matching di posizioni, ruoli e occupazioni (`semantic-matching/repository.ts:228-314`), `/me/career-paths` e `/me/career/target-positions` (`me/repository.ts`), candidati interni (`user-target-positions/service.ts:41`), percorsi e piani di carriera, candidati alla successione (`successor-candidates/service.ts:101`), scenario «la persona si sposta» (`scenari/calcolatori/sotto-vincoli.ts:168-169`, che misura la differenza di criticità). `job_role_seniority_level` è restituito ma non usato per filtrare.

Pagine web con ricerca o liste di scelta sui cataloghi: /skills, /me/skills/self-assessment, /positions/[id] (requisiti), /analytics/skills-graph, /admin/tassonomie, /skill-taxonomy, /job-catalog, /kpis, /admin/catalogo-kpi, /learning (moduli, percorsi, iniziative), /me/learning/catalogue, /career-succession, /me/matching, /recruiting/matching, /me/career/target, /tenants/[id]/enterprise-typing, /tenant-blueprints/[id].

## Il caso di Valentina Conti (m06, m07, 2026-12-08 alle 01:50 UTC)

Posizione «Responsabile della Divisione Risorse Umane e Organizzazione», unità di tipo DIVISION, fascia EX-2 (punto medio 150.000 EUR), ruolo «Direttore Risorse Umane» di anzianità EXECUTIVE, criticità CRITICAL, contratto Dirigente. Sopra di lei: Direttore Generale (EX-1), unica posizione attiva di RTL con fascia superiore alla sua. È candidata alla successione della Direzione Generale con prontezza READY_2_YEARS (gli altri due candidati non si riportano). Competenze richieste dalla Direzione Generale: 15, di cui una (Leadership, EXPERT) posseduta al livello; le altre 14 non risultano fra le sue 9 competenze (4 verificate). Titolare della Direzione Generale in carica dal 2006-08-06. Profilo vettoriale costruito su 8 evidenze. Le dieci occupazioni ESCO di oggi, con il gruppo ISCO: 2519, 1213, 2431, 1219, 1321, 2523, 1219, 1219, 1213, 1330, affinità 65-67%; nessuna è 1212 (direttore delle risorse umane). Nel catalogo le occupazioni ISCO 11 e 12 sono 92, di cui 28 nel perimetro di banca. Tabelle già presenti per prestazione e potenziale: `sys_nine_box_grid`, `sys_talent_scores`, `sys_performance_reviews`.

