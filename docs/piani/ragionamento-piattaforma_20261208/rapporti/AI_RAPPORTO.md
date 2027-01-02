---
dominio: ragionamento
natura: rapporto di audit
stato: consegnato
aggiornato_il: 2026-12-08
sintesi: Audit di tutti i punti in cui Heuresys ragiona, classifica, prevede, raccomanda o risponde; quindici classi di errore misurate su RTL; architettura di ragionamento di arrivo coerente con ADR-0063.
---

# AI — Come ragiona oggi la piattaforma, e come deve ragionare

Architetto AI e agenti, 8/12/2026. Codice letto: `heuresys-advanced` (origin/main `23d6863`) e `heuresys-datastore` (`6383c4c`). Misure in sola lettura sulla produzione (tenant RTL Bank `86ba7a65…`). Le query sono `misure/AI_03_motori.sql`, `AI_04_incroci.sql`, `AI_05_contesto.sql`, `AI_06_requisiti.sql` e `AI_07_prontezze.sql`. Questo rapporto non ripete le misure dei thread «coerenza» (perimetro, occupazioni ESCO, posizioni compatibili per fascia) e «Il mio spazio» (`crescita.ts`): le estende ai motori che loro non toccano.

**In una frase.** La piattaforma ha **venti motori che si pronunciano**. Nessuno parte da chi è la persona e da che cosa serve alla banca. Quasi tutti sono regole fisse, o somiglianze fra vettori costruite su meno di dieci competenze. Danno lo stesso esito a quasi tutti, non dicono mai «non so» e non imparano dall'esito. Lo stesso concetto, per esempio la prontezza, ha **quattro verità diverse** a seconda della pagina.

---

## 1. Catalogo dei motori

Legenda delle colonne: **Eq.** = controllo di equità; **Inc.** = incertezza dichiarata; **PdV** = punto di vista (chi guarda); **Etichetta** = che cosa è davvero.

