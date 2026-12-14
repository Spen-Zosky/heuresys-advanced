---
dominio: qualita-verifica
natura: riferimento
stato: vivo
aggiornato_il: 2026-12-14
sintesi: Giro 3, voce G3-9 - i sei modi in cui il codice di advanced decide chi è il capo di una persona, con i file e gli usi; base dell'ADR del punto di vista.
---

# Chi è il capo: sei risposte diverse nel codice (14/12/2026)

Ricavato dal codice di `main` 560f0af, in sola lettura. I percorsi sono relativi a `apps/api/src`.

1. Titolare dell'unità (`sys_organization_units.organization_unit_manager_user_id`). È la fonte del perimetro di ADR-0036. Dove si usa:
   - `lib/scope/org.ts` per il sottoalbero, gli antenati e `isOrgUnitManager`;
   - `lib/scope/resolver.ts` per `isManagerial`, `resolveOrgReadScope` e `canReadOrgTarget`;
   - dashboard, cockpit, organigramma, rubrica, quadro;
   - `lib/carriera/crescita.ts:40` per la leadership.
2. Capo d'unità più vicino salendo (`capoPiuVicino`, `modules/agent-signals/repository.ts:143-163`). Si usa per i segnali degli agenti.
3. Titolare della posizione superiore (`findDirectManagerUserId`, `modules/time-off/repository.ts:345-361`).
4. Approvatore ibrido (`findPersonApproverUserId`, `modules/time-off/repository.ts:370-397`, giro 1 voce G1-13). Prende il capo per riporto se legge la persona, altrimenti il capo d'unità più vicino. Si usa per ferie e richieste.
5. Titolare della posizione superiore con ripiego sul proprietario della posizione (`modules/me/repository.ts:275-310`). Si usa per il nome del capo in «Il mio lavoro».
6. Albero delle posizioni (`position_reports_to_position_id`). Si usa per:
   - positions, organigramma e rubrica;
   - i grafi;
   - analytics, cockpit, quadro e contesti;
   - la conoscenza dell'assistente;
   - `crescita.ts:38`;
   - la catena di delega (`lib/scope/org.ts:268-307`).

Su `sys_users` non c'è un campo «capo». Le risposte 1 e 6 divergono in 35 coppie, misurate al giro 1 (RT-01). Le risposte 3, 4 e 5 danno persone diverse quando la posizione superiore è vacante o sta in un'altra unità.
