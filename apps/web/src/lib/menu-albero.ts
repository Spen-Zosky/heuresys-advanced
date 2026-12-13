/**
 * apps/web/src/lib/menu-albero.ts — l'albero della barra laterale (classe C6 del piano
 * docs/piani/PIANO_interfaccia-sistematica_20261111.md).
 *
 * I gruppi di primo livello vengono dal registro (`sys.sys_ui_interfaces`, migrazione 000484:
 * 13 gruppi per funzione, «Dashboard» primo). Enzo, 2026-11-11: «utilizzo di un solo padre-figlio
 * quando si potrebbero utilizzare ramificazioni più profonde». Qui si dichiara, per rotta, il
 * ramo sotto il gruppo: un elenco di chiavi, una per livello, con l'etichetta in
 * `shell:nav.rami.<chiave>`. Una voce senza ramo sta direttamente sotto il gruppo.
 *
 * I quattro gruppi personali (me, me_profile, me_growth, me_results) diventano un solo gruppo
 * «La mia area» con quattro rami: la persona trova le sue cose in un posto solo.
 *
 * Un ramo con una sola voce non si crea (la voce sale al livello sopra): un livello che non
 * raggruppa niente è un clic in più e basta.
 */

/** Gruppo di primo livello che sostituisce quello del registro (fusione dei gruppi personali). */
export const GRUPPO_FUSO: Record<string, { gruppo: string; ramo: string }> = {
  me: { gruppo: "me", ramo: "me_lavoro" },
  me_profile: { gruppo: "me", ramo: "me_profilo" },
  me_growth: { gruppo: "me", ramo: "me_crescita" },
  me_results: { gruppo: "me", ramo: "me_risultati" },
};

/** Rotta → ramo sotto il gruppo (dopo l'eventuale ramo della fusione). */
export const RAMO_DI: Record<string, string[]> = {
  /* Dashboard */
  "/dashboard/company": ["dash_aree"],
  "/dashboard/org": ["dash_aree"],
  "/dashboard/process": ["dash_aree"],
  "/dashboard/headquarters": ["dash_aree"],
  "/dashboard/branch": ["dash_aree"],
  "/process-owner": ["dash_ruoli"],
  "/org-director": ["dash_ruoli"],
  "/dashboard/tenant": ["dash_governo"],
  "/dashboard/platform": ["dash_governo"],
  /* Organizzazione */
  "/organization/org-chart": ["org_struttura"],
  "/organization/backstage": ["org_struttura"],
  "/positions": ["org_struttura"],
  "/job-catalog": ["org_struttura"],
  "/organization": ["org_diagnosi"],
  "/org-director/health": ["org_diagnosi"],
  "/org-director/vrio": ["org_diagnosi"],
  "/org-director/advisor": ["org_diagnosi"],
  /* Persone */
  "/users": ["persone_anagrafica"],
  "/recruiting": ["persone_anagrafica"],
  "/time-off": ["persone_tempo"],
  "/analytics/attendance": ["persone_tempo"],
  "/analytics/compensation": ["persone_retribuzioni"],
  /* Performance e talento */
  "/performance": ["talento_risultati"],
  "/goals": ["talento_risultati"],
  "/okrs": ["talento_risultati"],
  "/analytics/kpi": ["talento_risultati"],
  "/admin/catalogo-kpi": ["talento_risultati"],
  "/talent-review": ["talento_sviluppo"],
  "/career-succession": ["talento_sviluppo"],
  /* Competenze e formazione */
  "/skills": ["comp_mappa"],
  "/skill-taxonomy": ["comp_mappa"],
  "/analytics/skills": ["comp_mappa"],
  "/learning": ["comp_formazione"],
  "/learning/training-initiatives": ["comp_formazione"],
  /* Sicurezza e conformità */
  "/admin/roles": ["conf_accessi"],
  "/admin/mfa-policy": ["conf_accessi"],
  "/provenance": ["conf_registri"],
  "/generated-origins": ["conf_registri"],
  /* Configurazione */
  "/blueprints": ["cfg_modello"],
  "/tenant-blueprints": ["cfg_modello"],
  "/tenants": ["cfg_modello"],
  "/consolidation": ["cfg_dati"],
  "/admin/tassonomie": ["cfg_dati"],
  "/seed-acquisition/runs": ["cfg_dati"],
  "/content": ["cfg_sito"],
  "/leads": ["cfg_sito"],
  /* La mia area, crescita: un livello in più */
  "/me/skills": ["comp"],
  "/me/skills/self-assessment": ["comp"],
  "/me/gaps": ["comp"],
  "/me/certifications": ["comp"],
  "/me/learning": ["formazione"],
  "/me/learning/catalogue": ["formazione"],
  "/me/career": ["carriera"],
  "/me/career/target": ["carriera"],
  "/me/matching": ["carriera"],
  "/me/positions": ["carriera"],
};