| Motore | Dove | Ingressi reali | Logica | Che cosa ignora | Spiega | Inc. | Eq. | PdV | Etichetta |
|---|---|---|---|---|---|---|---|---|---|
| Matching semantico (occupazioni, posizioni, ruoli, persone simili) | `semantic-matching/repository.ts:136-173, 220-353` | media dei vettori delle competenze con evidenza | coseno, prime N | livello, fonte e data dell'evidenza; fascia (su main); bisogno della banca; vacanze | solo il punteggio | no (evidenceCount senza soglia) | no | la persona, il capo, l'HR, l'agente (`mcp-tools.ts:315-317`) | somiglianza |
| Prontezza calcolata `succession-readiness-v1` | `insights/service.ts:301-368`, `insights/repository.ts:441-505` | coseno 0,5 + KPI medio storico 0,3 + anzianità aziendale 0,2 | le 3 posizioni più vicine per coseno, soglie 85/70/55/40 | piano di successione, fascia, 9-box, valutazioni, requisiti | fattori e pesi | no | sì (quattro quinti) | HR, capo, la persona (`me/repository.ts:568`) | regola lineare |
| Rischio di uscita `flight-risk-v1` | `insights/service.ts:138-226` | anzianità, presenze, KPI, pulse, fascia, giorni dall'ultimo movimento | media pesata, alto da 65 | valutazioni, potenziale, mercato, uscite vere | fattori | no | sì | HR e **la persona stessa** (`me/career/_components/risk-tab.tsx:33`) | regola lineare |
| Divario `skill-gap-v1` | `insights/service.ts:374-407` | coseno con il ruolo attuale 0,7 + **scarsità di evidenze 0,3** | soglie 65/45/25 | requisiti e livelli della posizione | fattori | no | sì | HR | regola lineare |
| Predizioni del legacy | `predictions/*` | valori importati «as-is» | nessuna | tutto | `details` importati | `confidence` importata | no | HR | import non verificato |
| Talenti e 9-box | `talent-review/*` | `sys_talent_scores`, `sys_readiness_scores`, `sys_succession_scores` (giugno 2026) | lettura | aggiornamento | no | no | sì | HR | dato statico |
| Candidati di successione | `successor-candidates/*` | dichiarazione HR | CRUD | — | no | no | no | HR | dichiarazione |
| Divari formativi | `learning-gaps/*` | 270 righe 2025-01…2026-06 | CRUD | ricalcolo | no | no | no | HR | dato statico |
| Carriera, obiettivi, piani | `career-paths`, `user-career-plans`, `user-target-positions` | dichiarazioni | CRUD | — | no | no | no | persona, HR | dichiarazione |
| Calibrazione | `calibration-sessions/*` | sessioni | CRUD | — | no | no | no | HR | dichiarazione |
| Consigliere | `advisor/engine.ts` | VRIO, essenzialità, salute delle unità | 5 regole, priorità `60+30x+10y` | persone, budget, tempi | citazioni verificate | no | no | HR | regola |
| Salute delle unità | `org-health/service.ts:106-135` | 6 dimensioni (una è il rischio di uscita) | composito, poi **terzili relativi** | valore assoluto | dimensioni | copertura | no | HR | regola |
| Maturità delle capacità | `capability-maturity/service.ts` | composito + prontezza calcolata + divario | rubrica L0-L5 | — | gate | no | no | HR | regola su regole |
| Quadro (lenti) | `quadro/lenti.ts` | conteggi | soglie | crescita della persona | titolo | `nonCalcolate` | no | chi guarda | contatori |
| Cockpit | `cockpit/*`, 000528-000530 | aggregati | spie rosso/ambra | — | spia | NON_MISURATO | no | HRMS_MANAGER | regola |
| Segnalatori | 000522, `agent-signals/*` | posizioni e unità | 3 regole notturne | persone | evidenza | no | no | capo, HR | regola chiamata agente |
| Scenari (successione, nel tempo, sotto vincoli) | `scenari/calcolatori/*`, `insights/probabilita.ts` | tavole dichiarate, storia | cascata; Beta di Jeffreys; bootstrap | prontezza calcolata, competenze | opzioni | **sì** (bande al 90%) | sì | HR | calcolo vero |
| Assistente (gateway) + biblioteca RAG | `agent-gateway/src/istruzioni.ts`, `assistant-knowledge/repository.ts:160-205` | letture della persona, RRF parole e vettori | LLM con strumenti, prime 6 | chi è la persona, memoria | fonti | no | lo riferisce | la persona | agente vero |
| Faccette dei processi «dell'agente» | 000510-000512 | attività | CASE SQL | — | criterio | no | n/a | HR | regola chiamata agente |
| Passi del datastore | `datastore/src/passi/*`, `pensatore.ts` | prototipo, web | LLM + validatori strutturali | verifica semantica | fonti o `senzaRiscontro` | `confidenza` solo CCNL | n/a | modello di settore | agente vero |
| Organizzazione ghost | `ghost-units/*`, 000523 | albero delle unità | struttura | — | — | — | — | — | **solo struttura: nessun Capo agente esiste** |

---

## 2. Classi di errore

### AI-01 — La «prontezza» è una somiglianza più l'anzianità, e dice «pronto» a tutti — gravità **alta**
- **Dove.** `insights/repository.ts:441-505`: per ogni persona sceglie le 3 posizioni del tenant più vicine per coseno, senza guardare piano di successione, fascia o livello. Il punteggio è `0,5·coseno + 0,3·KPI medio di sempre + 0,2·anzianità aziendale` (`service.ts:304-308`).
- **Misura (AI_03 M3, AI_04 B).** Su 468 righe, 0 NOT_READY e 0 READY_2_YEARS; 462 righe (98,7%) dicono «pronto ora» o «entro 6 mesi». Solo 146 righe (31%) puntano a una fascia superiore; 140 (30%) **scendono**, 172 restano alla pari.
- **Il caso (AI_04 C).** Valentina Conti, Capo della Divisione HR in fascia EX-2, risulta «pronta in 6 mesi» (77,2) a fare la *Specialista Formazione e Sviluppo* e la *Responsabile dell'Ufficio Sviluppo e Formazione*, cioè posizioni **sotto di lei**. I fattori sono coseno 0,71, KPI 0,83 e anzianità 15,6 anni. Intanto la tavola dichiarata dalla banca la dà READY_2_YEARS per la Direzione Generale.
- **Causa radice.** Si scambia la vicinanza di profilo per prontezza. L'anzianità è usata come merito. I tre fattori comuni a tutte le destinazioni (KPI, anzianità) schiacciano la differenza.

