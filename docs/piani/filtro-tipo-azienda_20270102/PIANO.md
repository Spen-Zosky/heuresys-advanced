---
dominio: tassonomie-conoscenza
natura: piano
stato: vivo
aggiornato_il: 2027-01-02
sintesi: Dentro un tenant gli elenchi mostrano solo le voci del suo tipo di azienda (ADR-0046), con la garanzia che nessuna voce già usata sparisca.
---

# Piano: il filtro dei dati per tipo di azienda (2027-01-02)

Stato: **approvato da Enzo il 2027-01-02 alle 12:53 ora di Roma** (punto 3 della proposta sulle cinque PR: «solo dati da banca in RTL: chiudere e rifare la parte che manca»). Parte dalle misure della PR 784 (chiusa) e attua ADR-0046, accettato il 2026-10-23 e mai costruito.

Metro ADR-0063: asse 10 (conoscenza del settore); l'agente legge con le rotte della persona e quindi eredita il filtro.

## 1. Che cosa non si chiude con questo piano

- Il pacchetto che il datastore prepara per RTL ha un perimetro sporco: 155 professioni fra cui «addetto alla cernita di rifiuti», «responsabile della produzione alimentare», «responsabile acquisti nel settore tessile». Si corregge nel datastore; qui non si usa.
- «Regolamentazione della sosta» è davvero fra le competenze di una persona di RTL: il filtro non la nasconde, perché è in uso. Toglierla è una correzione di dati.
- Le categorie di competenze (`skill-categories`) sono sette e generiche (cognitive, tecniche, di guida…): non c'è niente da togliere.

## 2. La misura di partenza (sola lettura in produzione, 2027-01-02)

Query in `misure/`; si rilanciano in sola lettura sulla VM.

| elenco | voci mostrate oggi a RTL | estranee a una banca | già usate da RTL |
|---|---|---|---|
| competenze | 14.003 comuni, 29 proprie | 334 solo fra quelle con parole di edilizia, agricoltura, cucina e simili; la ricerca «vendit» dà 78 voci | 224 (persone, posizioni, divari, prove), 1 estranea |
| professioni ESCO (occupazioni compatibili, ricerca) | 3.045 | la maggior parte | nessuna assegnata a una posizione |
| professioni ISCO e CP 2021 (Tassonomie) | 2.121 | la maggior parte | nessuna |
| attività economiche ATECO e NACE (Tassonomie) | 4.304 | tutte tranne i servizi finanziari | 1 (64.19, la sua) |
| indicatori | 233 comuni, 327 propri | 3 di fabbrica (OEE, difettosità dei prodotti, disponibilità degli impianti) | 25 comuni, nessuna estranea |
| corsi | 77 comuni, 45 propri | 3 (due per la produzione, uno di analisi sensoriale) | 58 comuni, nessuno estraneo |
| famiglie di competenze (pagina Tassonomia) | 77 | 3: «Costruzione», «Lavorare con macchinari e attrezzature specializzate», «Movimentazione e spostamento» | nessuna |
| ruoli professionali | 142 del profilo più 10 propri | 0: già filtrati dal 10 settembre 2026 | tutti dentro |

## 3. La regola

Un tenant vede: le voci del perimetro del suo tipo di azienda, **più quelle che usa già**, più quelle proprie. Il secondo pezzo è la protezione: una voce in uso non può sparire, per costruzione. La piattaforma vede tutto. Un tenant il cui modello non dichiara un perimetro vede come oggi (stato «transitorio» di ADR-0046) e `check_perimetro_tenant.py` lo elenca.

Il perimetro di un tipo di azienda si compone così: le professioni comuni a ogni impresa (direzione, personale, amministrazione, informatica, legale, marketing, segreteria) più quelle del settore; le competenze sono quelle che ESCO chiede a quelle professioni (le essenziali, e le facoltative condivise da almeno due), più lingue, attitudini e competenze trasversali, meno un elenco breve di voci di altri settori. Le competenze comuni che la piattaforma scrive da sé, senza codice ESCO, sono di tutti: una voce nuova si vede subito. Gli elenchi sono in `dati/`. Per un tipo di azienda nuovo il perimetro arriva con il pacchetto del datastore, oppure si aggiunge l'elenco delle sue professioni.

