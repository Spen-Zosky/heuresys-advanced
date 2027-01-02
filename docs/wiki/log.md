# Registro delle operazioni del wiki

Una riga per operazione, in sola aggiunta: data, operazione, che cosa, commit o PR.

| data | operazione | che cosa | dove |
|---|---|---|---|
| 2026-11-25 | ritiro | lotto A4: 299 documenti dei canali ritirati e dei QA di maggio-giugno | PR #483 |
| 2026-11-25 | ritiro | lotto B: 244 piani, specifiche e archivi superati | PR #485 |
| 2026-11-25 | lint | nasce `check_documenti.py` (A1-A5); corretto «Next.js 15» in un prompt di project-atlas | PR #485 |
| 2026-11-25 | ingest | indice degli ADR: stati in parte superati di 0039 e 0040, numeri mai usati, versioni di 0002 e 0007 | PR #485 |
| 2026-11-25 | ingest | nascono le quindici pagine di dominio, l'indice e l'indice analitico | PR #485 |
| 2026-11-25 | lint | nasce il controllo di verità settimanale `scripts/lint-verita.sh` con il timer `heuresys-advanced-lint-verita` (da installare sulla VM); CLAUDE.md ha la sezione Documentazione | PR #485 |
| 2026-11-25 | ingest | voce R7, primo lotto: 43 documenti «da aggiornare» riallineati (README, regole, skill, due diligence sul motore degli agenti, gateway, deploy, CI, curriculum GitHub) | PR del ramo claude/project-thread-5hihsg |
| 2026-11-25 | ingest | voce R7, secondo lotto: 16 documenti «da aggiornare» con la nota «com'è oggi» (storia36, integrazioni, dump, Dependabot, curriculum GitHub, wargame, canale Cowork, RBAC, ASVS, sicurezza, schema, prodotto) | PR #486 |
| 2026-11-25 | ritiro | `db-export.zip` esce dal repo (decisione D3): copia con impronta nel cestino, riga D3 nel registro dei ritiri | PR #486 |
| 2026-11-25 | ritiro | lotto PF: 125 file superati della cartella del progetto spostati nel cestino, registro `_da_eliminare/20261125_riordino/REGISTRO_file-del-progetto.tsv` | cartella del progetto |
| 2026-11-25 | accorpamento | lotti ACC-campioni e ACC-1: 14 documenti «da accorpare» fusi nelle destinazioni e ritirati (wargame 03 nel piano, slice D nel documento unico del runtime di approvazione, linee A/B/C/G nel Ledger §10-bis, triage D-01..D-14 nei chiusi, piano S1047 in `#149`, governance del bundle UX/IX nella checklist di accessibilità); DESIGN_SYSTEM_UI aggiornato sul posto | PR del ramo claude/project-thread-5hihsg |
| 2026-11-25 | accorpamento | lotto ACC-2: i cinque processi 18-22 di FIN_BANKING, copie identiche (cmp) dei modelli U04-U08 del framework universale, escono; restano U04-U08. Dalla cartella del progetto entrano gli strumenti dell'inventario V1 (`docs/kb/analisi/endpoint-orfani/strumenti/`), l'integrabilità e le buone pratiche del mercato (COMPETITIVE_SCORECARD §5-6) e la nota su costi e rischi del gateway (pagina agenti-ia) | PR del ramo claude/project-thread-5hihsg |
| 2026-11-25 | accorpamento | le 8 analisi della storia36 in `docs/kb/storia36/analisi/` e i 18 processi bancari del bootstrap pack in `docs/product/processi-bancari/`, spostati con git mv e con un indice ciascuno; i commenti dei seed storia36 e di verify-storia36.sql puntano alla sede nuova | PR del ramo claude/project-thread-5hihsg |
| 2026-11-26 | ritiro | voce R14: con il sì di Enzo svuotato il cestino del riordino, 662 copie dei repo (identiche a git su `main`) e 204 file della cartella del progetto (sede di oggi o superati); una riga per file in `docs/piani/riordino-documentazione_20261125/REGISTRO_CANCELLAZIONI_R14.tsv` | PR del ramo claude/project-thread-5hihsg |
| 2026-11-29 | ingest | sicurezza-accessi: procedura per chi porta un incarico delicato e lascia l'azienda (prima l'incarico con l'atto a due persone, poi l'utenza); regola di grado estesa alla chiusura delle sessioni e a PLATFORM_ADMIN su PLATFORM_ADMIN | PR del ramo claude/project-thread-jgb0x4 |
| 2027-01-02 | lint | corrette le contraddizioni trovate dai controlli del 30/11, 21/12 e 28/12 (mandati HR dopo ADR-0067, pulsante rosso, token degli agenti, comandi della biblioteca, icone, collaudo del frontend), ricontrollate sul codice; sicurezza-accessi: chi può entrare si controlla a ogni richiesta, e «Togli subito gli accessi» | PR del ramo claude/project-thread-43jy4a |
