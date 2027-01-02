/**
 * apps/api/src/modules/ui-structure/validate.ts
 *
 * Le regole di una struttura della barra laterale, pure e senza database (così si provano da sole).
 * Una struttura è buona se è un albero (gruppi alla radice, rami, voci), se ogni voce porta una pagina
 * che esiste, e se NESSUNA pagina attiva sparisce: nascondere è un flag, non una cancellazione.
 */

import {
  UI_STRUCTURE_MAX_DEPTH,
  type UiStructureNode,
} from "@heuresys/shared";

/** Torna l'elenco dei difetti (vuoto = struttura buona). */
export function difettiDellaStruttura(
  nodi: readonly UiStructureNode[],
  codiciPagineAttive: ReadonlySet<string>,
): string[] {
  const difetti: string[] = [];
  const perChiave = new Map<string, UiStructureNode>();
  for (const n of nodi) {
    if (perChiave.has(n.nodeKey)) difetti.push(`chiave ripetuta: ${n.nodeKey}`);
    perChiave.set(n.nodeKey, n);
  }

  for (const n of nodi) {
    if (n.kind === "GROUP") {
      if (n.parentKey !== null) difetti.push(`${n.nodeKey}: un gruppo sta alla radice`);
      if (n.interfaceCode !== null) difetti.push(`${n.nodeKey}: un gruppo non porta una pagina`);
      continue;
    }
    if (n.parentKey === null) {
      difetti.push(`${n.nodeKey}: serve un padre`);
      continue;
    }
    const padre = perChiave.get(n.parentKey);
    if (!padre) {
      difetti.push(`${n.nodeKey}: il padre ${n.parentKey} non esiste`);
      continue;
    }
    if (padre.kind === "ITEM") difetti.push(`${n.nodeKey}: una voce non può avere figli`);
    if (n.kind === "BRANCH" && n.interfaceCode !== null) difetti.push(`${n.nodeKey}: un ramo non porta una pagina`);
    if (n.kind === "ITEM") {
      if (n.interfaceCode === null) difetti.push(`${n.nodeKey}: una voce porta una pagina`);
      else if (!codiciPagineAttive.has(n.interfaceCode)) difetti.push(`${n.nodeKey}: la pagina ${n.interfaceCode} non esiste o non è attiva`);
    }
  }

  // cicli e profondità: si risale dal nodo alla radice
  for (const n of nodi) {
    let corrente: UiStructureNode | undefined = n;
    let profondita = 1;
    const visti = new Set<string>();
    while (corrente && corrente.parentKey !== null) {
      if (visti.has(corrente.nodeKey)) {
        difetti.push(`${n.nodeKey}: ciclo nell'albero`);
        break;
      }
      visti.add(corrente.nodeKey);
      corrente = perChiave.get(corrente.parentKey);
      profondita += 1;
      if (profondita > UI_STRUCTURE_MAX_DEPTH) {
        difetti.push(`${n.nodeKey}: oltre ${UI_STRUCTURE_MAX_DEPTH} livelli`);
        break;
      }
    }
  }

  // nessuna pagina attiva può sparire dal sistema: ogni pagina compare in almeno una voce
  const presenti = new Set(nodi.filter((n) => n.kind === "ITEM" && n.interfaceCode).map((n) => n.interfaceCode as string));
  for (const codice of [...codiciPagineAttive].sort()) {
    if (!presenti.has(codice)) difetti.push(`la pagina ${codice} manca: si nasconde con il flag, non si toglie`);
  }
  return [...new Set(difetti)];
}
