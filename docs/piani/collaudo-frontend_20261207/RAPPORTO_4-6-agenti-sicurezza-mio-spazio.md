---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Collaudo B dei gruppi AGENTI E ASSISTENTI, SICUREZZA E CONFORMITÀ e IL MIO SPAZIO (43 pagine) - 1.539 difetti su 6.536 verdetti, quattro rilievi di riservatezza, dodici criteri nuovi (lista a 152).
---

# Collaudo B — gruppi AGENTI E ASSISTENTI, SICUREZZA E CONFORMITÀ, IL MIO SPAZIO

Esito: i tre gruppi non reggono il giudizio, e qui stanno i rilievi più concreti del collaudo, perché toccano la persona singola e i registri di legge. Su 6.536 verdetti (43 pagine per 152 criteri) ci sono 1.539 difetti, 2.045 criteri rispettati, 1.835 non applicabili, 640 da verificare sul dato o dal vivo e 477 rinviati al ripasso finale. Le righe di difetto sono 1.552: 100 gravi, 602 medie, 850 lievi. Nessun difetto bloccante. Le pagine degli agenti non fanno vedere gli agenti; quelle della conformità non conoscono i termini di legge; quelle personali spargono su più voci, con calcoli diversi, le quattro risposte che una persona cerca (quante ferie mi restano, che cosa ho chiesto e a chi, che cosa devo decidere io, che cosa scade).

Base giudicata: anteprima A-017 (ramo `claude/project-thread-1qxxzy`, commit `6a65465`). Registro in `REGISTRO.tsv`; schede in `schede/4-agenti/`, `schede/5-sicurezza/` e `schede/6-mio-spazio/` (lavoro e comunicazioni, profilo e risultati, crescita); cause comuni in `MACROCLASSI.tsv`.

## Da sapere subito: riservatezza (riletto io nel codice)

- **Segnalazioni di illeciti senza azienda.** Una segnalazione nasce con il tenant vuoto per scelta del canale pubblico (`whistleblowing/service.ts:49`) e l'elenco del custode legge tutta la tabella senza filtro (`whistleblowing/repository.ts:85-88`): con due tenant, il custode di uno legge anche le segnalazioni dell'altro. Il conteggio che il quadro degli agenti mostra filtra invece per tenant (`whistleblowing/repository.ts:131-144`), quindi non trova mai niente e può dire «nessuna segnalazione aperta» mentre l'elenco ne ha.
- **Valutazione non comunicata visibile alla persona.** «Le mie valutazioni» mostra solo le valutazioni comunicate (`me/repository.ts:466-471`), ma «Le mie analisi» legge l'ultima valutazione senza quel filtro (`me/repository.ts:675-677`): la persona può vedere un giudizio che il responsabile non le ha ancora consegnato, contro l'eccezione di ADR-0036 §5.
- **Il mandato tecnico cancella i dati personali.** TENANT_ADMIN ha l'esportazione e la cancellazione dei dati personali di chiunque nel tenant (migrazioni 000186 e 000210), mentre a HRMS_MANAGER la cancellazione è stata tolta e data al DPO (000423). ADR-0067 dice che TENANT_ADMIN non ha ruolo sui contenuti HR.
- **La matrice dei ruoli mostra permessi ritirati come concessi.** La pagina legge i legami senza il filtro dei ritiri (`auth/repository.ts:726-733`), che la cache dei permessi applica (`auth/cache-loader.ts:69-70`): per esempio mostra HRMS_MANAGER con la cancellazione dei dati personali, che gli è stata ritirata.
- **Le pagine degli agenti per indirizzo.** Capacità, Accessi e Riepilogo sono chiuse a TENANT_ADMIN nel menu (000538), ma rotte e pagine chiedono un permesso che TENANT_ADMIN ha (000481): aprendo l'indirizzo, il mandato tecnico legge nomi di persone e operazioni fatte per loro conto. Gravità media, perché il menu le nasconde.

## AGENTI E ASSISTENTI (9 pagine, 273 difetti, 28 righe gravi)

