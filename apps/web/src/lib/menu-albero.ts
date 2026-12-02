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
  "/dashboard/hr": ["dash_aree"],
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
  "/dashboard/hr": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 70 },
  "/dashboard/staff": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 80 },
  "/dashboard/divisions": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 90 },
  "/dashboard/directions": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 100 },
  "/dashboard/branch": { gruppo: "dashboards", ramo: ["dash_aree"], ordine: 110 },
  "/organization/org-chart": { gruppo: "organization", ramo: ["org_struttura"], ordine: 120 },
  "/organization/hierarchy-levels": { gruppo: "organization", ramo: ["org_struttura"], ordine: 130 },
  "/positions": { gruppo: "organization", ramo: ["org_struttura"], ordine: 140 },
  "/job-catalog": { gruppo: "organization", ramo: ["org_struttura"], ordine: 150 },
  "/organization/branches": { gruppo: "organization", ramo: ["org_struttura"], ordine: 160 },
  "/organization/teams": { gruppo: "organization", ramo: ["org_struttura"], ordine: 170 },
  "/analytics/org-network": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 180 },
  "/organization": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 190 },
  "/org-director/health": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 200 },
  "/org-director/vrio": { gruppo: "organization", ramo: ["org_diagnosi"], ordine: 210 },
  "/projects": { gruppo: "organization", ramo: ["org_scenari", "progetti"], ordine: 270 },
  "/dashboard/process": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 230 },
  "/tenant-processes": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 240 },
  "/processes": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 250 },
  "/approvals": { gruppo: "organization", ramo: ["org_scenari", "dash_processi"], ordine: 260 },
  "/users": { gruppo: "people", ramo: [], ordine: 270 },
  "/recruiting": { gruppo: "people", ramo: ["persone_anagrafica"], ordine: 280 },
  "/recruiting/requisitions": { gruppo: "people", ramo: ["persone_anagrafica"], ordine: 290 },
  "/recruiting/postings": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 300 },
  "/recruiting/candidates": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 310 },
  "/recruiting/interviews": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 320 },
  "/recruiting/offers": { gruppo: "people", ramo: ["persone_anagrafica", "sel_esterna"], ordine: 330 },
  "/recruiting/internal-candidates": { gruppo: "people", ramo: ["persone_anagrafica", "sel_interna"], ordine: 340 },
  "/recruiting/internal-mobility": { gruppo: "people", ramo: ["persone_anagrafica", "sel_interna"], ordine: 350 },
  "/recruiting/matching": { gruppo: "people", ramo: ["persone_anagrafica", "sel_interna"], ordine: 360 },
  "/lifecycle/onboarding": { gruppo: "people", ramo: ["ciclo_vita"], ordine: 370 },
  "/lifecycle/changes": { gruppo: "people", ramo: ["ciclo_vita"], ordine: 380 },
  "/lifecycle/offboarding": { gruppo: "people", ramo: ["ciclo_vita"], ordine: 390 },
  "/analytics/attendance": { gruppo: "people", ramo: ["persone_tempo"], ordine: 400 },
  "/time-off": { gruppo: "people", ramo: ["persone_tempo"], ordine: 410 },
  "/analytics/overtime": { gruppo: "people", ramo: ["persone_tempo"], ordine: 420 },
  "/shifts": { gruppo: "people", ramo: ["persone_tempo"], ordine: 430 },
  "/compensation/merit-cycles": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 440 },
  "/compensation-intelligence": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 450 },
  "/compensation/benefits": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 460 },
  "/analytics/compensation": { gruppo: "people", ramo: ["persone_retribuzioni"], ordine: 470 },
  "/goals": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 480 },
  "/okrs": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 490 },
  "/admin/catalogo-kpi": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 500 },
  "/analytics/kpi": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 510 },
  "/assessments": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 520 },
  "/performance": { gruppo: "people", ramo: ["talent", "talento_risultati"], ordine: 530 },
  "/career-succession": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 540 },
  "/insights/succession-readiness": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 550 },
  "/talent-review": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 560 },
  "/mentorship": { gruppo: "people", ramo: ["talent", "talento_sviluppo"], ordine: 570 },
  "/skills": { gruppo: "people", ramo: ["comp_mappa"], ordine: 580 },
  "/skill-taxonomy": { gruppo: "people", ramo: ["comp_mappa"], ordine: 590 },
  "/analytics/skills": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 600 },
  "/analytics/skills-by-category": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 610 },
  "/analytics/skills-graph": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 620 },
  "/analytics/skills-group-share": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 630 },
  "/insights/skill-gap": { gruppo: "people", ramo: ["comp_mappa", "comp_analisi"], ordine: 640 },
  "/learning": { gruppo: "people", ramo: ["comp_formazione"], ordine: 650 },
  "/learning/mandatory": { gruppo: "people", ramo: ["comp_formazione"], ordine: 660 },
  "/learning/paths": { gruppo: "people", ramo: ["comp_formazione"], ordine: 670 },
  "/learning/training-initiatives": { gruppo: "people", ramo: ["comp_formazione"], ordine: 680 },
  "/analytics/workforce": { gruppo: "people", ramo: ["analytics"], ordine: 690 },
  "/analytics/workforce-planning": { gruppo: "people", ramo: ["analytics"], ordine: 700 },
  "/insights": { gruppo: "people", ramo: ["analytics"], ordine: 710 },
  "/engagement": { gruppo: "people", ramo: ["analytics"], ordine: 720 },
  "/scenarios": { gruppo: "people", ramo: ["analytics"], ordine: 730 },
  "/analytics/predictions": { gruppo: "people", ramo: ["analytics"], ordine: 740 },
  "/visualizations": { gruppo: "people", ramo: ["analytics"], ordine: 750 },
  "/organization/backstage": { gruppo: "agenti", ramo: ["ag_ghost"], ordine: 760 },
  "/agents/cockpit": { gruppo: "agenti", ramo: ["ag_ghost"], ordine: 770 },
  "/admin/agent-capabilities": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 780 },
  "/agents/tokens": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 790 },
  "/agents/signals": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 800 },
  "/admin/agent-requests": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 810 },
  "/admin/agent-weekly-summary": { gruppo: "agenti", ramo: ["cfg_agenti"], ordine: 820 },
  "/org-director/advisor": { gruppo: "agenti", ramo: ["ag_assistenti"], ordine: 830 },
  "/agents/conversations": { gruppo: "agenti", ramo: ["ag_assistenti"], ordine: 840 },
  "/me": { gruppo: "me", ramo: [], ordine: 850 },
  "/me/org-chart": { gruppo: "me", ramo: ["me_lavoro"], ordine: 860 },
  "/me/team": { gruppo: "me", ramo: ["me_lavoro"], ordine: 870 },
  "/me/delegations": { gruppo: "me", ramo: ["me_lavoro"], ordine: 880 },
  "/me/approvals": { gruppo: "me", ramo: ["me_lavoro"], ordine: 890 },
  "/me/time-off": { gruppo: "me", ramo: ["me_lavoro"], ordine: 900 },
  "/me/requests": { gruppo: "me", ramo: ["me_lavoro"], ordine: 910 },
  "/me/notifications": { gruppo: "me", ramo: ["me_comunicazioni"], ordine: 920 },
  "/me/inbox": { gruppo: "me", ramo: ["me_comunicazioni"], ordine: 930 },
  "/me/surveys": { gruppo: "me", ramo: ["me_comunicazioni"], ordine: 940 },
  "/me/profile": { gruppo: "me", ramo: ["me_profilo"], ordine: 950 },
  "/me/documents": { gruppo: "me", ramo: ["me_profilo", "me_docs"], ordine: 960 },
  "/me/handbook": { gruppo: "me", ramo: ["me_profilo", "me_docs"], ordine: 970 },
  "/me/faldone": { gruppo: "me", ramo: ["me_profilo", "me_docs"], ordine: 980 },
  "/me/security": { gruppo: "me", ramo: ["me_profilo"], ordine: 990 },
  "/me/skills": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1000 },
  "/me/certifications": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1010 },
  "/me/gaps": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1020 },
  "/me/skills/self-assessment": { gruppo: "me", ramo: ["me_crescita", "comp"], ordine: 1030 },
  "/me/learning": { gruppo: "me", ramo: ["me_crescita", "formazione"], ordine: 1040 },
  "/me/learning/catalogue": { gruppo: "me", ramo: ["me_crescita", "formazione"], ordine: 1050 },
  "/me/career": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1060 },
  "/me/positions": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1070 },
  "/me/matching": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1080 },
  "/me/career/target": { gruppo: "me", ramo: ["me_crescita", "carriera"], ordine: 1090 },
  "/me/performance": { gruppo: "me", ramo: ["me_risultati"], ordine: 1100 },
  "/me/kpis": { gruppo: "me", ramo: ["me_risultati"], ordine: 1110 },
  "/me/analytics": { gruppo: "me", ramo: ["me_risultati"], ordine: 1120 },
  "/admin/roles": { gruppo: "compliance", ramo: ["conf_accessi"], ordine: 1130 },
  "/admin/mfa-policy": { gruppo: "compliance", ramo: ["conf_accessi"], ordine: 1140 },
  "/provenance": { gruppo: "compliance", ramo: ["conf_registri"], ordine: 1150 },
  "/generated-origins": { gruppo: "compliance", ramo: ["conf_registri"], ordine: 1160 },
  "/admin/gdpr": { gruppo: "compliance", ramo: ["conf_privacy"], ordine: 1170 },
  "/whistleblowing-console": { gruppo: "compliance", ramo: ["conf_privacy"], ordine: 1180 },
  "/blueprints": { gruppo: "configuration", ramo: ["cfg_modello"], ordine: 1190 },
  "/tenant-blueprints": { gruppo: "configuration", ramo: ["cfg_modello"], ordine: 1200 },
  "/consolidation": { gruppo: "configuration", ramo: ["cfg_dati"], ordine: 1210 },
  "/admin/tassonomie": { gruppo: "configuration", ramo: ["cfg_dati"], ordine: 1220 },
  "/seed-acquisition/runs": { gruppo: "configuration", ramo: ["cfg_dati"], ordine: 1230 },
  "/admin/dati-di-riferimento": { gruppo: "configuration", ramo: ["cfg_dati"], ordine: 1240 },
  "/tenants": { gruppo: "configuration", ramo: ["cfg_piattaforma"], ordine: 1250 },
  "/system-health": { gruppo: "configuration", ramo: ["cfg_piattaforma"], ordine: 1260 },
  "/content": { gruppo: "configuration", ramo: ["cfg_piattaforma"], ordine: 1270 },
  "/leads": { gruppo: "configuration", ramo: ["cfg_piattaforma"], ordine: 1280 },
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
  "/me/org-chart": "Share2",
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
};