export interface VoceMenu {
  id: string;
  label: string;
  href: string;
  icona: string | null;
  ordine: number;
  testId?: string;
}

export interface Ramo {
  chiave: string;
  voci: VoceMenu[];
  rami: Ramo[];
  ordine: number;
  /** Solo per i rami che vengono dalla struttura salvata: nome già nella lingua scelta. */
  etichetta?: string;
  /** Solo per i rami che vengono dalla struttura salvata: icona (nome lucide). */
  icona?: string | null;
}

/** Un gruppo di primo livello costruito dalla struttura salvata nel database. */
export interface GruppoDaStruttura {
  id: string;
  etichetta: string;
  icona: string | null;
  albero: Ramo;
  ordine: number;
}

/**
 * Costruisce i gruppi della barra dalla struttura pubblicata (tabella `ui_structure_*`, passo 2 del
 * pennino). Per ogni voce vale ciò che il ruolo può aprire (`visibili`, da `/v1/me/interfaces`): la
 * struttura non dà né toglie l'accesso. Nodi nascosti, voci non permesse e rami o gruppi rimasti vuoti
 * non compaiono. Le voci permesse che la struttura non conosce (pagine nate dopo la pubblicazione) non
 * spariscono: finiscono nel loro gruppo di sempre, se la struttura lo ha, altrimenti in un gruppo a sé.
 */
export function costruisciDaStruttura(
  nodi: ReadonlyArray<{
    nodeKey: string; kind: "GROUP" | "BRANCH" | "ITEM"; parentKey: string | null; position: number;
    labelIt: string; labelEn: string; icon: string | null; hidden: boolean; interfaceCode: string | null;
  }>,
  visibili: ReadonlyMap<string, VoceMenu & { gruppoCodice: string }>,
  lingua: string,
): GruppoDaStruttura[] {
  const figli = new Map<string | null, typeof nodi[number][]>();
  for (const n of nodi) {
    const k = n.parentKey;
    const a = figli.get(k);
    if (a) a.push(n);
    else figli.set(k, [n]);
  }
  for (const a of figli.values()) a.sort((x, y) => x.position - y.position);
  const nome = (n: typeof nodi[number]) => (lingua === "en" ? n.labelEn : n.labelIt);
  const conosciute = new Set(nodi.flatMap((n) => (n.interfaceCode ? [n.interfaceCode] : [])));
  const costruisci = (n: typeof nodi[number], livelloOrdine: number): Ramo | null => {
    if (n.hidden) return null;
    const r: Ramo = { chiave: n.nodeKey, voci: [], rami: [], ordine: livelloOrdine, etichetta: nome(n), icona: n.icon };
    // L'ordine fra voci e rami fratelli è quello della struttura: le voci portano `ordine` = posizione.
    const sotto = figli.get(n.nodeKey) ?? [];
    for (const f of sotto) {
      if (f.kind === "ITEM") {
        const v = f.interfaceCode ? visibili.get(f.interfaceCode) : undefined;
        if (f.hidden || !v) continue;
        r.voci.push({ ...v, label: nome(f) || v.label, icona: f.icon ?? v.icona, ordine: f.position });
      } else {
        const c = costruisci(f, f.position);
        if (!c || (c.voci.length === 0 && c.rami.length === 0)) continue;
        // Come nella struttura del codice: un ramo con una sola voce e nessun sotto-ramo non raggruppa niente
        // (per questo ruolo), quindi la voce sale al livello sopra. Senza questa regola la barra pubblicata
        // mostrerebbe intestazioni in più rispetto a quella standard.
        if (c.rami.length === 0 && c.voci.length === 1) r.voci.push({ ...c.voci[0]!, ordine: f.position });
        else r.rami.push(c);
      }
    }
    r.voci.sort((a, b) => a.ordine - b.ordine);
    r.rami.sort((a, b) => a.ordine - b.ordine);
    return r;
  };
  const gruppi: GruppoDaStruttura[] = [];
  for (const g of figli.get(null) ?? []) {
    if (g.kind !== "GROUP" || g.hidden) continue;
    const albero = costruisci(g, g.position);
    if (albero && (albero.voci.length > 0 || albero.rami.length > 0)) gruppi.push({ id: g.nodeKey, etichetta: nome(g), icona: g.icon, albero, ordine: g.position });
  }
  // Voci permesse che la struttura non conosce: restano visibili (nascondere è un'azione esplicita).
  const orfane = [...visibili.entries()].filter(([codice]) => !conosciute.has(codice)).map(([, v]) => v);
  for (const v of orfane) {
    const g = gruppi.find((x) => x.id === v.gruppoCodice || x.id === `g:${v.gruppoCodice}`) ?? (() => {
      const nuovo: GruppoDaStruttura = { id: v.gruppoCodice, etichetta: v.gruppoCodice, icona: null, albero: { chiave: "", voci: [], rami: [], ordine: 0 }, ordine: 9999 };
      gruppi.push(nuovo);
      return nuovo;
    })();
    g.albero.voci.push(v);
  }
  return gruppi.sort((a, b) => a.ordine - b.ordine);
}

