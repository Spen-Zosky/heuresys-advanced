-- Giro 2, onda 2a (Enzo 13/12/2026, decisione 3 dell'8/12): carriera, fasce e livelli di RTL Bank portati allo stato del modello della banca.
-- GENERATO da genera_2a.py a partire da questo modello (2a_carriera_fasce.sql.in) e dalla fotografia dati/*.psv: non si modifica a mano.
-- Regole R1-R5 in genera_2a.py e in LEGGIMI.md. In breve: retribuzioni e livelli non si toccano; ogni posizione, attiva o storica, ha la
-- fascia della sua natura; ogni scarto fra persona e posizione è un'eccezione dichiarata nel contratto; ogni passaggio di incarico ha un
-- movimento e un evento di carriera; nessun incarico comincia prima dell'assunzione e l'evento HIRE porta la data di assunzione.
-- Idempotente: la seconda corsa non cambia niente e non aggiunge righe al giornale.
-- Giornale: staging.rtl_giro2_undo (onda '2a'), una riga per campo cambiato con il valore di prima; ritorno in 2a_ritorno.sql.
-- Guardie prima: fasce del database uguali a quelle del modello, ogni posizione, persona e incarico del modello presente.
-- Guardie dopo: buste paga, retribuzioni dei contratti e numero di incarichi identici a prima.
\set ON_ERROR_STOP on
\set rtl '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
BEGIN;
SET LOCAL TimeZone = 'Europe/Rome';

CREATE TABLE IF NOT EXISTS staging.rtl_giro2_undo (
  salvato_il timestamptz NOT NULL DEFAULT now(),
  onda       text NOT NULL,
  tabella    text NOT NULL,
  chiave     uuid NOT NULL,
  campo      text NOT NULL,
  prima      jsonb,
  dopo       jsonb,
  PRIMARY KEY (onda, tabella, chiave, campo)
);

CREATE TEMP TABLE g2a_fasce(codice text PRIMARY KEY, minimo numeric, massimo numeric) ON COMMIT DROP;
INSERT INTO g2a_fasce VALUES
  ('SP-2', 24000, 34000), ('SP-1', 28000, 42000), ('PR-3', 32000, 50000), ('PR-2', 42000, 65000), ('PR-1', 55000, 82000),
  ('IT-3', 35000, 58000), ('IT-2', 50000, 85000), ('IT-1', 75000, 120000), ('MG-2', 65000, 100000), ('MG-1', 85000, 130000),
  ('EX-2', 120000, 190000), ('EX-1', 180000, 280000);

CREATE TEMP TABLE g2a_pos(codice text PRIMARY KEY, fascia text NOT NULL, natura text NOT NULL, livello_min text NOT NULL, livello_max text NOT NULL) ON COMMIT DROP;
INSERT INTO g2a_pos VALUES
  ('POS-00000288', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000289', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000290', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000291', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000292', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000293', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000294', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000295', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000296', 'IT-2', 'INFORMATICA', '3A3L', 'QD2'),
  ('POS-00000297', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000298', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000299', 'IT-2', 'INFORMATICA', '3A3L', 'QD2'),
  ('POS-00000300', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-00000301', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000302', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000303', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000304', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000305', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000306', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000307', 'IT-2', 'INFORMATICA', '3A3L', 'QD2'),
  ('POS-00000308', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000309', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000310', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000311', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000312', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000313', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000314', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000315', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000316', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000317', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000318', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000319', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000320', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000321', 'EX-1', 'VERTICE', 'Dirigente', 'Dirigente'),
  ('POS-00000322', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000323', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000324', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-00000325', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000326', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000327', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000328', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000329', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000330', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000331', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000332', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000333', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000334', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000335', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000336', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000337', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000338', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000339', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000340', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000341', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000342', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000343', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000344', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000345', 'IT-2', 'INFORMATICA', '3A3L', 'QD2'),
  ('POS-00000345-N88EF', 'IT-2', 'INFORMATICA', '3A3L', 'QD2'),
  ('POS-00000346', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000347', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000348', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000349', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000350', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000351', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000352', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000353', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000354', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000355', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000356', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000357', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000358', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000359', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000360', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000361', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000362', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000363', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000364', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000365', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000366', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000367', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000368', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000369', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000370', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000371', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000372', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000373', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000374', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000375', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000376', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000377', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000378', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000379', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000380', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000381', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000382', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000383', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000384', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000385', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000386', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000387', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000388', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000389', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000390', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000391', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000392', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000393', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000394', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000395', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000396', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000397', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000398', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000399', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000400', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000402', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000403', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000404', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000405', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000406', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000407', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000408', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000409', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000410', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000411', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000412', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000413', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000414', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000415', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000416', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000417', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000420', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000421', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000422', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000423', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000424', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000425', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000426', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000427', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000428', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000429', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000430', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000431', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000432', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000433', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-00000434', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000435', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000436', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-00000437', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000438', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000439', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000440', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-00000441', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-00000442', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000443', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-00000444', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-00000445', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-AUDIT-01', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-AUDIT-02', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-AUDIT-HEAD', 'EX-2', 'FUNZIONE_CONTROLLO', 'Dirigente', 'Dirigente'),
  ('POS-CMD-AREA-BSBG', 'MG-2', 'AREA', 'QD3', 'Dirigente'),
  ('POS-CMD-AREA-MI', 'MG-2', 'AREA', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-AML', 'EX-2', 'FUNZIONE_CONTROLLO', 'Dirigente', 'Dirigente'),
  ('POS-CMD-DIR-BACKOFF', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-BILAN', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-COORD', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-CREDITI', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-HR', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-LEGAL', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-MONIT', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-PAY', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-DIR-RISKM', 'EX-2', 'FUNZIONE_CONTROLLO', 'Dirigente', 'Dirigente'),
  ('POS-CMD-DIV-COMM', 'EX-2', 'DIVISIONE', 'Dirigente', 'Dirigente'),
  ('POS-CMD-FIL-BG-CEN', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-BG-DAL', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-BS-CEN', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-CO-CEN', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-MB-MON', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-MI-CEN', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-MI-PRO', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-MI-SEM', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-MI-SSG', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-FIL-VA-CEN', 'MG-2', 'FILIALE', 'QD3', 'QD4'),
  ('POS-CMD-UFF-CRED-PMI', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-CMD-UFF-CRED-RETAIL', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-CMD-UFF-ORG', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-CMD-UFF-PERS', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-DIR-AUDIT-AUDI-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-AUDIT-AUDI-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-AUDIT-AUDI-3', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-BACKOFF-BKOF-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-BACKOFF-BKOF-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-BACKOFF-BKOF-3', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-BILAN-ANBI-1', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-DIR-BILAN-ANBI-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-BILAN-ANBI-3', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-BILAN-ANBI-91', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-COMPL-SPCM-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-COMPL-SPCM-91', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-COORD-SPCO-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-COORD-SPCO-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-COORD-SPCO-3', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-COORD-SPCO-4', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-INFRA-SIST-1', 'IT-3', 'INFORMATICA', '3A1L', '3A3L'),
  ('POS-DIR-LEGAL-LEGA-1', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-DIR-LEGAL-LEGA-91', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-MONIT-ANMO-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-MONIT-ANMO-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-MONIT-ANMO-91', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-MONIT-RECU-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-MONIT-RECU-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-MONIT-RECU-3', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-MONIT-RECU-91', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-PAY-PAGA-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-PAY-PAGA-2', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-DIR-PAY-PAGA-3', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-RETE-GCPA-1', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-DIR-RETE-SPRE-1', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-DIR-RETE-SPRE-91', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-RETE-SPRE-92', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-RISKM-ANRI-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-RISKM-ANRI-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-DIR-RISKM-RSKM-1', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-DIR-TREAS-ANFI-91', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIR-TREAS-CAMB-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIV-LEGAL-SPCM-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIV-LEGAL-SPCM-91', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIV-MKT-SPMK-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-DIV-MKT-SPMK-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-BG-CEN-CASS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-BG-CEN-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BG-CEN-CASS-3', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BG-CEN-CONS-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-BG-CEN-CONS-1-N7482', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-BG-CEN-CONS-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-BG-CEN-GEST-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-BG-CEN-VICE-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-BG-DAL-CASS-1', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BG-DAL-CASS-2', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-BG-DAL-CONS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-BG-DAL-GEST-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-BG-TELLER-01', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BG-TELLER-02', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BG-TELLER-03', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BS-CEN-CASS-1', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BS-CEN-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BS-CEN-CASS-3', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-BS-CEN-CONS-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-BS-CEN-CONS-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-BS-CEN-GEST-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-BS-CEN-VICE-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-BS-TELLER-01', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BS-TELLER-02', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-BS-TELLER-03', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-CO-CEN-CASS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-CO-CEN-CASS-2', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-CO-CEN-CONS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-CO-CEN-GEST-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-MB-MON-CASS-1', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MB-MON-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MB-MON-CASS-91', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MB-MON-CONS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MB-MON-GEST-1', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-FIL-MI-CEN-CASS-1', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-CEN-CASS-2', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-CEN-CASS-3', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-CEN-CONS-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-CEN-CONS-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-CEN-CONS-9', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-CEN-GEST-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-CEN-VICE-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-PRO-CASS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-PRO-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-PRO-CASS-91', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-PRO-CONS-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-PRO-CONS-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-PRO-GEST-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-PRO-VICE-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-SEM-CASS-1', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SEM-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SEM-CASS-3', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-SEM-CASS-91', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SEM-CONS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-SEM-CONS-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-MI-SEM-GEST-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-FIL-MI-SSG-CASS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-SSG-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SSG-CASS-3', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SSG-CASS-3-N8D2B', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SSG-CASS-91', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-MI-SSG-CONS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-MI-SSG-GEST-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-FIL-VA-CEN-CASS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-VA-CEN-CASS-2', 'SP-1', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-FIL-VA-CEN-CONS-1', 'PR-1', 'UFFICIO_FILIALE', 'QD1', 'QD3'),
  ('POS-FIL-VA-CEN-GEST-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-LEGAL-COMPL-01', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-LEGAL-COUNSEL-01', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-LEGAL-HEAD', 'EX-2', 'FUNZIONE_CONTROLLO', 'Dirigente', 'Dirigente'),
  ('POS-MKT-01', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-MKT-02', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-MKT-HEAD', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-RISKM-HEAD', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-TREAS-FX-01', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-TREAS-FX-02', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-TREAS-HEAD', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('POS-UFF-CRED-PMI-ANCR-1', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-UFF-CRED-PMI-ANCR-2', 'PR-1', 'PROFESSIONALE', '3A3L', 'QD2'),
  ('POS-UFF-CRED-PMI-ANCR-2-N05DC', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-UFF-CRED-PMI-ANCR-3', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-UFF-CRED-PMI-ANCR-4', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-UFF-CRED-RETAIL-ANCR-1', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-UFF-CRED-RETAIL-ANCR-2', 'PR-3', 'PROFESSIONALE', '3A1L', '3A3L'),
  ('POS-UFF-CRED-RETAIL-ANCR-3', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-UFF-ORG-SPFO-1', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-UFF-ORG-SPFO-2', 'PR-2', 'PROFESSIONALE', '3A2L', '3A4L'),
  ('POS-UFF-PERS-ADPE-1', 'PR-3', 'SPORTELLO', '3A1L', '3A2L'),
  ('POS-UFF-PERS-ADPE-2', 'PR-3', 'SPORTELLO', '3A1L', '3A3L'),
  ('POS-bff71948', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('POS-c550cecf', 'MG-2', 'UFFICIO', 'QD2', 'QD4'),
  ('R022', 'MG-2', 'DIREZIONE', 'QD3', 'Dirigente'),
  ('R079', 'PR-3', 'SPORTELLO', '3A1L', '3A2L');

CREATE TEMP TABLE g2a_ecc(user_id uuid PRIMARY KEY, eccezioni jsonb NOT NULL) ON COMMIT DROP;
INSERT INTO g2a_ecc VALUES
  ('28b3232a-2201-4020-9c0c-cb01ad608da6'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello 3A4L è sopra il massimo 3A2L atteso da «Addetto Customer Care e Qualità»: inquadramento ad personam."}, {"codice": "RETRIBUZIONE_SOPRA_FASCIA", "motivo": "La retribuzione annua 61074 euro è sopra il massimo della fascia PR-3 (50000 euro)."}]'::jsonb),
  ('370f670e-776d-4b5f-ab78-73e6fb343e85'::uuid, '[{"codice": "INQUADRAMENTO_INFERIORE_AL_RUOLO", "motivo": "Il livello 3A4L è sotto il minimo QD2 atteso da «Responsabile dell''Ufficio Sviluppo e Formazione»: incarico di responsabilità senza inquadramento corrispondente."}]'::jsonb),
  ('37445bb0-d4d0-4194-ba9a-dab893eea32a'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello QD3 è sopra il massimo QD2 atteso da «Specialista Marketing e Comunicazione»: inquadramento ad personam."}]'::jsonb),
  ('374a3f53-c05a-4bfb-bcbf-27018f82b59e'::uuid, '[{"codice": "RETRIBUZIONE_SOTTO_FASCIA", "motivo": "La retribuzione annua 90000 euro è sotto il minimo della fascia EX-2 (120000 euro)."}]'::jsonb),
  ('39955458-f72f-445e-a967-14805fba750b'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello QD3 è sopra il massimo QD2 atteso da «Specialista Compliance»: inquadramento ad personam."}]'::jsonb),
  ('5bba6e68-9fe8-4005-85ce-72669ad17029'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello 3A3L è sopra il massimo 3A2L atteso da «Cassiere»: inquadramento ad personam."}]'::jsonb),
  ('7202f53e-d7bb-41c4-ba80-094cb65559e3'::uuid, '[{"codice": "INQUADRAMENTO_INFERIORE_AL_RUOLO", "motivo": "Il livello 3A3L è sotto il minimo QD2 atteso da «Responsabile dell''Ufficio Amministrazione del Personale»: incarico di responsabilità senza inquadramento corrispondente."}, {"codice": "RETRIBUZIONE_SOTTO_FASCIA", "motivo": "La retribuzione annua 52458 euro è sotto il minimo della fascia MG-2 (65000 euro)."}]'::jsonb),
  ('905c995a-c9d5-43de-b900-332b15e3af62'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello QD3 è sopra il massimo QD2 atteso da «Specialista Assistenza Clienti e Gestione Reclami»: inquadramento ad personam."}]'::jsonb),
  ('a3d7be7d-f178-4f42-82a2-662982bf7e1e'::uuid, '[{"codice": "RETRIBUZIONE_SOTTO_FASCIA", "motivo": "La retribuzione annua 58500 euro è sotto il minimo della fascia MG-2 (65000 euro)."}]'::jsonb),
  ('ad432f1a-42c3-41e7-a4b2-99c118acc683'::uuid, '[{"codice": "RETRIBUZIONE_SOTTO_FASCIA", "motivo": "La retribuzione annua 88000 euro è sotto il minimo della fascia EX-2 (120000 euro)."}]'::jsonb),
  ('b0f41f94-5b8f-4105-bb00-c73e2072a4bc'::uuid, '[{"codice": "RETRIBUZIONE_SOPRA_FASCIA", "motivo": "La retribuzione annua 101535 euro è sopra il massimo della fascia MG-2 (100000 euro)."}]'::jsonb),
  ('bcee817e-9fce-496e-9cbe-c196950bc2ba'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello 3A3L è sopra il massimo 3A2L atteso da «Cassiere»: inquadramento ad personam."}]'::jsonb),
  ('fb054fde-8abe-4a53-aaf3-18288be82725'::uuid, '[{"codice": "INQUADRAMENTO_SUPERIORE_AL_RUOLO", "motivo": "Il livello 3A3L è sopra il massimo 3A2L atteso da «Cassiere»: inquadramento ad personam."}]'::jsonb);

CREATE TEMP TABLE g2a_mov(assegnazione uuid PRIMARY KEY, persona uuid NOT NULL, data date NOT NULL, movimento text NOT NULL, evento text NOT NULL,
  da_posizione text NOT NULL, a_posizione text NOT NULL, da_fascia text NOT NULL, a_fascia text NOT NULL, testo text NOT NULL) ON COMMIT DROP;
INSERT INTO g2a_mov VALUES
  ('0008afb5-6794-4956-88ca-5d7beccbfcf1'::uuid, '4f22996f-7a39-4a08-88d3-dc4cd5645f35'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000443', 'POS-DIR-RISKM-ANRI-2', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Analista Rischio», nella nuova struttura (fascia PR-2).'),
  ('01eed6a2-932c-4ee6-98a5-8dce361ec391'::uuid, '6b331339-93df-440d-aaf8-9e63ae211a64'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000413', 'POS-FIL-MB-MON-CONS-1', 'PR-1', 'PR-1', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('0380b6ad-fdd2-453c-9a33-9ff6225c8455'::uuid, '4195b1fd-52f0-4386-b547-1bd75a5e185c'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000429', 'POS-FIL-MI-PRO-GEST-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Gestore Piccole Imprese» (fascia PR-1).'),
  ('04767bc1-be67-4d3c-824e-5a6fbf27124d'::uuid, 'a6d75ea5-7733-48a8-86da-b6a7ba30f0db'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000297', 'POS-DIR-BACKOFF-BKOF-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Specialista Back Office» (fascia PR-2).'),
  ('08d0d506-747d-4461-bd1b-79f210740cd7'::uuid, 'b751040f-db7f-4a9c-8e58-eadb356b86a9'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000410', 'POS-FIL-MI-SEM-CASS-2', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('10fadcc3-3010-4c09-bab2-44941a4a58c8'::uuid, '72f6458d-f1f7-43a6-915b-b2eefac29433'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000310', 'POS-FIL-MI-SSG-GEST-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Gestore Piccole Imprese» (fascia PR-2).'),
  ('15386d7a-569e-4b9d-8acb-c545384ffe48'::uuid, 'a04bb1c6-9cba-49fb-bfb5-b75ea52b3f16'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000427', 'POS-FIL-MI-PRO-CONS-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Consulente Clientela» (fascia PR-1).'),
  ('1563f96b-80c8-4b08-9dc6-af86623a32d8'::uuid, 'f174e0d6-0436-4477-85f6-5384d27feacf'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000416', 'POS-UFF-CRED-PMI-ANCR-1', 'PR-1', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-1) a «Analista Crediti» (fascia PR-1).'),
  ('1a6ab6ae-6e3e-4b65-8d3d-be2c2f71b93d'::uuid, '5e9b0769-b901-41ec-b2a6-2837bfecf5cf'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000344', 'POS-CMD-FIL-MI-CEN', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('1bc5989f-4963-4e6e-96a5-d5311280def8'::uuid, 'c4c7e6ed-8079-4b7f-915d-7c93cf024cae'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000409', 'POS-CMD-DIR-MONIT', 'PR-1', 'MG-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Responsabile della Direzione Monitoraggio e Crediti Deteriorati» (fascia MG-2).'),
  ('1bd99578-164c-4081-baf6-01f6a1663786'::uuid, '7202f53e-d7bb-41c4-ba80-094cb65559e3'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000370', 'POS-UFF-PERS-ADPE-1', 'PR-2', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Addetto Amministrazione del Personale» (fascia PR-3).'),
  ('1c3ba72b-8b49-495e-b94f-22c128cb74a7'::uuid, 'f174e0d6-0436-4477-85f6-5384d27feacf'::uuid, DATE '2025-04-18', 'LATERALE', 'ROLE_CHANGE', 'POS-00000439', 'POS-00000416', 'PR-2', 'PR-1', 'Cambio di incarico: da «Consulente Investimenti» (fascia PR-2) a «Analista Rischio» (fascia PR-1).'),
  ('1c8416e0-f306-4e2a-af54-8e734fe9de68'::uuid, '4dd8cca7-6488-42bd-8806-7de55c428fd8'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000352', 'POS-DIR-MONIT-ANMO-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Analista Monitoraggio Crediti» (fascia PR-2).'),
  ('1cfc1717-43bf-443b-8957-13c81d4ac51d'::uuid, '103fc1aa-525b-4282-a372-cd8a3f1cee8b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000330', 'POS-CMD-FIL-MI-SSG', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('1d68dd0c-aec6-4b4c-babf-9a3113c882a9'::uuid, '74994558-9f53-4945-a000-d4fa53961539'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000399', 'POS-UFF-CRED-PMI-ANCR-3', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Analista Crediti» (fascia PR-2).'),
  ('1edac6ed-8e9c-4cc8-9f15-71dfc986ad59'::uuid, '02a32310-621e-4885-9f22-10e9ad84ad5b'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000334', 'POS-FIL-BG-CEN-CASS-1', 'PR-2', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('1f51617a-3627-46bc-8ab3-4fab5e32f6bb'::uuid, '72c5d9ca-d2dd-4a89-bfcc-5df7b0c11413'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000355', 'POS-DIV-MKT-SPMK-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Operatore Titoli» (fascia PR-1) a «Specialista Marketing e Comunicazione» (fascia PR-1).'),
  ('24bf49ca-8615-41b1-9fad-94a80c36dac4'::uuid, 'f2ef1443-7752-4a99-949a-d13e31785cf1'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000396', 'POS-CMD-DIR-RISKM', 'EX-2', 'EX-2', 'Riorganizzazione del 4/8/2026: da «Direttore Rischi» (fascia EX-2) a «Responsabile della Funzione Risk Management» (fascia EX-2).'),
  ('27ebe029-ec97-42b0-9124-dd5c8880c997'::uuid, '618fbe2f-cfea-45c1-9341-786406abb298'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000414', 'POS-DIR-AUDIT-AUDI-1', 'PR-1', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Auditor» (fascia PR-2).'),
  ('292df330-5a95-49bf-b7b3-33e665d2b9bc'::uuid, '5de58008-05dd-4f1b-b46b-48f58a3d4f71'::uuid, DATE '2026-03-18', 'LATERALE', 'ROLE_CHANGE', 'POS-00000433', 'POS-00000382', 'PR-3', 'SP-1', 'Cambio di incarico: da «Analista Finanziario» (fascia PR-3) a «Cassiere» (fascia SP-1).'),
  ('2ca0deb5-9695-4113-9fe0-cc334f468273'::uuid, 'fed84548-dd13-48e8-bdae-17ab70f207d4'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000371', 'POS-DIR-INFRA-SIST-1', 'PR-2', 'IT-3', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Sistemista» (fascia IT-3).'),
  ('2e58f1ef-6fcb-4be0-be7d-3e1b0e587932'::uuid, '6d8cde7b-6e8e-4cd4-a196-d940685ee53a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000293', 'POS-FIL-BG-CEN-CONS-1', 'PR-1', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-1) a «Consulente Clientela» (fascia PR-2).'),
  ('2ea8e5df-1294-446e-81d2-59f2a413cedf'::uuid, 'be86d514-e048-4334-9cb7-759ad17b18fd'::uuid, DATE '2023-07-23', 'LATERALE', 'ROLE_CHANGE', 'POS-00000367', 'POS-00000325', 'PR-1', 'PR-1', 'Cambio di incarico: da «Analista Rischio» (fascia PR-1) a «Specialista Compliance» (fascia PR-1).'),
  ('2fef6f70-da89-4947-b6fc-cddd47ff8f97'::uuid, 'e3db4cba-44f8-4d55-b61b-467246573190'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000318', 'POS-FIL-BS-CEN-VICE-1', 'PR-2', 'PR-1', 'Promozione: da «Specialista Compliance» (fascia PR-2) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('3087c90a-b2d6-4a3d-b9cd-5576eb7f1b3f'::uuid, 'e2e3aaca-3966-4317-ab62-db89eb7b184d'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000375', 'POS-FIL-MI-PRO-CONS-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Consulente Clientela» (fascia PR-1).'),
  ('3287b7aa-50ba-450d-9bd0-4ffb1a3f583b'::uuid, 'e9d7dbe5-6dd6-43a9-b1da-83057c7a801b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000294', 'POS-DIR-MONIT-RECU-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Gestore Recupero Crediti» (fascia PR-1).'),
  ('330ce294-e099-41a6-8ef9-b0532d7b6df8'::uuid, 'ff58929e-7740-4529-b82d-8f3a36ad95cb'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000422', 'POS-FIL-MI-PRO-CASS-2', 'PR-3', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('352d0692-8b5b-4ba0-99e5-e78d11a90f23'::uuid, '37e79435-4ed1-404c-b831-4e62c163fbec'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000430', 'POS-CMD-DIR-BILAN', 'PR-1', 'MG-2', 'Promozione: da «Analista Rischio» (fascia PR-1) a «Responsabile della Direzione Bilancio e Segnalazioni» (fascia MG-2).'),
  ('35d8bc96-2ef8-498b-b96f-aff9f94af17a'::uuid, '7b7370ad-659a-4f26-bec1-48947fba3fab'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000377', 'POS-FIL-MI-PRO-CASS-1', 'PR-3', 'PR-1', 'Promozione: da «Cassiere» (fascia PR-3) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('37fba694-91a4-4075-bb4d-8921cbf16c42'::uuid, '4e4e3982-9466-4e3a-9891-fb7667ad62fc'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000303', 'POS-DIR-PAY-PAGA-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Specialista Pagamenti» (fascia PR-2).'),
  ('396c20e0-f8e1-499d-baa7-f0ad60b19f41'::uuid, 'feeef7b8-aa4e-4d20-bae9-8220d5a5d03b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000407', 'POS-DIR-RETE-SPRE-92', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Specialista Qualità e Supporto Rete» (fascia PR-2).'),
  ('3a010fe6-7b0b-4d9c-a275-759c07122a7d'::uuid, '1381feaf-a63a-47e3-b4bc-ad920b1d833c'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000432', 'POS-CMD-DIR-LEGAL', 'PR-1', 'MG-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Responsabile della Direzione Affari Legali e Societari» (fascia MG-2).'),
  ('3c4ba89c-cee9-4e50-aae8-e75e36f91d2e'::uuid, '4f74b1fd-a02d-4f13-b243-225737a8113e'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000424', 'POS-DIR-BACKOFF-BKOF-2', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Specialista Back Office» (fascia PR-2).'),
  ('40a3cb30-85fc-46f0-97eb-d465dea9d196'::uuid, '39b1ef5b-8b05-4caf-aa57-cf893cf98733'::uuid, DATE '2020-09-04', 'LATERALE', 'ROLE_CHANGE', 'POS-00000316', 'POS-00000315', 'PR-2', 'PR-1', 'Cambio di incarico: da «Analista Rischio» (fascia PR-2) a «Operatore Titoli» (fascia PR-1).'),
  ('425e8a23-4f70-43de-9b58-01cc581d2676'::uuid, '5ede757f-40cc-4d5c-aa47-0abc29a586e7'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000372', 'POS-FIL-MI-SSG-CASS-2', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('4269392e-f827-45f1-9aba-8c11de023cd1'::uuid, 'b751040f-db7f-4a9c-8e58-eadb356b86a9'::uuid, DATE '2019-05-09', 'LATERALE', 'ROLE_CHANGE', 'POS-00000424', 'POS-00000410', 'PR-2', 'SP-1', 'Cambio di incarico: da «Analista Rischio» (fascia PR-2) a «Cassiere» (fascia SP-1).'),
  ('43495d11-c9ae-45cf-bfd4-052d488e1e12'::uuid, 'a8ac4f8c-b328-4c5d-a207-38722273dfbc'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000309', 'POS-FIL-MI-SSG-CASS-1', 'SP-1', 'PR-1', 'Promozione: da «Cassiere» (fascia SP-1) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('43870749-d70a-4291-9934-f2e89429d3ad'::uuid, 'f1fed6c2-5ca4-48f4-a7cd-56502e49e369'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000358', 'POS-DIR-COORD-SPCO-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Operatore Titoli» (fascia PR-1) a «Specialista Sviluppo Vendite» (fascia PR-1).'),
  ('44c190db-69d8-4307-b758-de34ee576047'::uuid, 'ccaf1a08-0766-4735-80fe-9d46b050cd36'::uuid, DATE '2024-02-07', 'LATERALE', 'ROLE_CHANGE', 'POS-00000373', 'POS-00000357', 'PR-3', 'PR-1', 'Cambio di incarico: da «Cassiere» (fascia PR-3) a «Specialista Compliance» (fascia PR-1).'),
  ('45c3560a-20b7-4b60-95d2-b00e8569c2fe'::uuid, 'd5cf0e32-42ed-47c3-a744-c99a9a12f3d8'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000405', 'POS-DIR-TREAS-ANFI-91', 'PR-2', 'PR-1', 'Promozione: da «Analista Finanziario» (fascia PR-2) a «Analista Finanziario» (fascia PR-1).'),
  ('46f89b53-9781-4e9e-90c2-aa4d163c90c3'::uuid, 'a7810aa0-040b-4870-a7ca-f37fef3287be'::uuid, DATE '2021-12-29', 'PROMOZIONE', 'PROMOTION', 'POS-00000332', 'POS-00000421', 'PR-1', 'MG-2', 'Promozione: da «Analista Finanziario» (fascia PR-1) a «Direttore di Filiale» (fascia MG-2).'),
  ('47175e95-b02e-41f6-9cbe-9bfea76ddfe5'::uuid, 'dde33a15-80cf-4bec-ab3c-4417f81894f6'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000320', 'POS-UFF-CRED-RETAIL-ANCR-3', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Analista Crediti» (fascia PR-2).'),
  ('47ad258b-d391-4fd8-9a8c-d972744d9311'::uuid, '28b3232a-2201-4020-9c0c-cb01ad608da6'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000305', 'POS-DIR-RETE-SPRE-1', 'PR-1', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Addetto Customer Care e Qualità» (fascia PR-3).'),
  ('49375460-9f2d-4edd-a5c5-774b68cb4dc0'::uuid, '7cfe0e64-18b6-4939-a690-afea3a3ff249'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000386', 'POS-DIR-BILAN-ANBI-3', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Analista Bilancio e Segnalazioni» (fascia PR-2).'),
  ('4942171c-ccbd-4edf-81a2-1345a7ec460b'::uuid, 'bb6cde2a-20ef-4b91-90c7-81744820f7ef'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000391', 'POS-FIL-MI-CEN-CASS-3', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('4a7ef178-6f07-41b9-8938-d36ba26530d9'::uuid, 'f4a47f86-d606-407a-85aa-0e669a9dc383'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000441', 'R022', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Responsabile della Direzione Governo e Supporto Rete» (fascia MG-2).'),
  ('504d3e13-9bd0-4d26-83c1-343a1e013370'::uuid, '53a93867-1cb0-4560-bc4f-99ba544385aa'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000437', 'POS-DIR-PAY-PAGA-3', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Specialista Pagamenti» (fascia PR-2).'),
  ('52dd86de-74fb-4671-97b8-3c1a5d7b83c5'::uuid, '046685d4-c58d-4a22-a03b-eb5e74d6f9c3'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000306', 'POS-FIL-MI-CEN-GEST-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Gestore Piccole Imprese» (fascia PR-1).'),
  ('54387d7c-2379-44f7-8f59-842b3cf9b368'::uuid, '636182b9-ea79-42de-89a7-9ccd8ee999b4'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000425', 'POS-CMD-UFF-ORG', 'PR-1', 'MG-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Responsabile della Direzione Organizzazione e Processi» (fascia MG-2).'),
  ('54ecc4f2-de35-4c2c-8772-dc9efc70dc99'::uuid, '7202f53e-d7bb-41c4-ba80-094cb65559e3'::uuid, DATE '2026-11-29', 'PROMOZIONE', 'PROMOTION', 'POS-UFF-PERS-ADPE-1', 'POS-CMD-UFF-PERS', 'PR-3', 'MG-2', 'Promozione: da «Addetto Amministrazione del Personale» (fascia PR-3) a «Responsabile dell''Ufficio Amministrazione del Personale» (fascia MG-2).'),
  ('58121252-ef8d-4924-9edf-7d7630f058a8'::uuid, 'b2dac9be-e545-4419-9893-4f2b94a6c561'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000379', 'POS-DIR-MONIT-ANMO-2', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Analista Monitoraggio Crediti» (fascia PR-2).'),
  ('593b9238-927c-405f-9715-832751ae9673'::uuid, '37445bb0-d4d0-4194-ba9a-dab893eea32a'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000423', 'POS-DIV-MKT-SPMK-1', 'PR-2', 'PR-1', 'Promozione: da «Operatore Titoli» (fascia PR-2) a «Specialista Marketing e Comunicazione» (fascia PR-1).'),
  ('5a7dc65d-fca5-4c96-9db3-7f5039794f46'::uuid, 'bd2b1fe6-bccc-4432-b576-6bfc51081788'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000439', 'POS-FIL-MI-SEM-GEST-1', 'PR-2', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-2) a «Gestore Piccole Imprese» (fascia PR-1).'),
  ('5b3803f6-a831-4519-b4c7-7c1923f2a628'::uuid, '13e2bce3-b882-48aa-8e6d-2713c0c2fba8'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000435', 'POS-DIV-LEGAL-SPCM-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Specialista Compliance», nella nuova struttura (fascia PR-1).'),
  ('5b637b4b-691c-4317-a1d0-8f9ec715f9a2'::uuid, 'a5529456-29c2-43db-bc75-704033e6635e'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000420', 'POS-DIR-BILAN-ANBI-1', 'PR-3', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-3) a «Analista Bilancio e Segnalazioni» (fascia PR-3).'),
  ('5bc012c3-8c63-4ca1-800b-978d94ff0db8'::uuid, '8ad063af-4b84-48e9-a3e3-50ca80074d71'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000342', 'POS-FIL-BS-CEN-CONS-2', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Consulente Clientela» (fascia PR-2).'),
  ('5c0543dc-59b0-46aa-a869-09e5bc8f532b'::uuid, '7f4bc1a7-8003-4ae4-9f25-dd13571d6b39'::uuid, DATE '2026-11-29', 'PROMOZIONE', 'PROMOTION', 'POS-CMD-UFF-PERS', 'POS-CMD-DIR-HR', 'MG-2', 'MG-2', 'Promozione: da «Responsabile dell''Ufficio Amministrazione del Personale» (fascia MG-2) a «Responsabile della Direzione Risorse Umane» (fascia MG-2).'),
  ('5c67db23-0ed4-458b-a8a5-58d0421afeff'::uuid, '3f849138-f3ae-41f4-ac50-1079ff760c5e'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000295', 'POS-CMD-UFF-CRED-PMI', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Responsabile dell''Ufficio Crediti PMI» (fascia MG-2).'),
  ('5db95d86-59d9-44fb-ad54-d4ad471e256c'::uuid, 'fd3a690c-0278-4bbc-9749-7c4bb9497d9b'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000302', 'POS-FIL-BS-CEN-CASS-3', 'PR-2', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('6011e09c-4253-483b-9a70-670d895d025b'::uuid, 'bcee817e-9fce-496e-9cbe-c196950bc2ba'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000363', 'POS-FIL-CO-CEN-CASS-2', 'PR-2', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Cassiere» (fascia PR-3).'),
  ('6059521c-9f92-4f7d-a310-86033532fdd2'::uuid, '38357093-dfb6-4346-9114-f7139152263b'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000367', 'POS-FIL-VA-CEN-CASS-1', 'PR-1', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-1) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('606691ff-cd45-4121-8244-5c893ccd1b3b'::uuid, '64771fa6-8b71-4760-bcb5-f9f93c298bae'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000329', 'POS-CMD-AREA-BSBG', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Coordinatore territoriale Brescia-Bergamo» (fascia MG-2).'),
  ('60f25c99-cf20-4be0-8b54-850d7a8fd61b'::uuid, '4da30a71-bfaf-4953-a3eb-3d6429db5b0a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000397', 'POS-DIR-LEGAL-LEGA-91', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Legale» (fascia PR-1).'),
  ('617a19dd-ad9c-4d5e-aa01-0255aa5cf1fe'::uuid, 'bc92181f-cdff-44c4-831c-ba53e432636b'::uuid, DATE '2011-06-28', 'LATERALE', 'ROLE_CHANGE', 'POS-00000331', 'POS-00000385', 'PR-3', 'PR-2', 'Cambio di incarico: da «Cassiere» (fascia PR-3) a «Analista Rischio» (fascia PR-2).'),
  ('63a36562-8efc-48f3-b9b4-8871c0c8e897'::uuid, '80471085-b3d7-491e-a3b1-d1c3667b255a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000335', 'POS-DIR-MONIT-RECU-3', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Gestore Recupero Crediti» (fascia PR-1).'),
  ('65a87e66-e04d-40a0-8bfe-a11d8aa70227'::uuid, '103fc1aa-525b-4282-a372-cd8a3f1cee8b'::uuid, DATE '2021-02-03', 'LATERALE', 'ROLE_CHANGE', 'POS-00000338', 'POS-00000330', 'EX-2', 'MG-2', 'Cambio di incarico: da «Responsabile della Divisione Operations» (fascia EX-2) a «Direttore di Filiale» (fascia MG-2).'),
  ('685d2a2b-05e2-40f5-89ed-cd2cc1e8c083'::uuid, '905c995a-c9d5-43de-b900-332b15e3af62'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000428', 'POS-FIL-MI-CEN-VICE-1', 'MG-2', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Specialista Assistenza Clienti e Gestione Reclami» (fascia PR-1).'),
  ('694bdc3f-6dd1-4c34-9678-de0119abe3f1'::uuid, '09eb4579-7ea4-42e4-ac47-62eaadbb3045'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000347', 'POS-FIL-MI-SEM-CASS-1', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('6add27cb-50a6-4b77-a787-18f16a19e466'::uuid, '41798eb9-8ac7-4c7b-94ed-ff0e06cc4f85'::uuid, DATE '2024-10-09', 'PROMOZIONE', 'PROMOTION', 'POS-00000402', 'POS-00000324', 'PR-1', 'MG-2', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile della Direzione Sviluppo Software e Canali Digitali» (fascia MG-2).'),
  ('6e9da643-8f6e-4b56-bc0e-ad11d9e79a7b'::uuid, '9a9bbae2-98ef-4df5-aa9c-259dd45fcb14'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000350', 'POS-DIR-COORD-SPCO-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Operatore Titoli» (fascia PR-1) a «Specialista Sviluppo Commerciale» (fascia PR-1).'),
  ('70bab5f7-7b1b-4241-9929-1421f6b098c0'::uuid, '4e7d140a-d92e-4a6a-9cf7-f5aaaebbe4d0'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000417', 'POS-FIL-CO-CEN-CONS-1', 'PR-1', 'PR-1', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('716a4a87-9b8a-451f-aabe-32a5c70bf84c'::uuid, '7469f887-163d-4dce-ac22-e4105325e9b1'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000378', 'POS-CMD-DIV-COMM', 'EX-2', 'EX-2', 'Riorganizzazione del 4/8/2026: da «Direttore Operations» (fascia EX-2) a «Responsabile della Divisione Crediti» (fascia EX-2).'),
  ('71f2e8bb-b5d6-4e80-9c4d-895d27505586'::uuid, 'c3a88ffe-9ff8-42f9-96fc-03bfedcdc0a4'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000415', 'POS-UFF-CRED-PMI-ANCR-2', 'PR-2', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Analista Crediti» (fascia PR-1).'),
  ('7371817f-fb24-42c2-b185-cbd9ed54d933'::uuid, 'a7810aa0-040b-4870-a7ca-f37fef3287be'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000421', 'POS-CMD-FIL-MI-PRO', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('73dd1b4a-758d-4cd4-9db0-eb1e1b7b7fb0'::uuid, '1738330b-8cc8-4141-8b7d-286c1fd287d3'::uuid, DATE '2024-11-04', 'LATERALE', 'ROLE_CHANGE', 'POS-00000381', 'POS-00000351', 'PR-3', 'PR-2', 'Cambio di incarico: da «Cassiere» (fascia PR-3) a «Analista Finanziario» (fascia PR-2).'),
  ('745bcb79-e09e-4d0c-a5dc-76cee460f3e4'::uuid, '216db6d9-30d8-403b-b151-8928c0e2ac81'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000290', 'POS-DIR-BILAN-ANBI-2', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Analista Bilancio e Segnalazioni» (fascia PR-2).'),
  ('75929b56-ed18-4322-a1e9-b525776ea90a'::uuid, 'f5c22b33-8665-42d2-8e64-f3b4227290b3'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000383', 'POS-FIL-MI-SEM-CONS-1', 'PR-1', 'PR-1', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('7599a533-7e71-4791-95b8-245a37162934'::uuid, '21291af9-741e-49ed-897e-814f01edc771'::uuid, DATE '2025-01-05', 'LATERALE', 'ROLE_CHANGE', 'POS-00000351', 'POS-00000296', 'PR-2', 'IT-2', 'Cambio di incarico: da «Analista Finanziario» (fascia PR-2) a «Sviluppatore Software» (fascia IT-2).'),
  ('763d51e2-61af-4236-8c0a-a14c6773aa3f'::uuid, '434dabf1-8fd1-4625-b926-5bc5b9aa793a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000389', 'POS-FIL-MB-MON-CASS-1', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('7802fc91-3763-4912-925a-13410806733c'::uuid, 'ab2988af-96bd-4968-a352-0f2f21ad3ea1'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000393', 'POS-FIL-BG-CEN-VICE-1', 'PR-1', 'PR-1', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('784dd4cc-8aec-4e27-93d5-64f95ed619f4'::uuid, 'b4499c61-10d5-4a91-b81f-cc4205376d2e'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000333', 'POS-FIL-BS-CEN-CONS-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Consulente di Filiale» (fascia PR-2).'),
  ('795bf908-7934-435a-9954-f48a56a997ae'::uuid, '9b1e08c1-225a-4d4a-945e-90568c15b753'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000404', 'POS-CMD-DIR-COORD', 'MG-2', 'MG-2', 'Promozione: da «Direttore di Filiale» (fascia MG-2) a «Responsabile della Direzione Rete Commerciale» (fascia MG-2).'),
  ('79638b9c-f7f4-5fa9-9990-ebaf047e212d'::uuid, 'ad432f1a-42c3-41e7-a4b2-99c118acc683'::uuid, DATE '2025-02-28', 'PROMOZIONE', 'PROMOTION', 'POS-LEGAL-COMPL-01', 'POS-LEGAL-HEAD', 'PR-1', 'EX-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Responsabile della Funzione Compliance» (fascia EX-2).'),
  ('7adac169-fe65-4f4e-8d83-fed32a1b983a'::uuid, '704ef217-68ab-417b-b858-a90708cea2eb'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000314', 'POS-DIR-AUDIT-AUDI-3', 'PR-1', 'PR-1', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Internal Auditor» (fascia PR-1).'),
  ('7c53cf8b-6ad7-410f-b66f-22cb5e2e2f15'::uuid, 'e10f69a2-90b6-4d41-b361-95073204e9b9'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000319', 'POS-FIL-MB-MON-CASS-91', 'SP-1', 'PR-1', 'Promozione: da «Cassiere» (fascia SP-1) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('7dfa8561-8859-4ab9-953c-e7b2615b275b'::uuid, '992de2a7-0e45-4574-aba7-486b0c32e6bb'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000360', 'POS-CMD-DIR-AML', 'EX-2', 'EX-2', 'Riorganizzazione del 4/8/2026: da «Direttore IT e Digital» (fascia EX-2) a «Responsabile della Funzione Antiriciclaggio» (fascia EX-2).'),
  ('7e44455f-d3e1-485a-88a2-cf612eefda93'::uuid, '1dc4b053-3e89-4542-b05e-06a5f4e956f2'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000317', 'POS-FIL-BG-CEN-CASS-3', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('7eccde52-5cea-410c-9d61-3656af01dff0'::uuid, '03c3e9cb-f6a4-41dd-9c25-fd0ea1d6473a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000340', 'POS-DIR-TREAS-CAMB-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Operatore Titoli» (fascia PR-1) a «Operatore Cambi» (fascia PR-1).'),
  ('816375c0-9f3a-4135-a474-b62b60d5cb89'::uuid, '7a6a4f31-214a-4930-9158-d9e38e886a81'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000289', 'POS-CMD-FIL-MI-SEM', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('8333345a-5c41-4351-9c0b-1d4424d5da2f'::uuid, 'eab5e9fa-f472-47b0-823b-bd2ce663fd5d'::uuid, DATE '2013-05-11', 'LATERALE', 'ROLE_CHANGE', 'POS-00000424', 'POS-00000288', 'PR-2', 'PR-3', 'Cambio di incarico: da «Analista Rischio» (fascia PR-2) a «Addetto Chiusura Conti» (fascia PR-3).'),
  ('8344fb0a-ab41-4ecd-a445-44093eecca51'::uuid, '107a40dd-c2da-4835-a138-670a982c2e95'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000298', 'POS-FIL-MI-SSG-CASS-3', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: da «Cassiere» (fascia SP-1) a «Operatore di Sportello e Cassa» (fascia SP-1).'),
  ('845fd51c-c3c7-4aad-b4f5-685432982b28'::uuid, 'e9ce79d7-f76b-4efe-bd02-634b9665b852'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000438', 'POS-FIL-MI-SEM-CASS-3', 'SP-1', 'PR-1', 'Promozione: da «Cassiere» (fascia SP-1) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('866f5114-ab94-5eda-bd0a-d0b0ca9b10cd'::uuid, '6139cd0c-8c67-4f5e-aa2f-1f49f73141f0'::uuid, DATE '2026-07-22', 'PROMOZIONE', 'PROMOTION', 'POS-00000444', 'POS-TREAS-HEAD', 'PR-1', 'MG-2', 'Promozione: da «Operatore Titoli» (fascia PR-1) a «Responsabile della Direzione Tesoreria e Mercati» (fascia MG-2).'),
  ('8a0e714c-b68b-4df8-9c94-2c66a5b43579'::uuid, '362f7442-8f31-49c2-9191-505f4043f5e3'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000374', 'POS-FIL-CO-CEN-GEST-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Gestore Piccole Imprese» (fascia PR-2).'),
  ('8bea91d9-eeb2-4ae6-a684-bb16cac0b63e'::uuid, 'a3d7be7d-f178-4f42-82a2-662982bf7e1e'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-RISKM-HEAD', 'POS-DIR-RISKM-RSKM-1', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Responsabile Gestione Rischi», nella nuova struttura (fascia MG-2).'),
  ('8d03aae6-1816-4e44-b943-73ab44ff3791'::uuid, '349c8315-037a-45c5-9a29-f6acff42883a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000433', 'POS-UFF-CRED-RETAIL-ANCR-2', 'PR-3', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-3) a «Analista Crediti» (fascia PR-3).'),
  ('8f307e30-d394-4b27-870e-e172486fa361'::uuid, 'b2aca6bb-7749-4dd3-bb55-09726b6ebf94'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000373', 'POS-FIL-BS-CEN-CASS-2', 'PR-3', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('919078bd-b58c-4d28-8ad6-dca5eecb6162'::uuid, '1738330b-8cc8-4141-8b7d-286c1fd287d3'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000351', 'POS-FIL-BG-DAL-GEST-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Gestore Piccole Imprese» (fascia PR-2).'),
  ('92c35960-5912-4984-b61e-de48f8fd6e76'::uuid, '370f670e-776d-4b5f-ab78-73e6fb343e85'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000406', 'POS-UFF-ORG-SPFO-1', 'PR-1', 'MG-2', 'Promozione: da «Operatore Titoli» (fascia PR-1) a «Responsabile dell''Ufficio Sviluppo e Formazione» (fascia MG-2).'),
  ('93ca42b1-93be-4a21-8a64-ebd633b1e97a'::uuid, 'f26ae65e-5050-416c-89ed-d5602a73ecb9'::uuid, DATE '2018-07-08', 'LATERALE', 'ROLE_CHANGE', 'POS-00000409', 'POS-00000312', 'PR-1', 'SP-1', 'Cambio di incarico: da «Specialista Compliance» (fascia PR-1) a «Cassiere» (fascia SP-1).'),
  ('95b4af2b-0ba4-4bad-a1b4-eeb38cc2c4f5'::uuid, 'd9afa171-4c89-4c73-9f37-24acd5a7d828'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000346', 'POS-DIR-COORD-SPCO-4', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Operatore Titoli» (fascia PR-1) a «Specialista Sviluppo Commerciale» (fascia PR-1).'),
  ('96145813-643b-41b9-b3f9-1ff201018f67'::uuid, '6f0a144f-ccb3-4510-ac39-e0b807055a7c'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000369', 'POS-FIL-MI-CEN-CONS-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Consulente Clientela» (fascia PR-1).'),
  ('96aa4729-a520-4349-a579-ce53d6b34655'::uuid, '5de58008-05dd-4f1b-b46b-48f58a3d4f71'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000382', 'POS-FIL-BG-CEN-CASS-2', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('98086d07-821d-4671-9f12-184d260ea625'::uuid, 'd826e680-f8cc-45ea-a759-a375477858fe'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000353', 'POS-FIL-VA-CEN-GEST-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Gestore Piccole Imprese» (fascia PR-2).'),
  ('9847a682-b815-4d02-90d4-e64aa8f8c865'::uuid, '905c995a-c9d5-43de-b900-332b15e3af62'::uuid, DATE '2019-09-25', 'PROMOZIONE', 'PROMOTION', 'POS-00000331', 'POS-00000428', 'PR-3', 'MG-2', 'Promozione: da «Cassiere» (fascia PR-3) a «Direttore di Filiale» (fascia MG-2).'),
  ('994b2490-78d9-4ff3-9fc5-c36ae38ec4b6'::uuid, '87254baa-6802-4fe1-96be-4c9b17363b39'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000354', 'POS-CMD-FIL-BG-CEN', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('9d697674-bd0b-46b2-aa64-bf436be98ac6'::uuid, '4e4e3982-9466-4e3a-9891-fb7667ad62fc'::uuid, DATE '2013-11-28', 'LATERALE', 'ROLE_CHANGE', 'POS-00000439', 'POS-00000303', 'PR-2', 'PR-2', 'Cambio di incarico: da «Consulente Investimenti» (fascia PR-2) a «Analista Rischio» (fascia PR-2).'),
  ('9dbcc7f3-1c54-43a1-aaf4-4cf7c5570f87'::uuid, 'dde33a15-80cf-4bec-ab3c-4417f81894f6'::uuid, DATE '2018-05-14', 'LATERALE', 'ROLE_CHANGE', 'POS-00000316', 'POS-00000320', 'PR-2', 'PR-2', 'Cambio di incarico: da «Analista Rischio» (fascia PR-2) a «Analista Finanziario» (fascia PR-2).'),
  ('9ea346c5-8e0d-4eac-9002-8bfe7cf74bc8'::uuid, '5002ba9c-b9e6-4b2d-9bc0-61b3bbcd6ffe'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000341', 'POS-DIR-MONIT-ANMO-91', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Analista Monitoraggio Crediti» (fascia PR-2).'),
  ('9fba3b17-7bc8-49bd-a704-241151532af7'::uuid, 'fc138263-2127-4864-be7b-1315d7766b7a'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000387', 'POS-FIL-MI-SSG-CASS-91', 'PR-3', 'PR-3', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia PR-3).'),
  ('9fc638ab-c3a3-45ac-b7a3-4fab208f76db'::uuid, '23158267-d9fb-4dee-9dc3-10e34e6b1ece'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000292', 'POS-FIL-VA-CEN-CONS-1', 'PR-2', 'PR-1', 'Promozione: da «Analista Finanziario» (fascia PR-2) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('a10aa7d0-87c5-433a-bf4f-13739f11587c'::uuid, 'fb054fde-8abe-4a53-aaf3-18288be82725'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000316', 'POS-FIL-BG-DAL-CASS-1', 'PR-2', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Cassiere» (fascia PR-3).'),
  ('a82b928d-0764-45d7-b873-4ab7757fd09f'::uuid, '9c400df3-f91e-449b-b685-219e746126b2'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000343', 'POS-FIL-MB-MON-GEST-1', 'SP-1', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Cassiere» (fascia SP-1) a «Gestore Piccole Imprese» (fascia PR-3).'),
  ('a89ace26-d701-4fc7-a0dd-3c9f1a2d4466'::uuid, 'cbdd9a97-8a9d-4e59-8b35-0f7fdf71abe2'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000376', 'POS-DIR-BACKOFF-BKOF-3', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Specialista Back Office» (fascia PR-2).'),
  ('a97538df-41dd-4313-8f20-790419ef6ed7'::uuid, '9c400df3-f91e-449b-b685-219e746126b2'::uuid, DATE '2022-11-29', 'LATERALE', 'ROLE_CHANGE', 'POS-00000316', 'POS-00000343', 'PR-2', 'SP-1', 'Cambio di incarico: da «Analista Rischio» (fascia PR-2) a «Cassiere» (fascia SP-1).'),
  ('aa6e49ca-84e7-4458-9e8f-b230cf093af1'::uuid, 'bc92181f-cdff-44c4-831c-ba53e432636b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000385', 'POS-DIR-RETE-SPRE-91', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Specialista Qualità e Supporto Rete» (fascia PR-2).'),
  ('ab96f9be-406c-4485-bf0b-d0a9d7d87626'::uuid, '87254baa-6802-4fe1-96be-4c9b17363b39'::uuid, DATE '2024-05-06', 'PROMOZIONE', 'PROMOTION', 'POS-00000424', 'POS-00000354', 'PR-2', 'MG-2', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Direttore di Filiale» (fascia MG-2).'),
  ('ac39ca46-5582-43a4-a857-edc15d0b1e41'::uuid, '704ef217-68ab-417b-b858-a90708cea2eb'::uuid, DATE '2024-09-21', 'LATERALE', 'ROLE_CHANGE', 'POS-00000332', 'POS-00000314', 'PR-1', 'PR-1', 'Cambio di incarico: da «Analista Finanziario» (fascia PR-1) a «Specialista Compliance» (fascia PR-1).'),
  ('ac8563ca-6a52-418c-86ab-d32b15a378b2'::uuid, '96fd3925-1add-4b43-a33f-0264babe0d9f'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000336', 'POS-CMD-FIL-CO-CEN', 'PR-1', 'MG-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Direttore di Filiale» (fascia MG-2).'),
  ('ad5ce5e7-119c-4a55-a75e-627e8150c9cd'::uuid, '6e815bb9-81f3-46b5-b234-0d807fdbe518'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000368', 'POS-UFF-CRED-RETAIL-ANCR-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Analista Crediti» (fascia PR-2).'),
  ('ae695fd7-74e1-4c1d-a375-2eaf969cae20'::uuid, 'a6494c95-206d-45d8-b19f-12eb20a0a230'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000445', 'POS-CMD-AREA-MI', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Coordinatore territoriale Milano e Provincia» (fascia MG-2).'),
  ('af732578-db54-4b5a-bc29-e9bf2c7f3679'::uuid, '39955458-f72f-445e-a967-14805fba750b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000326', 'POS-DIV-LEGAL-SPCM-91', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Specialista Compliance», nella nuova struttura (fascia PR-1).'),
  ('af7d847e-3c62-4cd6-aa54-d4826df341c9'::uuid, '97a6afee-d961-426b-8bcd-16c0b118b1a9'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000365', 'POS-DIR-LEGAL-LEGA-1', 'PR-3', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Specialista Pagamenti» (fascia PR-3) a «Legale» (fascia PR-3).'),
  ('b11d748c-df45-47ac-9f76-8871d75e3b6e'::uuid, '31b59767-52db-4390-a66a-23e2c6c834c9'::uuid, DATE '2025-10-20', 'LATERALE', 'ROLE_CHANGE', 'POS-00000387', 'POS-00000426', 'PR-3', 'PR-2', 'Cambio di incarico: da «Cassiere» (fascia PR-3) a «Consulente Investimenti» (fascia PR-2).'),
  ('b71815cd-5da0-495b-ae27-0e2480e2a232'::uuid, '4195b1fd-52f0-4386-b547-1bd75a5e185c'::uuid, DATE '2017-06-08', 'LATERALE', 'ROLE_CHANGE', 'POS-00000414', 'POS-00000429', 'PR-1', 'PR-1', 'Cambio di incarico: da «Specialista Compliance» (fascia PR-1) a «Consulente Investimenti» (fascia PR-1).'),
  ('b8bee484-fadd-47c8-8e78-50fb5b485543'::uuid, '6dfdd588-013c-488f-822b-31ade7a0b8b7'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000359', 'POS-CMD-FIL-MB-MON', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('ba06477b-ed95-4fda-8a94-7845e7bc2a0f'::uuid, '3a615dc2-ca7c-47d9-af22-6d581e5ad28b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000402', 'POS-FIL-BG-CEN-CONS-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Consulente Clientela» (fascia PR-1).'),
  ('bc78ec42-8945-4393-bf64-1c58741bb46a'::uuid, 'c9531981-18d7-4690-b888-b8d329df2207'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000440', 'POS-FIL-MI-SEM-CASS-91', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: da «Cassiere» (fascia SP-1) a «Operatore di Sportello e Cassa» (fascia SP-1).'),
  ('be443fb1-8ab7-43e2-b269-a0334bff73e7'::uuid, '76102e7d-e47e-4e24-8323-ac8afb86541f'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000398', 'POS-FIL-BG-CEN-GEST-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Gestore Piccole Imprese» (fascia PR-2).'),
  ('bfcef0bc-b85e-4992-9e5d-3fba71c20fd3'::uuid, 'fdeec02a-e279-4e5f-902d-d7fea637d120'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000400', 'POS-FIL-CO-CEN-CASS-1', 'PR-2', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('bfd50ea8-9f31-4768-9c12-7eb9230c25df'::uuid, '0d52178e-edd9-4ac7-aecf-86fca868d4c5'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000322', 'POS-CMD-FIL-BG-DAL', 'PR-1', 'MG-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Direttore di Filiale» (fascia MG-2).'),
  ('c1ae060a-117d-4af5-b285-f83dc11b8e09'::uuid, '9b1e08c1-225a-4d4a-945e-90568c15b753'::uuid, DATE '2014-11-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000424', 'POS-00000404', 'PR-2', 'MG-2', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Direttore di Filiale» (fascia MG-2).'),
  ('c2403b69-62f7-43b4-b50c-9f16a0f7fc2a'::uuid, 'a605df47-f9f6-4202-bb02-0569500d98e9'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000434', 'POS-FIL-MI-CEN-CONS-1', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-1) a «Consulente Clientela» (fascia PR-1).'),
  ('c2815224-bc33-4dd0-a6df-cc89c0d0db6f'::uuid, '2fa7d505-baa7-422b-b1f2-3018c3b21c6b'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000328', 'POS-DIR-COORD-SPCO-3', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Operatore Titoli» (fascia PR-1) a «Specialista Sviluppo Vendite» (fascia PR-1).'),
  ('c2e61907-58ce-4f7f-8748-b4b7d1eb3825'::uuid, 'bffbc34f-f3f8-4cb9-9565-10b64bdb3203'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000332', 'POS-DIR-BILAN-ANBI-91', 'PR-1', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-1) a «Analista Bilancio e Segnalazioni» (fascia PR-2).'),
  ('c5bc0903-5432-50c8-bad6-0f6a88a18c7b'::uuid, '124a8636-30bf-4d3b-b75a-516b8e0febc0'::uuid, DATE '2026-07-22', 'PROMOZIONE', 'PROMOTION', 'POS-00000327', 'POS-MKT-HEAD', 'PR-1', 'MG-2', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile della Direzione Marketing e Comunicazione» (fascia MG-2).'),
  ('c5faca7c-aec9-4dcb-9d88-a94726243e4d'::uuid, '5bba6e68-9fe8-4005-85ce-72669ad17029'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000364', 'POS-FIL-BS-CEN-CASS-1', 'PR-3', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-3) a «Cassiere» (fascia PR-3).'),
  ('c89c8798-6851-4f3c-93a1-d3512eac645f'::uuid, 'af324579-31a6-48dc-83b3-2ee52b0257c9'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000412', 'POS-CMD-FIL-BS-CEN', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Direttore di Filiale», nella nuova struttura (fascia MG-2).'),
  ('c9f5d2de-2fb5-407c-9f94-3a0e771bc784'::uuid, 'f26ae65e-5050-416c-89ed-d5602a73ecb9'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000312', 'POS-FIL-MI-CEN-CASS-2', 'SP-1', 'PR-1', 'Promozione: da «Cassiere» (fascia SP-1) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).'),
  ('cd673948-7c62-422b-a2d8-1e0116195bf5'::uuid, '35debc04-d8a5-420e-a628-8246010008fa'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-bff71948', 'POS-CMD-DIR-PAY', 'MG-2', 'MG-2', 'Promozione: da «Responsabile Operations» (fascia MG-2) a «Responsabile della Direzione Pagamenti» (fascia MG-2).'),
  ('cd890ebb-c0ca-43bf-8e35-7439063c9142'::uuid, '39955458-f72f-445e-a967-14805fba750b'::uuid, DATE '2026-08-13', 'PROMOZIONE', 'PROMOTION', 'POS-DIV-LEGAL-SPCM-91', 'POS-DIR-COMPL-SPCM-91', 'PR-1', 'PR-1', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Specialista Compliance» (fascia PR-1).'),
  ('cdc94829-0f3d-4f55-8680-3862d1abe8c3'::uuid, '96fd3925-1add-4b43-a33f-0264babe0d9f'::uuid, DATE '2022-11-16', 'LATERALE', 'ROLE_CHANGE', 'POS-00000332', 'POS-00000336', 'PR-1', 'PR-1', 'Cambio di incarico: da «Analista Finanziario» (fascia PR-1) a «Specialista Compliance» (fascia PR-1).'),
  ('cdf47bdf-ded7-480e-a82e-e32162668b81'::uuid, '688941e4-c258-41b9-b7e3-97da2aed540d'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000388', 'POS-CMD-DIR-BACKOFF', 'PR-1', 'MG-2', 'Promozione: da «Analista Rischio» (fascia PR-1) a «Responsabile della Direzione Back Office» (fascia MG-2).'),
  ('d01bb0b4-0b97-4746-a95b-c0ba9ec903d9'::uuid, '0f43cad0-8081-4d8a-af53-0364a86e3b37'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000301', 'POS-FIL-MB-MON-CASS-2', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('d0e1ae94-3bcf-4d7c-bdac-06fddb579c3e'::uuid, '2a2c368f-a1de-45e6-bee8-8acababbc513'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000395', 'POS-DIR-PAY-PAGA-2', 'PR-3', 'PR-3', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-3) a «Specialista Pagamenti» (fascia PR-3).'),
  ('d0f4c343-e45a-4d01-8e9f-1b2c90285df7'::uuid, 'a16edc8e-c1ba-471f-b455-61bcef838cac'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000394', 'POS-FIL-MI-CEN-CASS-1', 'SP-1', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('d381c216-2a5e-424e-914f-3dbe637886d2'::uuid, '0281ede2-04fe-43fe-b8da-b75c5e320d85'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000356', 'POS-DIR-RISKM-ANRI-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: stesso incarico, «Analista Rischio», nella nuova struttura (fascia PR-2).'),
  ('d71410f2-47df-4eda-af9b-84dff20d7b27'::uuid, 'ccaf1a08-0766-4735-80fe-9d46b050cd36'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000357', 'POS-DIR-AUDIT-AUDI-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Internal Auditor» (fascia PR-1).'),
  ('d9e719e9-a95f-4194-9434-82449fd2fd8a'::uuid, 'b0f41f94-5b8f-4105-bb00-c73e2072a4bc'::uuid, DATE '2025-01-17', 'PROMOZIONE', 'PROMOTION', 'POS-00000354', 'POS-00000408', 'MG-2', 'EX-2', 'Promozione: da «Direttore di Filiale» (fascia MG-2) a «Direttore Commerciale» (fascia EX-2).'),
  ('dae3bcdb-1afe-48c0-9164-ebce805d54e6'::uuid, 'eadde5b8-e8c6-411d-bdba-b2c2347fdf10'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000348', 'POS-CMD-UFF-CRED-RETAIL', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Responsabile dell''Ufficio Crediti Retail» (fascia MG-2).'),
  ('dda4937f-485c-45be-a59f-ff1818141a9c'::uuid, '01da8b8e-f5cf-4258-8a84-a3e4d16331c5'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000311', 'POS-DIR-MONIT-RECU-91', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Gestore Recupero Crediti» (fascia PR-1).'),
  ('de09ae64-ddd2-41b7-bf20-297527114a67'::uuid, '69a302ac-46fb-4428-8b1f-b94e80a5e048'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000381', 'POS-FIL-MI-PRO-CASS-91', 'PR-3', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('e16b260c-9d85-44e8-a8a5-6c6234ed21f4'::uuid, '31b59767-52db-4390-a66a-23e2c6c834c9'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000426', 'POS-FIL-MI-SEM-CONS-2', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Consulente Investimenti» (fascia PR-2) a «Consulente Clientela» (fascia PR-2).'),
  ('e2502954-5a47-42fe-897b-60697b81c290'::uuid, 'b0f41f94-5b8f-4105-bb00-c73e2072a4bc'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000408', 'POS-CMD-DIR-CREDITI', 'EX-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Direttore Commerciale» (fascia EX-2) a «Responsabile della Direzione Istruttoria ed Erogazione» (fascia MG-2).'),
  ('ed87e44d-b853-41ba-a6a5-1f868bebb8e9'::uuid, '31100f18-b50f-48b5-98c6-c8d1c5cc1bb9'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000380', 'POS-FIL-MI-SSG-CONS-1', 'PR-1', 'PR-1', 'Promozione: da «Consulente Investimenti» (fascia PR-1) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('ef9ed5e6-71e4-4d72-aa48-c6b96b7eafe7'::uuid, '6e815bb9-81f3-46b5-b234-0d807fdbe518'::uuid, DATE '2011-02-19', 'LATERALE', 'ROLE_CHANGE', 'POS-00000413', 'POS-00000368', 'PR-1', 'PR-2', 'Cambio di incarico: da «Consulente Investimenti» (fascia PR-1) a «Analista Finanziario» (fascia PR-2).'),
  ('f002f18a-f69e-40cf-b382-a73f56d6af5e'::uuid, '13e2bce3-b882-48aa-8e6d-2713c0c2fba8'::uuid, DATE '2026-08-13', 'LATERALE', 'ROLE_CHANGE', 'POS-DIV-LEGAL-SPCM-1', 'POS-DIR-COMPL-SPCM-1', 'PR-1', 'PR-1', 'Cambio di incarico: da «Specialista Compliance» (fascia PR-1) a «Specialista Compliance» (fascia PR-1).'),
  ('f097be6d-efff-5a80-9a56-f13c7012a8f0'::uuid, '374a3f53-c05a-4bfb-bcbf-27018f82b59e'::uuid, DATE '2026-07-22', 'PROMOZIONE', 'PROMOTION', 'POS-00000337', 'POS-AUDIT-HEAD', 'PR-1', 'EX-2', 'Promozione: da «Specialista Compliance» (fascia PR-1) a «Responsabile della Funzione Internal Audit» (fascia EX-2).'),
  ('f20ae710-0841-448f-bd57-ef746c318bda'::uuid, 'a5e1d8ab-192a-414d-9294-ccb69aeca7d3'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000390', 'POS-CMD-FIL-VA-CEN', 'PR-1', 'MG-2', 'Promozione: da «Operatore Titoli» (fascia PR-1) a «Direttore di Filiale» (fascia MG-2).'),
  ('f221eb33-5868-47c2-8343-4f57970f8f00'::uuid, '55c7423e-25c6-47ac-bc57-ef35a3d9b82d'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000308', 'POS-FIL-BS-CEN-GEST-1', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Rischio» (fascia PR-2) a «Consulente di Filiale» (fascia PR-2).'),
  ('f25a6329-71df-4ac4-9be6-b1a7e4eb2917'::uuid, '35afda4d-e169-48ab-934b-1cebc1990f7c'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000331', 'POS-FIL-VA-CEN-CASS-2', 'PR-3', 'SP-1', 'Riorganizzazione del 4/8/2026: stesso incarico, «Cassiere», nella nuova struttura (fascia SP-1).'),
  ('f59ebe91-9e6d-48d6-8523-3db8ea6ea2a6'::uuid, 'cf26b6a2-262f-4078-aa3d-67877798c006'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000366', 'POS-UFF-CRED-PMI-ANCR-4', 'PR-2', 'PR-2', 'Riorganizzazione del 4/8/2026: da «Analista Finanziario» (fascia PR-2) a «Analista Crediti» (fascia PR-2).'),
  ('f9327ea9-400a-4c3e-9cb4-e5e915c8dc1f'::uuid, 'be86d514-e048-4334-9cb7-759ad17b18fd'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000325', 'POS-DIR-MONIT-RECU-2', 'PR-1', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Specialista Compliance» (fascia PR-1) a «Gestore Recupero Crediti» (fascia PR-1).'),
  ('fa02b089-c3da-47a2-abce-c1a2f6efdabc'::uuid, '39b1ef5b-8b05-4caf-aa57-cf893cf98733'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000315', 'POS-FIL-BG-DAL-CONS-1', 'PR-1', 'PR-1', 'Promozione: da «Operatore Titoli» (fascia PR-1) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('fc7e58cc-44b5-4f46-9295-b312f9a76090'::uuid, '7f4bc1a7-8003-4ae4-9f25-dd13571d6b39'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-c550cecf', 'POS-CMD-UFF-PERS', 'MG-2', 'MG-2', 'Riorganizzazione del 4/8/2026: da «Responsabile Risorse Umane» (fascia MG-2) a «Responsabile dell''Ufficio Amministrazione del Personale» (fascia MG-2).'),
  ('fcfe9864-b2d0-44e7-b95f-ab6983390a35'::uuid, '0d52178e-edd9-4ac7-aecf-86fca868d4c5'::uuid, DATE '2025-02-08', 'PROMOZIONE', 'PROMOTION', 'POS-00000293', 'POS-00000322', 'PR-1', 'PR-1', 'Promozione: da «Analista Finanziario» (fascia PR-1) a «Specialista Compliance» (fascia PR-1).'),
  ('fd5c403e-7ff7-553c-adba-6459b14e9610'::uuid, 'a3d7be7d-f178-4f42-82a2-662982bf7e1e'::uuid, DATE '2026-07-23', 'PROMOZIONE', 'PROMOTION', 'POS-00000349', 'POS-RISKM-HEAD', 'PR-2', 'MG-2', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Responsabile Gestione Rischi» (fascia MG-2).'),
  ('fe4b05f4-660b-41e5-9476-5344582ba8a5'::uuid, '03d54610-714c-44bf-b2a7-117de781d0dd'::uuid, DATE '2026-08-04', 'RIORGANIZZAZIONE', 'ROLE_CHANGE', 'POS-00000392', 'POS-FIL-MI-PRO-VICE-1', 'MG-2', 'PR-1', 'Riorganizzazione del 4/8/2026: da «Direttore di Filiale» (fascia MG-2) a «Responsabile Ufficio Consulenza Clienti e Fidi» (fascia PR-1).'),
  ('fefc6130-0663-46d6-bb7a-2c2c507094b6'::uuid, 'ab2988af-96bd-4968-a352-0f2f21ad3ea1'::uuid, DATE '2014-07-14', 'LATERALE', 'ROLE_CHANGE', 'POS-00000422', 'POS-00000393', 'PR-3', 'PR-1', 'Cambio di incarico: da «Cassiere» (fascia PR-3) a «Consulente Investimenti» (fascia PR-1).'),
  ('ff58b152-1860-4a63-84a4-2ce45c4577a3'::uuid, 'af972093-79a0-4fff-bc19-2e3e72b679dc'::uuid, DATE '2026-08-04', 'PROMOZIONE', 'PROMOTION', 'POS-00000313', 'POS-FIL-BG-DAL-CASS-2', 'PR-2', 'PR-1', 'Promozione: da «Analista Rischio» (fascia PR-2) a «Responsabile Ufficio Sportello e Cassa» (fascia PR-1).');

-- Fotografia di ciò che non deve cambiare.
CREATE TEMP TABLE g2a_intatto ON COMMIT DROP AS
SELECT (SELECT count(*) FROM sys.sys_user_pay_slips WHERE user_pay_slip_tenant_id = :'rtl') AS buste,
       (SELECT coalesce(sum(user_pay_slip_gross_pay), 0) FROM sys.sys_user_pay_slips WHERE user_pay_slip_tenant_id = :'rtl') AS lordo,
       (SELECT coalesce(sum(user_contract_gross_annual_salary), 0) FROM sys.sys_user_contracts WHERE user_contract_tenant_id = :'rtl') AS ral,
       (SELECT string_agg(user_contract_ccnl_level, ',' ORDER BY user_contract_id) FROM sys.sys_user_contracts WHERE user_contract_tenant_id = :'rtl') AS livelli,
       (SELECT count(*) FROM sys.sys_user_position_assignments WHERE user_position_assignment_tenant_id = :'rtl') AS incarichi;

-- Guardie prima.
DO $g$ DECLARE n int; m int; BEGIN
  SELECT count(*) INTO n FROM g2a_fasce f JOIN sys.sys_compensation_bands b
    ON b.compensation_band_code = f.codice AND b.compensation_band_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0'
   AND b.compensation_band_min_eur = f.minimo AND b.compensation_band_max_eur = f.massimo;
  IF n <> 12 THEN RAISE EXCEPTION '2a: le fasce di RTL nel database non coincidono con il modello (% su 12)', n; END IF;
  SELECT count(*) INTO n FROM g2a_pos g JOIN sys.sys_positions p ON p.position_code = g.codice AND p.position_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
  IF n <> 321 THEN RAISE EXCEPTION '2a: posizioni del modello trovate % su 321', n; END IF;
  SELECT count(*) INTO m FROM sys.sys_positions WHERE position_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
  IF m <> n THEN RAISE EXCEPTION '2a: RTL ha % posizioni, il modello ne conosce %: rifare la fotografia', m, n; END IF;
  IF to_regclass('staging.rtl_allinea_livelli_undo') IS NOT NULL THEN
    EXECUTE $q$SELECT count(*) FROM staging.rtl_allinea_livelli_undo j JOIN sys.sys_user_contracts c ON c.user_contract_user_id = j.user_id
      WHERE array_position(ARRAY['3A1L','3A2L','3A3L','3A4L','QD1','QD2','QD3','QD4','Dirigente'], c.user_contract_ccnl_level)
          < array_position(ARRAY['3A1L','3A2L','3A3L','3A4L','QD1','QD2','QD3','QD4','Dirigente'], j.contratto_livello_prima)$q$ INTO n;
    IF n > 0 THEN RAISE EXCEPTION '2a: % persone ancora sotto il livello di prima di A1: va applicato prima 2a0_nessuno_scende.sql', n; END IF;
  END IF;
  SELECT count(*) INTO n FROM g2a_ecc e JOIN sys.sys_users u ON u.user_id = e.user_id AND u.user_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0';
  IF n <> 13 THEN RAISE EXCEPTION '2a: persone con eccezione trovate % su 13', n; END IF;
  SELECT count(*) INTO n FROM g2a_mov g JOIN sys.sys_user_position_assignments a
    ON a.user_position_assignment_id = g.assegnazione AND a.user_position_assignment_user_id = g.persona;
  IF n <> 170 THEN RAISE EXCEPTION '2a: incarichi del modello trovati % su 170', n; END IF;
END $g$;

-- 1. Fascia di ogni posizione (R2).
CREATE TEMP TABLE g2a_fascia_pos ON COMMIT DROP AS
SELECT p.position_id, b.compensation_band_id AS fascia, pc.position_compensation_profile_id AS profilo, pc.compensation_band_id AS fascia_prima
  FROM g2a_pos g
  JOIN sys.sys_positions p ON p.position_code = g.codice AND p.position_tenant_id = :'rtl'
  JOIN sys.sys_compensation_bands b ON b.compensation_band_code = g.fascia AND b.compensation_band_tenant_id = :'rtl'
  LEFT JOIN sys.sys_position_compensation_profiles pc ON pc.position_id = p.position_id;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_position_compensation_profiles', position_id, CASE WHEN profilo IS NULL THEN 'ins' ELSE 'compensation_band_id' END,
       to_jsonb(fascia_prima), to_jsonb(fascia)
  FROM g2a_fascia_pos WHERE fascia_prima IS DISTINCT FROM fascia
ON CONFLICT DO NOTHING;
INSERT INTO sys.sys_position_compensation_profiles(position_compensation_profile_id, position_id, position_compensation_profile_tenant_id, compensation_band_id)
SELECT uuid_generate_v5('6f1d2c3a-9b0e-4c55-8a51-2a7e3f0c1d20'::uuid, 'giro2:2a:profilo:' || position_id), position_id, :'rtl', fascia
  FROM g2a_fascia_pos WHERE profilo IS NULL;
UPDATE sys.sys_position_compensation_profiles pc SET compensation_band_id = f.fascia
  FROM g2a_fascia_pos f WHERE pc.position_id = f.position_id AND f.profilo IS NOT NULL AND pc.compensation_band_id IS DISTINCT FROM f.fascia;

-- 2. Natura e livelli attesi nella posizione (R2), letti dal giro 3.
CREATE TEMP TABLE g2a_meta_pos ON COMMIT DROP AS
SELECT p.position_id, p.position_metadata -> 'giro2' AS prima,
       jsonb_build_object('onda', '2a', 'natura', g.natura, 'fascia', g.fascia, 'livello_min', g.livello_min, 'livello_max', g.livello_max) AS dopo
  FROM g2a_pos g JOIN sys.sys_positions p ON p.position_code = g.codice AND p.position_tenant_id = :'rtl';
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_positions', position_id, 'position_metadata.giro2', prima, dopo FROM g2a_meta_pos WHERE prima IS DISTINCT FROM dopo
ON CONFLICT DO NOTHING;
UPDATE sys.sys_positions p SET position_metadata = coalesce(p.position_metadata, '{}'::jsonb) || jsonb_build_object('giro2', m.dopo)
  FROM g2a_meta_pos m WHERE p.position_id = m.position_id AND m.prima IS DISTINCT FROM m.dopo;

-- 3. Eccezioni dichiarate nel contratto più recente della persona (R3); chi non ne ha più perde la voce.
CREATE TEMP TABLE g2a_meta_contr ON COMMIT DROP AS
SELECT c.user_contract_id, c.user_contract_metadata -> 'giro2' AS prima,
       CASE WHEN e.user_id IS NULL THEN NULL ELSE jsonb_build_object('onda', '2a', 'eccezioni', e.eccezioni) END AS dopo
  FROM (SELECT DISTINCT ON (user_contract_user_id) * FROM sys.sys_user_contracts WHERE user_contract_tenant_id = :'rtl'
         ORDER BY user_contract_user_id, user_contract_start_date DESC NULLS LAST, user_contract_id) c
  LEFT JOIN g2a_ecc e ON e.user_id = c.user_contract_user_id;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_user_contracts', user_contract_id, 'user_contract_metadata.giro2', prima, dopo FROM g2a_meta_contr WHERE prima IS DISTINCT FROM dopo
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_contracts c
   SET user_contract_metadata = CASE WHEN m.dopo IS NULL THEN coalesce(c.user_contract_metadata, '{}'::jsonb) - 'giro2'
                                     ELSE coalesce(c.user_contract_metadata, '{}'::jsonb) || jsonb_build_object('giro2', m.dopo) END
  FROM g2a_meta_contr m WHERE c.user_contract_id = m.user_contract_id AND m.prima IS DISTINCT FROM m.dopo;

-- 4. Nessun incarico prima dell'assunzione (R5).
CREATE TEMP TABLE g2a_inizi ON COMMIT DROP AS
SELECT a.user_position_assignment_id AS id, a.user_position_assignment_start_date AS prima, e.user_employment_hire_date AS dopo
  FROM sys.sys_user_position_assignments a
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = a.user_position_assignment_user_id
 WHERE a.user_position_assignment_tenant_id = :'rtl' AND a.user_position_assignment_start_date < e.user_employment_hire_date
   AND (a.user_position_assignment_end_date IS NULL OR a.user_position_assignment_end_date >= e.user_employment_hire_date);
DO $g$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM g2a_inizi;
  IF n > 48 THEN RAISE EXCEPTION '2a: % incarichi da riportare all''assunzione, la misura del 13/12 ne contava 48: rifare la fotografia', n; END IF;
  SELECT count(*) INTO n FROM sys.sys_user_position_assignments a JOIN sys.sys_user_employment e ON e.user_employment_user_id = a.user_position_assignment_user_id
   WHERE a.user_position_assignment_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0' AND a.user_position_assignment_end_date < e.user_employment_hire_date;
  IF n > 0 THEN RAISE EXCEPTION '2a: % incarichi finiti prima dell''assunzione: la regola non li sa trattare', n; END IF;
END $g$;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_user_position_assignments', id, 'user_position_assignment_start_date', to_jsonb(prima), to_jsonb(dopo) FROM g2a_inizi
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_position_assignments a SET user_position_assignment_start_date = i.dopo FROM g2a_inizi i WHERE a.user_position_assignment_id = i.id;

-- 5. Movimento di ogni incarico che segue un altro (R4).
CREATE TEMP TABLE g2a_meta_ass ON COMMIT DROP AS
SELECT a.user_position_assignment_id AS id, a.user_position_assignment_metadata -> 'giro2' AS prima,
       jsonb_build_object('onda', '2a', 'movimento', g.movimento, 'da_posizione', g.da_posizione, 'da_fascia', g.da_fascia, 'a_fascia', g.a_fascia) AS dopo
  FROM g2a_mov g JOIN sys.sys_user_position_assignments a ON a.user_position_assignment_id = g.assegnazione;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_user_position_assignments', id, 'user_position_assignment_metadata.giro2', prima, dopo FROM g2a_meta_ass WHERE prima IS DISTINCT FROM dopo
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_position_assignments a
   SET user_position_assignment_metadata = coalesce(a.user_position_assignment_metadata, '{}'::jsonb) || jsonb_build_object('giro2', m.dopo)
  FROM g2a_meta_ass m WHERE a.user_position_assignment_id = m.id AND m.prima IS DISTINCT FROM m.dopo;

-- 6. Evento di carriera di ogni movimento (R4): chiave STORIA36::G2A::MOV::<incarico>.
WITH nuovi AS (
  INSERT INTO sys.sys_user_timeline_events(user_timeline_event_tenant_id, user_timeline_event_user_id, user_timeline_event_type,
         user_timeline_event_occurred_at, user_timeline_event_source_table, user_timeline_event_source_id, user_timeline_event_summary,
         user_timeline_event_payload, user_timeline_event_external_code)
  SELECT :'rtl', g.persona, g.evento, (g.data + time '09:00') AT TIME ZONE 'Europe/Rome', 'sys_user_position_assignments', g.assegnazione, g.testo,
         jsonb_build_object('onda', 'giro2-2a', 'movimento', g.movimento, 'da_posizione', g.da_posizione, 'a_posizione', g.a_posizione,
                            'da_fascia', g.da_fascia, 'a_fascia', g.a_fascia),
         'STORIA36::G2A::MOV::' || g.assegnazione
    FROM g2a_mov g
  ON CONFLICT (user_timeline_event_external_code) WHERE user_timeline_event_external_code IS NOT NULL DO NOTHING
  RETURNING user_timeline_event_id)
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_user_timeline_events', user_timeline_event_id, 'ins', NULL, NULL FROM nuovi
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_timeline_events t
   SET user_timeline_event_type = g.evento, user_timeline_event_summary = g.testo,
       user_timeline_event_occurred_at = (g.data + time '09:00') AT TIME ZONE 'Europe/Rome',
       user_timeline_event_payload = jsonb_build_object('onda', 'giro2-2a', 'movimento', g.movimento, 'da_posizione', g.da_posizione,
                                     'a_posizione', g.a_posizione, 'da_fascia', g.da_fascia, 'a_fascia', g.a_fascia)
  FROM g2a_mov g
 WHERE t.user_timeline_event_external_code = 'STORIA36::G2A::MOV::' || g.assegnazione
   AND (t.user_timeline_event_type, t.user_timeline_event_summary, t.user_timeline_event_occurred_at) IS DISTINCT FROM
       (g.evento, g.testo, (g.data + time '09:00') AT TIME ZONE 'Europe/Rome');

-- 7. L'evento HIRE porta la data di assunzione (R5).
CREATE TEMP TABLE g2a_hire ON COMMIT DROP AS
SELECT t.user_timeline_event_id AS id, t.user_timeline_event_occurred_at AS prima,
       (e.user_employment_hire_date + time '09:00') AT TIME ZONE 'Europe/Rome' AS dopo
  FROM sys.sys_user_timeline_events t
  JOIN sys.sys_user_employment e ON e.user_employment_user_id = t.user_timeline_event_user_id
 WHERE t.user_timeline_event_tenant_id = :'rtl' AND t.user_timeline_event_type = 'HIRE'
   AND (t.user_timeline_event_occurred_at AT TIME ZONE 'Europe/Rome')::date <> e.user_employment_hire_date;
INSERT INTO staging.rtl_giro2_undo(onda, tabella, chiave, campo, prima, dopo)
SELECT '2a', 'sys_user_timeline_events', id, 'user_timeline_event_occurred_at', to_jsonb(prima), to_jsonb(dopo) FROM g2a_hire
ON CONFLICT DO NOTHING;
UPDATE sys.sys_user_timeline_events t SET user_timeline_event_occurred_at = h.dopo FROM g2a_hire h WHERE t.user_timeline_event_id = h.id;

-- Guardie dopo: ciò che non doveva cambiare.
DO $g$ DECLARE d record; BEGIN
  SELECT i.buste = (SELECT count(*) FROM sys.sys_user_pay_slips WHERE user_pay_slip_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS buste,
         i.lordo = (SELECT coalesce(sum(user_pay_slip_gross_pay), 0) FROM sys.sys_user_pay_slips WHERE user_pay_slip_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS lordo,
         i.ral = (SELECT coalesce(sum(user_contract_gross_annual_salary), 0) FROM sys.sys_user_contracts WHERE user_contract_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS ral,
         i.livelli = (SELECT string_agg(user_contract_ccnl_level, ',' ORDER BY user_contract_id) FROM sys.sys_user_contracts WHERE user_contract_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS livelli,
         i.incarichi = (SELECT count(*) FROM sys.sys_user_position_assignments WHERE user_position_assignment_tenant_id = '86ba7a65-217f-48ba-8ce5-5c09b40a66b0') AS incarichi
    INTO d FROM g2a_intatto i;
  IF NOT (d.buste AND d.lordo AND d.ral AND d.livelli AND d.incarichi) THEN
    RAISE EXCEPTION '2a: è cambiato ciò che non doveva (buste %, lordo %, retribuzioni %, livelli %, incarichi %)', d.buste, d.lordo, d.ral, d.livelli, d.incarichi;
  END IF;
END $g$;

SELECT ' ok 2a: giornale ' || count(*) || ' righe (' || string_agg(DISTINCT tabella, ', ') || ')' AS esito
  FROM staging.rtl_giro2_undo WHERE onda = '2a';
COMMIT;
