---
paths:
  - "apps/api/**"
  - "apps/web/**"
  - "apps/agent-gateway/**"
---

# Punti che ragionano: quando sono finiti (Enzo, 2026-12-08)

Regola nata dal ripensamento del ragionamento della piattaforma (`docs/piani/ragionamento-piattaforma_20261208/PROPOSTA.md`, sezione 2; giro 1). Il giro 0 ha misurato che la piattaforma perdeva il confronto con un consulente che non conosceva il codice in 160 domande su 164: i punti che giudicano, propongono, filtrano o aggregano erano stati chiusi quando il calcolo girava, non quando la risposta era giusta per chi la legge.

Un punto che ragiona (un giudizio, una proposta, un filtro o un aggregato che una persona usa per decidere) si chiude solo quando:

1. dichiara la domanda canonica a cui risponde (D01-D23 di `PROPOSTA.md`, sezione 4.2) e per chi (persona, capo, HR, vertice, agente);
2. ha casi di prova che possono fallire, scritti sulla domanda e non sul codice: una prova che passerebbe anche con la risposta sbagliata non conta;
3. ha superato il confronto cieco su quella domanda (metodo del giro 0, `giro0/`), con zero errori di fatto, di vincolo e di riservatezza.

Finché non le ha tutte e tre, il punto è «in corso» e non si mostra come un fatto. Un giudizio che non regge si spegne con la fonte unica `packages/shared/src/schemas/giudizi-spenti.ts` (410 dalle rotte, pagina che dice perché), non si lascia acceso con un'avvertenza. Un nome non promette ciò che il calcolo non fa: una somiglianza non si chiama «prontezza», una regola SQL non si chiama «agente».