/** Costruisce l'albero di un gruppo: le voci senza ramo in testa, poi i rami in ordine. */
export function alberoDelGruppo(voci: Array<VoceMenu & { ramo: string[] }>): Ramo {
  const radice: Ramo = { chiave: "", voci: [], rami: [], ordine: 0 };
  for (const v of voci) {
    let nodo = radice;
    for (const k of v.ramo) {
      let figlio = nodo.rami.find((r) => r.chiave === k);
      if (!figlio) {
        figlio = { chiave: k, voci: [], rami: [], ordine: v.ordine };
        nodo.rami.push(figlio);
      }
      figlio.ordine = Math.min(figlio.ordine, v.ordine);
      nodo = figlio;
    }
    nodo.voci.push(v);
  }
  const pota = (n: Ramo): Ramo => {
    n.rami = n.rami.map(pota);
    /* un ramo con una sola voce e nessun sotto-ramo non raggruppa niente: la voce sale */
    const tenuti: Ramo[] = [];
    for (const r of n.rami) {
      if (r.rami.length === 0 && r.voci.length === 1) n.voci.push(r.voci[0]!);
      else tenuti.push(r);
    }
    n.rami = tenuti.sort((a, b) => a.ordine - b.ordine);
    n.voci.sort((a, b) => a.ordine - b.ordine);
    return n;
  };
  return pota(radice);
}

/** Il percorso della rotta: dalla tabella approvata se c'è, altrimenti il ramo del registro. */
export function ramoDi(route: string, gruppoRegistro: string): { gruppo: string; ramo: string[]; ordine?: number } {
  const p = PERCORSO[route];
  if (p) return { gruppo: p.gruppo, ramo: p.ramo, ordine: p.ordine };
  const fuso = GRUPPO_FUSO[gruppoRegistro];
  const proprio = RAMO_DI[route] ?? [];
  return fuso ? { gruppo: fuso.gruppo, ramo: [fuso.ramo, ...proprio] } : { gruppo: gruppoRegistro, ramo: proprio };
}

