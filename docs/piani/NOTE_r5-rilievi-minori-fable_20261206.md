---
dominio: assistente
natura: nota
stato: aperta
aggiornato_il: 2026-12-06
sintesi: Quattro rilievi minori non bloccanti della revisione Fable su R5 (#772), da trattare come follow-up fuori ciclo.
---
# Rilievi minori su R5 (aggiornamento automatico della biblioteca), fuori ciclo

Origine: revisione Fable del diff aggregato dell'onda #770–#773, 2026-12-06. Verdetto: nessun rilievo sostanziale; il rilascio non è bloccato. Questi quattro punti sono follow-up per il thread RAG/R5. Non sono stati verificati con un giro vero di R5: le prove dal vivo sono quelle di A-015 sull'anteprima.

## a. Una famiglia di fonti piattaforma che sparisce toglie tutto senza allarme (bassa)

File: apps/api/src/modules/assistant-knowledge/carica-piattaforma.ts, funzione carica. La guardia ferma solo il corpus del tutto vuoto. Se dopo un rilascio una sola famiglia sparisce (per esempio cambia il formato di ADR_INDEX.md e l'espressione regolare di adr() non combacia più), il giro toglie tutti gli ADR senza allarme. Rientra da solo quando la fonte torna. Proposta: una soglia sulla quota di fonti tolte in un giro (per famiglia), oltre la quale il giro si ferma e scrive l'errore nel diario.

## b. Un PDF illeggibile per un momento viene riscritto senza testo (bassa)

File: apps/api/src/modules/assistant-knowledge/documenti.ts, riga 202 circa. Un PDF momentaneamente illeggibile viene saltato, l'impronta cambia e la fonte è riscritta senza quel testo fino al giro dopo. Il comportamento esisteva già, ma ora succede ogni 15 minuti e i vettori vanno rifatti. Proposta: se la lettura fallisce, tenere la fonte com'è e segnare l'errore nel diario.

## c. Sovrapposizione del giro dei 15 minuti con quello della domenica, e allarme coperto (bassa)

Le due unit sono distinte e la domenica verso le 05:20 possono sovrapporsi al giro dei 15 minuti. Il giro successivo riuscito copre sul cruscotto l'errore del controllo domenicale; resta solo OnFailure. Proposta: un blocco comune (flock) fra le due unit, e un esito della domenica che non venga coperto dal giro dei 15 minuti.

## d. Il diario cresce senza conservazione; dopo un ritorno alla copia precedente i timer falliscono (bassa)

Il diario dei giri cresce di 96 righe al giorno senza una durata di conservazione scritta (regola di Enzo: ogni rito automatico ha la sua conservazione nel proprio script). Dopo un ritorno alla copia precedente (rilascio-copia) i timer restano accesi e falliscono ogni 15 minuti perché lo script non esiste. Proposta: una conservazione del diario (per esempio 30 giorni) nello stesso script, e il ritorno che spegne anche i timer di R5.

## Sospetto non verificato

Di notte, con la VM satura (il job aide), un giro potrebbe superare i 600 secondi. Da misurare prima di cambiare qualcosa.
