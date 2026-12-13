# DB — Il dato regge un ragionamento sulla persona e sul business? (RTL Bank, 8/12/2026)

Analista dati / DB. Tutte le misure sono in sola lettura sulla produzione (`heuresys_advanced`, sessione `default_transaction_read_only=on`), eseguite l'8/12/2026 fra le 01:58 e le 02:40 UTC, sull'intero tenant RTL (`86ba7a65-…`), non su campioni. Popolazione: **158 persone attive** (utente ACTIVE/STANDARD con impiego ACTIVE; altre 16 sono cessate, 9 utenti di servizio). Query in `misure/DB_00…DB_12_*.sql`; ogni numero sotto cita il file che lo produce.

## 0. Tabella di copertura per fonte (DB_03, DB_04, DB_10, DB_11)

«Pers.» = persone attive con almeno un dato; «12m» = con un dato datato negli ultimi 12 mesi.

| Fonte | Tabella | Righe (attivi) | Pers. | 12m | Periodo | Qualità misurata |
|---|---|---|---|---|---|---|
| Assegnazioni di posizione | user_position_assignments | 328 | 158 | 136 | 2005-09 → 2026-11 | 167 su 170 chiuse puntano a posizioni inattive senza fascia |
| Timeline | user_timeline_events | 2.664 | 158 | 158 | 2005 → **2026-04-15** | 0 eventi di cambio posizione; 156 LEVEL_CHANGE tutti del 2026, da «1» (artefatto di migrazione) |
| Storia unità | organization_unit_history | 46 | — | — | — | 30 MOVED, 12 RENAMED; nessun legame con le persone |
| Contratto e livello CCNL | user_contracts | 158 | 158 | — | — | 9 livelli; grappoli di RAL identiche (QD2: 20 persone a 70.000) |
| Cedolini | user_pay_slips | 6.270 | 158 | 158 | 2023-08 → 2026-11 | 153/158 con ≥36 mesi; coerenti con la RAL (158 entro 10%) |
| Fascia della posizione | position_compensation_profiles | 157 su 167 posizioni attive | 156 | — | — | 56 RAL fuori fascia |
| Raccomandazioni di compenso | compensation_recommendations | 116 | 67 | **0** | fino 2025-04 | 116/116 motivazioni vuote |
| Variabile | variable_pay_calculations | 182 | 68 | 49 | fino 2025-12 | — |
| Valutazioni | performance_reviews | 570 | 158 | 158 | 2023 → 2026 H1 | 0/570 legate a un ciclo; piano di sviluppo e aspirazioni vuoti 570/570 |
| Calibrazioni | calibration_discussions | 40 | 37 | **0** | 2025-11/12 | voto calibrato mai riportato sulla valutazione (570/570 NULL) |
| Talent score | talent_scores | 153 | 153 | 153 | una sola foto, 2026-06-03 | importato dal legacy |
| Nine box | vista sys_nine_box_grid | 570 | 158 | — | tutti i periodi insieme | nessun ciclo |
| Obiettivi | goals | 2.189 | 158 | 158 | 2023 → 2026 | 76 titoli distinti; 0 a cascata; pesi <100 in 626/626 persona-anno |
| OKR | okrs | 15 | **0** | 0 | — | proprietario inesistente in 15/15 |
| KPI della persona | kpi_measurements, user_kpi_evidence | 248 | 138 | 106 | 2024-12 → 2025-12 | 9 KPI distinti; 0 misure per posizione o unità |
| Target KPI | kpi_targets | 301 | 158 | 158 | → 2026-12 | — |
| Competenze | user_skills | 1.297 | 158 | 158 | — | 695 «verificate», di cui 341 senza chi e quando |
| Evidenze di competenza | user_skill_evidence | 848 | 156 | 115 | 2024 → 2026-05 | 132 su competenze assenti dal profilo |
| Assessment | assessments | 611 | 156 | **0** | 2025-06 → 2025-12 | — |
| Assessment comportamentali | behavioral_assessments | 465 | 155 | 155 | una sola data | — |
| Feedback 360 | feedback_360_responses | 776 | 158 | **0** | fino 2025-12 | 20 testi distinti; correlazione 0,943 col voto |
| Feedback continuo | continuous_feedback | 472 | 148 | **0** | fino 2025-12 | 19 testi distinti, 11 in inglese |
| Formazione assegnata | user_learning_assignments | 3.061 | 158 | 126 | — | **3.061/3.061 marcate obbligatorie**; 25 scadute non completate |
| Formazione completata | user_learning_evidence | 3.911 | 158 | 158 | → 2026-10 | 2.731 senza assegnazione |
| Certificazioni | user_certifications | 1.125 | 158 | 124 | — | 15 nomi distinti |
| Piani di carriera | user_career_plans | 113 | 57 | 57 | — | nessuna posizione bersaglio |
| Posizioni bersaglio | user_target_positions | 255 | 152 | 152 | — | 17 scendono di fascia (8 approvate) |
| Successione | successor_candidates | 22 | 22 | 22 | — | 11 pool su posizioni critiche |
| Punteggi di prontezza | readiness_scores / succession_scores / succession_readiness_scores | 88 / 88 / 468 | 88 / 88 / 156 | — | — | **nessuno** sulle 22 coppie candidato-posizione reali |
| Mentorship | mentorships | 63 | 22 mentee | **0** | 2025 | 18 ACTIVE con fine già passata |
| Engagement | engagement_survey_responses | 862 | 158 | **0** | fino **2025-01-24** | — |
| Pulse | pulse_checks | 2.833 | 156 | 100 | fino 2026-03 | 2.155 commenti vuoti |
| Assenze | time_off_requests | 2.336 | 158 | 156 | 2023 → 2026-12 | — |
| Rischio di uscita | flight_risk_scores | 158 | 158 | 158 | 2026-12-07 | 143 LOW, 15 MEDIUM, 0 HIGH |
| Predizioni | model_predictions | 468 | 156 | 156 | 2025-12 | PERFORMANCE: valore NULL in 156/156 |
| Segnali degli agenti | agent_signals | 40 | 10 destinatari | 10 | 2026-11/12 | soggetto: 40/40 posizioni, 0 persone |
| Esperienze precedenti | user_professional_experiences | 255 | 139 | — | — | 21 titoli distinti |
| Evidenze della persona | person_evidence_records | 237 | 79 | 66 | — | un solo tipo (ASSESSMENT) |