### AI-02 — Quattro verità sulla prontezza, due sul rischio di uscita — **alta**
- **Misura (AI_03 M3b-M3c, AI_07, AI_04 A).**
  - Prontezza: tavole dichiarate 22 righe; calcolata ogni notte 468 righe; `sys_readiness_scores` 88 e `sys_succession_scores` 88, ferme al 2026-06-03; in più il modello importato «Prontezza alla promozione».
  - Delle 468 righe calcolate solo 6 coincidono con una candidatura dichiarata, e **5 su 6 discordano**.
  - Gli scenari usano le dichiarate (`scenari/repository.ts:103`); insights, `/me` e capability-maturity usano le calcolate; talent-review usa quelle di giugno. La stessa domanda ha quindi risposte diverse fra pagina, assistente e scenario.
- **Rischio di uscita.** Le predizioni legacy TURNOVER e la regola concordano su 88 persone su 156 (56%). Dei 13 «alto» del legacy, 12 sono «basso» per la regola.
- **Causa.** Ogni modulo si è costruito la sua tabella; manca una definizione unica (lo stesso difetto che `lib/posizioni-critiche.ts` ha già corretto per un concetto solo).

### AI-03 — Il profilo della persona è una media di 2-8 parole — **alta**
- **Dove.** `semantic-matching/repository.ts:136-153`: `avg(embedding)` sulle competenze distinte, senza peso per livello, fonte o data.
- **Misura (AI_03 M1, AI_05 N, AI_06 S).**
  - 156 profili su 156 nascono da meno di 10 competenze: mediana 5, massimo 8, e 11 profili ne hanno meno di 5. Altre 11 persone attive non hanno un profilo.
  - Le evidenze sono per il 64% autovalutazioni (541 su 848) e per il 77% «EXPERT» (653 su 848).
  - Una posizione richiede in media 17,8 competenze, e la persona ne ha evidenziate 3,4. **37 persone non hanno evidenza di nessuna delle competenze del proprio ruolo**.
- **Causa.** Ogni percentuale di affinità, di prontezza e di divario poggia su un campione che non regge, e nessun motore ha una soglia sotto la quale risponde «non so». Il thread coerenza lo ha visto su Conti (8 evidenze); vale per tutti.

### AI-04 — Il divario misura l'assenza di dati, non di competenze — **media**
- **Dove.** `insights/service.ts:374-382`: il 30% del peso va alla «scarsità di evidenze», con un tetto a 12 competenze.
- **Misura (AI_03 M4-M4b).** Il contributo medio della scarsità è 16,4 punti su 39,6 (41%). Esito: 142 MINOR, 14 MODERATE, 0 ALIGNED, 0 MAJOR. Il motore non confronta i requisiti della posizione con il loro livello, eppure la tabella `sys_position_skill_requirements` (con `required_proficiency`, `weight`, `criticality`) c'è.

### AI-05 — Regole che danno lo stesso esito a tutti, o che non possono scattare — **alta**
- **Rischio di uscita (AI_03 M2).** 0 persone «alto» su 158; il massimo è 46,2 contro una soglia di 65. Con quei pesi e quei dati lo stato «alto» è irraggiungibile.
- **Prontezza.** 98,7% favorevole (AI-01).
- **Salute delle unità.** È per terzili relativi (`org-health/service.ts:135`): un terzo delle unità è sempre «in ritardo», anche se tutte stanno bene. Il consigliere ne fa 12 raccomandazioni «intervieni» (AI_03 M7).
- **Equità degli scenari (AI_04 D).** 12 controlli su 12 sono DATI_INSUFFICIENTI.

