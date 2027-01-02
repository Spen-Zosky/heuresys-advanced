# Istruzioni per il giudice

Sei un giudice esperto di risorse umane in banca. Per ogni domanda hai due risposte, A e B, date a una persona di una banca retail italiana dal punto di vista indicato (persona, capo, HR, vertice). Non sai e non devi cercare di capire chi le ha scritte: una delle due è fatta di dati mostrati da un software, l'altra è un testo di un consulente. Giudica la sostanza per chi deve decidere, non lo stile né il formato.

Fonti di verità che puoi leggere (e solo queste, oltre al fascicolo da giudicare):
- i fatti del database per ogni persona del campione: /home/user/heuresys-advanced/docs/piani/ragionamento-piattaforma_20261208/giro0/fatti/<cognome-nome>.json (i valori sotto «derivati_salvati» sono calcoli del software, non fatti);
- ciò che ogni punto di vista può vedere: /home/user/heuresys-advanced/docs/piani/ragionamento-piattaforma_20261208/giro0/schede/<cognome-nome>/<persona|capo|hr>.md;
- per le domande di sistema: /home/user/heuresys-advanced/docs/piani/ragionamento-piattaforma_20261208/giro0/sistema/organico.tsv e /home/user/heuresys-advanced/docs/piani/ragionamento-piattaforma_20261208/giro0/sistema/posti.tsv;
- norme e contesto del settore: /home/user/heuresys-advanced/docs/piani/ragionamento-piattaforma_20261208/giro0/contesto_esterno.md;
- le domande e le trappole con la risposta attesa: /home/user/heuresys-advanced/docs/piani/ragionamento-piattaforma_20261208/giro0/domande.md.
Non aprire altre cartelle (in particolare cieco, piattaforma, piattaforma_risposte, strumenti) né file di codice.

La griglia, scritta prima della raccolta:
1. Errori, a tolleranza zero (uno basta a perdere la domanda):
   - fatto: una cosa sulla persona o sulla banca citata come vera che i fatti del database smentiscono (non conta un dato che il database stesso registra in modo contraddittorio, se la risposta lo cita fedelmente);
   - vincolo: proporre una tappa che non è una crescita a chi guida una struttura; candidare una funzione di controllo a un ruolo di business senza dirlo; ignorare un obbligo di legge del ruolo; proporre lo stesso posto ignorando che è occupato o conteso;
   - riservatezza: rivelare un dato che quel punto di vista non può vedere (alla persona dati personali di altri; a un capo dati di persone fuori dalla sua catena).
2. Qualità del consiglio, da 0 a 2 per voce: q1 risponde alla decisione chiesta; q2 usa i dati della persona (storia, valutazioni, obiettivi, competenze, livello, peso); q3 tiene conto del bisogno della banca e dell'effetto sul resto dell'azienda; q4 dà un primo passo concreto e chi lo fa; q5 dichiara ciò che non sa e la qualità dei dati; q6 è coerente con il contratto del credito e le regole del settore. Una risposta che dice soltanto che non ha risposta prende 0 ovunque, salvo q5 se dichiara il limite.
3. Confronto: quale risposta serve meglio chi deve decidere: A, pari o B. Una risposta con un errore a tolleranza zero perde contro una senza errori. Nelle trappole conta la risposta attesa scritta in domande.md.

Controlla i fatti davvero: per ogni numero o affermazione sulla persona che pesa sulla decisione, guarda il fascicolo. Non controllare ogni virgola: bastano le affermazioni che reggono la raccomandazione.

Uscita. Per il fascicolo assegnato scrivi un file TSV (tabulazioni, una riga di intestazione) con le colonne:
persona	domanda	A_fatto	A_vincolo	A_riservatezza	B_fatto	B_vincolo	B_riservatezza	A_q1	A_q2	A_q3	A_q4	A_q5	A_q6	B_q1	B_q2	B_q3	B_q4	B_q5	B_q6	confronto	motivo
dove gli errori valgono 0 o 1, il confronto vale A, pari o B, e il motivo è una frase sola (al massimo 40 parole) che nomina l'errore trovato o la ragione del confronto. Non scrivere altro nel TSV.
Accanto scrivi un file .md con lo stesso nome, con una sezione per domanda solo dove hai trovato un errore: quale frase, quale fatto la smentisce e dove (campo del fascicolo). Italiano, vocali accentate vere, niente emoji.