## 1. Classi di errore concettuale

### DB-01 — Più verità per lo stesso concetto, e nessun arbitro (gravità alta)
**Enunciato.** Prestazione e potenziale, prontezza, rischio di uscita e peso economico esistono in due, tre o quattro tabelle calcolate in modi diversi. Ogni lettore ne sceglie una, così due pagine o due agenti danno sulla stessa persona giudizi opposti.
**Evidenza.**
- *Nine box*: ce ne sono tre. `talent-review/repository.ts:36` legge `talent_scores`, una foto importata dal legacy il 2026-06-03. `cockpit/repository.ts:311` legge le valutazioni dell'«ultimo periodo chiuso», che oggi è il **MID_YEAR 2026 e copre 100 persone su 158**. La vista `sys_nine_box_grid` (migrazione 000065:380) mescola tutti i periodi, 570 righe per 158 persone. Il potenziale scritto contraddice la casella in 94 valutazioni su 570; in 18 è all'estremo opposto (HIGH in casella 1, LOW in casella 3) (DB_06 a). La fascia di talento non segue la casella del 2025: 11 STAR hanno prestazione 2, 15 CORE hanno prestazione 1 (DB_06 c).
- *Rischio di uscita*: sulla stessa persona ci sono tre giudizi. 12 persone sono LOW per `flight_risk_scores` e «high» per `model_predictions` TURNOVER. Altre 10 sono TURNOVER high e GENERIC low_risk (DB_06 f, f2).
- *Prontezza*: quattro tabelle (`successor_candidates`, `readiness_scores`, `succession_scores`, `succession_readiness_scores`), che coprono insiemi di posizioni diversi (88, 88, 29). Nessuna ha un punteggio sulle 22 coppie candidato-posizione reali (DB_09 d2, e).
- *Peso economico*: `positions.position_economic_weight` è valorizzato su 0 delle 167 posizioni attive, il profilo su 6, la tabella dedicata su 5; quest'ultima ha 19 righe su posizioni inattive (DB_08 g, g2).

