---
dominio: qualita-verifica
natura: esito
stato: in-corso
aggiornato_il: 2026-12-07
sintesi: Collaudo B del gruppo DASHBOARD › Azienda (3 pagine, Panoramica e Contesti esclusi) - 145 difetti su 354 verdetti, 22 classi, un criterio nuovo (ET-10).
---

# Collaudo B — gruppo DASHBOARD › Azienda

Esito: le tre pagine del sottogruppo Azienda (Panoramica azienda, Gestione del tenant, Piattaforma) non reggono il giudizio. Su 354 verdetti (3 pagine per 118 criteri) ci sono 145 difetti, 97 criteri rispettati, 67 non applicabili e 45 da verificare sul dato o dal vivo. La causa principale è una sola: le tre pagine sono lo stesso componente generico, che disegna ogni vista per forma (contatori, linea, elenco) senza unità, confronto, andamento, scomposizione, clic e segnali. Perimetro escluso, come da mandato: Panoramica e Contesti, che rifà un altro thread.

Base giudicata: anteprima A-017 (ramo `claude/project-thread-1qxxzy`, commit `6a65465`). Registro completo in `REGISTRO.tsv`, schede in `schede/1-dashboard/azienda.md`.

## Che cosa non va, per classe

1. **Cruscotto generico per forma** (43 righe, tutte e tre le pagine). `vista-cruscotto.tsx` usa StatsCard senza unità, confronto né descrizione, che pure il componente accetta; l'andamento è una linea di 120×32 px senza assi né valori, scalata dal minimo al massimo (156→160 persone sembra un raddoppio); righe e numeri non si aprono su niente. Proposta: un disegno per misura, non per forma, con i grafici veri della Panoramica nuova.
2. **Misure senza valore decisionale e nomi che ingannano** (31 righe). «Copertura delle competenze» elenca le 15 competenze più diffuse, «Andamento delle valutazioni» conta quante valutazioni si chiudono, «Salute del sistema» conta aziende, persone e competenze a catalogo, «Job e corse pianificate» elenca corse passate. Nessuna proiezione, nessun dato sommerso. Proposta: la Panoramica azienda sul modello dei sei riquadri dei Contesti (organico, uscite, continuità, merito, conformità, tempo), con i calcolatori del cockpit.
3. **Nessun segnale degli agenti e nessuna frase di sintesi** (10 righe). Niente fa capire che dietro ci sono agenti. Proposta: la striscia «Che cosa hanno trovato gli agenti» anche qui.
4. **Tre definizioni di persona** (6 righe). «Persone in servizio» (assegnazioni attive), «Utenti» per stato (comprese le utenze di servizio), «Persone attive» (stato dell'utenza): tre numeri che non possono coincidere. Proposta: un solo calcolatore e un solo nome.
5. **Perimetro non detto e mandato di piattaforma senza tenant** (8 righe). Il titolo non dice di chi si parla; per chi non ha il livello TENANT la «Dashboard Azienda» mostra in silenzio la sola sua catena; un PLATFORM_ADMIN su Gestione del tenant vede solo il tenant di piattaforma, contro R5.
6. **Sottogruppo disomogeneo e pagine doppie** (9 righe). Gestione del tenant e Piattaforma sono pagine tecniche dentro DASHBOARD; Piattaforma ripete il tema di «Stato del sistema»; la Panoramica azienda ripete le quattro viste che la Panoramica già mostra. Proposta: tenant e piattaforma in Configurazione › Piattaforma; per la Panoramica azienda decidere con il thread della Panoramica se diventa la sintesi HR completa o se la voce si toglie.
7. **Testi composti dal server** (11 righe): «livello prevalente», «settore», «ondata», date gg/mm/aaaa scritte in italiano dall'API, che restano italiani con l'inglese scelto; colonne con tre dati in una cella.
8. **Minori ma diffusi**: titolo «Dashboard …» diverso dal nome della voce in tutte e tre, voci con la sola prima lettera maiuscola, elenchi troncati a 15 o 30 senza dirlo, vuoti senza motivo, un errore di una vista che fa cadere tutta la pagina, periodi grezzi «2026-11» e «2026-Q3» a video.

## Confronto con il mercato

Workday People Analytics mette in evidenza fattori principali, rischi e opportunità e scrive la storia del dato (pagina prodotto letta il 2026-12-07); SAP SuccessFactors dà all'amministratore un controllo di salute con gravità e correzione proposta. Le nostre pagine mostrano conteggi.

## Da verificare sul dato (B4)

45 verdetti chiedono una misura su RTL o il giro dal vivo: lo stesso 158 in Panoramica azienda, Persone e Contesto Generale; le utenze per stato contro le persone; i livelli di competenza a video; i permessi effettivi di TENANT_ADMIN sul cruscotto Azienda (ADR-0067). Si fanno insieme a quelli degli altri gruppi, in sola lettura.

## Criteri aggiunti alla lista

ET-10 «Il nome dice la misura vera»: il nome di una sezione o di un contatore deve dire ciò che la query calcola davvero. Nasce da «Copertura delle competenze» e «Salute del sistema».