### AI-06 — L'equità è dichiarata, ma è verde per costruzione — **alta** (AI Act, Allegato III)
- **Dove la si dichiara.** In tre letture di insights, in talent-review e negli scenari (grep di `dichiaraEquita`).
- **Dove manca.** Persone simili, posizioni per i responsabili, candidati di successione, consigliere, segnalatori, carriera, matching per la selezione.
- **Tre difetti di metodo.**
  - `valuta.ts:166`: con DATI_INSUFFICIENTI la proposta resta `raccomandabile: true`.
  - La popolazione è ciò che vede chi guarda: per un capo con 8 persone non c'è quasi mai un gruppo di 5, quindi esce sempre «insufficiente».
  - Su un motore che dà esito favorevole al 98,7%, la regola dei quattro quinti passa per definizione. Il controllo certifica un motore che non distingue nessuno.
- L'anzianità è dichiarata «vicina all'età» (`valuta.ts:39`) ma resta nei pesi (0,15 nel rischio, 0,20 nella prontezza).

### AI-07 — Nessuna previsione vera; quella che si mostra è importata e scaduta — **alta**
- **Misura (AI_03 M5).** Ci sono 468 predizioni del 2025-12-12, di cui 312 con validità scaduta. Sono mostrate «as-is» (`predictions/repository.ts:1-7`) insieme a metriche dichiarate da un modello che non esiste nel codice (`random_forest`, AUC 0,91).
- **Che cosa manca.** Nessun motore prevede quando una posizione si libera o quando la persona sarà pronta. Il metodo serio c'è (Jeffreys e bootstrap in `insights/probabilita.ts`), ma lo usano solo gli scenari.
- **Nessuna prova a posteriori.** Ci sono 16 uscite nella storia di RTL (AI_04 G), ma la regola di rischio non è mai stata confrontata con esse.

### AI-08 — Nessuna memoria e nessun contesto della persona — **alta**
- **Il prompt.** Le istruzioni dell'assistente (`istruzioni.ts:11-60`) non dicono chi è la persona collegata: ruolo, fascia, livello, storia, obiettivi.
- **La memoria.** Non esiste una tabella di memoria per persona: ADR-0063 D7 non è attuato.
- **La storia di valutazione.** Il 9-box ha in media 3,6 cicli per persona (158 persone), ma nessun motore di proposta usa questa traiettoria. Le valutazioni entrano solo in org-health e talent-review come lettura.

### AI-09 — Il punto di vista sbagliato — **alta**
- **`/me` sull'interessata.** `/me` mostra alla persona il suo «rischio di uscita» con punteggio e banda (`risk-tab.tsx:33-39`): un giudizio da HR, senza leva per lei. Mostra anche la prontezza per posizioni dei suoi sottoposti (AI-01).
- **Le lenti personali** del quadro (`lenti.ts:601-680`) sono quattro contatori amministrativi (ferie, obiettivi scaduti, corsi, richieste): nessuna parla di crescita.
- **Segnali.** Tutti e 40 riguardano posizioni e vanno a capi e HR (AI_05 Q); nessuno va a una persona su di sé.
- **L'agente.** Riceve il matching come «le posizioni più vicine al profilo» (`mcp-tools.ts:315`) e lo ripete come consiglio di carriera.

### AI-10 — Nessun ciclo di ritorno sulle proposte — **alta**
- **Misura (AI_03 M6, M9, M10; AI_05 K, L).**
  - Segnali: 40, con 0 giudizi «utile/non utile».
  - Faccette proposte dall'«agente»: 284, con 0 decise.
  - Nel registro del valore, 0 decisioni su proposte che riguardano persone (ci sono 352 consolidamenti e 4 mandati).
  - Le 9 proposte scartate hanno un motivo che nessuno rilegge.
  - Il registro delle domande dell'assistente ha 4 righe e 0 proposte alla biblioteca.
- **Che cosa manca.** Nessuna proposta ha un identificativo che segua l'esito: se la persona si è mossa, se è uscita, se il suggerimento era giusto.