Per gli indicatori, i corsi e le famiglie di competenze, che sono pochi e curati da noi, vale il contrario: una voce è di tutti finché non dichiara il suo settore (`settori` nei metadati).

## 4. Le voci

| id | voce | dove | chi | fatta vuol dire | stato |
|---|---|---|---|---|---|
| F1 | Il perimetro dei due tipi di azienda e le funzioni che lo leggono | `db/migrations/000568_*.sql` | Claude | catena due volte su copia della produzione; zero voci usate fuori | fatta sul ramo, esiti in `ESITI.md` |
| F2 | Il risolutore unico | `apps/api/src/lib/scope/perimetro.ts` | Claude | prova d'integrazione rossa prima, verde dopo | fatta sul ramo, esiti in `ESITI.md` |
| F3 | Competenze: elenco, dettaglio, grafo, sinonimi, archi, simili, ricerca per significato, autovalutazione, divari | moduli `skills`, `skill-aliases`, `skill-taxonomy-edges`, `semantic-matching`, `me`, `learning-gaps` | Claude | come sopra | fatta sul ramo, esiti in `ESITI.md` |
| F4 | Professioni: occupazioni compatibili, ricerca, classificazioni | `semantic-matching`, `occupation-classifications` | Claude | come sopra | fatta sul ramo, esiti in `ESITI.md` |
| F5 | Attività economiche, indicatori, corsi, famiglie di competenze | `activity-classifications`, `kpi-definitions`, `learning-modules`, `skill-families` e chi li sceglie | Claude | come sopra | fatta sul ramo, esiti in `ESITI.md` |
| F6 | Le scritture: una voce fuori perimetro non si aggancia a una posizione o a un'iniziativa | `positions`, `training-initiatives`, `learning-path-steps`, `organization-unit-kpi-templates` | Claude | 422 `FUORI_PERIMETRO` | fatta sul ramo, esiti in `ESITI.md` |
| F7 | Il cancello di avvio: una rotta di catalogo che non dichiara il perimetro non fa partire l'applicazione | `lib/scope/gate.ts` | Claude | prova di mutazione | fatta sul ramo, esiti in `ESITI.md` |
| F8 | La pagina lo dice: una riga sotto il titolo di Competenze e Tassonomie | `apps/web`, testi it/en | Claude | schermata nelle due lingue | fatta sul ramo, esiti in `ESITI.md` |
| F9 | Prova sulla copia della produzione e ramo pronto per l'anteprima | copia usa-e-getta | Claude | esiti in `ESITI.md` | fatta sul ramo, esiti in `ESITI.md` |
| F10 | Anteprima, poi PR, CI, revisione indipendente, rilascio | anteprima della VM | coordinatore, poi Enzo la guarda | Enzo approva | da fare |

## 5. Simulazione

- **Che cosa deve essere vero:** le 126.051 corrispondenze professione-competenza di ESCO sono già in `sys_occupation_skill_requirements`; le attivazioni dei due tenant fissano una versione pubblicata.
- **Chi produce l'effetto:** la migrazione scrive solo righe di `sys_blueprint_content_perimeters` e la chiave `settori` nei metadati di sei voci; nessuna voce di catalogo si cancella o si sposta.
- **Ritorno:** togliere le righe con `origine_dato = 'COMPOSTO'` riporta i tenant allo stato di oggi senza toccare il codice (`db/scripts/perimetro-tipo-azienda-ritorno.sql`).
- **Rischio principale:** nascondere a RTL una voce che usa. Lo escludono la regola (le voci in uso sono sempre dentro) e la post-condizione della migrazione, che si ferma se ne trova una.
- **Rischio secondo:** una ricerca più lenta. Si misura con `EXPLAIN ANALYZE` sulla copia.

## 6. Fuori da questo ciclo

- Gli indicatori comuni hanno doppioni numerati («Tasso di retention clienti 2», «3»…) e i corsi comuni due serie uguali (`CRS-heuresys-*` e `CRS-rtl-bank-*`): non sono estranei a una banca, sono copie.
