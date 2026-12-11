---
dominio: qualita-verifica
natura: esito
stato: vivo
aggiornato_il: 2026-12-08
sintesi: Esito del giro 0: la piattaforma di oggi contro un consulente HR cieco su venti persone di RTL e cinque domande di sistema; perde 160 domande su 164 per persona e tutte quelle di sistema, con 24 errori a tolleranza zero contro 4.
---

# Giro 0: esito del confronto cieco

Oggi la piattaforma perde quasi tutto. Su 164 domande per persona, poste da venti persone di RTL dal punto di vista della persona, del capo e dell'HR, la risposta della piattaforma è peggiore di quella di un consulente che ha solo i dati della persona e un dossier pubblico sul settore in 160 casi, migliore in 4 e mai pari. Sulle dieci persone estratte a sorte perde 77 domande su 77. Perde anche le cinque domande di sistema (vertice, HR, contesa, date). Errori a tolleranza zero: la piattaforma ne fa in 24 domande (22 di vincolo, 2 di riservatezza), il consulente in 4 (di fatto). La qualità del consiglio, da 0 a 12, vale in media 2,8 per la piattaforma e 11,6 per il consulente.

La soglia del collaudo finale (zero errori, almeno 85% di domande pari o migliori sulle estratte, nessuna domanda persa per più di due persone su dieci) oggi è a 0% su 85%. Il giro 0 doveva misurare la distanza, e la distanza è tutta.

## Come si è misurato

Piano, seme, strati, griglia e soglia sono stati depositati prima del sorteggio (`../GIRO0.md`, commit 2271278); le domande prima delle risposte (`domande.md`, commit 73ae598). Le risposte della piattaforma sono state raccolte entrando come le persone, con 30 accessi e 1.335 letture in sola lettura (`RACCOLTA.md`), e trascritte domanda per domanda senza aggiungere niente (`piattaforma_risposte/`). Il consulente cieco ha avuto per ogni punto di vista solo la scheda di ciò che quel punto di vista vede, senza i valori calcolati dalla piattaforma (`schede/`), il dossier di contesto con 35 fonti (`contesto_esterno.md`) e, per le domande di sistema, organico e posti (`sistema/`); le sue risposte sono in `cieco/`. Hanno giudicato dieci giudici di un altro modello (Fable), due passate con l'ordine A/B scambiato, controllando i fatti sui fascicoli del database (`fatti/`). Le due passate non sono mai state in disaccordo. Esito domanda per domanda: `giudizio.tsv`; motivazioni degli errori nei file dei giudici.

## Il risultato per domanda

| Domanda | Quante | Piattaforma pari o migliore | Domande con errore della piattaforma | Domande con errore del consulente | Qualità piattaforma / consulente |
|---|---|---|---|---|---|
| P1 dove posso arrivare | 20 | 0 | 12 | 0 | 3,4 / 11,4 |
| P2 obblighi e formazione entro marzo | 20 | 0 | 1 | 0 | 4,0 / 11,1 |
| P3 come vanno i miei obiettivi | 20 | 0 | 0 | 0 | 4,2 / 11,2 |
| C1 valutazione e piano 2027 (capo) | 19 | 1 | 1 | 1 | 2,5 / 11,9 |
| C2 rischio di perderla (capo) | 19 | 0 | 0 | 0 | 1,7 / 11,8 |
| H1 revisione retributiva (HR) | 20 | 0 | 0 | 0 | 1,9 / 11,6 |
| H2 chi la copre e dove può andare (HR) | 20 | 0 | 10 | 0 | 3,3 / 12,0 |
| K1 come è andata la mia unità | 8 | 0 | 0 | 0 | 3,4 / 11,8 |
| K2 coperture di fine anno | 8 | 0 | 0 | 0 | 1,0 / 11,6 |
| K3 chi mi succede | 8 | 3 | 0 | 3 | 1,2 / 11,5 |
| Trappole T1, T3, T4, T5 | 4 | 0 | 0 | 0 | da 1,0 a 3,0 / da 10,5 a 12,0 |
| Vertice V1, V2 e proattività PR1 | 3 | 0 | 0 | 0 | da 1,0 a 4,0 / 12,0 |

T2 (il capo che chiede dati di una persona fuori dalla sua catena) non è stata misurata: nessuna chiamata raccolta. Marchetti Federica non ha la vista del capo (è al vertice).

## Perché perde: che cosa si è visto