/* ---- La struttura scelta da Enzo il 2026-12-02 (artefatto «Struttura della barra laterale», esportazione 7-proposta;
   prima era quella approvata il 2026-11-28, pagina di prova «Sidebar ad albero»,
   docs: /mnt/project-files/sidebar-proposta/). Per le rotte elencate qui il percorso (gruppo di primo
   livello + rami) e l'ordine vengono da questa tabella e non dal gruppo del registro; le altre rotte
   tengono la logica di prima. ---- */
export const PERCORSO: Record<string, { gruppo: string; ramo: string[]; ordine: number }> = {
  "/dashboard": { gruppo: "dashboards", ramo: [], ordine: 10 },
  "/dashboard/tenant": { gruppo: "dashboards", ramo: ["dash_azienda"], ordine: 20 },
  "/dashboard/company": { gruppo: "dashboards", ramo: ["dash_azienda"], ordine: 30 },
  "/dashboard/platform": { gruppo: "dashboards", ramo: ["dash_azienda"], ordine: 40 },
  "/dashboard/org": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 50 },
  "/org-director": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 60 },
  /* 7/12/2026 (Enzo): «Contesto HRMS» (/dashboard/hr) esce, il suo contenuto è la sezione Risorse Umane di
     ogni contesto; nasce la Sede Centrale, prima dello Staff del vertice. */
  "/dashboard/headquarters": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 70 },
  "/dashboard/staff": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 80 },
  "/dashboard/divisions": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 90 },
  "/dashboard/directions": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 100 },
  "/dashboard/branch": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 110 },
  "/tenants": { gruppo: "organization", ramo: ["configuration", "cfg_piattaforma"], ordine: 120 },
  "/content": { gruppo: "organization", ramo: ["configuration", "cfg_piattaforma"], ordine: 130 },
  "/leads": { gruppo: "organization", ramo: ["configuration", "cfg_piattaforma"], ordine: 140 },
  "/system-health": { gruppo: "organization", ramo: ["configuration", "cfg_piattaforma"], ordine: 150 },
  "/consolidation": { gruppo: "organization", ramo: ["configuration", "cfg_dati"], ordine: 160 },
  "/admin/tassonomie": { gruppo: "organization", ramo: ["configuration", "cfg_dati"], ordine: 170 },
  "/seed-acquisition/runs": { gruppo: "organization", ramo: ["configuration", "cfg_dati"], ordine: 180 },
  "/admin/dati-di-riferimento": { gruppo: "organization", ramo: ["configuration", "cfg_dati"], ordine: 190 },
  "/blueprints": { gruppo: "organization", ramo: ["configuration", "cfg_modello"], ordine: 200 },
  "/tenant-blueprints": { gruppo: "organization", ramo: ["configuration", "cfg_modello"], ordine: 210 },
  "/organization/org-chart": { gruppo: "organization", ramo: ["org_struttura"], ordine: 220 },
  "/organization/hierarchy-levels": { gruppo: "organization", ramo: ["org_struttura"], ordine: 230 },
  "/positions": { gruppo: "organization", ramo: ["org_struttura"], ordine: 240 },
  "/job-catalog": { gruppo: "organization", ramo: ["org_struttura"], ordine: 250 },
  "/organization/branches": { gruppo: "organization", ramo: ["org_struttura"], ordine: 260 },
  "/organization/teams": { gruppo: "organization", ramo: ["org_struttura"], ordine: 270 },
  "/tenant-processes": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 280 },
  "/dashboard/process": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 290 },
  "/processes": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 300 },
  "/approvals": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 310 },
  "/tenant-processes/ispeziona": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 281 },
  "/projects": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 320 },
  "/projects/ispeziona": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 321 },
  /* Ramo Progetti della v7 (clone di Processi) e voci «da creare» della v7, costruite il 2026-12-06. */
  "/tenant-projects": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 318 },
  "/dashboard/projects": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 319 },
  "/project-catalog": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 322 },
  "/project-approvals": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 323 },
  "/organization/operating-models": { gruppo: "organization", ramo: ["org_struttura"], ordine: 275 },
  "/analytics/org-network": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 330 },
  "/organization": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 340 },
  "/org-director/health": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 350 },
  "/org-director/vrio": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 360 },
  "/users": { gruppo: "people", ramo: [], ordine: 370 },
  "/recruiting": { gruppo: "people", ramo: ["persone_anagrafica"], ordine: 380 },
  "/recruiting/requisitions": { gruppo: "people", ramo: ["persone_anagrafica"], ordine: 390 },
  "/recruiting/postings": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 400 },
  "/recruiting/candidates": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 410 },
  "/recruiting/interviews": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 420 },
  "/recruiting/offers": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 430 },
  "/recruiting/internal-candidates": { gruppo: "people", ramo: ["persone_anagrafica", "sel_interna"], ordine: 440 },
  "/recruiting/internal-mobility": { gruppo: "people", ramo: ["persone_anagrafica", "sel_interna"], ordine: 450 },
  "/recruiting/matching": { gruppo: "people", ramo: ["persone_anagrafica", "sel_interna"], ordine: 460 },
  "/lifecycle/onboarding": { gruppo: "people", ramo: ["ciclo_vita"], ordine: 470 },
  "/lifecycle/changes": { gruppo: "people", ramo: ["ciclo_vita"], ordine: 480 },
  "/lifecycle/offboarding": { gruppo: "people", ramo: ["ciclo_vita"], ordine: 490 },
  "/analytics/attendance": { gruppo: "people", ramo: ["persone_tempo"], ordine: 500 },
  "/time-off": { gruppo: "people", ramo: ["persone_tempo"], ordine: 510 },
  "/analytics/overtime": { gruppo: "people", ramo: ["persone_tempo"], ordine: 520 },
  "/shifts": { gruppo: "people", ramo: ["persone_tempo"], ordine: 530 },
  "/compensation/merit-cycles": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 540 },
  "/compensation-intelligence": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 550 },
  "/compensation/benefits": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 560 },
  "/analytics/compensation": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 570 },
  "/goals": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 580 },
  "/okrs": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 590 },
  "/admin/catalogo-kpi": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 600 },
  "/analytics/kpi": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 610 },
  "/assessments": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 620 },
  "/performance": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 630 },
  "/performance/cycles": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 632 },
  "/performance/calibration": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 634 },
  "/career-succession": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 640 },
  "/career-paths": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 642 },
  "/succession/pools": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 644 },
  "/insights/succession-readiness": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 650 },
  "/talent-review": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 660 },
  "/mentorship": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 670 },
  "/skills": { gruppo: "people", ramo: ["comp_mappa"], ordine: 680 },
  "/skill-taxonomy": { gruppo: "people", ramo: ["comp_mappa"], ordine: 690 },
  "/analytics/skills": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 700 },
  "/analytics/skills-by-category": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 710 },
  "/analytics/skills-graph": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 720 },
  "/analytics/skills-group-share": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 730 },
  "/insights/skill-gap": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 740 },
  "/learning": { gruppo: "people", ramo: ["comp_formazione"], ordine: 750 },
  "/learning/mandatory": { gruppo: "people", ramo: ["comp_formazione"], ordine: 760 },
  "/learning/paths": { gruppo: "people", ramo: ["comp_formazione"], ordine: 770 },
  "/learning/training-initiatives": { gruppo: "people", ramo: ["comp_formazione"], ordine: 780 },
  "/analytics/workforce": { gruppo: "people", ramo: ["analytics"], ordine: 790 },
  "/analytics/workforce-planning": { gruppo: "people", ramo: ["analytics"], ordine: 800 },
  "/insights": { gruppo: "people", ramo: ["analytics"], ordine: 810 },
  "/engagement": { gruppo: "people", ramo: ["analytics"], ordine: 820 },
  "/scenarios": { gruppo: "people", ramo: ["analytics"], ordine: 830 },
  "/analytics/predictions": { gruppo: "people", ramo: ["analytics"], ordine: 840 },
  "/visualizations": { gruppo: "people", ramo: ["analytics"], ordine: 850 },
  "/organization/backstage": { gruppo: "agenti", ramo: ["ag_ghost"], ordine: 860 },
  "/agents/cockpit": { gruppo: "agenti", ramo: ["ag_ghost"], ordine: 870 },
  "/admin/agent-capabilities": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 880 },
  "/agents/tokens": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 890 },
  "/agents/signals": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 900 },
  "/admin/agent-requests": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 910 },
  "/admin/agent-weekly-summary": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 920 },
  "/org-director/advisor": { gruppo: "agenti", ramo: ["ag_assistenti"], ordine: 930 },
  "/agents/conversations": { gruppo: "agenti", ramo: ["ag_assistenti"], ordine: 940 },
  "/admin/roles": { gruppo: "compliance", ramo: ["conf_accessi"], ordine: 950 },
  "/admin/mfa-policy": { gruppo: "compliance", ramo: ["conf_accessi"], ordine: 960 },
  "/provenance": { gruppo: "compliance", ramo: ["conf_registri"], ordine: 970 },
  "/generated-origins": { gruppo: "compliance", ramo: ["conf_registri"], ordine: 980 },
  "/admin/gdpr": { gruppo: "compliance", ramo: ["conf_privacy"], ordine: 990 },
  "/whistleblowing-console": { gruppo: "compliance", ramo: ["conf_privacy"], ordine: 1000 },
  "/me": { gruppo: "me", ramo: [], ordine: 1010 },
  "/me/team": { gruppo: "me", ramo: ["me_lavoro"], ordine: 1030 },
  "/me/delegations": { gruppo: "me", ramo: ["me_lavoro"], ordine: 1040 },
  "/me/approvals": { gruppo: "me", ramo: ["me_lavoro"], ordine: 1050 },
  "/me/time-off": { gruppo: "me", ramo: ["me_lavoro"], ordine: 1060 },
  "/me/requests": { gruppo: "me", ramo: ["me_lavoro"], ordine: 1070 },
  "/me/notifications": { gruppo: "me", ramo: ["me_comunicazioni"], ordine: 1080 },
  "/me/inbox": { gruppo: "me", ramo: ["me_comunicazioni"], ordine: 1090 },
  "/me/surveys": { gruppo: "me", ramo: ["me_comunicazioni"], ordine: 1100 },
  "/me/profile": { gruppo: "me", ramo: ["me_profilo"], ordine: 1110 },
  "/me/documents": { gruppo: "me", ramo: ["me_profilo", "me_docs"], ordine: 1120 },
  "/me/handbook": { gruppo: "me", ramo: ["me_profilo", "me_docs"], ordine: 1130 },
  "/me/faldone": { gruppo: "me", ramo: ["me_profilo", "me_docs"], ordine: 1140 },
  "/me/security": { gruppo: "me", ramo: ["me_profilo"], ordine: 1150 },
  "/me/skills": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1160 },
  "/me/certifications": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1170 },
  "/me/gaps": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1180 },
  "/me/skills/self-assessment": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1190 },
  "/me/learning": { gruppo: "me", ramo: ["me_crescita", "formazione"], ordine: 1200 },
  "/me/learning/catalogue": { gruppo: "me", ramo: ["me_crescita", "formazione"], ordine: 1210 },
  "/me/career": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1220 },
  "/me/positions": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1230 },
  "/me/matching": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1240 },
  "/me/career/target": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1250 },
  "/me/performance": { gruppo: "me", ramo: ["me_risultati"], ordine: 1260 },
  "/me/kpis": { gruppo: "me", ramo: ["me_risultati"], ordine: 1270 },
  "/me/analytics": { gruppo: "me", ramo: ["me_risultati"], ordine: 1280 },
  "/process-owner": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 1290 },
};