**Causa radice.** Tabelle nate per moduli diversi, importazioni legacy affiancate ai ricalcoli, nessuna «fonte autorevole» dichiarata per concetto.

### DB-02 — Punteggi che hanno il nome di una cosa e ne misurano un'altra (gravità alta)
**Enunciato.** I punteggi «derivati» non usano i dati che il loro nome promette.
**Evidenza.**
- La *prontezza alla successione* è 0,5 × somiglianza vettoriale + 0,3 KPI + 0,2 anzianità (`insights/service.ts:304,351`). Non c'entrano né i requisiti della posizione né prestazione o potenziale. Risultato: **22 candidati su 22 hanno meno del 50% delle competenze richieste dalla posizione bersaglio al livello**. Dei 5 READY_NOW, 4 sono allo 0% (DB_09 d).
- Lo *skill gap score* è una distanza fra vettori (`service.ts:397`). La correlazione con il gap vero sui requisiti è **0,126** (DB_09 g).
- Il *rischio di uscita* ha fra i fattori `compBandPct`, cioè il percentile della fascia della posizione nel tenant (`insights/repository.ts`, CTE `comp`). Misura quanto è alto il ruolo, non se la persona è pagata poco: eppure 43 persone stanno sotto il minimo di fascia (DB_07 c). L'engagement entra come media di tutte le risposte, senza finestra temporale, e le indagini sono ferme al gennaio 2025. Il punteggio non correla con l'umore dei pulse (−0,194), con i giorni di malattia (0,007) né con la prestazione (−0,014) (DB_11 e).
- Ci sono fonti che sembrano indipendenti e non lo sono. La prestazione del talent score correla **0,968** col voto e il 360 medio **0,943**: la «triangolazione» è il voto ripetuto tre volte (DB_06 d2, DB_11 f).

**Causa radice.** Formule lineari scritte attorno ai dati che c'erano (il vettore del profilo), non attorno alla domanda HR.

### DB-03 — La carriera della persona non si ricostruisce (gravità alta)
**Enunciato.** Il punto di vista soggettivo, «la mia storia, la mia crescita», non ha dati che lo reggano.
**Evidenza.**
- 167 delle 170 assegnazioni chiuse puntano a posizioni inattive e senza fascia: dei passaggi storici di carriera, **169 su 170 non sono misurabili** (sale/scende) (DB_07 h, i).
- La timeline non ha nessun evento di cambio posizione (DB_07 k). I 156 LEVEL_CHANGE sono tutti del 2026 e partono da un livello «1» con RAL 35.000: sono la migrazione al CCNL, non promozioni (DB_12 a, b).
- La data dell'evento HIRE differisce dalla data di assunzione in 80 casi (DB_07 l). 10 assegnazioni attuali cominciano prima dell'assunzione (DB_07 e2).
- La timeline si ferma al 2026-04-15, le assegnazioni arrivano al 2026-11-29 (DB_03).
- Esiste un solo contratto per persona: la storia dei livelli non c'è.

**Causa radice.** La storia36 è stata costruita sulle assegnazioni senza dare alle posizioni storiche fascia e livello, e senza contratti storici.

### DB-04 — Livello CCNL, fascia e retribuzione si contraddicono (gravità alta)
**Evidenza.**
- Fra le coppie di persone in cui la prima ha un livello CCNL più alto della seconda, in **1.149 su 10.199** la prima occupa una fascia più bassa (11%) (DB_07 d).
- Ruoli ENTRY con contratto QD2: 10. Ruoli MID con contratto Dirigente: 2. La fascia PR-1 ospita 9 QD3, la SP-1 ospita 5 QD2 (DB_07 a, b).
- **56 RAL su 156 cadono fuori dalla fascia della posizione**: 43 sotto il minimo, 13 sopra il massimo (DB_07 c).
- Il QD3 più pagato prende meno del 3A4L più pagato (58.500 contro 67.185) (DB_07 c2).
- RAL identiche in serie: 23 3A2L a 38.966, 20 QD2 a 70.000 (DB_11 g).