### AI-11 — Regole chiamate agenti, e un'organizzazione ghost senza agenti — **media**
- **Regole chiamate agenti.** 284 faccette con fonte `AGENTE` sono `CASE` SQL (000510:66-75). Il consigliere e i segnalatori sono regole. ADR-0063 D9 lo vieta e non è ancora attuato.
- **Ghost senza agenti.** Le 15 unità ghost non hanno istruzioni né batterie di prove (nessun riferimento nel gateway). Esiste un solo agente, `assistente-hr`: 100 conversazioni di 5 persone (AI_05 M).

### AI-12 — La freschezza non è dichiarata — **media**
- **Misura.** Punteggi di talento, `sys_readiness_scores` e `sys_succession_scores` sono fermi al 2026-06-03. I divari formativi vanno dal 2025-01 al 2026-06. Le predizioni sono del 2025-12 (AI_03 M8, AI_04 I, AI_07).
- **Il difetto.** Le pagine li mostrano accanto a calcoli di ieri, senza età.

### AI-13 — La biblioteca dell'assistente non sa dire «non so» — **media**
- **Dove.** `assistant-knowledge/repository.ts:187-205`: restituisce sempre le prime 6 per fusione di rango, senza soglia di pertinenza.
- **Il difetto.** Il punteggio non arriva al modello, quindi il modello riceve sei pezzi anche quando la domanda non ha risposta in biblioteca.

### AI-14 — Regole costruite su regole — **media**
- **La catena.** La salute delle unità usa il rischio di uscita come dimensione (`org-health/repository.ts:139`). La maturità usa come cancelli la prontezza calcolata e il divario. Il consigliere usa i terzili della salute.
- **L'effetto.** L'errore di AI-01, AI-04 e AI-05 sale di tre piani e arriva al cruscotto del Direttore HR come «raccomandazione».

### AI-15 — Datastore: generazione validata nella forma, non nel merito — **bassa**
- **Dove.** `passi/pensatore.ts` e i validatori di `passo_carriere.ts:65` controllano la struttura (ruoli esistenti, categoria che non scende), non le fasce.
- **Misura (non rimisurata qui).** Gli elementi senza riscontro entrano come WARNING. Secondo `esecuzione/_misure/PIANO034_V0_MATRICE_COPERTURA.md` sono: carriere 9, indicatori 72, obiettivi 43.
- **Che cosa è già fatto bene.** La criticità dei ruoli è una regola dichiarata (`passo_criticita.ts`), e l'assenza di fonte si dichiara.

---

## 3. Le tracce nascoste (non chieste)

1. **La prontezza «al ribasso».** Il motore che alimenta la pagina personale e la maturità dichiara pronte le persone per posizioni sotto la loro, comprese quelle dei loro sottoposti (140 righe).
2. **Lo stato «alto rischio» è irraggiungibile**, eppure il controllo di equità sul rischio esce «superato».
3. **Le metriche di un modello inesistente** (AUC 0,91) sono mostrate come proprietà del prodotto.
4. **37 titolari non hanno evidenza di nessuna competenza del loro ruolo.** Il problema non è il motore, è il dato da cui ogni motore parte.
5. **Due esiti veri non sono mai usati per misurare le previsioni**: le 16 uscite e i 352 consolidamenti decisi.
6. **La persona vede il proprio rischio di uscita.** In una banca è uno strumento del capo e dell'HR. Sotto l'AI Act, Allegato III, è una profilazione che va spiegata (L. 132/2025, art. 11) prima di mostrarla all'interessato.
7. **Le stelle non coincidono fra le fonti.** Fra i 40 «STAR» del punteggio di talento di giugno, solo 5 sono «Star» nell'ultimo 9-box; 6 sono «Workhorse» (AI_04 H).

---

## 4. Il modello di arrivo: un solo modo di ragionare

### 4.1 Un contesto unico — `lib/ragionamento/contesto.ts`

Ogni motore riceve lo stesso oggetto. Lo costruisce un solo modulo, che riusa il risolutore del perimetro del thread coerenza (`lib/scope/perimetro.ts`) e il giudizio di crescita del thread «Il mio spazio» (`lib/carriera/crescita.ts`), senza ricopiarli.