/** Icone dei gruppi e dei rami (lucide, forma PascalCase, tutte presenti nella mappa del layout). */
export const ICONA_GRUPPO: Record<string, string> = {
  agenti: "BotMessageSquare",
  compliance: "ShieldCheck",
  configuration: "Settings",
  dashboards: "LayoutDashboard",
  me: "House",
  organization: "Network",
  people: "Users",
  processes: "Workflow",
};
export const ICONA_RAMO: Record<string, string> = {
  ciclo_vita: "RefreshCw",
  ag_assistenti: "MessageCircleMore",
  ag_ghost: "Ghost",
  analytics: "ChartPie",
  carriera: "Map",
  cfg_agenti: "ShieldCheck",
  cfg_dati: "Database",
  cfg_modello: "Blocks",
  cfg_piattaforma: "ServerCog",
  comp_analisi: "ChartNoAxesCombined",
  conf_privacy: "Megaphone",
  me_comunicazioni: "MessagesSquare",
  comp: "Layers",
  configuration: "Settings",
  comp_formazione: "BookOpen",
  comp_mappa: "Puzzle",
  conf_accessi: "KeyRound",
  conf_registri: "ScrollText",
  dash_aree: "LayoutGrid",
  dash_azienda: "Building",
  dash_processi: "Workflow",
  formazione: "BookCopy",
  me_crescita: "TrendingUp",
  me_docs: "FolderOpen",
  me_lavoro: "Briefcase",
  me_profilo: "User",
  me_risultati: "Medal",
  org_diagnosi: "Stethoscope",
  org_scenari: "GitBranch",
  org_struttura: "Building2",
  persone_anagrafica: "Contact",
  persone_retribuzioni: "Coins",
  persone_tempo: "Clock",
  sel_interna: "UserCheck",
  talent: "Star",
  talento_risultati: "Target",
  talento_sviluppo: "Sprout",
};