**Perché pesa.** Per un HR director di banca sono le domande di equità e di trasparenza retributiva (direttiva UE 2023/970). La piattaforma oggi le darebbe risposte fondate su dati incoerenti.

### DB-05 — Requisiti delle posizioni gonfiati, profili sottili: tutti risultano inadeguati (gravità alta)
**Evidenza.**
- **146 persone su 158 hanno meno della metà dei requisiti della propria posizione al livello**, 5 nessuno. In media ogni posizione chiede 17,8 competenze; la persona ne possiede 6,5 e 4,7 al livello richiesto (DB_09 a, a2).
- 64 persone su 82 hanno almeno un gap su una competenza CRITICAL (DB_09 a3).
- 274 competenze possedute non sono richieste dalla posizione (DB_09 b).
- Le verifiche: 341 competenze sono «verificate» senza chi né quando, 113 autodichiarazioni risultano verificate, il 67% delle autodichiarazioni è EXPERT (328 su 488) (DB_04, DB_09 c, c2).

**Conseguenza.** Ogni ragionamento «gap → formazione → carriera» dice a chiunque che è inadeguato al proprio lavoro. È rumore, non consiglio.

### DB-06 — Dati vecchi presentati come attuali (gravità media-alta)
**Evidenza.**
- Nessuna persona ha negli ultimi 12 mesi un dato di engagement (fermo al 2025-01-24), 360, calibrazione, feedback continuo, assessment, mentorship o raccomandazione di compenso (DB_03). I KPI personali si fermano al 2025-12-31; il talent score è una foto unica di giugno.
- 620 obiettivi scaduti risultano ancora IN_PROGRESS (386), ON_TRACK (148) o AT_RISK (86) (DB_10 b).
- 18 mentorship ACTIVE hanno la data di fine già passata (DB_09 h2).

**Causa radice.** Né le tabelle né i lettori portano una validità («as_of», scadenza), e nessuno dichiara che un dato è vecchio.

### DB-07 — La voce della persona è vuota o fatta con lo stampo (gravità alta per il punto di vista soggettivo)
**Evidenza.**
- Piano di sviluppo e aspirazioni di carriera vuoti in **570 valutazioni su 570**; motivazioni delle raccomandazioni di compenso vuote in 116 su 116 (DB_10 a, DB_11 i).
- Testi ripetuti: 1 testo per 40 note di calibrazione, 20 per 776 punti di forza 360, 12 per 570 punti di forza, 11 per 570 commenti del capo (67 di questi in inglese), 76 titoli per 2.189 obiettivi (DB_10 a).

**Conseguenza.** La piattaforma non può sapere che cosa vuole la persona: le sue aspirazioni non sono nei dati.

### DB-08 — Il business non è nel dato (gravità alta)
**Evidenza.**
- Template KPI per unità: **0 su 40 unità**. Misure KPI legate a una posizione: 0 su 248 (DB_08 j, j2).
- Esistono 15 definizioni di KPI di business (raccolta, impieghi, ricavi da cross-selling, crescita AUM), ma si misurano solo 9 KPI, quasi tutti di processo (produttività, qualità, scadenze) (DB_10 c, c2, c3).
- Peso economico su 5-6 posizioni attive su 167. Bonus pool solo a livello di tenant e nessuno per il 2025. Organico pianificato NULL su 17 unità di 40, sotto organico su 14 (DB_08 d, k).
- Ruoli regolamentati (MRT, esponenti, responsabili di funzione di controllo): **nessun attributo**. Solo 4 unità sono marcate come funzione di controllo (DB_08 i).
- Che cosa esiste: la fascia (157 posizioni su 167), la criticità, coerente in quattro fonti (11/11/11/11, DB_08 h2), i riporti diretti e indiretti (ricavabili: 2 posizioni con 9 o più riporti, la Direzione Generale con 166 posizioni sotto), il costo della struttura (ricavabile dai cedolini, 158 persone su 158).