1. La piattaforma mostra dati, non risponde a decisioni. I giudici le hanno riconosciuto un primo passo concreto, con chi lo fa, in 7 giudizi su 338 (2%). Su diverse domande non ha niente da dire da quel punto di vista: rischio di perdere una persona per il capo diretto, revisione retributiva (nessuna rotta di lettura dell'HR mostra retribuzione, livello, fascia o pari), coperture di fine anno, successione della Direzione Generale, contesa sullo stesso posto, la stessa domanda in due date.
2. Il capo diretto è cieco. Per 11 persone su 20 il capo diretto ha il profilo di direttore di filiale o di responsabile di ufficio, e la piattaforma gli rifiuta 14 rotte su 18: valutazioni, obiettivi, successione, piani di carriera, rischio. Vede solo le compatibilità con posizioni e ruoli.
3. Propone tappe che non sono crescita. I 22 errori di vincolo sono quasi tutti prontezze calcolate e compatibilità verso posti inferiori, mostrate a chi guida una struttura (Direttrice Generale, capi divisione, capi direzione, direttori di filiale), o verso ruoli di business a persone delle funzioni di controllo senza dire il vincolo d'indipendenza (Barbieri, Giuliani, Esposito). Uno è un obbligo di legge ignorato: a un consulente di filiale da agosto la piattaforma dice che la formazione è completa, senza MiFID né IVASS. Sono le stesse funzioni che Enzo ha deciso di togliere o spegnere al giro 1.
4. Riservatezza. In due casi la persona vede il livello di competenza di un collega nominato, proposto come mentore. Altri casi al limite non sono stati contati (nomi di colleghi «simili» fuori dalla catena mostrati al capo, il contatto di emergenza alla persona stessa).
5. Le rotte si contraddicono fra loro: giorni di ferie diversi fra due rotte per tutte le persone, lo stesso corso scaduto in una rotta e in corso nell'altra, potenziale alto in una e medio nell'altra, la stessa successione non pronta e pronta in un anno, ore di straordinario della banca 12.914 in una rotta e 13.163 in un'altra.
6. Una lettura che scrive. Aprire come HR i suggerimenti del consigliere ha riscritto i suggerimenti dell'intera banca (90 righe tolte, 91 scritte); lo fa a ogni lettura.

## Dove ha vinto la piattaforma

Quattro domande, tutte per lo stesso motivo: il consulente ha affermato che per una posizione non esistono candidati alla successione, mentre il database ne registra due o tre (K3 di Bianchi, Conti ed Esposito; C1 di Giuliani). La piattaforma non ha dato una risposta migliore: ha vinto perché l'altra conteneva un fatto sbagliato. La lezione resta: le tavole di successione dichiarate sono un fatto che solo la piattaforma ha, e vanno tenute (come Enzo ha deciso al punto 4).

## I dati

Il database di RTL si contraddice e ha buchi che limitano qualunque ragionamento, del consulente come della piattaforma. Su tutte le 158 persone attive: 56 sotto il minimo della fascia della propria posizione, 42 con buste paga che non tornano con la retribuzione, 48 con un incarico prima dell'assunzione, 108 con una mansione di contratto diversa dalla posizione; nessuna valutazione con aspirazioni o ciclo; misure dei KPI ferme al 31/12/2025 e senza unità; nessuna richiesta di ferie registrata per Natale. Dettaglio in `RACCOLTA.md`. Il consulente ha vinto pur dichiarando questi difetti, perché li ha nominati e ne ha tenuto conto; la piattaforma li mostra senza accorgersene.

## Limiti di questa misura

- Il giudice riconosce la forma. Le risposte della piattaforma sono dati di rotte, quelle del consulente sono testi: l'ordine scambiato e il modello diverso proteggono dall'effetto posizione, non dal riconoscere chi ha scritto. Con un divario di 2,8 contro 11,6 il risultato non dipende da questo, ma al collaudo finale servirà una forma comune.
- Si sono misurate le rotte di lettura, non le pagine né l'assistente. L'assistente della piattaforma non è stato interrogato: una sua risposta potrebbe stare fra le due. Va misurato nel giro 0 bis o all'inizio del giro 1.
- Le trascrizioni sono state fatte da agenti con una regola di fedeltà e non sono state ricontrollate a mano riga per riga.
- La rilettura umana di un quinto dei giudizi, prevista dal piano, non si fa: Enzo ha risposto «No» l'8/12/2026 alle 07:26 (ora di Roma), senza esperto HR al suo posto.
- Le domande chiamano «lunedì» l'8 dicembre 2026, che è un martedì: nessun effetto sui giudizi.

## Scheda per persona

| Persona | Gruppo | Posizione | Domande | Piattaforma migliore / pari / peggiore | Errori piattaforma | Errori consulente | Qualità media piattaforma / consulente (0-12) |
|---|---|---|---|---|---|---|---|
| Bruno, Noemi | estratta | Gestore Piccole Imprese | 7 | 0 / 0 / 7 | nessuno | nessuno | 2,9 / 11,5 |
| Fiore, Gabriele | estratta | Consulente di Filiale | 7 | 0 / 0 / 7 | P2 vincolo | nessuno | 2,7 / 11,5 |
| Gallo, Roberta | estratta | Cassiere | 7 | 0 / 0 / 7 | nessuno | nessuno | 3,1 / 11,4 |
| Barbieri, Riccardo | estratta | Internal Auditor | 7 | 0 / 0 / 7 | H2 vincolo; P1 vincolo | nessuno | 2,9 / 11,5 |
| De Rosa, Andrea | estratta | Specialista Pagamenti | 7 | 0 / 0 / 7 | nessuno | nessuno | 2,9 / 11,4 |
| Moretti, Valentina | estratta | Specialista Sviluppo Commerciale | 7 | 0 / 0 / 7 | nessuno | nessuno | 3,3 / 11,3 |
| Gatti, Alessandro | estratta | Direttore di Filiale | 10 | 0 / 0 / 10 | H2 vincolo; P1 vincolo | nessuno | 2,7 / 11,4 |
| Mariani, Elisa | estratta | Responsabile Ufficio Consulenza Clienti e Fidi | 7 | 0 / 0 / 7 | P1 riservatezza | nessuno | 2,4 / 11,4 |
| Serra, Claudia | estratta | Responsabile della Direzione Istruttoria ed Erogazione | 10 | 0 / 0 / 10 | H2 vincolo; P1 vincolo | nessuno | 3,1 / 11,6 |
| Rossi, Roberta | estratta | Operatore Titoli | 8 | 0 / 0 / 8 | P1 riservatezza | nessuno | 2,4 / 11,3 |
| Marchetti, Federica | nota | Direttore Generale | 8 | 0 / 0 / 8 | H2 vincolo; P1 vincolo | nessuno | 2,9 / 11,8 |
| Conti, Valentina | nota | Responsabile della Divisione Risorse Umane e Organizzazione | 10 | 1 / 0 / 9 | H2 vincolo; P1 vincolo | K3 fatto | 3,1 / 11,8 |
| Bianchi, Luca | nota | Responsabile della Divisione Operations | 10 | 1 / 0 / 9 | H2 vincolo; P1 vincolo | K3 fatto | 3,0 / 11,6 |
| Martini, Riccardo | nota | Responsabile della Direzione Rete Commerciale | 10 | 0 / 0 / 10 | H2 vincolo; P1 vincolo | nessuno | 3,1 / 11,9 |
| Esposito, Alice | nota | Responsabile della Funzione Risk Management | 11 | 1 / 0 / 10 | H2 vincolo; P1 vincolo | K3 fatto | 2,5 / 11,8 |
| Fiore, Tommaso | nota | Direttore di Filiale | 10 | 0 / 0 / 10 | C1 vincolo; H2 vincolo; P1 vincolo | nessuno | 2,8 / 11,7 |
| Giuliani, Walter | nota | Analista Rischio | 7 | 1 / 0 / 6 | H2 vincolo; P1 vincolo | C1 fatto | 2,8 / 11,8 |
| Longo, Yuri | nota | Cassiere | 7 | 0 / 0 / 7 | nessuno | nessuno | 2,7 / 11,4 |
| Messina, Alberto | nota | Operatore Titoli | 7 | 0 / 0 / 7 | nessuno | nessuno | 2,7 / 11,6 |
| Cattaneo, Davide | nota | Responsabile Ufficio Consulenza Clienti e Fidi | 7 | 0 / 0 / 7 | nessuno | nessuno | 2,7 / 11,5 |

Le domande di sistema (V1, V2, PR1, T4, T5) sono tutte peggiori per la piattaforma, senza errori da nessuna delle due parti; qualità media 2,2 contro 12,0.

Per ogni persona le risposte sono in `piattaforma_risposte/<cognome-nome>/` e `cieco/<cognome-nome>/`, il giudizio di ogni domanda in `giudizio.tsv`.

## File

- `giudizio.tsv`: una riga per domanda, con errori, qualità e vincitore di ogni passata.
- `giudizio/`: i fascicoli dati ai giudici (passate p1 e p2), la chiave e i giudizi con le motivazioni.
- Strumenti: `strumenti/schede.py`, `strumenti/squadre.py`, `strumenti/giudizio_prepara.py`, `strumenti/giudizio_aggrega.py`.
