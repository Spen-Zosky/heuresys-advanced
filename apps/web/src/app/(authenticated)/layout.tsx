"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { AvvisoBozzaConsolidamento } from "@/components/avviso-bozza-consolidamento";
import {
  Button,
  CommandPalette,
  DashboardShell,
  DashboardHeader,
  DashboardFooter,
  HeuresysWordmark,
  HeuresysLogoBadge,
  type NavGroup,
  type UserIdentity,
} from "@heuresys/ui";
import {
  Activity,
  Award,
  BadgeCheck,
  Blocks,
  Ghost,
  BookMarked,
  CalendarRange,
  Cpu,
  BookOpen,
  Briefcase,
  BriefcaseBusiness,
  Building,
  Building2,
  CalendarDays,
  ChartColumn,
  ChartNoAxesCombined,
  ChartPie,
  CheckCheck,
  Circle,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Coins,
  Compass,
  Contact,
  Crosshair,
  Database,
  DatabaseZap,
  FileStack,
  FileText,
  Fingerprint,
  Flag,
  FolderKanban,
  Gauge,
  GitBranch,
  GitMerge,
  GraduationCap,
  Grid3x3,
  Handshake,
  HeartPulse,
  House,
  Inbox,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Library,
  Lightbulb,
  Megaphone,
  MessageSquareHeart,
  Network,
  Newspaper,
  PieChart,
  Puzzle,
  Radar,
  Route,
  ScrollText,
  ServerCog,
  Shapes,
  Tags,
  ListChecks,
  Shield,
  ShieldCheck,
  Sprout,
  Star,
  Store,
  Target,
  Telescope,
  TrendingUp,
  TriangleAlert,
  User,
  UserCog,
  UserPlus,
  Users,
  UsersRound,
  Workflow,
  LogOut,
  AppWindow,
  Armchair,
  BookCopy,
  BookOpenCheck,
  BotMessageSquare,
  Brain,
  CalendarCheck,
  ChartArea,
  ChartLine,
  ChartScatter,
  ChartSpline,
  CircleCheckBig,
  CircleDot,
  CircleUser,
  Clapperboard,
  ContactRound,
  DoorOpen,
  Download,
  DraftingCompass,
  Factory,
  FileSearch,
  FlagTriangleRight,
  FolderOpen,
  GitCompare,
  Globe,
  Goal,
  IdCard,
  LayoutGrid,
  LayoutPanelTop,
  ListTree,
  Map as MapIcon,
  Medal,
  MessageCircleMore,
  Milestone,
  Presentation,
  School,
  Settings,
  Share2,
  Signpost,
  Sparkles,
  Stethoscope,
  ThumbsUp,
  Timer,
  Trophy,
  UserCheck,
  UserRoundCog,
  Wallet,
  Waypoints,
  MessagesSquare,
  Split,
  BellRing,
  Ticket,
  MessageSquareText,
  Siren,
  Combine,
  FileSignature,
  TrendingUpDown,
  ChartGantt,
  DoorClosed,
  BadgeAlert,
  CalendarSync,
  HeartHandshake,
  CalendarClock,
  Shuffle,
  UserSearch,
  ArrowLeftRight,
  RefreshCw,
  KeySquare,
  Boxes,
  Columns3,
  LifeBuoy,
  Joystick,
  FolderOpenDot,
  LibraryBig,
  Cog,
  RefreshCcwDot,
  SlidersHorizontal,
  Footprints,
  FolderTree,
  Orbit,
  AlarmClock,
  BadgeEuro,
  LayoutList,
  ChartBarStacked,
  Scale,
  Hourglass,
  ClipboardPen,
  ScanSearch,
  ScanEye,
  University,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { PAGINA_SCELTA_PROFILO, useCurrentUser, useCurrentUserPermissions, useLogout, useMyInterfaces, useMyPreferences, useUpdateMyPreferences } from "../../lib/api/auth";
import { isApiError, SessionExpiredError } from "../../lib/api/errors";
import { setLocale } from "../../lib/i18n";
import { primaryRoleOf } from "../../lib/role-precedence";
import { cognomeNome } from "../../lib/person-label";
import { PreferencesApplier } from "../../components/preferences-applier";
import { StepUpDialog } from "../../components/step-up-dialog";
import { NavigazionePagina, NavigazioneProvider } from "../../components/navigazione-pagina";
import { useIncorniciata } from "../../components/finestra-pagina";
import type { GruppoBarra } from "../../lib/navigazione";
import { chiaviNomePaginaNegata, pageVerdict } from "../../lib/page-guard";
import { PannelloAgente } from "../../components/assistente/finestra-assistente";
import { ContestoAgenteProvider } from "../../lib/agente/contesto";
import { SchedeProvider } from "@/components/scheda-rapida";
import { CorpoGruppo, useScorrimentoMenu } from "../../components/menu-laterale";
import { BarraLaterale } from "../../components/barra-laterale";
import { applicaOrdine, inizialeMaiuscola } from "@/lib/menu-testi";
import { ReteDiPagina } from "../../lib/leggibile";
import { alberoDelGruppo, costruisciDaStruttura, ICONA_GRUPPO, ICONA_RAMO, ICONA_VOCE, ramoDi, type VoceMenu } from "../../lib/menu-albero";
import { ModificaBarra } from "@/components/modifica-barra";
import { useHaMandatoPiattaforma } from "@/lib/scrive-in-piattaforma";
import { useStrutturaPubblicata } from "../../lib/api/ui-structure";

const ICON = "h-4 w-4 shrink-0";

/**
 * Registry icon name (sys_ui_interfaces.icon) → lucide node. Every icon the registry uses
 * must be here (mig. 000484 dichiara le icone di tutte le voci); a name that is missing
 * falls back to FALLBACK_ICON, so no sidebar entry is ever drawn without an icon.
 */
const ICON_MAP: Record<string, ReactNode> = {
  Activity: <Activity className={ICON} />,
  Award: <Award className={ICON} />,
  BadgeCheck: <BadgeCheck className={ICON} />,
  Blocks: <Blocks className={ICON} />,
  Ghost: <Ghost className={ICON} />,
  BookMarked: <BookMarked className={ICON} />,
  CalendarRange: <CalendarRange className={ICON} />,
  Cpu: <Cpu className={ICON} />,
  BookOpen: <BookOpen className={ICON} />,
  Briefcase: <Briefcase className={ICON} />,
  BriefcaseBusiness: <BriefcaseBusiness className={ICON} />,
  Building: <Building className={ICON} />,
  Building2: <Building2 className={ICON} />,
  CalendarDays: <CalendarDays className={ICON} />,
  ChartColumn: <ChartColumn className={ICON} />,
  ChartNoAxesCombined: <ChartNoAxesCombined className={ICON} />,
  ChartPie: <ChartPie className={ICON} />,
  CheckCheck: <CheckCheck className={ICON} />,
  ClipboardCheck: <ClipboardCheck className={ICON} />,
  ClipboardList: <ClipboardList className={ICON} />,
  Clock: <Clock className={ICON} />,
  Coins: <Coins className={ICON} />,
  Compass: <Compass className={ICON} />,
  Contact: <Contact className={ICON} />,
  Crosshair: <Crosshair className={ICON} />,
  Database: <Database className={ICON} />,
  DatabaseZap: <DatabaseZap className={ICON} />,
  FileStack: <FileStack className={ICON} />,
  FileText: <FileText className={ICON} />,
  Fingerprint: <Fingerprint className={ICON} />,
  Flag: <Flag className={ICON} />,
  FolderKanban: <FolderKanban className={ICON} />,
  Gauge: <Gauge className={ICON} />,
  GitBranch: <GitBranch className={ICON} />,
  GitMerge: <GitMerge className={ICON} />,
  GraduationCap: <GraduationCap className={ICON} />,
  Grid3x3: <Grid3x3 className={ICON} />,
  Handshake: <Handshake className={ICON} />,
  HeartPulse: <HeartPulse className={ICON} />,
  House: <House className={ICON} />,
  Inbox: <Inbox className={ICON} />,
  KeyRound: <KeyRound className={ICON} />,
  Landmark: <Landmark className={ICON} />,
  Layers: <Layers className={ICON} />,
  LayoutDashboard: <LayoutDashboard className={ICON} />,
  Library: <Library className={ICON} />,
  Lightbulb: <Lightbulb className={ICON} />,
  Megaphone: <Megaphone className={ICON} />,
  MessageSquareHeart: <MessageSquareHeart className={ICON} />,
  Network: <Network className={ICON} />,
  Newspaper: <Newspaper className={ICON} />,
  PieChart: <PieChart className={ICON} />,
  Puzzle: <Puzzle className={ICON} />,
  Radar: <Radar className={ICON} />,
  Route: <Route className={ICON} />,
  ScrollText: <ScrollText className={ICON} />,
  ServerCog: <ServerCog className={ICON} />,
  Shapes: <Shapes className={ICON} />,
  Tags: <Tags className={ICON} />,
  ListChecks: <ListChecks className={ICON} />,
  Shield: <Shield className={ICON} />,
  ShieldCheck: <ShieldCheck className={ICON} />,
  Sprout: <Sprout className={ICON} />,
  Star: <Star className={ICON} />,
  Store: <Store className={ICON} />,
  Target: <Target className={ICON} />,
  Telescope: <Telescope className={ICON} />,
  TrendingUp: <TrendingUp className={ICON} />,
  TriangleAlert: <TriangleAlert className={ICON} />,
  User: <User className={ICON} />,
  UserCog: <UserCog className={ICON} />,
  UserPlus: <UserPlus className={ICON} />,
  Users: <Users className={ICON} />,
  UsersRound: <UsersRound className={ICON} />,
  Workflow: <Workflow className={ICON} />,
  /* Sidebar v6 (2026-12-06): le voci nuove o riaccese hanno un'icona propria. */
  Boxes: <Boxes className={ICON} />,
  Columns3: <Columns3 className={ICON} />,
  LifeBuoy: <LifeBuoy className={ICON} />,
  Joystick: <Joystick className={ICON} />,
  FolderOpenDot: <FolderOpenDot className={ICON} />,
  LibraryBig: <LibraryBig className={ICON} />,
  Cog: <Cog className={ICON} />,
  RefreshCcwDot: <RefreshCcwDot className={ICON} />,
  SlidersHorizontal: <SlidersHorizontal className={ICON} />,
  Footprints: <Footprints className={ICON} />,
  FolderTree: <FolderTree className={ICON} />,
  Orbit: <Orbit className={ICON} />,
  AlarmClock: <AlarmClock className={ICON} />,
  BadgeEuro: <BadgeEuro className={ICON} />,
  LayoutList: <LayoutList className={ICON} />,
  ChartBarStacked: <ChartBarStacked className={ICON} />,
  Scale: <Scale className={ICON} />,
  Hourglass: <Hourglass className={ICON} />,
  ClipboardPen: <ClipboardPen className={ICON} />,
  ScanSearch: <ScanSearch className={ICON} />,
  ScanEye: <ScanEye className={ICON} />,
  University: <University className={ICON} />,
  AppWindow: <AppWindow className={ICON} />,
  Armchair: <Armchair className={ICON} />,
  BookCopy: <BookCopy className={ICON} />,
  BookOpenCheck: <BookOpenCheck className={ICON} />,
  BotMessageSquare: <BotMessageSquare className={ICON} />,
  Brain: <Brain className={ICON} />,
  CalendarCheck: <CalendarCheck className={ICON} />,
  ChartArea: <ChartArea className={ICON} />,
  ChartLine: <ChartLine className={ICON} />,
  ChartScatter: <ChartScatter className={ICON} />,
  ChartSpline: <ChartSpline className={ICON} />,
  Circle: <Circle className={ICON} />,
  CircleCheckBig: <CircleCheckBig className={ICON} />,
  CircleDot: <CircleDot className={ICON} />,
  CircleUser: <CircleUser className={ICON} />,
  Clapperboard: <Clapperboard className={ICON} />,
  MessagesSquare: <MessagesSquare className={ICON} />,
  Split: <Split className={ICON} />,
  BellRing: <BellRing className={ICON} />,
  Ticket: <Ticket className={ICON} />,
  MessageSquareText: <MessageSquareText className={ICON} />,
  Siren: <Siren className={ICON} />,
  Combine: <Combine className={ICON} />,
  DoorClosed: <DoorClosed className={ICON} />,
  BadgeAlert: <BadgeAlert className={ICON} />,
  CalendarSync: <CalendarSync className={ICON} />,
  HeartHandshake: <HeartHandshake className={ICON} />,
  CalendarClock: <CalendarClock className={ICON} />,
  Shuffle: <Shuffle className={ICON} />,
  UserSearch: <UserSearch className={ICON} />,
  ArrowLeftRight: <ArrowLeftRight className={ICON} />,
  RefreshCw: <RefreshCw className={ICON} />,
  KeySquare: <KeySquare className={ICON} />,
  FileSignature: <FileSignature className={ICON} />,
  TrendingUpDown: <TrendingUpDown className={ICON} />,
  ChartGantt: <ChartGantt className={ICON} />,
  ContactRound: <ContactRound className={ICON} />,
  DoorOpen: <DoorOpen className={ICON} />,
  Download: <Download className={ICON} />,
  DraftingCompass: <DraftingCompass className={ICON} />,
  Factory: <Factory className={ICON} />,
  FileSearch: <FileSearch className={ICON} />,
  FlagTriangleRight: <FlagTriangleRight className={ICON} />,
  FolderOpen: <FolderOpen className={ICON} />,
  GitCompare: <GitCompare className={ICON} />,
  Globe: <Globe className={ICON} />,
  Goal: <Goal className={ICON} />,
  IdCard: <IdCard className={ICON} />,
  LayoutGrid: <LayoutGrid className={ICON} />,
  LayoutPanelTop: <LayoutPanelTop className={ICON} />,
  ListTree: <ListTree className={ICON} />,
  Map: <MapIcon className={ICON} />,
  Medal: <Medal className={ICON} />,
  MessageCircleMore: <MessageCircleMore className={ICON} />,
  Milestone: <Milestone className={ICON} />,
  Presentation: <Presentation className={ICON} />,
  School: <School className={ICON} />,
  Settings: <Settings className={ICON} />,
  Share2: <Share2 className={ICON} />,
  Signpost: <Signpost className={ICON} />,
  Sparkles: <Sparkles className={ICON} />,
  Stethoscope: <Stethoscope className={ICON} />,
  ThumbsUp: <ThumbsUp className={ICON} />,
  Timer: <Timer className={ICON} />,
  Trophy: <Trophy className={ICON} />,
  UserCheck: <UserCheck className={ICON} />,
  UserRoundCog: <UserRoundCog className={ICON} />,
  Wallet: <Wallet className={ICON} />,
  Waypoints: <Waypoints className={ICON} />,
};

/** Shown when an entry declares no icon, or one this map does not know yet. */
const FALLBACK_ICON = <Circle className={ICON} />;

/** Voci entrate nella Panoramica (6/12/2026): non compaiono nel menu di chi ha la Panoramica. */
const VOCI_ASSORBITE_DALLA_PANORAMICA: ReadonlySet<string> = new Set(["/dashboard/company"]);

/** The 4 nav items the E2E suite targets by stable test-id. */
const NAV_TESTID: Record<string, string> = {
  dashboard: "nav-dashboard",
  "me-home": "nav-me",
  positions: "nav-positions",
  users: "nav-users",
};


const nienteDaAscoltare = () => () => {};

/**
 * Il menu nel cassetto del telefono (sotto `md` la barra laterale non c'e': `DashboardShell` la
 * nasconde). Riusa i gruppi e le voci della barra, quindi lo stesso albero, ma senza la logica di
 * compressione della barra. Un clic su un collegamento chiude il cassetto (Esc, che Radix ascolta).
 */
function MenuMobile({ groups }: { groups: NavGroup[] }) {
  return (
    <nav
      data-testid="menu-mobile"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        }
      }}
    >
      {groups.map((g) => (
        <div key={g.id} className="mb-3">
          <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p>
          <ul className="space-y-0.5">
            {g.customContent ??
              (g.items ?? []).map((i) => (
                <li key={i.id}>
                  <a
                    href={i.href}
                    aria-current={i.active ? "page" : undefined}
                    className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {i.icon}
                    <span className="min-w-0 break-words">{i.label}</span>
                  </a>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const pathname = usePathname() ?? "";
  const me = useCurrentUser();
  const ifaces = useMyInterfaces();
  const permessi = useCurrentUserPermissions();
  const struttura = useStrutturaPubblicata();
  const puoModificare = useHaMandatoPiattaforma();
  const logout = useLogout();
  const updatePrefs = useUpdateMyPreferences();
  const prefs = useMyPreferences();
  // C14, React #418 su quasi ogni pagina (giro 11/11): identità, menu e permessi partono dalla
  // copia della scheda (sessionStorage, V-12), che il server non vede. Il server disegnava
  // «Caricamento», il primo disegno del client la pagina intera: HTML diverso, idratazione
  // rifiutata. Finché l'idratazione non è finita si disegna ciò che ha disegnato il server.
  const idratato = useSyncExternalStore(nienteDaAscoltare, () => true, () => false);
  // Navigazione A + C: dentro la finestra ampia di un'altra pagina si disegna solo il contenuto.
  const incorniciata = useIncorniciata();
  useScorrimentoMenu(pathname, idratato && !!me.data && !!ifaces.data);

  // ADR-0066 D2: menu e struttura partono solo a profilo scelto (useSessionePronta); nel passaggio
  // in cui l'identità è appena arrivata e le due letture non sono ancora partite si resta in attesa,
  // invece di disegnare la pagina con un registro vuoto.
  const profiloScelto = !!me.data && me.data.roleSelectionPending !== true;
  if (
    !idratato ||
    me.isLoading ||
    ifaces.isLoading ||
    struttura.isLoading ||
    (profiloScelto && (ifaces.isPending || struttura.isPending))
  ) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <span data-testid="app-loading" className="text-sm text-muted-foreground">{t("loading")}</span>
      </main>
    );
  }
  const sessioneNonLetta = (riprova: () => void) => (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div data-testid="app-error" className="max-w-md text-center">
        <p className="text-sm text-danger">{t("shell:session.error")}</p>
        <button type="button" onClick={riprova} className="mt-3 rounded-control border border-border px-3 py-1.5 text-sm hover:bg-muted">
          {t("common:retry")}
        </button>
      </div>
    </main>
  );
  if (me.isError) {
    if (me.error instanceof SessionExpiredError || (isApiError(me.error) && me.error.status === 401)) {
      router.replace("/login");
      return null;
    }
    // Una rilettura fallita non toglie l'identità che c'è già.
    if (!me.data) return sessioneNonLetta(() => void me.refetch());
  }
  const user = me.data;
  if (!user) {
    router.replace("/login");
    return null;
  }
  // ADR-0066 D2: una sessione che aspetta la scelta del profilo non entra nelle pagine: va alla
  // scelta, e il `next` riporta qui dopo.
  if (user.roleSelectionPending) {
    router.replace(`${PAGINA_SCELTA_PROFILO}?next=${encodeURIComponent(pathname)}`);
    return null;
  }

  // S-1: senza il registro la guardia non può decidere, e una pagina aperta alla cieca è
  // proprio il difetto che la guardia toglie. Si mostra l'errore, non la pagina.
  if (!ifaces.data) return sessioneNonLetta(() => void ifaces.refetch());

  // Senza i permessi i pulsanti restano nascosti (useCan): si dice, invece di lasciarli mancare.
  const avvisoPermessi = permessi.isError && !permessi.data && (
    <div role="alert" data-testid="permessi-non-letti" className="mx-6 mt-4 flex flex-wrap items-center gap-3 rounded-control border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
      <span>{permessi.error instanceof SessionExpiredError ? permessi.error.message : t("shell:session.permissionsError")}</span>
      <Button variant="outline" size="sm" onClick={() => void permessi.refetch()}>
        {t("common:retry")}
      </Button>
    </div>
  );

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  // Build the sidebar from the DB-driven registry (GET /v1/me/interfaces). Server-side gating
  // means we render exactly what is returned. Mig. 000484 groups the entries BY FUNCTION:
  // `sidebarGroup` is the functional group (Dashboard, Organizzazione, Persone, …, and the four
  // groups of the personal area) and is the only thing that shapes the menu. The section
  // (`perspective`) is semantic — PERSONAL is the ESS floor of I17 — and does not decide the
  // order: groups are sorted by the smallest `order` of their entries, which the registry
  // declares in blocks of 100 per group. Every group is collapsible (DashboardSidebar keeps
  // the open/closed state per group id).
  // 6/12/2026 (Enzo): «Panoramica azienda» è entrata nella Panoramica. Chi apre la Panoramica non ha
  // più la voce dell'azienda; chi ha solo il cruscotto Azienda (nessun permesso sulla Panoramica) la tiene.
  // (Calcolo semplice e non un hook: sopra ci sono uscite anticipate.)
  const tutteLeSezioni = ifaces.data?.perspectives ?? [];
  const conPanoramica = tutteLeSezioni.some((s) => s.interfaces.some((i) => i.route === "/dashboard"));
  const sections = conPanoramica
    ? tutteLeSezioni.map((s) => ({ ...s, interfaces: s.interfaces.filter((i) => !VOCI_ASSORBITE_DALLA_PANORAMICA.has(i.route)) }))
    : tutteLeSezioni;
  // Una voce sola accesa: la rotta più lunga che contiene la pagina. Con la sola regola del
  // prefisso «/dashboard» restava accesa anche su «/dashboard/company», insieme alla sua voce.
  const allRoutes = sections.flatMap((s) => s.interfaces.map((i) => i.route));
  const perPrefisso = allRoutes
    .filter((r) => isActive(r))
    .reduce<string | null>((best, r) => (best === null || r.length > best.length ? r : best), null);
  // Navigazione A + C (Enzo, 7/12): le schede sono le voci del sottogruppo, quindi ogni scheda è una voce e
  // la voce accesa è sempre quella della pagina (la rotta più lunga che la contiene). Le schede scritte a mano
  // di S1009, che accendevano la voce di un'altra pagina, non ci sono più.
  const activeRoute = perPrefisso;

  // C6 (piano interfaccia sistematica): voci con Link di Next e rami più profondi, vedi
  // components/menu-laterale.tsx e lib/menu-albero.ts. I gruppi di primo livello restano quelli
  // del registro (000484), nell'ordine del registro; i gruppi personali si fondono in uno.
  const byGroup = new Map<string, Array<VoceMenu & { ramo: string[] }>>();
  for (const section of sections) {
    for (const i of section.interfaces) {
      const { gruppo, ramo, ordine } = ramoDi(i.route, i.sidebarGroup);
      // Il registro delle interfacce porta le etichette in italiano; i nomi della struttura scelta da Enzo (2/12)
      // stanno per rotta in `shell:nav.voci.<rotta>`, in italiano e in inglese; senza traduzione vale il registro.
      const etichetta = t(`shell:nav.voci.${i.route.replace(/^\//, "").replace(/\//g, "_")}`, { defaultValue: i.label });
      const voce = { id: i.code, label: inizialeMaiuscola(etichetta), href: i.route, icona: ICONA_VOCE[i.route] ?? i.icon ?? null, ordine: ordine ?? i.order, ramo, ...(NAV_TESTID[i.code] ? { testId: NAV_TESTID[i.code] } : {}) };
      const arr = byGroup.get(gruppo);
      if (arr) arr.push(voce);
      else byGroup.set(gruppo, [voce]);
    }
  }
  const minOrder = (items: Array<{ ordine: number }>) => Math.min(...items.map((i) => i.ordine));
  const iconaDi = (v: VoceMenu) => ICON_MAP[v.icona ?? ""] ?? FALLBACK_ICON;
  const nomeRamo = (r: { chiave: string; etichetta?: string }) => r.etichetta ?? t(`shell:nav.rami.${r.chiave}`, { defaultValue: r.chiave });
  const iconaRamoDi = (chiave: string, icona?: string | null): ReactNode => ICON_MAP[icona ?? ICONA_RAMO[chiave] ?? ""] ?? null;
  const iconeGruppi: Record<string, ReactNode> = Object.fromEntries(
    [...byGroup.keys()].map((sub) => [`nav-${sub}`, ICON_MAP[ICONA_GRUPPO[sub] ?? ""] ?? FALLBACK_ICON]),
  );
  // Gli alberi che la barra disegna servono anche alla testa della pagina (filo e schede del sottogruppo).
  let gruppiBarra: GruppoBarra[] = [...byGroup.entries()]
    .sort(([, a], [, b]) => minOrder(a) - minOrder(b))
    .map(([sub, items]) => ({
      id: sub,
      etichetta: t(`shell:nav.groups.${sub === "me" ? "me_area" : sub}`, { defaultValue: sub }),
      albero: alberoDelGruppo(items),
    }));
  const groupsDelCodice: NavGroup[] = gruppiBarra.map((g) => ({
    id: `nav-${g.id}`,
    label: g.etichetta,
    customContent: <CorpoGruppo id={`nav-${g.id}`} albero={g.albero} attiva={activeRoute} icone={iconaDi} iconaRamo={iconaRamoDi} />,
  }));

  // Passo 2 del pennino: se esiste una struttura pubblicata nel database vale per tutti; senza,
  // resta quella del codice. La struttura non dà accesso: le voci sono quelle che il ruolo può aprire.
  const pubblicata = struttura.data?.published ?? null;
  let groups: NavGroup[] = groupsDelCodice;
  if (pubblicata) {
    const visibili = new Map<string, VoceMenu & { gruppoCodice: string }>();
    for (const section of sections) {
      for (const i of section.interfaces) {
        const etichetta = t(`shell:nav.voci.${i.route.replace(/^\//, "").replace(/\//g, "_")}`, { defaultValue: i.label });
        visibili.set(i.code, {
          id: i.code, label: inizialeMaiuscola(etichetta), href: i.route, icona: ICONA_VOCE[i.route] ?? i.icon ?? null,
          ordine: i.order, gruppoCodice: ramoDi(i.route, i.sidebarGroup).gruppo,
          ...(NAV_TESTID[i.code] ? { testId: NAV_TESTID[i.code] } : {}),
        });
      }
    }
    const daStruttura = costruisciDaStruttura(pubblicata.nodes, visibili, i18n.language);
    gruppiBarra = daStruttura.map((g) => ({ id: g.id, etichetta: g.etichetta, albero: g.albero }));
    groups = daStruttura.map((g) => ({
      id: `nav-${g.id}`,
      label: g.etichetta,
      customContent: <CorpoGruppo id={`nav-${g.id}`} albero={g.albero} attiva={activeRoute} icone={iconaDi} iconaRamo={iconaRamoDi} />,
    }));
    for (const g of daStruttura) iconeGruppi[`nav-${g.id}`] = ICON_MAP[g.icona ?? ""] ?? FALLBACK_ICON;
  }

  // L'ordine dei gruppi scelto dalla persona (preferenze sul server) vale anche per il menu mobile e
  // per la ricerca Ctrl+K, non solo per la barra a sinistra (che lo applica da sé, in `BarraLaterale`).
  // Con una struttura pubblicata l'ordine dei gruppi è quello della struttura, per tutti.
  const puoRiordinare = (user.roles ?? []).includes("PLATFORM_ADMIN") && !pubblicata;
  const ordinePersonale = applicaOrdine(groups.map((g) => g.id), puoRiordinare ? (prefs.data?.sidebarOrder ?? null) : null);
  const gruppiPersonali = ordinePersonale.map((id) => groups.find((g) => g.id === id)).filter((g): g is NavGroup => !!g);

  // D1 (giro qa-web 18/11): la ricerca in alto (Ctrl+K) si apriva su «Nessun comando configurato». Ora offre le
  // pagine a cui la persona ha accesso, le stesse del menu laterale (il registro già filtra per mandato), con
  // l'etichetta del menu nella lingua scelta e raggruppate come nel menu.
  const contenutoPalette = [...byGroup.entries()]
    .sort(([a], [b]) => ordinePersonale.indexOf(`nav-${a}`) - ordinePersonale.indexOf(`nav-${b}`))
    .map(([sub, items]) => (
      <CommandPalette.Group key={`pal-${sub}`} heading={t(`shell:nav.groups.${sub === "me" ? "me_area" : sub}`, { defaultValue: sub })}>
        {[...items].sort((a, b) => a.ordine - b.ordine).map((v) => (
          <CommandPalette.Item
            key={v.id}
            value={`${typeof v.label === "string" ? v.label : v.id} ${v.id}`}
            onSelect={() => router.push(v.href)}
          >
            {v.label}
          </CommandPalette.Item>
        ))}
      </CommandPalette.Group>
    ));

  const verdict = pageVerdict(pathname, ifaces.data?.routes ?? []);
  // La pagina negata si nomina a parole (voce di menu o scheda), mai col percorso tecnico, e mai
  // col nome della pagina principale del suo gruppo (K29).
  const nomePaginaNegata =
    verdict.kind === "denied"
      ? chiaviNomePaginaNegata(pathname, verdict)
          .map((k) => t(k, { defaultValue: "" }))
          .find((n) => n !== "") ?? ""
      : "";

  const roles = user.roles ?? [];
  // S-22 (INC-16): il tono dell'etichetta non viene più da una lista di sette ruoli scritta
  // qui (che non conosceva i ruoli nati col mandato K), ma dal dato: chi ha nel menu almeno
  // una voce fuori dall'area personale ha un lavoro che va oltre il proprio record.
  const hasAdminRole = sections.some((s) => s.code !== "PERSONAL" && s.interfaces.length > 0);
  // S-01 (forense 15/11): la persona si scrive «Cognome, Nome» (R1); l'email solo se il nome manca.
  const nomeCompleto = cognomeNome({
    displayName: user.displayName?.trim() || null,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
  }).trim();
  const displayName = nomeCompleto || user.email;
  const initials = (
    user.firstName?.trim() && user.lastName?.trim()
      ? `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`
      : nomeCompleto
        ? nomeCompleto.split(/[\s,]+/).filter(Boolean).map((w) => w.charAt(0)).join("").slice(0, 2)
        : user.email.slice(0, 2)
  ).toUpperCase();
  // Non `roles[0]`: l'ordine con cui l'API restituisce i ruoli è arbitrario, e
  // con l'invariante I17 (chiunque è almeno USER) un'amministratrice di tenant
  // finiva presentata come «Dipendente» — vedi lib/role-precedence.ts.
  const primaryRole = primaryRoleOf(roles);
  const identity: UserIdentity = {
    initials,
    username: displayName,
    // label umana, mai il codice RBAC raw (census F4 S1025: 'PLATFORM_ADMIN'
    // renderizzato su ogni pagina admin)
    role: t(`shell:roles.${primaryRole}`, { defaultValue: primaryRole }),
    roleTone: hasAdminRole ? "info" : "warning",
  };

  async function handleLogout() {
    await logout.mutateAsync();
    router.replace("/login");
  }

  // Language lives in the HEADER (S1009): one toggle IT↔EN, persisted to sys_user_preferences
  // (server source of truth) so the choice follows the user across pages and devices. The cookie
  // covers same-device reloads; PreferencesApplier re-applies the server locale on a fresh device.
  function handleToggleLanguage() {
    const next = i18n.language === "it" ? "en" : "it";
    setLocale(next);
    updatePrefs.mutate({ locale: next });
  }

  const paginaNegata = (
        <div data-testid="page-no-access" className="mx-auto w-full min-w-0 max-w-2xl space-y-4 break-words px-6 py-10 [overflow-wrap:anywhere]">
          <header className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">{t("shell:noAccess.title")}</h1>
            <p className="text-sm text-muted-foreground">{nomePaginaNegata ? t("shell:noAccess.body", { pagina: nomePaginaNegata }) : t("shell:noAccess.bodyGenerico")}</p>
          </header>
          <Button variant="outline" size="sm" onClick={() => router.push("/me")}>
            {t("shell:noAccess.home")}
          </Button>
        </div>
  );

  // Dentro la finestra ampia (finestra-pagina.tsx) la pagina è ospite di un'altra: niente barra, niente
  // intestazione, niente ritorno né schede del sottogruppo, niente pannello dell'agente. Restano la guardia,
  // la lingua e il tema della persona, la rete dei riferimenti e la scheda rapida.
  if (incorniciata) {
    return (
      <main aria-label={t("shell:ui.content")} className="min-h-screen bg-background" data-incorniciata="">
        <PreferencesApplier />
        <StepUpDialog />
        {avvisoPermessi}
        {verdict.kind === "denied" ? paginaNegata : (
          <ContestoAgenteProvider>
            <NavigazioneProvider gruppi={gruppiBarra} nomeRamo={nomeRamo} voceAccesa={activeRoute} incorniciata>
              <SchedeProvider>
                <div data-contenuto-pagina="" className="pb-6 pt-2"><ReteDiPagina>{children}</ReteDiPagina></div>
              </SchedeProvider>
            </NavigazioneProvider>
          </ContestoAgenteProvider>
        )}
      </main>
    );
  }

  return (
    <DashboardShell
      // K03 (giro forense del 23/11/2026, @heuresys/ui 1.7.1): il landmark main lo dà il guscio, una
      // volta sola, e le pagine non ne aprono un secondo. Così stanno dentro il main anche le
      // schede di sezione e il pannello dell'agente, che il layout monta sopra la pagina.
      contentLandmark="main"
      contentLabel={t("shell:ui.content")}
      header={
        <DashboardHeader
          user={identity}
          language={i18n.language === "en" ? "EN" : "IT"}
          onToggleLanguage={handleToggleLanguage}
          labels={{
            menu: t("shell:ui.menuOpen"),
            breadcrumb: t("shell:ui.breadcrumb"),
            theme: t("shell:ui.theme"),
            language: (lang) => t("shell:ui.languageSwitch", { lang }),
            userMenu: (username) => t("shell:ui.userMenu", { username }),
            // K05: il pulsante della ricerca nell'header (1.7.1) e la palette dei comandi.
            searchPlaceholder: t("shell:ui.paletteSearch"),
            commandPalettePlaceholder: t("shell:ui.paletteSearch"),
            commandPaletteEmpty: t("shell:ui.paletteEmpty"),
            drawerTitle: t("shell:ui.drawerTitle"),
            drawerClose: t("shell:ui.drawerClose"),
          }}
          commandPaletteContent={contenutoPalette}
          mobileNav={<MenuMobile groups={gruppiPersonali} />}
          logo={<HeuresysWordmark variant="brand" size={24} />}
          homeLabel={t("shell:ui.homeLabel")}
          // F-6 (L7): il collegamento del marchio ha già il suo nome accessibile («Heuresys —
          // pagina iniziale autenticata»); il distintivo «advanced» visibile ma fuori da quel
          // nome è la violazione `label-content-name-mismatch` misurata su 97 pagine. È
          // decorativo: si nasconde ai lettori di schermo invece di cambiare il nome.
          logoBadge={<HeuresysLogoBadge aria-hidden="true">{t("shell:brand.badge")}</HeuresysLogoBadge>}
          rightExtras={<AvvisoBozzaConsolidamento abilitato={(ifaces.data?.routes ?? []).some((r) => r.route === "/consolidation" && r.allowed)} />}
        />
      }
      sidebar={
        <BarraLaterale
          groups={groups}
          iconeGruppi={iconeGruppi}
          ordineSalvato={prefs.data?.sidebarOrder ?? null}
          riordinabile={puoRiordinare}
          {...(puoModificare ? { modifica: { contenuto: <ModificaBarra />, aprire: t("shell:nav.modifica.apri"), chiudere: t("shell:nav.modifica.chiudi") } } : {})}
          onCambiaOrdine={(sidebarOrder) => updatePrefs.mutate({ sidebarOrder })}
          etichettaManiglia={(gruppo) => t("shell:ui.moveGroup", { gruppo })}
          suggerimentoManiglia={t("shell:ui.moveGroupHint")}
          etichettaRipristina={t("shell:ui.restoreOrder")}
          etichettaChiudiTutti={t("shell:ui.collapseAllGroups")}
          etichettaApriTutti={t("shell:ui.expandAllGroups")}
          title={t("shell:ui.navigation")}
          ariaLabel={t("shell:ui.navigationAria")}
          toggleLabel={t("shell:ui.toggleSidebar")}
          footerSlot={
            <div className="space-y-2 border-t border-border px-3 py-3">
              {/* K21 (forense 23/11): a barra compressa (72 px) l'email sparisce con le altre etichette
                  invece di spezzarsi su cinque righe; a barra aperta va a capo solo se non ci sta
                  (`break-words`, non `break-all`), mai tagliata (regola «nessun testo troncato»). */}
              <p data-testid="app-user-email" title={user.email} className="nav-label break-words text-xs text-muted-foreground">
                {user.email}
              </p>
              <Button
                variant="outline"
                size="sm"
                data-testid="app-logout"
                className="w-full gap-2"
                title={t("shell:logout")}
                aria-label={t("shell:logout")}
                onClick={handleLogout}
              >
                {/* F8 (giro 25/11): a barra compressa (72 px) resta la sola icona, l'etichetta
                    («nav-label») sparisce con le altre invece di non starci nel pulsante. */}
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="nav-label">{t("shell:logout")}</span>
              </Button>
            </div>
          }
        />
      }
      footer={
        <DashboardFooter
          // Nessun indirizzo reale dei profili social di Heuresys esiste nel repo: finché Enzo non li
          // fornisce non si passa nessuna icona (mai `href="#"`, che apriva una scheda sulla stessa
          // pagina). Per riaccenderle: elenco di { id, href, label } con l'indirizzo vero.
          socials={[]}
          websiteLabel={t("shell:ui.website")}
          rightSlot={
            <span className="inline-flex items-center gap-3 pr-14 text-xs">
              <span>{t("shell:brand.version")}</span>
              <span aria-hidden className="text-border">·</span>
              <span>{identity.role}</span>
              <span aria-hidden className="text-border">·</span>
              <Link href="/accessibilita" data-testid="app-footer-accessibility" className="underline-offset-2 hover:underline">
                {t("shell:brand.accessibility")}
              </Link>
            </span>
          }
        />
      }
    >
      {/* WS-4 P1: apply the user's server-stored theme + palette + locale (source of truth) once
          the session is known. Renders nothing. */}
      <PreferencesApplier />
      <StepUpDialog />
      {avvisoPermessi}
      {/* Navigazione A + C (7/12): ritorno, filo e schede del sottogruppo, sopra il contenuto (NavigazionePagina). */}
      {verdict.kind === "denied" ? (
        paginaNegata
      ) : (
        <ContestoAgenteProvider>
          <NavigazioneProvider gruppi={gruppiBarra} nomeRamo={nomeRamo} voceAccesa={activeRoute}>
          <SchedeProvider>
          <div data-contenuto-pagina="">
          <NavigazionePagina />
          {/* L10 A-8: il pannello dell'agente, solo sulle pagine idonee e solo a flag acceso. */}
          <PannelloAgente />
          {/* spazio in fondo: il simbolo dell assistente e fisso in basso a destra e non deve coprire l ultima riga */}
          <div className="pb-16"><ReteDiPagina>{children}</ReteDiPagina></div>
          </div>
          </SchedeProvider>
          </NavigazioneProvider>
        </ContestoAgenteProvider>
      )}
    </DashboardShell>
  );
}