È la vetrina della piattaforma agentica, e non fa vedere gli agenti.
1. **Il Capo agente non c'è.** Il Backstage mostra le unità dell'organizzazione ghost, non il Capo di ciascuna con la sua squadra: niente versione, istruzioni, strumenti, prove superate né consumo, che ADR-0063 vuole nella scheda di ogni agente.
2. **Regole chiamate agenti.** «Segnalazioni degli agenti» sono scritte da tre regole con soglie fisse, e il servizio lo dice («qui non pensa nessun modello»); il Consulente organizzativo sta sotto «Assistenti» e dichiara che niente è generato da un modello. ADR-0063 D9: ciò che fa una regola si chiama regola.
3. **Le proposte non hanno un posto dove si confermano.** Gli interventi del cockpit restano «in attesa di conferma» senza un comando che li confermi (la pagina stessa lo dice); le proposte delle conversazioni sono un numero senza rimando.
4. **Le pagine di controllo leggono e non governano.** Nessuna sospende un agente, revoca un accesso o limita una capacità. Dove si decide, si decide male: «Accetta» autorizza la spesa di un agente al primo clic, senza conferma, e il costo in testa sembra un totale ma è la somma delle ultime 100 chiamate, senza periodo.
5. **Nessun giudizio di utilità.** Chi riceve una segnalazione non può dire se è servita (ADR-0063 D7), quindi gli agenti non imparano.

Le pagine più solide: Riepilogo settimanale, Conversazioni con gli agenti e Capacità degli agenti, senza difetti gravi; il Consulente porta le fonti con il valore, al livello del mercato. Il mercato: Workday tiene un registro degli agenti con stato, ciclo di vita, consumo e identità di ciascuno; Microsoft Agent 365 mette in testa le azioni urgenti e permette di bloccare un agente; SAP Joule chiude ogni risposta con le fonti e il ragionamento.

## SICUREZZA E CONFORMITÀ (6 pagine, 247 difetti, 33 righe gravi)

Le pagine elencano configurazioni e non dicono se il tenant è in regola.
1. **Il vigente non è il configurato.** Oltre alla matrice dei ruoli, la pagina del secondo fattore mostra solo la regola del tenant, mentre al login decidono tre interruttori insieme, e non dice chi ha deciso. Lo spegnimento del secondo fattore di RTL è una tua scelta e non è segnato come difetto; il difetto è che la pagina non lo dice.
2. **Nessun termine di legge.** La console delle segnalazioni non ha le scadenze del D.Lgs. 24/2023 (avviso entro 7 giorni, riscontro entro 3 mesi), né l'assegnazione visibile né la storia dei passi. La pagina della privacy non conosce le richieste degli interessati né il loro termine; ha però un'anteprima della cancellazione fatta bene.
3. **Registri che non dicono chi e quando.** Provenienza e righe generate scartano la corsa d'importazione, l'approvatore e la versione: sono tabulati tecnici. Le corse di conservazione dei dati si registrano senza azienda e non si rileggono mai.
4. **La matrice non si legge.** Circa 23 colonne in orizzontale, senza pagine né ricerca; non risponde a «chi può fare X su Y e perché».

La pagina più solida: Registro di provenienza, senza difetti gravi. Il mercato: SAP SuccessFactors ha la ricerca «quale ruolo concede questo permesso su questa persona», il confronto fra utenti, la storia dei cambi di ruolo e il Change Audit; i prodotti dedicati alle segnalazioni (preeco, GlobalSuite) tracciano da sé i termini e avvisano prima della scadenza.

## IL MIO SPAZIO (28 pagine, 1.019 difetti, 39 righe gravi)

1. **Il mio lavoro.** Il saldo ferie ha cinque calcoli diversi, e nessuna pagina mostra quello che il server usa per accettare la richiesta. Una richiesta di ferie in attesa non compare nella pagina delle ferie; la verifica degli agenti la cerca nella tabella sbagliata e conta comunque come fatta. «Le mie approvazioni» mostra le richieste fatte dalla persona, doppione di «Le mie richieste»; le approvazioni da dare stanno nella Posta in arrivo, ricavate dagli avvisi non letti, così chi legge l'avviso o spegne quel tipo di avviso non vede più ciò che deve decidere. Si approva con un clic vedendo il solo titolo, che per le ferie è «Time off VACATION 2026-…». Nessuna pagina mostra una scadenza.
2. **Comunicazioni.** «Le mie notifiche» sono le sole preferenze, lo stesso riquadro che sta in Sicurezza dell'account. I sondaggi chiedono ogni voto da 0 a 10 anche sulle domande a cinque, e non dicono se le risposte sono anonime, anche se l'API lo sa. Sotto le notifiche compare un sottotitolo inglese del componente («RBAC changes · auth events · migrations · last 24h»).
3. **Profilo.** I miei documenti elenca file che non si aprono né si scaricano. Dati personali e IBAN non hanno un passo per chiedere la correzione. Il faldone ha il contenuto dalla A alla Z ma non la forma: capitoli in ordine alfabetico, intestazioni prese dai nomi di colonna, e nasconde alla persona il rischio di uscita che le sue analisi e la sua carriera le mostrano. Sicurezza dell'account promette la protezione a due fattori e non dice che per RTL al login è spenta.
4. **Risultati.** I miei indicatori non dicono se l'indicatore è in linea: niente raggiungimento, verso ignorato, due «obiettivo» di periodi diversi nella stessa riga. Le mie analisi ha la valutazione non comunicata (sopra).
5. **Crescita.** Dieci pagine che non si passano il filo: dalla competenza non si va all'autovalutazione né ai corsi, dal divario non si va ai rimedi, l'obiettivo di carriera si salva e alla persona non torna (lo legge solo il fascicolo aperto da chi gestisce). «Principiante avanzato» nell'autovalutazione è sempre rifiutato dal database. Il «divario» di /me/gaps è una fotografia importata, non la misura che vede l'HR, eppure la notifica dell'HR porta lì. L'«Affinità» delle occupazioni compatibili è una somiglianza fra vettori, non la copertura di competenze che l'aiuto promette. «Rischio di abbandono» è mostrato alla persona come giudizio, contro ADR-0031 che lo vuole in forma da allenatore.
6. **Agenti.** Il quadro sceglie i segnali per prefisso della rotta: tutte le pagine personali mostrano gli stessi avvisi, anche dove non c'entrano.