- **Osservatore**: chi guarda, il suo mandato, la catena che dirige, il suo perimetro (ADR-0036, ADR-0040).
- **Soggetto**:
  - dove sta: fascia, livello CCNL, livello del ruolo, se guida una struttura, anzianità nel ruolo;
  - la sua traiettoria: cicli del 9-box, valutazioni, obiettivi raggiunti, KPI recenti;
  - le sue competenze, con livello, fonte, data e copertura rispetto ai requisiti del ruolo;
  - le sue dichiarazioni: obiettivi di carriera, piani, aspirazioni dalle valutazioni comunicate;
  - le candidature dichiarate nelle tavole;
  - la memoria D7: ciò che ha deciso o corretto.
- **Tenant**: settore, profilo e perimetro del datastore, modello di settore.
- **Business**: vacanze e uscite previste, posizioni critiche senza successore, piano dell'organico (000530), budget delle fasce.
- **Sufficienza**: per ogni blocco, quanto dato c'è e di che età. Sotto soglia il blocco vale «non so», non zero.

### 4.2 Una pipeline in dieci passi

Estende il motore in sei passi della proposta coerenza: quei sei sono i passi 3, 4, 5, 6, 8 e 9.

1. **Chi guarda e per chi.** Il passo sceglie la vista: la persona per sé, il capo per la squadra, l'HR per il tenant. Gli avvisi di giudizio (rischio, prontezza altrui) non vanno mai all'interessato senza un'informativa.
2. **Raccogli il contesto (4.1).**
3. **Genera i candidati** dalle fonti del business: ruolo superiore, tavole dichiarate, posizioni che si liberano, critiche scoperte. La somiglianza può solo allargare la lista, mai sceglierla.
4. **Filtra per vincoli duri**: crescita (`crescita.ts`), perimetro, CCNL e preposti, riservatezza (I17-I22).
5. **Valuta con criteri espliciti e versionati.** Copertura dei requisiti con livello e peso; traiettoria di prestazione e potenziale; prontezza dichiarata; distanza in fascia.
6. **Prevedi con l'incertezza**: Jeffreys e bootstrap di `probabilita.ts` per «quando si libera» e «quando è pronta», con banda e metodo.
7. **Controlla equità e riservatezza** sulla popolazione della decisione (il pool, il tenant), non sulla vista di chi guarda.
   - Se l'esito è DATI_INSUFFICIENTI, la proposta esce come informazione e non come raccomandazione.
   - Se il motore dà esito favorevole a oltre il 90% della popolazione, il controllo dichiara «non discrimina» invece di «superato».
8. **Spiega**: criteri, pesi, dati mancanti, età del dato, fonti cliccabili (ADR-0063 D6).
9. **Proponi** da una a tre azioni, ognuna con un identificativo, dal punto di vista del passo 1.
10. **Impara dall'esito.** Ogni proposta ha un esito registrato: accettata o scartata con il motivo. A 90 e 180 giorni si verifica che cosa è successo (si è mosso, è uscito, è pronto). Le versioni dei criteri si promuovono solo con le prove (P23).

### 4.3 Dove vive

- **Libreria condivisa** `apps/api/src/lib/ragionamento/`: contesto, candidati, vincoli, criteri, previsione, spiegazione, esito. Riusa `lib/equita` e `insights/probabilita.ts`.
- **Viste DB uniche**:
  - `sys.v_prontezza_unica`: la dichiarazione HR prevale; il calcolo è un suggerimento con metodo, si vede come tale ed esclude le posizioni non di crescita;
  - `sys.v_rischio_uscita_unico`, con le predizioni legacy marcate «importate, non verificate» o ritirate;
  - `sys.v_contesto_persona`.
- **Registro degli esiti** `sys_proposal_outcomes`: proposta, motore, versione, osservatore, soggetto, esito, verifica a T+90. Si aggancia a `audit.valore_eventi`.
- **L'agente.** Il Capo HR ghost e i suoi specialisti (talenti, competenze, KPI) chiamano le **stesse rotte** (ADR-0040). Non hanno logica propria: aggiungono il ragionamento in linguaggio, il confronto fra opzioni e la memoria per persona. L'assistente riceve all'avvio il contesto 4.1 della persona collegata, ridotto al suo perimetro.

### 4.4 Come si prova: casi d'oro che devono poter fallire (in CI, sulla copia)