### DB-09 — Obiettivi senza architettura (gravità media-alta)
0 obiettivi a cascata su 2.189. Somma dei pesi sotto 100 in tutte le 626 combinazioni persona-anno. Il voto «raggiungimento obiettivi» non correla con l'avanzamento degli obiettivi (0,061). OKR: 15, tutti con un proprietario inesistente (DB_10 b4, b5; DB_06 l; DB_04).

### DB-10 — Ciclo di valutazione e calibrazione scollegati (gravità media)
Nessuna valutazione è legata a un ciclo; l'unico ciclo, 2026, è DRAFT. Il voto calibrato non è mai scritto sulla valutazione. 15 discussioni dicono «non corretto» e il voto cambia; 5 dicono «corretto» e il voto resta uguale (DB_04, DB_06 e, e2). Il valutatore del 2025 è diverso dal capo attuale in 53 casi su 158 (DB_06 h): da verificare con la storia dei capi.

### DB-11 — Formazione obbligatoria e di sviluppo indistinte (gravità media)
Tutte le 3.061 assegnazioni sono marcate obbligatorie. 2.731 completamenti su 3.911 non hanno un'assegnazione. In banca la formazione regolamentare (antiriciclaggio, IVASS, MiFID) va distinta da quella di sviluppo (DB_04, DB_10 g).

### DB-12 — Gli agenti segnalano posizioni, non persone (gravità media)
40 segnali su 40 hanno come soggetto una posizione e arrivano a 10 destinatari. Le predizioni PERFORMANCE hanno valore NULL in 156 casi su 156. Le previsioni di uscita (`attrition_forecasts`) sono 0 (DB_03, DB_04, DB_10 d).

## 2. Tracce nascoste (non chieste)
- Il **cockpit** calcola il nine box sul MID_YEAR 2026: 100 persone, cioè il 63% della forza, presentato come «ultimo ciclo» (codice `cockpit/repository.ts:311` più la distribuzione dei periodi in DB_04).
- Il rischio di uscita **non ha nessuna persona HIGH**, mentre TURNOVER ne dà 13 e GENERIC 4 (DB_04).
- I 156 LEVEL_CHANGE del 2026 sono un artefatto di migrazione (livello «1», RAL 35.000): letti da un agente, diventano «156 promozioni quest'anno» (DB_12).
- 19 righe di peso economico stanno su posizioni chiuse (DB_08 g2).
- I punteggi di successione coprono 88 e 29 posizioni diverse da quelle dei pool (DB_09 e).
- L'inversione QD3 < 3A4L: il CCNL credito pone i quadri sopra le aree professionali.
- **Una risorsa sottovalutata**: cedolini completi per 36 mesi (153 persone) coerenti con le RAL. Danno costo per unità, traiettoria retributiva vera e compa-ratio, e oggi nessun lettore li usa per la crescita.
- Le 30 righe MOVED della storia delle unità potrebbero spiegare i 53 casi in cui valutatore e capo divergono.

## 3. Il modello di arrivo

Principio: **un concetto, una fonte, una data**. Ogni campo che un agente usa porta `fonte`, `as_of` e `stato` (fresco / vecchio / mancante / incoerente), e l'agente lo dichiara invece di riempire il vuoto.