Le pagine più solide: Le mie richieste (l'unica che dice chi deve decidere), Il mio team, Manuale del dipendente, Le mie posizioni (corretta, ma povera). Il punto originale: mostrare alla persona i propri punteggi con i fattori (ADR-0031) nessun prodotto letto lo fa, ed è un vantaggio se si sistemano forma, verso e riservatezza. Il mercato: Workday raccoglie le cose da fare in una posta unica e mostra al capo saldo e storico di chi chiede ferie; SAP sottrae le ferie in attesa dal disponibile e mette le cose da fare con la scadenza nella Home; Workday Career Hub e SAP Growth Portfolio legano competenza, divario, corso e ruolo obiettivo in un solo percorso e dicono perché un ruolo è raccomandato e quanto si è pronti.

## Cause comuni nei tre gruppi

Le cause sono le stesse dei gruppi precedenti, con pesi diversi: etichette che non dicono il vero (M5, la più estesa nel mio spazio), pagine-inventario (M1, la prima nella conformità), dati calcolati e poi persi o falsati (M6, la prima negli agenti), agenti assenti (M2), sorelle che si ripetono o non si parlano (M4). La riservatezza (M10) pesa poco in numero ma ha le righe più gravi. Le classi nuove di questi gruppi (39) sono in `MACROCLASSI.tsv`.

## Da verificare sul dato (B4)

640 verdetti chiedono una misura, per esempio quante segnalazioni di illeciti hanno il tenant vuoto, quante richieste di ferie in attesa ha RTL, quante utenze di RTL hanno spento gli avvisi di approvazione. Si fanno tutti insieme a fine collaudo, in sola lettura.

## Criteri aggiunti alla lista (da 140 a 152)

VD-15 Vigente è ciò che il server applica. VD-16 Il confronto tiene conto del calendario. VA-18 Ciò che si calcola su di me me lo dice da allenatore. IN-13 Un dovere non dipende da un avviso. AG-11 Gli agenti si governano dalla pagina che li mostra. AG-12 Regola o agente: l'etichetta dice la verità. AG-13 Ogni agente ha la sua scheda. AG-14 I segnali parlano di questa pagina. AG-15 La segnalazione si giudica utile o inutile. RS-08 Ogni riga ha il suo tenant, e ogni lettura lo filtra. RS-09 Lo stesso dato ha la stessa regola ovunque. RS-10 Prima di scrivere si sa chi leggerà. Affinati VA-16 (i termini di legge), TB-10 (un documento si apre) e IN-11 (chi scrive ritrova ciò che ha scritto). I criteri nuovi sono applicati dove il difetto era già registrato (49 verdetti); sulle altre pagine sono rinviati al ripasso finale.

## Controllo delle evidenze

Tutte le citazioni file:riga puntano a righe che esistono (controllo dello strumento del registro). Ho riletto nel codice dodici rilievi gravi: undici reggono, uno l'ho corretto (l'obiettivo di carriera non è «mai riletto»: lo legge il fascicolo aperto da chi gestisce, non la persona). Il giudice della crescita aveva perso il testo delle sue ricerche di mercato: le ho rifatte io su Workday e SAP e ho riscritto il confronto e i dieci verdetti relativi.