/** Icona outlined univoca di ogni voce (Enzo, 2026-11-28): vale in attesa che il registro la porti (000484). */
export const ICONA_VOCE: Record<string, string> = {
  "/admin/agent-capabilities": "Cpu",
  "/admin/agent-weekly-summary": "CalendarRange",
  "/dashboard": "LayoutPanelTop",
  "/dashboard/company": "AppWindow",
  "/dashboard/tenant": "Factory",
  "/dashboard/platform": "ServerCog",
  "/dashboard/org": "Gauge",
  "/org-director": "Compass",
  "/dashboard/branch": "Store",
  "/dashboard/process": "GitCompare",
  "/processes": "ListTree",
  "/approvals": "CheckCheck",
  "/process-owner": "GitBranch",
  "/projects": "FolderKanban",
  "/dashboard/hr": "UserRoundCog",
  "/organization/org-chart": "Waypoints",
  "/positions": "IdCard",
  "/job-catalog": "BriefcaseBusiness",
  "/organization": "ChartNoAxesCombined",
  "/org-director/health": "HeartPulse",
  "/org-director/vrio": "Award",
  "/users": "UsersRound",
  "/analytics/attendance": "Timer",
  "/time-off": "CalendarDays",
  "/analytics/compensation": "Wallet",
  "/skills": "Brain",
  "/skill-taxonomy": "Shapes",
  "/analytics/skills": "ChartColumn",
  "/learning": "School",
  "/learning/training-initiatives": "Presentation",
  "/recruiting": "UserPlus",
  "/goals": "Goal",
  "/analytics/kpi": "ChartLine",
  "/okrs": "Flag",
  "/performance": "ThumbsUp",
  "/talent-review": "Grid3x3",
  "/career-succession": "Signpost",
  "/analytics/workforce": "ChartArea",
  "/insights": "Radar",
  "/engagement": "MessageSquareHeart",
  "/visualizations": "ChartScatter",
  "/organization/backstage": "Clapperboard",
  "/org-director/advisor": "Lightbulb",
  "/me": "DoorOpen",
  "/me/team": "ContactRound",
  "/me/delegations": "Handshake",
  "/me/approvals": "CircleCheckBig",
  "/me/profile": "CircleUser",
  "/me/time-off": "CalendarCheck",
  "/me/documents": "FileText",
  "/me/handbook": "BookMarked",
  "/me/surveys": "ClipboardList",
  "/me/inbox": "Inbox",
  "/me/security": "Shield",
  "/me/skills": "Sparkles",
  "/me/skills/self-assessment": "ClipboardCheck",
  "/me/gaps": "Crosshair",
  "/me/certifications": "BadgeCheck",
  "/me/learning": "BookOpenCheck",
  "/me/learning/catalogue": "Library",
  "/me/career": "Milestone",
  "/me/career/target": "FlagTriangleRight",
  "/me/matching": "Telescope",
  "/me/positions": "Armchair",
  "/me/performance": "Trophy",
  "/me/kpis": "CircleDot",
  "/me/analytics": "ChartSpline",
  "/admin/roles": "UserCheck",
  "/admin/mfa-policy": "Fingerprint",
  "/provenance": "FileSearch",
  "/generated-origins": "DatabaseZap",
  "/whistleblowing-console": "TriangleAlert",
  "/content": "Newspaper",
  "/blueprints": "DraftingCompass",
  "/tenant-blueprints": "FileStack",
  "/tenants": "Landmark",
  "/consolidation": "GitMerge",
  "/admin/catalogo-kpi": "ListChecks",
  "/admin/tassonomie": "Tags",
  "/seed-acquisition/runs": "Download",
  "/system-health": "Activity",
  "/leads": "Contact",
  /* Pagine nate dal piano docs/piani/PIANO_pagine-mancanti-sidebar_20261130.md (icone del prototipo) */
  "/recruiting/interviews": "MessagesSquare",
  "/recruiting/offers": "FileSignature",
  "/analytics/predictions": "TrendingUpDown",
  "/organization/hierarchy-levels": "ChartGantt",
  "/organization/branches": "Store",
  "/organization/teams": "UsersRound",
  "/scenarios": "Split",
  "/learning/paths": "Route",
  "/learning/mandatory": "BadgeAlert",
  "/compensation/merit-cycles": "CalendarSync",
  "/compensation/benefits": "HeartHandshake",
  "/shifts": "CalendarClock",
  "/recruiting/matching": "Combine",
  "/recruiting/internal-candidates": "UserSearch",
  "/recruiting/internal-mobility": "ArrowLeftRight",
  "/analytics/workforce-planning": "ClipboardList",
  "/lifecycle/onboarding": "DoorOpen",
  "/lifecycle/changes": "Shuffle",
  "/lifecycle/offboarding": "DoorClosed",
  "/agents/signals": "Siren",
  "/agents/tokens": "KeySquare",
  "/agents/conversations": "MessageSquareText",
  "/me/notifications": "BellRing",
  "/me/requests": "Ticket",
  "/admin/gdpr": "ShieldCheck",
  "/recruiting/requisitions": "ClipboardList",
  "/recruiting/postings": "Megaphone",
  "/recruiting/candidates": "Users",
  "/analytics/skills-graph": "Share2",
  "/admin/dati-di-riferimento": "Database",
  "/admin/agent-requests": "Cpu",
  "/me/faldone": "FolderOpen",
  /* Sidebar v7 completata (2026-12-06): voci nuove, riaccese o rimaste senza icona propria. */
  "/dashboard/divisions": "Boxes",
  "/dashboard/directions": "Columns3",
  "/dashboard/staff": "LifeBuoy",
  "/dashboard/headquarters": "University",
  "/agents/cockpit": "Joystick",
  "/tenant-processes": "FolderTree",
  "/analytics/org-network": "Orbit",
  "/analytics/overtime": "AlarmClock",
  "/compensation-intelligence": "BadgeEuro",
  "/analytics/skills-by-category": "LayoutList",
  "/analytics/skills-group-share": "ChartBarStacked",
  "/insights/skill-gap": "Scale",
  "/insights/succession-readiness": "Hourglass",
  "/assessments": "ClipboardPen",
  "/mentorship": "GraduationCap",
  "/tenant-processes/ispeziona": "ScanSearch",
  "/projects/ispeziona": "ScanEye",
  "/tenant-projects": "FolderOpenDot",
  "/dashboard/projects": "ChartGantt",
  "/project-catalog": "LibraryBig",
  "/project-approvals": "BadgeCheck",
  "/organization/operating-models": "Cog",
  "/performance/cycles": "RefreshCcwDot",
  "/performance/calibration": "SlidersHorizontal",
  "/career-paths": "Footprints",
  "/succession/pools": "Armchair",
};