**Contesto della persona** (`mv_persona_contesto`, una riga per persona, ricalcolata ogni notte), alimentato da viste tematiche:
- `v_persona_ruolo`: posizione, unità, capo (titolare del `reports_to`), fascia (min/mid/max), RAL, **compa-ratio** (RAL/mid) e posizione nella fascia, livello CCNL con il suo rango (3A1L=1 … Dirigente=9), anzianità del ruolo, criticità, riporti diretti e indiretti. Anzianità aziendale dalla `hire_date`, nel ruolo dall'inizio dell'assegnazione, nel livello dal contratto. Fonti: assignments, positions, compensation_profiles/bands, contracts, employment, job_roles.
- `v_persona_traiettoria`: sequenza delle assegnazioni con fascia e livello *al tempo* (serve una fotografia della fascia sull'assegnazione), mosse classificate (promozione / laterale / discesa), andamento della RAL da `user_pay_slips` (36 mesi).
- `v_persona_prestazione` per ciclo chiuso: voto calibrato vero, raggiungimento pesato degli obiettivi, KPI misurato contro target, casella nine box con **una sola regola**, tendenza su tre cicli.
- `v_persona_competenze`: per ogni requisito *essenziale* della posizione attuale e di quella bersaglio, livello richiesto e posseduto, numero e data delle evidenze, chi ha verificato, gap.
- `v_persona_sviluppo`: formazione regolamentare (in regola o scaduta), sviluppo, certificazioni con scadenza, mentorship in corso.
- `v_persona_aspirazioni`: aspirazioni, mobilità, bersagli con lo stato della revisione. **Oggi è vuota.**
- `v_persona_rischio`: un solo rischio di uscita, con fattori recenti (pulse e engagement degli ultimi 12 mesi, compa-ratio, tempo dall'ultima mossa).

**Contesto di business**:
- `v_unita_peso`: titolare del vertice, organico reale / pianificato / budget, riporti, costo a 12 mesi (cedolini), KPI di business per unità (raccolta, impieghi, margine, NPL, clientela) target contro consuntivo, funzione di controllo.
- `v_posizione_peso`: fascia, peso economico (una sola fonte), criticità, copertura della successione con prontezza *basata sul gap*, ruolo regolamentato (MRT, funzione di controllo, esponente), quota del peso dell'unità.
- `v_persona_peso`: peso della posizione × prestazione × rarità delle competenze critiche nel tenant × dipendenza della successione (la persona è l'unico READY_NOW di un ruolo critico?).

**Guardie** (SQL in CI, sullo stile di `v_orphan_position_assignments`): ogni incrocio di questo rapporto diventa una vista `v_incoerenza_*` il cui conteggio va portato a 0 o dichiarato.

## 4. Che cosa serve, in ondate

**Onda 1 — Codice, senza dati nuovi**
1. Una sola regola per il nine box (ultimo ciclo annuale chiuso).
2. Le valutazioni legate ai cicli e il voto calibrato scritto sulla valutazione.
3. Prontezza e skill gap ricalcolati sui requisiti e sulla prestazione, non sul coseno.
4. `compBandPct` sostituito dal compa-ratio.
5. Finestra di 12 mesi sull'engagement.
6. Un solo rischio di uscita: le predizioni duplicate marcate come derivate o ritirate.
7. Timeline: eventi di cambio posizione ricavati dalle assegnazioni; LEVEL_CHANGE di migrazione marcati.
8. Obiettivi scaduti chiusi o dichiarati vecchi.
9. Agenti con soggetto persona.
10. `as_of` esposto da ogni lettore.

**Onda 2 — Dati RTL da completare (priorità)**
- **Alta**:
  - fascia e livello sulle 167 posizioni storiche, o fotografia della fascia sulle assegnazioni;
  - contratti storici coerenti con i cedolini;
  - RAL dentro fascia o eccezione motivata (56 casi);
  - requisiti ridotti a 5-8 essenziali per posizione;
  - aspirazioni e piano di sviluppo per le 158 persone;
  - KPI di business per filiale e direzione su 36 mesi;
  - peso economico sulle 167 posizioni;
  - marcatori MRT e funzioni chiave.
- **Media**:
  - obiettivi a cascata con pesi a 100;
  - engagement 2025-2026;
  - formazione regolamentare separata da quella di sviluppo;
  - metadati di verifica delle competenze;
  - organico pianificato sulle 40 unità.
- **Bassa**: testi a stampo sostituiti, commenti in inglese tradotti.

**Onda 3 — Materializzazione e contratto degli agenti**
- `mv_persona_contesto` e `v_*_peso` come sola porta di lettura per assistente e Capi agente (ADR-0063).
- Ogni affermazione cita campo, fonte e data.
- Le guardie `v_incoerenza_*` nel controllo di salute del lunedì.