| # | Caso | Esito atteso | Oggi |
|---|---|---|---|
| G1 | Conti, prontezza | Direzione Generale, 2 anni, dichiarata; nessuna posizione sotto EX-2 | 3 posizioni sotto o laterali, «6 mesi» |
| G2 | Persona in area professionale | almeno un passo verticale e un orizzontale con beneficio scritto | non misurato |
| G3 | Persona con 2 evidenze | «non so: profilo insufficiente», nessuna percentuale | percentuali |
| G4 | Stessa domanda da pagina, assistente e scenario | stessa prontezza | 4 universi |
| G5 | Rischio di uscita contro le 16 uscite vere (prova a posteriori) | richiamo misurato e dichiarato | mai misurato |
| G6 | Motore distorto apposta sul genere | NON_SUPERATO, non raccomandabile | non provato |
| G7 | Motore che dà tutto favorevole | «non discrimina», non «superato» | «superato» |
| G8 | La persona apre `/me` | nessun proprio punteggio di rischio; una lente di crescita | rischio mostrato |
| G9 | Biblioteca, domanda fuori tema | «non trovo» | 6 pezzi |
| G10 | Proposta accettata | riga di esito e verifica a T+90 | assente |

---

## 5. Che cosa serve, in ondate

- **Ondata 0 — dire la verità (senza migrazioni).**
  - Rinominare come «regola» consigliere, segnalatori, faccette 000510-000512 e i tre punteggi di insights (D9).
  - Dichiarare l'età del dato su ogni giudizio.
  - Mettere una soglia di sufficienza: sotto 10 competenze evidenziate, «non so».
  - In `valuta.ts`, DATI_INSUFFICIENTI diventa non raccomandabile, e si aggiunge il controllo «non discrimina».
  - Nella biblioteca, una soglia di pertinenza e il punteggio passato al modello.
  - Sul rischio di uscita mostrato alla persona serve una decisione di Enzo: è una scelta di prodotto.
- **Ondata 1 — una verità per concetto.**
  - Le viste uniche di prontezza e rischio.
  - Le predizioni legacy ritirate o marcate.
  - `sys_readiness_scores` e `sys_succession_scores` ritirati o ricalcolati.
  - Org-health con soglie assolute e il rango solo come informazione.
- **Ondata 2 — il contesto e la pipeline.**
  - `lib/ragionamento` su `crescita.ts` e sul risolutore del perimetro.
  - Prontezza v2: tavole, requisiti con livello e peso, traiettoria del 9-box, KPI recenti, previsione con banda.
  - Divario v2 sui requisiti, non sulla scarsità.
- **Ondata 3 — equità e ritorno.**
  - Equità sulla popolazione della decisione.
  - Il registro degli esiti e la verifica a T+90.
  - La prova a posteriori del rischio sulle 16 uscite e sulle valutazioni di uscita (000529).
  - Il giudizio «utile/non utile» chiesto nella casella dei segnali.
- **Ondata 4 — gli agenti veri.**
  - Il Capo HR ghost con gli specialisti, la memoria per persona (D7) visibile e cancellabile, il contesto della persona nel prompt.
  - Segnali sulla persona destinati alla persona: crescita, scadenze, proposte.
- **Ondata 5 — la batteria G1-G10 in CI.** Un motore nuovo nasce con i suoi casi d'oro.
- **Nei dati, prima di tutto.**
  - Evidenze verificate (capo, certificazione) e con data.
  - Livelli calibrati: oggi il 77% è «EXPERT».
  - Le 37 persone senza nessuna competenza del proprio ruolo.
  - Le valutazioni di uscita confermate.
  - Le 10 posizioni senza fascia (misura del thread coerenza).
  - Nel datastore, gli elementi `senzaRiscontro` da chiudere prima di entrare nel perimetro di RTL.
- **AI Act.** I motori su promozioni, successione e rischio sono ad alto rischio (Allegato III, punto 4). Questa architettura dà già ciò che serve per la valutazione F6-1 di ADR-0063: registro, sorveglianza umana, misura dell'accuratezza, governo dei dati e informativa.
