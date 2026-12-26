import { CompanionShell } from "./companion/Shell";
import { CompanionContext, useCompanionHost } from "./companion/host";
import { PublicButton } from "./companion/Buddy";
import { dueDay, FocusFrom } from "./TodayDesk";
import { useEpilogue } from "./genesis/arrival";
import { StoryEntry } from "./genesis/storyEntry";
import { CloudConsent } from "./CloudConsent";
import { CloudShortcut } from "./CloudShortcut";
import "./navigation-polish.css";
import { OmniumRealm, realmLabel } from "./OmniumRealm";
import { calixCredit } from "./calixCredit";
import { CreditNotices } from "./CreditNotices";
import qaWordmark from "./assets/calix-qa-tester-wordmark.svg";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  memo,
  lazy,
  Suspense,
  type ReactNode,
  type RefObject,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal, flushSync } from "react-dom";
import {
  Home,
  House,
  CalendarDays,
  Calculator,
  ClipboardCheck,
  ListChecks,
  ListTodo,
  ChartNoAxesColumn,
  Microscope,
  NotebookPen,
  NotebookTabs,
  LayoutGrid,
  BookOpen,
  Sprout,
  Settings,
  Video,
  FileText,
  Search,
  Plus,
  RefreshCw,
  ArrowDownToLine,
  ArrowUpRight,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  LogIn,
  LogOut,
  Power,
  LockKeyhole,
  UserRound,
  Square,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Undo2,
  Timer, Radio, PanelLeftClose, PanelLeftOpen, Gift, WandSparkles, Map as HomeMapIcon,
} from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { matchesEventFilter, type EventFilter } from "./eventFilters";
import { groupByCourse } from "./eventGroups";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AttendancePage } from "./Attendance";
import { useOmniumTier, StudyPage, OrchardPage, OrchardHomePage, OrchardShortcut, FocusDock,
  canChooseFocusActivity, prepareAssistantHome, type StudyDraft, type StudyEntry } from "./Study";
import { FocusSoundTransport } from "./FocusSound";
import { useOrchardContent, OrchardContentGate, OrchardContentShortcut, OrchardPackSync } from "./OrchardContent";
import { SyncNotice } from "./SyncNotice";
import { usePerformanceMode } from "./performanceMode";
import { animateCalendarMonth, motionReduced, saveMotionPreference } from "./motion";
import { PageHeading } from "./PageHeading";
import { ChangedNumber } from "./ChangedNumber";
import { invalidateMenuReads, peekMenuRead, readMenu } from "./menuReads";
import { playErrorCue, stopErrorCue } from "./errorCue";
import { applyThemePalette } from "./themePalette";
import { defaultTheme } from "./ThemePicker";
import { defaultSyncTrack } from "./syncCue";
import { DeadlinePage, CourseOverviewPage } from "./Overview";
import { GradesPage } from "./Grades";
import { PrivateDiaryMigration, ProtectedSection, SecurityMonitor, UnlockView } from "./Security";
import { UpdateDialog, UpdateStatus } from "./UpdateDialog";
import { WindowControls } from "./WindowControls";
import { dragWindow } from "./windowDrag";
import { currentLanguage, setLanguage, t, useLanguage } from "./i18n";
import { dayHeading, holidayLabels, welcomeText } from "./dateLabels";
import { rpc, settleCloud, subscribe, stopEngine } from "./bridge";
import { DateField } from "./ChecklistDeadline";
import {
  dateKey,
  dueText,
  localInput,
  normalizeEventTiming,
  monthGrid,
  monthName,
  remaining,
  nextDeadlineChange,
  shiftMonth,
  status,
  isExcusedMovie,
  weekdays,
} from "./dates";
import { calendarPeriod, dayDistance, layoutCalendarWeek, orderedRange, shiftCalendarDay, type CalendarPeriod, type CalendarRange } from "./calendarRanges";
import type { Snapshot, EventItem, Page, SecurityState } from "./types";
import { ChecklistPage, TimetablePage, SettingsPage } from "./Workspaces";
import { findSettings, type SettingJump } from "./settingsFind";
import { findDated, quickFind } from "./quickFind";
import { PagePicker, usePagedList } from "./PagePicker";
import type { TimetableViewState } from "./Timetable";
import ScholarHost, { scholarAvailable } from "./ScholarHost";
import type { ResearchTab } from "./researchData";
import { programOf } from "./academicProgram";
import { MainSemesterControl, ProgramControl } from "./SemesterSettings";
import { DeveloperConsole } from "./DeveloperConsole";
import { kitIssueLabel, useMasterKitConnection } from "./FocusAdmin";
import { HomeProfilePhoto, MyPage, Onboarding } from "./Profile";
import { useKoreanDay } from "./HomeClock";
import { HomeBoard, PlannerPage, plannerMenu } from "./Planner";
import { plannerTabs, type PlannerTab } from "./plannerData";
import { finishStartup } from "./startup";
import { PageLoading } from "./PageLoading";
import { deferredPage } from "./deferredPage";
// Request code only, never a user's documents, when a menu is targeted.
const ResearchPage = deferredPage(() => import("./Research").then(m => m.default));
const CloudDialog = lazy(() => import("./CalixCloud").then(view=>({default:view.CloudDialog})));
const ResearchHome = lazy(() => import("./ResearchHome"));
const Practice = deferredPage(() => import("./Practice").then(m => m.default));
const CachedDiary = deferredPage(() => import("./Diary").then(m => memo(m.DiaryPage)));
const menuCode: Partial<Record<Page, () => Promise<unknown>>> = {
  research: ResearchPage.prepare, practice: Practice.prepare, diary: CachedDiary.prepare,
  "orchard-home": prepareAssistantHome,
};
function prepareMenu(page: Page) {
  return menuCode[page]?.().then(() => true, () => false);
}
const CachedChecklist = memo(ChecklistPage);
const GraduationExperience = lazy(() => import("./Graduation").then(module => ({ default: module.GraduationExperience })));
type ContextValue = {
  data: Snapshot;
  refresh: () => Promise<void>;
  mutate: (
    method: string,
    params?: Record<string, unknown>,
    options?: { inlineError?: boolean; quiet?: boolean },
  ) => Promise<unknown>;
  notify: (message: string, error?: boolean) => void;
  soundError: () => void;
  openEvent: (key: string) => void;
  hideEvent: (key: string) => void;
  leave: RefObject<(() => Promise<void>) | null>;
  autosaves: Set<() => Promise<void>>;
  draft: RefObject<(() => Promise<void>) | null>;
  requestInstall: () => void;
  requestRestart: () => void;
  resetView: () => void;
  openCredits: () => void;
};
const Context = createContext<ContextValue | null>(null);
export function useCalix() {
  return useContext(Context)!;
}
export function useAutoSave(save: () => Promise<void>, enabled = true) {
  const { autosaves } = useCalix();
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => {
    if (!enabled) return;
    const run = () => latest.current();
    autosaves.add(run);
    return () => { autosaves.delete(run); };
  }, [autosaves, enabled]);
}

export function Modal({
  title,
  children,
  onClose,
  wide = false,
  closeLabel = "닫기",
  className = "",
  headerActions,
  beforeClose,
  windowDrag = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  closeLabel?: string;
  headerActions?: ReactNode;
  beforeClose?: () => boolean;
  windowDrag?: boolean;
  className?: string;
}) {
  useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef<Animation | null>(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // React autoFocus runs before showModal, while the form is still inert.
    if (dialog && document.activeElement?.closest("header") === dialog.firstElementChild) {
      const editable = dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        'input[data-initial-focus], form input:not([type]), form input:is([type=text], [type=search], [type=number]), form textarea',
      );
      // querySelectorAll returns document order, regardless of selector order.
      // A preceding suggestion field must not open over the intended editor.
      const bounds = dialog.getBoundingClientRect();
      const candidates = Array.from(editable).filter(input => {
        if (input.closest("dialog") !== dialog || input.disabled || input.readOnly || !input.getClientRects().length) return false;
        const rect = input.getBoundingClientRect();
        return rect.bottom > bounds.top && rect.top < bounds.bottom;
      });
      const first = candidates.find(input => input.hasAttribute("data-initial-focus")) ?? candidates[0];
      first?.focus({ preventScroll: true });
    }
    return () => {
      dialog?.close();
      closing.current?.cancel();
      closing.current = null;
    };
  }, []);
  const requestClose = () => {
    const dialog = ref.current;
    if (closing.current || (beforeClose && !beforeClose())) return;
    if (!dialog || motionReduced()) {
      onClose();
      return;
    }
    const style = getComputedStyle(dialog);
    const animation = dialog.animate(
      [
        { opacity: Number(style.opacity), transform: style.transform },
        { opacity: 0, transform: "translateY(17px) scale(.96)" },
      ],
      { duration: 180, easing: "cubic-bezier(.32, 0, .67, 0)", fill: "forwards" },
    );
    closing.current = animation;
    dialog.dataset.motionClosing = "";
    void animation.finished.then(() => {
      // Keep the dialog faded out until React commits its removal.
      flushSync(() => latestClose.current());
      if (ref.current === dialog) {
        closing.current = null;
        delete dialog.dataset.motionClosing;
        animation.cancel();
      }
    }, () => {});
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onKeyDown={event => {
        if (!beforeClose || event.defaultPrevented || event.nativeEvent.isComposing ||
            !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey ||
            (event.key.toLowerCase() !== "s" && event.key !== "Enter")) return;
        const target = event.target as HTMLElement;
        if (target.closest("dialog") !== event.currentTarget) return;
        const form = target.closest("form");
        if (!form) return;
        event.preventDefault();
        if (event.repeat || form.inert) return;
        const submit = form.querySelector<HTMLButtonElement>('button.primary:is([type="submit"], :not([type]))');
        if (submit && !submit.disabled) form.requestSubmit(submit);
      }}
      className={["modal", wide && "wide", className].filter(Boolean).join(" ")}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }}
    >
      <header className={windowDrag ? "modal-window-drag" : undefined} onMouseDown={windowDrag ? dragWindow : undefined}>
        <h2>{title}</h2>
        {headerActions}
        <button
          className="icon-button"
          title={t(closeLabel)}
          aria-label={t(closeLabel)}
          onClick={requestClose}
        >
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function DiscardDialog({ resume, discard, selection }: {
  resume: () => void; discard: () => void; selection?: boolean;
}) {
  return (
    <Modal title={t(selection ? "선택을 취소하고 닫을까요?" : "저장하지 않고 닫을까요?")} onClose={resume} className="plan-confirm">
      <div className="dialog-actions">
        <button type="button" onClick={resume}>{t(selection ? "계속 선택" : "계속 작성")}</button>
        <button type="button" className="danger" onClick={discard}>{t(selection ? "선택 취소 후 닫기" : "저장하지 않고 닫기")}</button>
      </div>
    </Modal>
  );
}

export function useDraftExit(close: () => void, modified: () => boolean, saving: boolean, kind: "form" | "selection" = "form") {
  const [asking, setAsking] = useState(false);
  const beforeClose = () => {
    if (saving) return false;
    if (!modified()) return true;
    setAsking(true);
    return false;
  };
  return {
    beforeClose,
    cancel: () => { if (beforeClose()) close(); },
    confirmation: asking && <DiscardDialog selection={kind === "selection"} resume={() => setAsking(false)} discard={close} />,
  };
}

export function TypeBadge({ event }: { event: EventItem }) {
  useLanguage();
  return (
    <span
      className={`type-badge ${event.type_id ? "custom" : event.kind}`}
      style={
        event.type_color
          ? {
              color: event.type_color,
              borderColor: `${event.type_color}55`,
              background: `${event.type_color}12`,
            }
          : undefined
      }
    >
      {event.type_name ||
        (event.kind === "movie"
          ? t("영상")
          : event.kind === "assignment"
            ? t("과제")
            : t("일정"))}
    </span>
  );
}
export function EventRows({
  events,
  limit = 50,
}: {
  events: EventItem[];
  limit?: number;
}) {
  useLanguage();
  const { data, openEvent, hideEvent } = useCalix(),
    [index, setIndex] = useState(0);
  const [context, setContext] = useState<(MenuPosition & { item: EventItem }) | null>(null);
  useEffect(() => setContext(null), [data.events]);
  const count = Math.ceil(events.length / limit),
    page = Math.min(index, Math.max(0, count - 1)),
    start = limit < 50 ? 0 : page * limit;
  const pager = usePagedList(page, setIndex);
  return (
    <div className="event-table" ref={pager.list} tabIndex={-1}>
      <div className="event-table-head">
        <span>{t("유형")}</span>
        <span>{t("과목")}</span>
        <span>{t("일정")}</span>
        <span>{t("기한")}</span>
        <span>{t("상태")}</span>
      </div>
      {events.slice(start, start + limit).map((e) => {
        const state = status(e);
        return (
          <button
            key={e.key}
            className={`event-row ${e.completed && !isExcusedMovie(e) ? "completed" : ""}`}
            onClick={() => openEvent(e.key)}
            {...contextTrigger(e.title, position => setContext({ ...position, item: e }), context?.item.key === e.key)}
          >
            <TypeBadge event={e} />
            <span className="muted" title={e.course_name || t("개인 일정")}>{e.course_name || t("개인 일정")}</span>
            <span className="event-name" title={e.title}>{e.title}</span>
            <span className="muted">{dueText(e.due_at)}</span>
            <span
              className={
                isExcusedMovie(e)
                  ? "attendance-status excused"
                  : !e.completed &&
                e.due_at &&
                new Date(e.due_at).getTime() <= Date.now()
                  ? "danger"
                  : "muted"
              }
            >
              {!e.due_at && state === t("기한 없음") ? "—" : state}
            </span>
          </button>
        );
      })}
      {context && <CalendarContextMenu menu={context} onClose={() => setContext(null)} actions={[
        { label: "상세 일정", icon: <FileText size={15} />, run: () => openEvent(context.item.key) },
        { label: "숨기기", icon: <EyeOff size={15} />, run: () => hideEvent(context.item.key) },
      ]} />}
      {!events.length && <div className="empty">{t("일정 없음")}</div>}
      {limit >= 50 && count > 1 && (
        <div className="pagination">
          <span>
            {start + 1}–{Math.min(start + limit, events.length)} /{" "}
            {events.length}
          </span>
          <PagePicker page={page + 1} pages={count} label={t("일정 목록")} onChange={pager.go} />
        </div>
      )}
    </div>
  );
}
// Use native HTML drag inside the task board, but never navigate the app when
// a file or an external link is accidentally dropped into the webview.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  const rejectExternalDrop = (event: DragEvent) => {
    if (event.dataTransfer?.types.some(type => type === "Files" || type === "text/uri-list")) {
      event.preventDefault();
    }
  };
  window.addEventListener("dragover", rejectExternalDrop);
  window.addEventListener("drop", rejectExternalDrop);
}

const navigation: { label: string; links: [Page, string, typeof Home][] }[] = [
  { label: "일정", links: [
    ["home", "홈", Home], ["calendar", "달력", CalendarDays], ["deadlines", "마감 보드", ListTodo],
    ["timetable", "시간표", LayoutGrid], ["checklist", "체크리스트", ListChecks],
  ] },
  { label: "학습", links: [
    ["assignments", "과제", FileText], ["videos", "영상", Video], ["courses", "과목별 현황", ChartNoAxesColumn],
    ["study", "학습", BookOpen], ["planner", "플래너", NotebookTabs],
    ["practice", "실전 모의고사", Timer], ["research", "연구실", Microscope],
  ] },
  { label: "별빛 과수원", links: [
    ["orchard", "별빛 과수원", Sprout], ["orchard-home", "소꿉집", House],
  ] },
  { label: "기록", links: [
    ["grades", "학점", Calculator], ["attendance", "출결", ClipboardCheck], ["diary", "일기장", NotebookPen],
  ] },
];
const pageOrder = [...navigation.flatMap(({ links }) => links.map(([id]) => id)), "settings", "my-page"] as const;
type RoomTarget = "room" | "map" | "box" | "fusion" | "book";
type MenuLink = { id: Page; target?: RoomTarget | "history" | PlannerTab | ResearchTab | "scholar"; title: string; alias: string; icon: typeof Home };
function WorkspaceSearch({ events, upcoming, onClose, onSelect, menu, onNavigate, settingsOnly }: {
  menu: MenuLink[]; settingsOnly: boolean;
  onNavigate: (next: Page, target?: MenuLink["target"], setting?: SettingJump) => void;
  events: EventItem[]; upcoming: EventItem[]; onClose: () => void; onSelect: (key: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const reveal = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [query]);
  useLayoutEffect(() => {
    if (reveal.current === null) return;
    list.current?.querySelectorAll<HTMLButtonElement>(".event-match")[reveal.current]?.focus();
    reveal.current = null;
  }, [limit]);
  useLayoutEffect(() => field.current?.focus(), []);
  const needle = query.trim();
  const find = quickFind(needle);
  const matchEvent = findDated(needle);
  const matches = settingsOnly ? [] : needle
    ? events.filter(event => matchEvent(event.due_at ? dateKey(event.due_at) : "", event.title, event.course_name ?? ""))
    : upcoming.slice(0, 6);
  const destinations = settingsOnly ? [] : needle
    ? menu.filter(link => find(link.title, link.alias))
    : menu.filter(link => !link.target && ["study","planner","research","practice","calendar","orchard","orchard-home","settings"].includes(link.id));
  const settings = settingsOnly || needle ? findSettings(needle, __CALIX_ORCHARD_SPLIT__) : [];
  const title = t(settingsOnly ? "설정 검색" : "메뉴, 설정, 일정 검색");
  const empty = !matches.length && !destinations.length && !settings.length;
  return <Modal title={title} className="workspace-search-dialog" onClose={onClose}>
    <div className="workspace-search-field">
      <Search size={18} aria-hidden="true" />
      <input ref={field} type="search" aria-label={title} placeholder={title}
        autoComplete="off" value={query} onChange={event => {
          setQuery(event.target.value);
          setLimit(12);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || empty) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            list.current?.querySelector("button")?.focus();
          }
          if (event.key === "Enter") {
            event.preventDefault();
            list.current?.querySelector("button")?.click();
          }
        }} />
    </div>
    <div className="workspace-search-list" ref={list} role="group" aria-label={title}
      onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (index === -1) return;
        event.preventDefault();
        if (event.key === "ArrowUp" && index === 0) field.current?.focus();
        else buttons[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
      }}>
      {!!destinations.length&&<div className="calix-jumps">
        {destinations.map(({id,title,icon:Icon,target})=><button type="button" key={id + ":" + (target ?? "")} onClick={()=>onNavigate(id,target)}>
          <Icon size={16} aria-hidden="true"/>{title}</button>)}
      </div>}
      {settings.length > 0 && !settingsOnly && <h3>{t("설정")}</h3>}
      {settings.map(item => <button type="button" className="setting-search-row"
        key={item.category + item.label} onClick={() => onNavigate("settings", undefined, item)}>
        <item.icon size={16} aria-hidden="true" />
        <span><strong>{item.label}</strong>
          {item.label !== item.group && <small>{item.group}</small>}
        </span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>)}
      {matches.length>0 && <h3>{t(needle?"일정 검색":"남은 일정")}</h3>}
      {matches.slice(0, limit).map(event => <button type="button" className="event-match" key={event.key} onClick={() => onSelect(event.key)}>
        <TypeBadge event={event} />
        <span><strong>{event.title}</strong><small>{event.course_name}</small></span>
        {event.due_at && <time dateTime={event.due_at}>{dueText(event.due_at)}</time>}
      </button>)}
      {matches.length > limit && <button className="match-more" type="button" onClick={() => {
        reveal.current = limit;
        setLimit(current => current + 24);
      }}>{t("더 보기")} <small>{limit} / {matches.length}</small></button>}
      {empty && <p role="status">{t(needle ? "검색 결과 없음" : "남은 일정 없음")}</p>}
    </div>
  </Modal>;
}

async function readWorkspaceSnapshot(): Promise<Snapshot> {
  const snapshot = await rpc<Snapshot>("bootstrap");
  return {
    ...snapshot,
    events: snapshot.events.map(normalizeEventTiming),
    hiddenEvents: snapshot.hiddenEvents?.map(normalizeEventTiming),
  };
}

function useDeadlineRefresh(events: EventItem[], countdown: boolean) {
  // Re-arm if a long deadline outlives the maximum browser timeout.
  const [revision, redraw] = useState(0);
  const next = useMemo(() => nextDeadlineChange(events, Date.now(), countdown), [events, countdown, revision]);
  useEffect(() => {
    const update = () => { if (!document.hidden) redraw(n => n + 1); };
    const timer = Number.isFinite(next)
      ? window.setTimeout(update, Math.min(2_147_483_647, Math.max(0, next - Date.now()) + 16))
      : undefined;
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [next, revision]);
  return next;
}

export function App() {
  useLanguage();
  const resourceMode = usePerformanceMode();
  useEffect(() => {
    if (!isTauri()) return;
    const update = () => void invoke("resource_policy", {
      mode: resourceMode, hidden: document.hidden,
    }).catch(() => {});
    update();
    if (resourceMode === "standard") return;
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [resourceMode]);
  const [compactNav,setCompactNav]=useState(()=>{try{return localStorage.getItem("calix:compact-nav")==="1"}catch{return false}});
  const [appVersion, setAppVersion] = useState(__CALIX_VERSION__);
  useEffect(() => {
    let active = true;
    if (isTauri())
      void getVersion()
        .then((value) => {
          if (active && typeof value === "string" && value)
            setAppVersion(value);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const developerClicks = useRef({ count: 0, time: 0 });
  const privacyLocked = useRef(false);
  const lockScreenShown = useRef(false);
  const navigationRequest = useRef(0);
  const reminderOpen = useRef<(key: string) => void>(() => {});
  const [calendarDate,setCalendarDate]=useState<string>();
  const [checklistVisit,visitTask]=useState<{id:string}>();
  const [plannerVisit, setPlannerVisit] = useState<{day: string; id: number}>();
  const refreshRequest = useRef(0);
  const lockRequest = useRef(false);
  const [locking, setLocking] = useState(false);
  const [setupInterrupted, setSetupInterrupted] = useState(false);
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [page, setPage] = useState<Page>("home"),
    [shortcuts, setShortcuts] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [addDate, setAddDate] = useState<{ end: string; start?: string } | null>(null),
    [toast, setToast] = useState<{message: string; error: boolean; qa?: boolean; hiddenKey?: string} | null>(null),
    [searchOpen, setSearchOpen] = useState<boolean | "settings">(false),
    [settingsJump, setSettingsJump] = useState<SettingJump>(),
    [busy, setBusy] = useState(false),
    [loggedIn, setLoggedIn] = useState(false),
    [credits, setCredits] = useState(false),
    [exit, setExit] = useState(false),
    [updateOpen, setUpdateOpen] = useState(false),
    [cloudOpen, setCloudOpen] = useState(false),
    [exitError, setExitError] = useState(""),
    [install, setInstall] = useState(false),
    [restart, setRestart] = useState(false),
    [exiting, setExiting] = useState(false);
  const exitLock = useRef(false);
  const [openedChecklist, setOpenedChecklist] = useState(false);
  const [openedDiary, setOpenedDiary] = useState(false);
  const [diaryMigrationDismissed, setDiaryMigrationDismissed] = useState(false);
  const [stateGeneration, setStateGeneration] = useState(0);
  const [qaTester, setQaTester] = useState(false);
  const masterKit = useMasterKitConnection(Boolean(data?.preferences.developer_mode) && !data?.security?.locked);
  const masterKitLabel = masterKit.issue ? kitIssueLabel(masterKit.issue) : t("Dev Kit 연결됨");
  const lastQaNotice = useRef("");
  const timetableView = useRef<TimetableViewState | null>(null);
  const [studyEntry, setStudyEntry] = useState<StudyEntry>();
  const studyView = useMemo<{ current: StudyDraft | null }>(() => ({ current: null }),
    [data?.mainTerm, loggedIn, data?.security?.locked, stateGeneration]);
  useLayoutEffect(() => { setStudyEntry(undefined); }, [studyView]);
  const [autosaves] = useState(() => new Set<() => Promise<void>>());
  const autosaveMinutes = data?.preferences.autosave_minutes ?? 5;
  const canAutosave = Boolean(data && !data.security?.locked);
  useEffect(() => {
    if (!canAutosave || !autosaveMinutes) return;
    let active = true, working = false, lastInput = -Infinity;
    let compositionTarget: EventTarget | null = null;
    const changed = () => { lastInput = performance.now(); };
    const compositionStart = (event: Event) => { compositionTarget = event.target; changed(); };
    const compositionEnd = () => { compositionTarget = null; changed(); };
    window.addEventListener("input", changed, true);
    window.addEventListener("compositionstart", compositionStart, true);
    window.addEventListener("compositionend", compositionEnd, true);
    let retry: ReturnType<typeof setTimeout>;
    const save = async () => {
      if (!active || working || lockRequest.current || privacyLocked.current || exitLock.current || !autosaves.size) return;
      if ((compositionTarget instanceof Node && document.activeElement?.contains(compositionTarget))
          || performance.now() - lastInput < 1800) {
        clearTimeout(retry);
        retry = setTimeout(() => { void save(); }, 1800);
        return;
      }
      working = true;
      try {
        for (const handler of [...autosaves]) {
          if (!active || lockRequest.current || privacyLocked.current || exitLock.current) break;
          if (!autosaves.has(handler)) continue;
          try { await handler(); } catch { /* Leave the draft available for the next attempt. */ }
        }
      } finally { working = false; }
    };
    const tick = setInterval(() => { void save(); }, autosaveMinutes * 60000);
    return () => {
      active = false;
      clearInterval(tick);
      clearTimeout(retry);
      window.removeEventListener("input", changed, true);
      window.removeEventListener("compositionstart", compositionStart, true);
      window.removeEventListener("compositionend", compositionEnd, true);
    };
  }, [autosaves, autosaveMinutes, canAutosave]);
  const draft = useRef<(() => Promise<void>) | null>(null),
    leave = useRef<(() => Promise<void>) | null>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reminders = data?.preferences.reminders;
  const errorSound = useRef({ enabled: true, volume: 0.6 });
  errorSound.current = {
    enabled: reminders?.enabled !== false && reminders?.sound !== false,
    volume: reminders?.volume ?? 0.6,
  };
  const soundError = useCallback(() => {
    playErrorCue(errorSound.current.enabled, errorSound.current.volume);
  }, []);
  useEffect(() => {
    if (data || error) finishStartup();
  }, [data, error]);
  useEffect(() => {
    if (error) soundError();
  }, [error, soundError]);
  useEffect(() => {
    if (!errorSound.current.enabled || reminders?.volume === 0) stopErrorCue();
  }, [reminders?.enabled, reminders?.sound, reminders?.volume]);
  const notify = useCallback((message: string, error = false, qa = false, hiddenKey?: string) => {
    setToast({message: t(message), error, qa, hiddenKey});
    if (error) {
      soundError();
      window.dispatchEvent(new CustomEvent("calix:ui-error", { detail: message }));
    }
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), hiddenKey ? 8000 : 4500);
  }, [soundError]);
  const consoleOpenError = useCallback(() => notify("Calix Console을 열지 못했습니다.", true), [notify]);
  const finishEditing = async () => {
    if (draft.current) await draft.current();
    if (leave.current) await leave.current();
  };
  const openLogin = async () => {
    if (!isTauri()) {
      notify("학교 로그인은 Windows 앱에서만 가능합니다.");
      return;
    }
    await rpc("session.prepare");
    await invoke("campus_cancel").catch(() => {});
    try {
      await invoke("auth_open", {
        theme: document.documentElement.dataset.theme || defaultTheme,
        font: document.documentElement.dataset.font || "pretendard",
        language: currentLanguage(),
      });
    } catch (error) {
      await rpc("session.cancel").catch(() => {});
      throw error;
    }
  };
  privacyLocked.current = !!data?.security?.locked;
  const refresh = useCallback(async () => {
    const request = ++refreshRequest.current;
    const snapshot = await readWorkspaceSnapshot();
    if (request !== refreshRequest.current) return;
    if (snapshot.security?.locked) invalidateMenuReads();
    setData(snapshot);
    setError("");
  }, []);
  const showMainLock = useCallback(async (security: SecurityState) => {
    invalidateMenuReads();
    ++refreshRequest.current;
    privacyLocked.current = true;
    setData(previous => previous ? { ...previous, security } : previous);
    setSearchOpen(false); setSelected(null); setAddDate(null);
    setExit(false); setExitError(""); setCredits(false); setUpdateOpen(false); setCloudOpen(false);
    setInstall(false); setRestart(false); setToast(null);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (isTauri()) await invoke("privacy_lock");
    await refresh();
  }, [refresh]);
  const mutate = useCallback(
    async (method: string, params: Record<string, unknown> = {}, options?: { inlineError?: boolean; quiet?: boolean }) => {
      let result;
      try {
        // Wait for the engine to commit the chosen copy before invalidating
        // cached menus and refreshing the open window.
        result = method === "cloud.resolve"
          ? await settleCloud(await rpc<{ state: string }>(method, params))
          : await rpc(method, params);
      } catch (e) {
        // The lock may already be saved even if converting the records failed.
        // An unconfigured profile has no active lock monitor yet.
        if (method === "security.setup") {
          const security = await rpc<SecurityState>("security.state").catch(() => null);
          if (security?.configured && security.locked) {
            ++navigationRequest.current;
            setSetupInterrupted(true);
            await showMainLock(security).catch(() => {});
          }
        }
        if (options?.inlineError) soundError();
        else if (!options?.quiet) notify((e as Error).message, true);
        throw e;
      }
      if (method === "security.unlock" || method === "security.recover" || method === "data.reset") setSetupInterrupted(false);
      if (method === "data.reset" || method === "backup.restore" || method === "cloud.apply" || method === "cloud.resolve" || method === "security.setup" ||
          method === "security.configure" || method === "security.unlock" || method === "security.recover") invalidateMenuReads();
      else if (method === "preferences.save" && "anki_sync" in params) invalidateMenuReads("anki.forecast", "anki.read");
      else if (method.startsWith("semester.") || method.startsWith("timetable.term."))
        invalidateMenuReads("grades.read", "semester.roster", "attendance.read");
      else if (method === "holiday.save" || method === "special.save") invalidateMenuReads("calendar.year");
      if (method === "data.reset" || method === "backup.restore" || method === "cloud.apply" || method === "cloud.resolve" ||
          method === "semester.main" || method === "semester.configure" || method === "timetable.term.main") {
        timetableView.current = null;
        studyView.current = null;
        setStudyEntry(undefined);
      }
      try {
        await refresh();
      } catch {
        if (!options?.quiet) notify("저장했지만 목록을 새로 고치지 못했습니다.", true);
      }
      return result;
    },
    [refresh, notify, soundError, showMainLock],
  );
  useEffect(() => {
    let alive = true;
    readWorkspaceSnapshot()
      .then((value) => {
        if (alive) setData(value);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    rpc<{ loggedIn: boolean }>("engine.state")
      .then((value) => {
        if (alive) setLoggedIn(value.loggedIn);
      })
      .catch(() => {});
    const unsubscribe = subscribe((message) => {
      if (message.event === "reminder" && isTauri() && !privacyLocked.current) {
        void invoke("reminder_show", { payload: { ...message.payload as object,
          buddy: document.documentElement.dataset.sender||"", language: currentLanguage(), reduce_motion: document.documentElement.hasAttribute("data-reduce-motion") } }).catch(
          (error) => notify(String(error), true),
        );
      }
      if (message.event === "data-changed") {
        invalidateMenuReads();
        void refresh().catch((e) => notify(e.message, true));
      }
      if (message.event === "auth-required" && !privacyLocked.current)
        void openLogin().catch((error) => notify(String(error), true));
      if (message.event === "sync-state") setBusy(Boolean(message.busy));
      if (message.event === "session-error" && isTauri())
        void invoke("auth_status", {
          success: false,
          message: String(message.message),
        }).catch(() => {});
      if (
        message.event === "authentication" &&
        message.loggedIn &&
        message.interactive &&
        isTauri()
      )
        void invoke("auth_status", { success: true, message: "" }).catch(
          () => {},
        );
      if (message.event === "notice") notify(String(message.message), message.level === "error");
      if (message.event === "authentication")
        setLoggedIn(Boolean(message.loggedIn));
    });
    if (isTauri()) void rpc("update.startup").catch(() => {});
    return () => {
      alive = false;
      unsubscribe();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      stopErrorCue();
    };
  }, []);
  useEffect(() => {
    if (!data || data.security?.locked) return;
    if (isTauri())
      void rpc<string>("browser.restore.begin")
        .then(async (token) => {
          try {
            const identity =
              await invoke<Record<string, unknown>>("campus_identity");
            await rpc("browser.identity", {
              ...identity,
              interactive: false,
              token,
            });
          } catch {
            await rpc("browser.restore.failed", { token }).catch(() => {});
          }
        })
        .catch(() => {});
  }, [Boolean(data), data?.security?.locked]);
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    const cleanups: (() => void)[] = [];
    for (const [event, handler] of [
      ["app:exit-request", () => setExit(true)],
      ["app:launch", () => { void rpc("update.startup", { reopened: true }).catch(() => {}); }],
      ["cloud:mail-return", (message: {payload: unknown}) => {
        void import("./CalixCloud").then(({acceptMailLink}) => acceptMailLink(message.payload))
          .then(result => {
            if (result === "ignored") return;
            const success = result === "signedIn";
            const text = success
              ? {ko:"Calix Account 로그인 완료",en:"Signed in to Calix Account",ja:"Calix Account にログインしました", "zh-Hans":"Calix Account 登录成功","zh-Hant":"Calix Account 登入成功"}
              : {ko:"Calix Account에서 직접 로그인하세요.",en:"Sign in manually to Calix Account.",ja:"Calix Account に手動でログインしてください。","zh-Hans":"请手动登录 Calix Account。","zh-Hant":"請手動登入 Calix Account。"};
            notify(text[currentLanguage()], !success);
          }).catch(() => { /* A locked app must not consume a browser sign-in. */ });
      }],
      ["auth:error-cue", soundError],
      [
        "app:hidden",
        () => {
          void finishEditing().catch((e) => notify(e.message, true));
        },
      ],
      [
        "auth:identity",
        (message: { payload: unknown }) => {
          void rpc("browser.identity", {
            ...(message.payload as Record<string, unknown>),
            interactive: true,
          }).catch((error) =>
            invoke("auth_status", {
              success: false,
              message: error.message,
            }).catch(() => {}),
          );
        },
      ],
      [
        "auth:dismissed",
        () => {
          void rpc("session.cancel").catch(() => {});
        },
      ],
    ] as const) {
      void listen(event, handler).then((cleanup) => {
        if (active) cleanups.push(cleanup);
        else cleanup();
      });
    }
    return () => {
      active = false;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, []);
  useEffect(() => {
    if (!data) return;
    document.documentElement.dataset.theme = data.preferences.theme;
    document.documentElement.dataset.glass = String(data.preferences.glass && resourceMode === "standard");
    document.documentElement.dataset.font = data.preferences.font_mode;
    applyThemePalette(document.documentElement, data.preferences.theme_palette);
  }, [
    data?.preferences.theme,
    data?.preferences.glass,
    resourceMode,
    data?.preferences.font_mode,
    data?.preferences.theme_palette,
  ]);
  const reduceMotion = data?.preferences.reduce_motion;
  const language = data?.preferences.language;
  useLayoutEffect(() => {
    if (data) setLanguage(language ?? "ko");
  }, [Boolean(data), language]);
  const pageReady = Boolean(data && !data.security?.locked);
  const sidebarNav = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const previousPage = useRef(page);
  useLayoutEffect(() => {
    if (reduceMotion !== undefined) saveMotionPreference(reduceMotion);
  }, [reduceMotion, resourceMode]);
  useLayoutEffect(() => {
    const workspace = main.current;
    if (!workspace) return;
    workspace.dataset.pageFlow = pageOrder.indexOf(page) < pageOrder.indexOf(previousPage.current) ? "backward" : "forward";
    previousPage.current = page;
    workspace.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [page, pageReady]);
  const attendanceVisible = data?.preferences.attendance_visible === true;
  const sidebarGroups = useMemo(() => navigation.map(group => ({
    ...group, links: group.links.filter(([id]) => id !== "attendance" || attendanceVisible),
  })), [attendanceVisible]);
  useLayoutEffect(() => {
    const menu = sidebarNav.current;
    if (!menu) return;
    const alignMarker = () => {
      const active = menu.querySelector<HTMLButtonElement>("button[aria-current='page']");
      menu.toggleAttribute("data-marked", Boolean(active));
      if (active) {
        menu.style.setProperty("--nav-marker-y", `${active.offsetTop + 8}px`);
        menu.style.setProperty("--nav-marker-height", `${active.offsetHeight - 16}px`);
        const bottom = active.offsetTop + active.offsetHeight;
        if (active.offsetTop < menu.scrollTop) menu.scrollTop = active.offsetTop;
        else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
      }
    };
    alignMarker();
    const observer = new ResizeObserver(alignMarker);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [page, attendanceVisible, pageReady]);
  const newProfile = Boolean(data && (!data.preferences.onboarding_complete || !data.preferences.nickname));
  const needsAcademics = Boolean(data && (!data.preferences.department || !data.preferences.graduation_year || !data.preferences.graduation_month));
  const requiresSetup = newProfile || needsAcademics;
  const readyForReminders = Boolean(data && !requiresSetup && !data.security?.locked);
  const openedAccount = useRef(false);
  useEffect(() => {
    if (!pageReady || !data?.accountSwitch || openedAccount.current) return;
    openedAccount.current = true;
    if (!requiresSetup) {
      setSettingsJump({category:"devices",label:"Calix Account",target:".cloud-panel"});
      setPage("settings");
    }
  }, [pageReady, data?.accountSwitch, requiresSetup]);
  useEffect(() => {
    const reload = () => {
      try {setCompactNav(localStorage.getItem("calix:compact-nav")==="1");} catch { /* Storage unavailable */ }
      invalidateMenuReads();
      setOpenedChecklist(false);
      setOpenedPractice(false);
      setOpenedDiary(false);
    };
    window.addEventListener("calix:display-restored",reload);
    return ()=>window.removeEventListener("calix:display-restored",reload);
  }, []);
  useEffect(() => {
    if (!readyForReminders) return;
    let live = true;
    const key = "calix.qa-tester-notice";
    if (!lastQaNotice.current) {
      try { lastQaNotice.current = localStorage.getItem(key) ?? ""; } catch { /* Session fallback. */ }
    }
    let checking = false;
    const allowed = () => live && !document.hidden && !lockRequest.current && !privacyLocked.current && !exitLock.current;
    const refreshQa = async () => {
      if (checking || !allowed()) return;
      checking = true;
      try {
        const receipt = await rpc<string | null>("focus.qa.status");
        if (!allowed()) return;
        setQaTester(Boolean(receipt));
        if (receipt && receipt !== lastQaNotice.current) {
          lastQaNotice.current = receipt;
          try { localStorage.setItem(key, receipt); } catch { /* Session fallback. */ }
          notify("테스트에 함께해 주셔서 감사합니다.", false, true);
        }
      } catch { /* Retry only while the unlocked app is visible. */ }
      finally { checking = false; }
    };
    void refreshQa();
    window.addEventListener("focus", refreshQa);
    const timer = setInterval(refreshQa, resourceMode === "low" ? 10_000 : resourceMode === "balanced" ? 5000 : 2000);
    return () => { live = false; clearInterval(timer); window.removeEventListener("focus", refreshQa); };
  }, [readyForReminders, notify, resourceMode]);
  useEffect(() => {
    if (isTauri() && readyForReminders)
      void rpc("reminders.ready").catch(() => {});
  }, [readyForReminders]);
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    let stop: (() => void) | undefined;
    void listen<{ key: string }>("reminder:open", (event) => {
      if (active) reminderOpen.current(event.payload.key);
    }).then((clean) => {
      if (active) stop = clean;
      else clean();
    });
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  const [homeVisit,setHomeVisit]=useState(0);
  const [orchardHomeView, setOrchardHomeView] = useState<RoomTarget>("room");
  const [scholarOpen, setScholarOpen] = useState(false);
  useEffect(() => {
    if (data?.security?.locked || page !== "research") setScholarOpen(false);
  }, [data?.security?.locked, page]);
  const [researchView, setResearchView] = useState<{tab: ResearchTab; id?: string; visit:number}>({tab:"library-papers",visit:0});
  const [openedPractice, setOpenedPractice] = useState(false);
  const [plannerTab,setPlannerTab]=useState<PlannerTab>("agenda");
  const navigate = async (next: Page, target: RoomTarget | "history" | PlannerTab | StudyEntry | ResearchTab | "scholar" = "room", setting?: SettingJump, logDay?: string, researchId?: string) => {
    if (lockRequest.current || privacyLocked.current || exitLock.current) return;
    if (page === next && next === "diary") return;
    const request = ++navigationRequest.current;
    const moduleReady = prepareMenu(next);
    const pane = main.current;
    // Mark only the outgoing pane. Do not rerender the full app for every
    // click or let a late save erase a newer navigation's indicator.
    if (pane) pane.dataset.navigating = String(request);
    const cancelled = () => request !== navigationRequest.current || lockRequest.current || privacyLocked.current || exitLock.current;
    try {
      if (moduleReady) {
        const available = await moduleReady;
        if (cancelled()) return;
        if (!available) {
          notify("화면을 불러오지 못했습니다.", true);
          return;
        }
      }
      await finishEditing();
      if (cancelled()) return;
      if ((page === "grades" || page === "timetable") && page !== next &&
          data?.security?.policy[page] && data.security.unlocked.includes(page)) {
        if (page === "grades") invalidateMenuReads("grades.read");
        await rpc("security.lock", { scope: page });
        await refresh();
      }
      if (!cancelled()) {
        setSelected(null);
        setAddDate(null);
        if (next==="calendar") setCalendarDate(logDay);
        if (next==="checklist") visitTask(researchId?{id:researchId}:undefined);
        if (logDay && next==="planner") setPlannerVisit({day: logDay, id: request});
        else if (next !== "planner" || page !== "planner") setPlannerVisit(undefined);
        if (next === "planner" && typeof target === "string") {
          const tab = plannerTabs.find(id => id === target);
          if (tab) setPlannerTab(tab);
          if (page === next) main.current?.scrollTo({ top: 0, behavior: "instant" });
        }
        setScholarOpen(next === "research" && target === "scholar" && scholarAvailable());
        if (next === "research" && !(target === "scholar" && page === "research")) {
          const tab = target === "research-notes" || target === "research-calendar" || target === "manuscripts" || target === "projects" || target === "graduate" ? target : "library-papers";
          setResearchView({tab, id: researchId, visit: request});
          if (page === next) main.current?.scrollTo({ top: 0, behavior: "instant" });
        }
        if (next === "practice") setOpenedPractice(true);
        if (next === "checklist") setOpenedChecklist(true);
        if (next === "diary") setOpenedDiary(true);
        if (next === "orchard-home") {
          const homeView = target === "box" || target === "fusion" || target === "book" || target === "map" ? target : "room";
          setOrchardHomeView(homeView);
          if(page===next && homeView!=="room") {
            setHomeVisit(previous=>previous+1);
            main.current?.scrollTo({top:0,behavior:"instant"});
          }
        }
        setStudyEntry(target === "history" ? { history: true } : typeof target === "object" ? target : undefined);
        setSettingsJump(setting);
        setPage(next);
      }
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      if (pane?.dataset.navigating === String(request)) delete pane.dataset.navigating;
    }
  };

  useEffect(() => {
    reminderOpen.current = key => {
      if (privacyLocked.current || lockRequest.current || exitLock.current) return;
      const medicine = /^calix:medicine:(\d{4}-\d{2}-\d{2}):[a-f0-9]{32}:\d\d:\d\d$/.exec(key);
      if (document.querySelector("dialog[open]")) {
        if (medicine) notify("이 창을 닫은 뒤 생활 기록을 여세요.");
        return;
      }
      setSearchOpen(false);
      if (medicine) void navigate("planner", "daily", undefined, medicine[1]);
      else if (key && data?.events.some(event => event.key === key)) {
        ++navigationRequest.current;
        setSelected(key);
      } else void navigate("calendar");
    };
  });

  const lockScreen = async () => {
    if (lockRequest.current || !data?.security?.configured) return;
    lockRequest.current = true;
    setLocking(true);
    try {
      await finishEditing();
      ++navigationRequest.current;
      const security = await rpc<SecurityState>("security.lock", { scope: "main" });
      if (!security.locked) throw new Error("비밀번호를 먼저 설정하세요.");
      await showMainLock(security);
    } catch (error) {
      notify((error as Error).message, true);
    } finally {
      lockRequest.current = false;
      setLocking(false);
    }
  };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!data || data.security?.locked || event.repeat || event.isComposing) return;
      if (document.querySelector('dialog[open], .co-frame')) {
        if ((scholarOpen || document.querySelector(".co-frame")) && event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "l") {
          event.preventDefault();
          void lockScreen();
        }
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === "f") {
        const fields = main.current?.querySelectorAll<HTMLInputElement>('input[type="search"], input[data-list-search]');
        const field = Array.from(fields ?? []).find(input => !input.disabled && !input.closest("[inert]") && input.getClientRects().length);
        if (field) {
          event.preventDefault();
          field.focus();
          field.select();
        }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === "k") {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (key === "?") { event.preventDefault(); setShortcuts(true); return; }
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      if (key === "n") { event.preventDefault(); setAddDate({ end: dateKey() }); }
      if (key === "r") { event.preventDefault(); document.querySelector<HTMLButtonElement>("[data-sync-action]")?.click(); }
      if (key === "l") { event.preventDefault(); void lockScreen(); }
      const pages: Page[] = ["home", "calendar", "assignments", "videos", "timetable", "grades"];
      if (/^[1-6]$/.test(key)) { event.preventDefault(); void navigate(pages[Number(key)-1]); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const sorted = useMemo(
    () =>
      data
        ? [...data.events].sort(
            (a, b) =>
              (a.due_at ? new Date(a.due_at).getTime() : Infinity) -
              (b.due_at ? new Date(b.due_at).getTime() : Infinity),
          )
        : [],
    [data],
  );
  const today = useKoreanDay();
  const deadline = useDeadlineRefresh(sorted, !!selected || ["home", "deadlines", "assignments", "videos", "courses"].includes(page));
  const pending = useMemo(() => remaining(sorted), [sorted, deadline, today, page]);
  const todayEvents = useMemo(() => pending.filter(
    (e) => e.due_at && dateKey(e.due_at) === today,
  ), [pending, today]);
  const pack = useOrchardContent();
  const atOmnium = useOmniumTier();
  // The unlocked names belong to the player. Only the palette follows navigation.
  const realmUnlocked = Boolean(atOmnium && data && pack?.enabled && pack.installed);
  const inRealm = realmUnlocked && (page === "orchard" || page === "orchard-home");
  const pageLabel = (id: Page, title: string) =>
    id === "grades" && (currentLanguage() === "en" || currentLanguage() === "ja") ? "GPA" : realmLabel(title, realmUnlocked);
  const groupLabel = (label: string) => t(realmUnlocked && label === "별빛 과수원" ? "창세" : label);
  const pendingAssignments = pending.filter(event => event.kind === "assignment").length;
  const pendingVideos = pending.filter(event => event.kind === "movie").length;
  const profileName = data?.preferences.nickname || t("사용자");
  const openEvent = useCallback((key: string) => {
    setSearchOpen(false);
    setSelected(key);
  }, []);
  const hideEvent = useCallback((key: string) => {
    void mutate("event.hide", { key, hidden: true })
      .then(() => notify("일정 숨김", false, false, key))
      .catch(() => {});
  }, [mutate, notify]);
  const context = useMemo(
    () =>
      data
        ? {
            data: { ...data, version: appVersion },
            refresh,
            mutate,
            notify,
            soundError,
            openEvent,
            hideEvent,
            leave,
            draft,
            autosaves,
            requestRestart: () => {
              setRestart(true);
              setExit(true);
            },
            requestInstall: () => {
              setInstall(true);
              setExit(true);
            },
            openCredits: () => setCredits(true),
            resetView: () => {
              ++navigationRequest.current;
              draft.current = null;
              leave.current = null;
              timetableView.current = null;
              setDiaryMigrationDismissed(false);
              setPage("home");
              setSelected(null);
              setAddDate(null);
              setLoggedIn(false);
              setStateGeneration((value) => value + 1);
            },
          }
        : null,
    [data, appVersion, refresh, mutate, notify, openEvent, hideEvent, soundError, autosaves],
  );
  const locked = data?.security?.locked === true;
  const schoolSyncLabel = "e-Class " + (busy ? t("동기화 중단") : t("동기화"));
  const schoolAccountLabel = "e-Class " + t(loggedIn ? "로그아웃" : "로그인");
  const exitAction = !locked && restart ? "restart" : !locked && install ? "install" : "quit";
  const closeExit = () => {
    if (exitLock.current) return;
    setExit(false);
    setExitError("");
    setInstall(false);
    setRestart(false);
  };
  const companion=useCompanionHost(data&&!requiresSetup&&!locked?data.plannerContext:undefined);
  const showCompanion=companion.ready&&!companion.hidden&&!companion.staging&&companion.link==="verified"&&!!companion.surface;
  const ending = useEpilogue(
    data && showCompanion ? data.plannerContext : undefined,
    companion.surface==="home" && !exit, ()=>companion.open("home"),
  );
  const confirmExit = async (afterGoodnight=false) => {
    if (exitLock.current) return;
    exitLock.current = true;
    setExiting(true);
    setExitError("");
    let closeDialog = false;
    try {
      if (!locked) await finishEditing();
      if (!locked && exitAction==="quit" && !afterGoodnight && await ending.goodnight()) {
        setExit(false);
        return;
      }
      await stopEngine(exitAction === "install");
      if (isTauri()) await invoke(exitAction === "restart" ? "restart_app" : "quit_app");
      else closeDialog = true;
    } catch (error) {
      setExitError(error instanceof Error ? error.message : String(error));
      soundError();
    } finally {
      exitLock.current = false;
      setExiting(false);
      if (closeDialog) closeExit();
    }
  };
  const exitDialog = exit && (
    <Modal
      title={exitAction === "restart" ? t("Calix를 다시 시작할까요?") : exitAction === "install" ? t("업데이트를 설치할까요?") : t("Calix를 종료할까요?")}
      onClose={closeExit}
    >
      {exitError && <p role="alert" className="danger">{exitError}</p>}
      <div className="dialog-actions">
        <span />
        <button type="button" disabled={exiting} onClick={closeExit}>{t("취소")}</button>
        <button type="button" className="primary" disabled={exiting} onClick={() => void confirmExit()}>
          {exitAction === "restart" ? t("저장하고 재시작") : exitAction === "install" ? t("설치하고 종료") : locked ? t("종료") : t("저장하고 종료")}
        </button>
      </div>
    </Modal>
  );
  if (locked && context) {
    lockScreenShown.current = true;
    return <Context.Provider value={context}>
      <div className="security-app-lock">
        <header className="lock-window-drag" onMouseDown={dragWindow}>
          <WindowControls />
        </header>
        <UnlockView onExit={() => setExit(true)} setupInterrupted={setupInterrupted} />
        {exitDialog}
      </div>
    </Context.Provider>;
  }
  return (
    <CompanionContext.Provider value={companion}>
    <OmniumRealm.Provider value={realmUnlocked}>
    {showCompanion && ending.scene && <StoryEntry stage={7} after={ending.scene} close={ending.leave} pass={()=>{
      const quit=ending.scene?.scene==="goodnight";
      ending.leave();
      if(quit){
        setExit(true);
        void confirmExit(true);
      }
    }}/>}
    <div data-compact-nav={compactNav||undefined} data-omnium={inRealm || undefined} className={`app-shell${lockScreenShown.current ? " app-shell--unlocked" : ""}`}>
      <SecurityMonitor state={data?.security} beforeLock={finishEditing} refresh={refresh} />
      <DeveloperConsole
        allowed={Boolean(data?.preferences.developer_mode) && !data?.security?.locked}
        onError={soundError}
        onOpenError={consoleOpenError}
      />
      <aside className="sidebar">
        <a className="brand" href="#" aria-label={`Calix · ${t("홈")}`}
          onClick={event => {
            event.preventDefault();
            void navigate("home");
          }}>
          <img src="/assets/icons/calix.svg" alt="" />
          <span className="brand-lockup">
            <span className="brand-name">
              <span>Calix</span>
              {data?.preferences.developer_mode && <b className="dev-badge">Dev</b>}
            </span>
            <small className="brand-version" title={appVersion}
              onClick={event => {
                event.preventDefault();
                event.stopPropagation();
                const now = Date.now();
                const last = developerClicks.current;
                const count = now - last.time < 1500 ? last.count + 1 : 1;
                developerClicks.current = { count, time: now };
                if (count >= 5 && data?.preferences.developer_mode) {
                  developerClicks.current.count = 0;
                  window.dispatchEvent(new Event("calix:developer-console"));
                }
              }}>
              {appVersion}
            </small>
          </span>
        </a>
        <nav ref={sidebarNav} aria-label={t("워크스페이스")}
          style={{ "--nav-items": sidebarGroups.reduce((n, group) => n + group.links.length, 0) } as CSSProperties}>
          <span className="nav-motion-marker" aria-hidden="true" />
          {sidebarGroups.map(({ label, links }) => <div key={label} className="navigation-group" role="group" aria-label={groupLabel(label)}>
            <div className="nav-label" aria-hidden="true">{groupLabel(label)}</div>
            {links.map(([id, title, Icon]) => (
              <button type="button" key={id} className={page === id ? "active" : ""}
                onPointerEnter={resourceMode === "standard" && menuCode[id] ? () => prepareMenu(id) : undefined}
                onFocus={resourceMode !== "low" && menuCode[id] ? () => prepareMenu(id) : undefined}
                onClick={() => void navigate(id)} aria-label={pageLabel(id, title)}
                aria-current={page === id ? "page" : undefined} title={pageLabel(id, title)}>
                <Icon size={18} aria-hidden="true" />
                <span>{pageLabel(id, title)}</span>
                {id === "assignments" && pendingAssignments > 0 && <small title={t("남은 과제")}>{pendingAssignments}</small>}
                {id === "videos" && pendingVideos > 0 && <small title={t("남은 영상")}>{pendingVideos}</small>}
              </button>
            ))}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-system-actions">
            <span className="workspace-action-hint" data-label={t("설정")}>
              <button type="button" className={page === "settings" ? "active" : ""} aria-label={t("설정")}
                aria-current={page === "settings" ? "page" : undefined} onClick={() => void navigate("settings")}><Settings size={17} /></button>
            </span>
            <span className="workspace-action-hint" data-label={t(data?.security?.configured ? "잠금" : "비밀번호 설정 후 잠금")}>
              <button type="button" aria-label={t("잠금")}
                aria-busy={locking} disabled={!data?.security?.configured || locking} onClick={() => void lockScreen()}><LockKeyhole size={16} /></button>
            </span>
            <span className="workspace-action-hint" data-label={t("종료")}>
              <button type="button" aria-label={t("종료")} onClick={() => setExit(true)}><Power size={16} /></button>
            </span>
          </div>
          <button type="button" className="creator user-profile" onClick={() => void navigate("my-page")}
            title={profileName} aria-label={profileName} aria-current={page === "my-page" ? "page" : undefined}>
            {data?.preferences.avatar ? <img src={data.preferences.avatar} alt="" /> : <span className="user-avatar"><UserRound size={18} /></span>}
            <span className="workspace-profile-name"><strong>{profileName}</strong></span>
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar" onMouseDown={dragWindow}>
          <div className="calix-finder">
          <button type="button" className="icon-button rail-switch" title={t(compactNav?"메뉴 펼치기":"메뉴 접기")}
            aria-label={t(compactNav?"메뉴 펼치기":"메뉴 접기")} aria-expanded={!compactNav}
            onClick={()=>{setCompactNav(!compactNav);try{localStorage.setItem("calix:compact-nav",compactNav?"0":"1")}catch{/* session only */}}}>
            {compactNav?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}
          </button>
          <button type="button" className="workspace-search-trigger" disabled={!data} onClick={() => setSearchOpen(true)}
            aria-label={t("메뉴, 설정, 일정 검색")} aria-keyshortcuts="Control+K Meta+K">
            <Search size={17} aria-hidden="true" /><span>{t("메뉴, 설정, 일정 검색")}</span><kbd>Ctrl K</kbd>
          </button></div>
          <div className="top-actions">
            <FocusSoundTransport />
            {data&&!requiresSetup&&<span className="workspace-action-hint" data-label={t("공공장소 모드")}><PublicButton/></span>}
            {data && !requiresSetup && <CloudShortcut key={stateGeneration} expanded={cloudOpen}
              disabled={!context || !!data.security?.locked} onOpen={()=>setCloudOpen(true)} />}
            <span className="workspace-action-hint" data-label={schoolSyncLabel}>
              <button
                className="icon-button"
                data-sync-action
                aria-label={schoolSyncLabel}
                onClick={() => {
                  if (!busy && !loggedIn) { notify("학교 로그인 후 동기화하세요.", true); return; }
                  const cancelling = busy;
                  if (!cancelling) setBusy(true);
                  rpc(cancelling ? "sync.cancel" : "sync").catch((e) => {
                    if (!cancelling) setBusy(false);
                    notify(e.message, true);
                  });
                }}
              >
                {busy ? <Square size={16} /> : <RefreshCw size={18} />}
              </button>
            </span>
            <span className="workspace-action-hint" data-label={schoolAccountLabel}>
              <button
                className="icon-button workspace-account"
                aria-label={schoolAccountLabel}
                data-connected={loggedIn} disabled={busy}
                onClick={() =>
                  void (async () => {
                    if (loggedIn) {
                      await rpc("session.logout");
                      invalidateMenuReads();
                      if (isTauri()) await invoke("auth_logout");
                    } else await openLogin();
                  })().catch((error) => notify(String(error), true))
                }
              >
                {loggedIn ? <LogOut size={16} /> : <LogIn size={16} />}
              </button>
            </span>
            <span className="workspace-action-hint" data-label={t("업데이트 확인")}>
              <button type="button" className="icon-button" disabled={!context}
                aria-label={t("업데이트 확인")} onClick={() => setUpdateOpen(true)}>
                <ArrowDownToLine size={17} aria-hidden="true" />
              </button>
            </span>
            <button type="button" className="primary workspace-add" aria-label={t("일정 추가")} title={t("일정 추가")}
              onClick={() => setAddDate({ end: today })} disabled={!data}>
              <Plus size={17} aria-hidden="true" /><span>{t("일정 추가")}</span>
            </button>
            {data && <OrchardContentShortcut><OrchardShortcut onOpen={() => void navigate("orchard")} /></OrchardContentShortcut>}
            {masterKit.connected && <span className="master-kit-connected focus-tooltip" data-retrying={Boolean(masterKit.issue)}
              data-tooltip={masterKitLabel} role="status" aria-label={masterKitLabel}>
              <img src="/assets/icons/calix.svg" width="22" height="22" alt="" />
              <Radio size={15} aria-hidden="true" />
            </span>}
            <WindowControls />
          </div>
          <span className="navigation-progress" aria-hidden="true"><i /></span>
        </header>
        <main ref={main}>
          {!data ? (
            <div className="loading-state">
              {error ? (
                <>
                  <h2>{t("연결 오류")}</h2>
                  <p>{error}</p>
                  <button
                    onClick={() =>
                      void refresh().catch((e) => setError(e.message))
                    }
                  >{t("다시 시도")}{" "}</button>
                </>
              ) : (
                <>
                  <div className="skeleton hero-skeleton" />
                  <div className="skeleton content-skeleton" />
                </>
              )}
            </div>
          ) : (
            <Context.Provider key={stateGeneration} value={context}>
              <OrchardPackSync active={!data?.security?.locked} />
              {!requiresSetup && (!data.privateDiaryMigration || diaryMigrationDismissed) && <CloudConsent startup/>}
              {newProfile ? <Onboarding key="onboarding" /> :
                needsAcademics && <Onboarding key="academic-setup" academicOnly />}
              {data.privateDiaryMigration && !requiresSetup && !diaryMigrationDismissed &&
                <PrivateDiaryMigration onClose={() => setDiaryMigrationDismissed(true)} />}
              {data.graduation && showCompanion && companion.surface==="graduation" && !requiresSetup &&
                (!data.privateDiaryMigration || diaryMigrationDismissed) && (
                  <Suspense fallback={null}><GraduationExperience /></Suspense>
                )}
              {page === "home" && (
                <section className="home-page">
                  <PageHeading title={welcomeText(data.preferences.greeting, data.preferences.nickname)}>
                    <ProgramControl key={data.mainTerm} />
                    <MainSemesterControl key={JSON.stringify([data.plannerContext, data.mainTerm])} />
                    <HomeProfilePhoto />
                  </PageHeading>
                  <HomeBoard key={data.plannerContext} today={today} add={end=>setAddDate({end})}
                    timetable={()=>void navigate("timetable")} calendar={day=>void navigate("calendar","room",undefined,day)}
                    checklist={task=>void navigate("checklist","room",undefined,undefined,task?.id)} open={(tab, day) => void navigate("planner", tab, undefined, day)} study={block => void navigate("study", block ? { block } : "room")}>
                    <section className="glass home-summary" aria-label={t("남은 일정")}>
                    {([
                      ["오늘 마감", todayEvents.length, CalendarDays, "calendar"],
                      ["남은 과제", pendingAssignments, FileText, "assignments"],
                      ["남은 영상", pendingVideos, Video, "videos"],
                    ] as const).map(([label, value, Icon, target]) => (
                      <button type="button" key={target} onClick={() => void navigate(target)}>
                        <Icon size={19} aria-hidden="true" /><span>{t(label)}</span>
                        <strong><ChangedNumber value={value} /></strong>
                        <ArrowUpRight className="home-summary-arrow" size={14} aria-hidden="true" />
                      </button>
                    ))}
                    </section>
                  </HomeBoard>
                  {data.plannerContext && !requiresSetup && <Suspense fallback={null}>
                    <ResearchHome key={data.mainTerm+data.plannerContext} context={data.plannerContext} today={today}
                      open={(tab,id) => void navigate("research", tab, undefined, undefined, id)} />
                  </Suspense>}
                  <div className="home-content" style={{gridTemplateColumns:"minmax(0,1fr)"}}>
                    <section className="glass upcoming-panel">
                      <div className="section-heading">
                        <h2>{t("남은 일정")}</h2>
                        <button
                          className="text-button"
                          onClick={() => void navigate("calendar")}
                        >{t("전체 보기")}{" "}<ArrowUpRight size={15} />
                        </button>
                      </div>
                      <EventRows events={pending.filter(event => !event.due_at || dateKey(event.due_at) !== today)} limit={7} />
                    </section>
                  </div>
                </section>
              )}
              {page === "calendar" && (
                <CalendarPage events={sorted} firstDay={calendarDate} checklist={id=>void navigate("checklist","room",undefined,undefined,id)} onStudyCalendar={day=>void navigate("planner","insights",undefined,day>today?today:day)} onAdd={(end, start) => setAddDate({ end, start })} />
              )}
              {(page === "assignments" || page === "videos") && (
                <EventListPage
                  key={page}
                  kind={page === "assignments" ? "assignment" : "movie"}
                  events={sorted}
                />
              )}
              {openedChecklist && <div hidden={page !== "checklist"}>
                <CachedChecklist jump={checklistVisit} onStudy={()=>void navigate("study")} onCalendar={day=>void navigate("calendar","room",undefined,day)}/>
              </div>}
              {page === "timetable" && <ProtectedSection scope="timetable">
                <TimetablePage key={data.mainTerm} viewState={timetableView} onOpenHome={() => void navigate("home")} />
              </ProtectedSection>}
              {page === "grades" && <ProtectedSection scope="grades"><GradesPage /></ProtectedSection>}
              {page === "attendance" && <AttendancePage />}
              {(page === "practice" || openedPractice || data.hasPractice) && data.plannerContext && !requiresSetup &&
                <Suspense fallback={page === "practice" ? <PageLoading /> : null}>
                  <Practice key={data.plannerContext} context={data.plannerContext} visible={page === "practice"} open={() => void navigate("practice")}/>
                </Suspense>}
              {page === "research" && data.plannerContext && <Suspense fallback={<PageLoading />}>
                <ResearchPage key={data.mainTerm + data.plannerContext} context={data.plannerContext} today={today}
                  openScholar={scholarAvailable() && !requiresSetup ? () => setScholarOpen(true) : undefined}
                  visit={researchView} study={block => void navigate("study", { block })}
                  planner={day => void navigate("planner", "agenda", undefined, day)} />
              </Suspense>}
              {page === "study" && <StudyPage key={data.mainTerm + loggedIn} view={studyView} entry={studyEntry}
                onInsights={() => void navigate("planner", "insights")} />}
              {page === "planner" && <PlannerPage key={(data.plannerContext ?? "") + ":" + (plannerVisit?.id ?? "")} today={today} initialDay={plannerVisit?.day}
                tab={plannerTab} open={tab => void navigate("planner", tab)}
                study={block => void navigate("study", block ? { block } : "room")} />}
              {page === "orchard" && <OrchardContentGate title={realmLabel("별빛 과수원", realmUnlocked)}>
                <OrchardPage onOpenMap={() => void navigate("orchard-home", "map")} />
              </OrchardContentGate>}
              {page === "orchard-home" && <OrchardContentGate title={realmLabel("소꿉집", realmUnlocked)}>
                <OrchardHomePage key={orchardHomeView+homeVisit} initialView={orchardHomeView} onOpenOrchard={() => void navigate("orchard")} />
              </OrchardContentGate>}
              {page === "deadlines" && <DeadlinePage />}
              {page === "courses" && <CourseOverviewPage />}
              {openedDiary && <div hidden={page !== "diary"}>
                <Suspense fallback={<PageLoading />}>
                  <CachedDiary active={page === "diary"} />
                </Suspense>
              </div>}
              {page === "my-page" && <MyPage qaTester={qaTester} onProfile={() => void navigate("settings")}
                onStudy={() => void navigate("study")} onOrchard={() => void navigate("orchard")} />}
              {page === "settings" && <SettingsPage jump={settingsJump} onSearch={() => setSearchOpen("settings")} />}
              {selected && data.events.find((e) => e.key === selected) && (
                <EventDetails
                  key={selected}
                  event={data.events.find((e) => e.key === selected)!}
                  onStudy={() => void navigate("study", { assignment: selected })}
                  onClose={() => setSelected(null)}
                />
              )}
              {addDate && (
                <AddEvent
                  initialDate={addDate.end}
                  initialStart={addDate.start}
                  onClose={() => setAddDate(null)}
                />
              )}
              {updateOpen && context && <UpdateDialog onClose={() => setUpdateOpen(false)}
                onInstall={() => { setUpdateOpen(false); context.requestInstall(); }} />}
              {scholarOpen && page === "research" && !requiresSetup && data.plannerContext && scholarAvailable() &&
                <ScholarHost closeDesk={() => setScholarOpen(false)} />}
              <CompanionShell message={toast?.message} />
              <FocusDock hidden={page === "study" || page==="home" || !!companion.surface || scholarOpen} />
            </Context.Provider>
          )}
        </main>
        <footer className="statusbar">
          <span className={`connection-dot ${loggedIn ? "online" : ""}`} />
          <span>
            e-Class{" "}{busy
              ? t("동기화 중")
              : data?.lastSync
                ? t("최근 동기화 {0}", [String(dueText(data.lastSync))])
                : t("동기화 기록 없음")}
          </span>
          <button className="quiet" title={t("단축키 (?)")} onClick={() => setShortcuts(true)}>{t("단축키")}</button>
          {context && !locked && <UpdateStatus onInstall={context.requestInstall} onError={message => notify(message, true)} />}
        </footer>
      </div>
      {context && cloudOpen && !requiresSetup && <Context.Provider value={context}>
        <Suspense fallback={<Modal title="CalixCloud" onClose={()=>setCloudOpen(false)}><PageLoading /></Modal>}>
          <CloudDialog close={()=>{
            setCloudOpen(false);
            window.dispatchEvent(new Event("calix:cloud-refresh"));
          }} onRestored={()=>setStateGeneration(value=>value+1)}
            devices={()=>{
              setCloudOpen(false);
              void navigate("settings", "room", {category:"devices",label:"Calix Account",target:".cloud-panel"});
            }}/>
        </Suspense>
      </Context.Provider>}
      {searchOpen && <WorkspaceSearch settingsOnly={searchOpen === "settings"} menu={[
        ...sidebarGroups.flatMap(group=>group.links.map(([id,title,icon])=>({
          id, title: pageLabel(id,title), icon,
          alias: id === "research" ? "arXiv 논문 서재 자료실 즐겨찾기 자주 보는 논문 PDF DOI 문헌 research papers library " + t("논문 서재")
            : id === "practice" ? "모의 시험 가채점 수능 어학 자격증 TOEIC TOEFL IELTS HSK JLPT "+t("시험 시간표")
            : id === "study" ? [t(title), t("뽀모도로"), t("집중 타이머"), t("개인 학습")].join(" ") : t(title)}))),
        ...plannerMenu(),
        ...(scholarAvailable() && data?.plannerContext && !requiresSetup ? [{ id:"research" as const, target:"scholar" as const,
          title:"Calix Scholar",alias:"스칼라 스콜라 연구실 언어학 통사 수형도 공학계산기 함수 그래프 수학 물리학 통계 calculator graph",icon:Microscope }] : []),
        {id:"research",target:"research-calendar",title:t("연구 일정"),alias:"면담 마감 심사 연구실 일정 calendar research",icon:CalendarDays},
        {id:"research",target:"manuscripts",title:t("집필 논문"),alias:"원고 참고문헌 검토 중 인용 citations manuscript",icon:ListChecks},
        {id:"research",target:"projects",title:t("연구 과제"),alias:"연구 프로젝트 kanban project",icon:ListChecks},
        {id:"research",target:"research-notes",title:t("노트와 미팅"),alias:"면담 회의 실험 기록 세미나 meeting lab",icon:NotebookPen},
        ...(data && programOf(data.mainTerm) === "graduate" ? [{id:"research" as const,target:"graduate" as const,title:t("학위 과정"),alias:"학위논문 졸업 심사 thesis",icon:Microscope}] : []),
        {id:"study",target:"history",title:t("학습 기록"),alias:t("학습 기록 검색"),icon:BookOpen},
        {id:"orchard-home",target:"box",title:t("달빛 상자"),alias:"",icon:Gift},
        {id:"orchard-home",target:"fusion",title:t("합성 공방"),alias:"",icon:WandSparkles},
        {id:"orchard-home",target:"book",title:t("소꿉 도감"),alias:"",icon:BookOpen},
        {id:"orchard-home",target:"map",title:t("지도"),alias:t("별의 항로"),icon:HomeMapIcon},
        {id:"settings",title:t("설정"),alias:"",icon:Settings},
        {id:"my-page",title:profileName,alias:t("마이페이지"),icon:UserRound},
      ]} onNavigate={(next, target, setting) => { setSearchOpen(false); void navigate(next, target, setting); }} events={sorted} upcoming={pending} onClose={() => setSearchOpen(false)} onSelect={openEvent} />}
      {shortcuts && <Modal title={t("단축키")} onClose={() => setShortcuts(false)}>
        <dl className="shortcut-list">{[["Alt + N", "일정 추가"], ["Alt + R", "동기화 / 중단"], ["Alt + L", "화면 잠금"], ["Alt + 1~6", "홈 / 달력 / 과제 / 영상 / 시간표 / 학점"], ["Ctrl + K", "메뉴, 설정, 일정 검색"], ["Ctrl + F", "목록 검색"], ["Ctrl + S", "저장"], ["?", "단축키 안내"]].map(([key, label]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{t(label)}</dd></div>)}</dl>
      </Modal>}
      <SyncNotice
        sound={Boolean(
          data?.preferences.reminders.enabled &&
          data?.preferences.reminders.sound,
        )}
        volume={data?.preferences.reminders.volume ?? 0.6}
        track={data?.preferences.reminders.sync_track ?? defaultSyncTrack}
      />
      {toast && (
        <div className={`toast${toast.error ? " toast-error" : ""}${toast.qa ? " toast-qa" : ""}`} role={toast.error ? "alert" : "status"}>
          {toast.qa ? <>
            <div className="toast-qa-copy">
              <img className="qa-wordmark" src={qaWordmark} alt="Calix QA Tester" />
              <span>{toast.message}</span>
            </div>
          </> : <>
            {toast.error ? <X size={17} /> : <Check size={17} />}
            {toast.message}
          </>}
          {toast.hiddenKey && data?.hiddenEvents?.some(event => event.key === toast.hiddenKey) &&
            <button className="undo-hide" type="button" onClick={() => {
              setToast(null);
              void mutate("event.hide", { key: toast.hiddenKey, hidden: false }).catch(() => {});
            }}><Undo2 size={15} aria-hidden="true" />{t("실행 취소")}</button>}
          <button aria-label={t("알림 닫기")} onClick={() => setToast(null)}>
            <X size={15} />
          </button>
        </div>
      )}
      {credits && (
        <Modal title="Calix" onClose={() => setCredits(false)}>
          <div className="credit-profile">
            <img
              className="studio-symbol"
              src="/assets/lutein-studio.png"
              alt=""
            />
            <h2>{calixCredit.studio}</h2>
            <p>Calix {appVersion}</p>
          </div>
          <div className="credit-developer">
            <img src="/assets/profile-avatar.png" alt="" />
            <span>{calixCredit.developer}</span>
          </div>
          <section className="credit-thanks" aria-labelledby="credit-thanks-title">
            <h3 id="credit-thanks-title">{t("감사의 말")}</h3>
            <dl>
              {calixCredit.thanks.map(({ role, name, lang }) => <div key={role}><dt lang={lang}>{role}</dt><dd>{name}</dd></div>)}
            </dl>
          </section>
          <CreditNotices />
          <div className="credit-links">
            <a
              href="https://github.com/luttechan/Calix"
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (isTauri()) {
                  e.preventDefault();
                  void rpc("app.open", { page: "github" }).catch((error) =>
                    notify(error.message, true),
                  );
                }
              }}
            >
              GitHub <ArrowUpRight size={16} />
            </a>
            <a
              href="https://luttechan.github.io/lutte_family/"
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (isTauri()) {
                  e.preventDefault();
                  void rpc("app.open", { page: "family" }).catch((error) =>
                    notify(error.message, true),
                  );
                }
              }}
            >
              Lutté Family <ArrowUpRight size={16} />
            </a>
          </div>
          <p className="license-note">
            Pretendard © 2021 Kil Hyung-jin. SIL OFL 1.1.
            <br />Noto Sans SC / TC © 2014–2021 Adobe. SIL OFL 1.1.
          </p>
        </Modal>
      )}
      {exitDialog}
    </div>
    </OmniumRealm.Provider>
    </CompanionContext.Provider>
  );
}
function EventListPage({
  kind,
  events,
}: {
  kind: string;
  events: EventItem[];
}) {
  useLanguage();
  const [filter, setFilter] = useState<EventFilter>("all");
  const [query, setQuery] = useState("");
  const find = findDated(query);
  const [view, setView] = useState<"all" | "course">("all");
  const [course, setCourse] = useState("all");
  const courses = useMemo(
    () => groupByCourse(events.filter((event) => event.kind === kind)),
    [events, kind],
  );
  const activeCourse = courses.some(({ id }) => String(id) === course) ? course : "all";
  useEffect(() => {
    if (course !== activeCourse) setCourse(activeCourse);
  }, [course, activeCourse]);
  const rows = events.filter(
    (event) =>
      event.kind === kind &&
      (activeCourse === "all" || String(event.course_id) === activeCourse) &&
      (!query.trim() || find(event.due_at ? dateKey(event.due_at) : "", event.title, event.course_name ?? "")),
  );
  const now = Date.now();
  const filtered = rows.filter((event) =>
    matchesEventFilter(event, filter, now),
  );
  const options: [EventFilter, string][] = [
    ["all", "전체"],
    ["pending", "미완료"],
    ["done", "완료"],
    ["overdue", "기한 경과"],
  ];
  return (
    <>
      <PageHeading title={kind === "assignment" ? t("과제") : t("영상")}>
        <span className="count-pill"><ChangedNumber value={filtered.length} />{t("개")}</span>
      </PageHeading>
      <div className="event-filter-bar">
        <div className="event-view-toolbar">
          <div className="segmented" aria-label={t("일정 보기")}>
            {(
              [
                ["all", "전체 보기"],
                ["course", "강의별 보기"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                aria-pressed={view === id}
                className={view === id ? "selected" : ""}
                onClick={() => setView(id)}
              >
                {t(label)}
              </button>
            ))}
          </div>
          <select
            aria-label={t("강의 선택")}
            value={activeCourse}
            onChange={(event) => setCourse(event.target.value)}
          >
            <option value="all">{t("전체 강의")}</option>
            {courses.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
          <div className="event-list-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" autoComplete="off" value={query} aria-label={t("일정, 과목 검색")}
              placeholder={t("일정, 과목 검색")} onChange={e => setQuery(e.currentTarget.value)} />
          </div>
        </div>
        <div className="event-status-filters" aria-label={t("일정 상태")}>
          {options.map(([value, label]) => (
            <button
              key={value}
              className={filter === value ? "selected" : ""}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {t(label)}
              <span>
                {
                  rows.filter((event) => matchesEventFilter(event, value, now))
                    .length
                }
              </span>
            </button>
          ))}
        </div>
      </div>
      {!filtered.length && (query.trim() || activeCourse !== "all" || filter !== "all") ? (
        <div className="glass empty event-no-matches">
          <span role="status">{t("검색 결과 없음")}</span>
          <button type="button" onClick={() => { setQuery(""); setCourse("all"); setFilter("all"); }}>{t("필터 초기화")}</button>
        </div>
      ) : view === "all" ? (
        <section className="glass list-panel">
          <EventRows key={`${kind}:${activeCourse}:${filter}:${query}`} events={filtered} />
        </section>
      ) : (
        <div className="course-event-groups">
          {groupByCourse(filtered).map((group) => (
            <details className="glass course-event-group" key={`${group.id}:${query}`} open>
              <summary>
                <strong>{group.name}</strong>
                <span className="count-pill">{group.events.length}{t("개")}</span>
              </summary>
              <EventRows key={`${activeCourse}:${filter}`} events={group.events} />
            </details>
          ))}
          {!filtered.length && (
            <div className="glass empty">{t("일정 없음")}</div>
          )}
        </div>
      )}
    </>
  );
}
const firstCalendarYear = 1900;
const lastCalendarYear = 2200;
const calendarYears = Array.from({ length: lastCalendarYear - firstCalendarYear + 1 }, (_, index) => firstCalendarYear + index);
const calendarMonths = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));

type CalendarDrag = {
  pointer: number;
  origin: string;
  target?: string;
  x: number;
  y: number;
  grabbed?: CalendarRange & { event: EventItem; offset: number; action: "move" | "start" | "end" };
};
type CalendarPreview = {
  event?: EventItem;
  bars: { x: number; y: number; width: number; continuesBefore: boolean; continuesAfter: boolean }[];
};
type MenuPosition = { label: string; x: number; y: number; anchor: HTMLButtonElement };
type CalendarMenu = MenuPosition & { event?: EventItem; day: string; anchorDay?: string };
type ContextAction = { label: string; icon: ReactNode; run: () => void; danger?: boolean };

function contextTrigger(label: string, open: (position: MenuPosition, byPointer: boolean) => void, expanded: boolean) {
  return {
    "aria-haspopup": "menu" as const,
    "aria-expanded": expanded,
    onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      open({ label, x: event.clientX, y: event.clientY, anchor: event.currentTarget }, true);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      event.preventDefault();
      event.stopPropagation();
      const box = event.currentTarget.getBoundingClientRect();
      open({ label, x: box.left, y: box.bottom, anchor: event.currentTarget }, false);
    },
  };
}

function calendarCellAt(grid: HTMLDivElement, x: number, y: number) {
  return document.elementsFromPoint(x, y).find((element): element is HTMLElement =>
    element instanceof HTMLElement && Boolean(element.dataset.calendarDate) && grid.contains(element));
}

function calendarPreview(grid: HTMLDivElement, range: CalendarRange, grabbed: CalendarDrag["grabbed"]): CalendarPreview {
  const bounds = grid.getBoundingClientRect();
  const bars: CalendarPreview["bars"] = [];
  for (const week of grid.querySelectorAll(".calendar-week")) {
    const cells = Array.from(week.querySelectorAll<HTMLElement>("[data-calendar-date]"));
    const overlap = cells.filter(cell => cell.dataset.calendarDate! >= range.start && cell.dataset.calendarDate! <= range.end);
    if (!overlap.length) continue;
    const first = overlap[0].getBoundingClientRect();
    const last = overlap[overlap.length - 1].getBoundingClientRect();
    const occupied = Array.from(week.querySelectorAll<HTMLElement>(".calendar-event, .more-events"))
      .filter(item => !grabbed || item.dataset.calendarMove !== grabbed.event.key)
      .map(item => item.getBoundingClientRect())
      .filter(item => item.left < last.right - 7 && item.right > first.left + 7);
    const fits = (offset: number) => offset + 23 <= first.height - 3 &&
      occupied.every(item => first.top + offset + 23 <= item.top || first.top + offset >= item.bottom);
    const start = overlap[0].querySelector(".day-events")!.getBoundingClientRect().top - first.top;
    const preferred = Math.min(grabbed?.offset ?? start, first.height - 26);
    let y = Math.max(start, preferred);
    if (!fits(y)) {
      y = start;
      while (y + 23 <= first.height - 3 && !fits(y)) y += 27;
      if (y + 23 > first.height - 3) y = first.height - 26;
    }
    bars.push({
      x: first.left - bounds.left + 7,
      y: first.top - bounds.top + y,
      width: last.right - first.left - 14,
      continuesBefore: range.start < cells[0].dataset.calendarDate!,
      continuesAfter: range.end > cells[cells.length - 1].dataset.calendarDate!,
    });
  }
  return { event: grabbed?.event, bars };
}

function calendarDragRange(current: CalendarDrag, target: string): CalendarRange {
  const grabbed = current.grabbed;
  if (!grabbed) return orderedRange(current.origin, target);
  if (grabbed.action === "start") return { start: target < grabbed.end ? target : grabbed.end, end: grabbed.end };
  if (grabbed.action === "end") return { start: grabbed.start, end: target > grabbed.start ? target : grabbed.start };
  const days = dayDistance(current.origin, target);
  return { start: shiftCalendarDay(grabbed.start, days), end: shiftCalendarDay(grabbed.end, days) };
}

function CalendarContextMenu({ menu, onClose, actions }: {
  menu: MenuPosition;
  onClose: () => void;
  actions: ContextAction[];
}) {
  const popup = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const element = popup.current!;
    const rect = element.getBoundingClientRect();
    element.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8))}px`;
    element.querySelector("button")?.focus({ preventScroll: true });
  }, [menu]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !popup.current?.contains(event.target)) close.current();
    };
    const dismiss = () => close.current();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("blur", dismiss);
    };
  }, []);
  return createPortal(
    <div className="calendar-event-menu" ref={popup} role="menu" aria-label={menu.label}
      onContextMenu={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.key === "Escape" || event.key === "Tab") {
          if (event.key === "Escape") event.preventDefault();
          event.stopPropagation();
          onClose();
          menu.anchor.focus({ preventScroll: true });
        } else if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const options = event.currentTarget.querySelectorAll("button");
          const index = Array.from(options).findIndex(option => option === document.activeElement);
          const step = event.key === "ArrowUp" ? -1 : 1;
          const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
            : (index + step + options.length) % options.length;
          options[next]?.focus();
        }
      }}>
      {actions.map(({ label, icon, run, danger }) => (
        <button key={label} type="button" role="menuitem" tabIndex={-1} className={danger ? "danger" : undefined}
          onClick={() => { onClose(); menu.anchor.focus({ preventScroll: true }); run(); }}>
          {icon}{t(label)}
        </button>
      ))}
    </div>,
    document.body,
  );
}

function CalendarPage({
  events,
  onAdd,
  onStudyCalendar,firstDay,checklist,
}: {
  firstDay?:string;
  checklist:(id:string)=>void;
  events: EventItem[];
  onStudyCalendar:(day:string)=>void;
  onAdd: (end: string, start?: string) => void;
}) {
  useLanguage();
  const { data, openEvent, hideEvent, mutate, notify } = useCalix(),
    [month, setMonth] = useState((firstDay||dateKey()).slice(0, 7)),
    [day, setDay] = useState(firstDay||dateKey()),
    [kind, setKind] = useState("all");
  const [year, monthNumber] = month.split("-");
  const due=useMemo(()=>{
    const index=new Map<string,Snapshot["tasks"]>();
    for(const task of data.tasks){
      const d=dueDay(task);
      if(!d||task.status_kind==="cancel")continue;
      if(!index.has(d))index.set(d,[]);
      index.get(d)!.push(task);
    }
    return index;
  },[data.tasks]);
  const calendarGrid = useRef<HTMLDivElement>(null);
  const drag = useRef<CalendarDrag | null>(null);
  const ignoreClick = useRef(false);
  const moving = useRef(false);
  const [preview, setPreview] = useState<CalendarPreview | null>(null);
  const [menu, setMenu] = useState<CalendarMenu | null>(null);
  const [remove, setRemove] = useState<(MenuPosition & { event: EventItem }) | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [hiddenQuery, setHiddenQuery] = useState("");
  const [restoreError, setRestoreError] = useState("");
  const dayDetail = useRef<HTMLElement>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const hiddenEvents = data.hiddenEvents ?? [];
  const matchHidden = findDated(hiddenQuery);
  const hiddenRows = !hiddenQuery.trim() ? hiddenEvents : hiddenEvents.filter(item =>
    matchHidden(item.due_at ? dateKey(item.due_at) : "", item.title, item.course_name ?? ""));
  const closeHidden = () => {
    setShowHidden(false);
    setHiddenQuery("");
    setRestoreError("");
  };
  const finishDrag = useCallback(() => {
    const current = drag.current;
    drag.current = null;
    setPreview(null);
    const grid = calendarGrid.current;
    if (current && grid?.hasPointerCapture(current.pointer)) grid.releasePointerCapture(current.pointer);
  }, []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && drag.current) {
        event.preventDefault();
        finishDrag();
      }
    };
    const abort = () => finishDrag();
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", abort);
    window.addEventListener("resize", abort);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", abort);
      window.removeEventListener("resize", abort);
    };
  }, [finishDrag]);
  const previousMonth = useRef(month);
  useLayoutEffect(() => {
    const before = previousMonth.current;
    previousMonth.current = month;
    if (before === month || !calendarGrid.current) return;
    return animateCalendarMonth(calendarGrid.current, month > before ? 1 : -1);
  }, [month]);
  const moveMonth = (next: string) => {
    setMenu(null);
    finishDrag();
    const [nextYear, nextMonth] = next.split("-").map(Number);
    const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
    const nextDay = Math.min(lastDay, Number(day.slice(8)));
    setMonth(next);
    setDay(`${next}-${String(nextDay).padStart(2, "0")}`);
  };
  const visibleYear = Number(year);
  const currentYear = Number(dateKey().slice(0, 4));
  const onSnapshot = visibleYear === currentYear || visibleYear === currentYear + 1;
  const bootDates = {
    holidays: data.holidays,
    personalHolidays: data.personalHolidays,
    specialDates: data.specialDates,
  };
  const [historical, setHistorical] = useState<{
    year: number; dates: typeof bootDates;
  }>();
  useEffect(() => {
    if (onSnapshot) return;
    let active = true;
    readMenu<typeof bootDates>("calendar.year", { year: visibleYear })
      .then((value) => {
        if (active) setHistorical({ year: visibleYear, dates: value });
      })
      .catch((e) => {
        if (active) notify(e.message, true);
      });
    return () => {
      active = false;
    };
  }, [visibleYear, onSnapshot, data.holidays, data.specialDates, notify]);
  const dates = onSnapshot ? bootDates :
    peekMenuRead<typeof bootDates>("calendar.year", { year: visibleYear }) ??
    (historical?.year === visibleYear ? historical.dates : bootDates);
  const calendarLanguage = currentLanguage();
  const labels = useMemo(() => holidayLabels(dates),
    [dates.holidays, dates.specialDates, dates.personalHolidays, calendarLanguage]);
  const { buckets, periods } = useMemo(() => {
    const buckets = new Map<string, EventItem[]>();
    const periods: CalendarPeriod[] = [];
    for (const e of events) {
      if (!e.due_at || (kind !== "all" && e.kind !== kind)) continue;
      const period = calendarPeriod(e);
      if (period) {
        periods.push(period);
        continue;
      }
      const key = dateKey(e.due_at);
      const group = buckets.get(key) || [];
      group.push(e);
      buckets.set(key, group);
    }
    periods.sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
    return { buckets, periods };
  }, [events, kind]);
  const weeks = useMemo(() => {
    const days = monthGrid(month);
    return Array.from({ length: 6 }, (_, i) => {
      const week = days.slice(i * 7, i * 7 + 7);
      return { days: week, ...layoutCalendarWeek(week, periods) };
    });
  }, [month, periods]);
  const shownEvents = [...(buckets.get(day) ?? []), ...periods
    .filter(period => period.start <= day && day <= period.end).map(period => period.event)];
  const count = periods.filter(period => period.start.slice(0, 7) <= month && period.end.slice(0, 7) >= month).length +
    [...buckets.entries()].reduce((sum, [date, items]) => date.startsWith(month) ? sum + items.length : sum, 0);
  const open = (event: EventItem, day: string) => {
    setDay(day);
    openEvent(event.key);
  };
  const contextActions = (event: EventItem, anchorDay: string) => contextTrigger(event.title, (position, byPointer) => {
    finishDrag();
    const pointedDay = byPointer && calendarGrid.current
      ? calendarCellAt(calendarGrid.current, position.x, position.y)?.dataset.calendarDate
      : undefined;
    setMenu({ ...position, event, day: pointedDay ?? anchorDay, anchorDay });
  }, menu?.event?.key === event.key && menu.anchorDay === anchorDay);

  const dayContext = (key: string) => contextTrigger(t("{0} 일정", [key]), position => {
    finishDrag();
    setMenu({ ...position, day: key });
  }, menu?.day === key && !menu.event);

  const viewDay = (key: string) => {
    setDay(key);
    requestAnimationFrame(() => {
      dayDetail.current?.scrollIntoView({ block: "start", behavior: "instant" });
      dayDetail.current?.focus({ preventScroll: true });
    });
  };

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.pointerType !== "mouse" || !event.isPrimary) return;
    ignoreClick.current = false;
    if (moving.current || !(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (button && !button.hasAttribute("data-calendar-add") && !button.hasAttribute("data-calendar-move")) return;
    const cell = calendarCellAt(event.currentTarget, event.clientX, event.clientY);
    const origin = cell?.dataset.calendarDate;
    if (!origin || origin < `${firstCalendarYear}-01-01` || origin > `${lastCalendarYear}-12-31`) return;
    const key = button?.getAttribute("data-calendar-move");
    const action = event.target.closest<HTMLElement>("[data-calendar-edge]")?.dataset.calendarEdge;
    const period = key ? periods.find(period => period.event.key === key) : undefined;
    const selected = period?.event ?? (key ? buckets.get(origin)?.find(item => item.key === key) : undefined);
    if (selected && button instanceof HTMLButtonElement && (action === "start" || action === "end")) {
      // Focusing the resize handle must not scroll the calendar into view.
      event.preventDefault();
      button.focus({ preventScroll: true });
    }
    drag.current = { pointer: event.pointerId, origin, x: event.clientX, y: event.clientY,
      grabbed: selected && cell && button ? { event: selected, start: period?.start ?? origin, end: period?.end ?? origin,
        action: action === "start" || action === "end" ? action : "move",
        offset: button.getBoundingClientRect().top - cell.getBoundingClientRect().top } : undefined };
  };
  const continueDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const target = calendarCellAt(event.currentTarget, event.clientX, event.clientY)?.dataset.calendarDate;
    if (!target || target === current.target) return;
    if (!current.target && target === current.origin &&
        (!current.grabbed || Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5)) return;
    if (!current.target) {
      ignoreClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    current.target = target;
    setPreview(calendarPreview(event.currentTarget, calendarDragRange(current, target), current.grabbed));
  };
  const dropDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    const target = current.target
      ? calendarCellAt(event.currentTarget, event.clientX, event.clientY)?.dataset.calendarDate : undefined;
    finishDrag();
    if (!target || target === current.origin || target < `${firstCalendarYear}-01-01` || target > `${lastCalendarYear}-12-31`) return;
    if (current.grabbed) {
      const range = calendarDragRange(current, target);
      if (range.start === current.grabbed.start && range.end === current.grabbed.end) return;
      moving.current = true;
      const key = current.grabbed.event.key;
      const operation = current.grabbed.action === "move"
        ? mutate("event.move", { key, days: dayDistance(current.origin, target) })
        : mutate("event.resize", { key, ...range });
      void operation
        .then(() => setDay(target)).catch(() => {}).finally(() => { moving.current = false; });
      return;
    }
    const { start, end } = orderedRange(current.origin, target);
    setDay(start);
    onAdd(end, start);
  };
  return (
    <>
      <PageHeading title={t("달력")}>
        <div className="toolbar calendar-navigation">
          <button
            className="icon-button"
            aria-label={t("이전 달")}
            title={t("이전 달")}
            disabled={month === `${firstCalendarYear}-01`}
            onClick={() => moveMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={19} />
          </button>
          <div className="calendar-jump">
            <select aria-label={t("달력 연도")} value={year} onChange={(event) => moveMonth(`${event.target.value}-${monthNumber}`)}>
              {calendarYears.map((option) => <option key={option} value={option}>{option}{t("년")}</option>)}
            </select>
            <select className="calendar-month" aria-label={t("달력 월")} value={monthNumber} onChange={(event) => moveMonth(`${year}-${event.target.value}`)}>
              {calendarMonths.map((option) => <option key={option} value={option}>{monthName(Number(option))}</option>)}
            </select>
          </div>
          <button
            className="icon-button"
            aria-label={t("다음 달")}
            title={t("다음 달")}
            disabled={month === `${lastCalendarYear}-12`}
            onClick={() => moveMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={19} />
          </button>
          <button
            onClick={() => {
              finishDrag();
              setMonth(dateKey().slice(0, 7));
              setDay(dateKey());
            }}
          >{t("오늘")}{" "}</button>
        </div>
      </PageHeading>
      <div className="calendar-toolbar">
        <div className="segmented">
          {[
            ["all", "전체"],
            ["assignment", "과제"],
            ["movie", "영상"],
          ].map(([value, label]) => (
            <button
              key={value}
              className={kind === value ? "selected" : ""}
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
            >
              {t(label)}
            </button>
          ))}
        </div>
        <div className="calendar-toolbar-meta">
          <button type="button" className="calendar-to-study" onClick={()=>onStudyCalendar(day.startsWith(month)?day:month+"-01")}>
            <CalendarDays size={16}/>{t("스터디 캘린더")}
          </button>
          <span className="muted">{count}{t("개 일정")}</span>
          {!!hiddenEvents.length && <button className="text-button" onClick={() => setShowHidden(true)}>
            <EyeOff size={16} />{t("숨긴 일정")} <span>{hiddenEvents.length}</span>
          </button>}
        </div>
      </div>
      <section className="glass calendar-panel">
        <div className="weekday-row">
          {weekdays.map((name, i) => (
            <span key={name} className={i === 6 ? "sunday" : ""}>
              {t(name)}
            </span>
          ))}
        </div>
        <div className="month-grid" ref={calendarGrid} data-dragging={preview ? true : undefined}
          onPointerDown={beginDrag} onPointerMove={continueDrag} onPointerUp={dropDrag}
          onPointerLeave={() => { if (drag.current && !drag.current.target) finishDrag(); }}
          onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
          onClickCapture={event => {
            if (event.detail && ignoreClick.current) {
              event.stopPropagation();
              ignoreClick.current = false;
            }
          }}>
          {weeks.map(week => (
            <div className="calendar-week" key={week.days[0]} style={{ "--range-lanes": week.lanes } as CSSProperties}>
            {week.days.map((key, weekday) => (
            <div
              key={key}
              data-calendar-date={key}
              className={`day-cell ${key.startsWith(month) ? "" : "outside"} ${key === day ? "day-selected" : ""}`}
              onClick={() => setDay(key)}
              onContextMenu={event => {
                const anchor = event.currentTarget.querySelector<HTMLButtonElement>("[data-calendar-add]");
                if (!anchor) return;
                finishDrag();
                setMenu({ day: key, label: t("{0} 일정", [key]), anchor, x: event.clientX, y: event.clientY });
              }}
              onDoubleClick={(e) => {
                if (!e.target || !(e.target instanceof Element) || e.target.closest("button")) return;
                onAdd(key);
              }}
            >
              <div className="day-heading">
                <button
                  data-calendar-add=""
                  {...dayContext(key)}
                  aria-label={t("{0} 일정 추가", [String(key)])}
                  className={key === dateKey() ? "date-today" : ""}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDay(key);
                    onAdd(key);
                  }}
                >
                  {Number(key.slice(8))}
                </button>
                <span className="holiday-name" title={labels[key]}>{labels[key]}</span>
                {due.has(key)&&<button type="button" className="calendar-tasks" title={t("체크리스트")+" "+key} aria-label={t("체크리스트")+" "+key}
                  onClick={e=>{e.stopPropagation();setDay(key);requestAnimationFrame(()=>dayDetail.current?.scrollIntoView({block:"nearest"}))}}>
                  <ListChecks size={13}/>{due.get(key)?.length}</button>}
              </div>
              <div className="day-events">
                {(buckets.get(key) || []).slice(0, 3).map((e) => (
                  <button
                    key={e.key}
                    {...contextActions(e, key)}
                    data-calendar-move={e.manual ? e.key : undefined}
                    data-drag-source={preview?.event?.key === e.key || undefined}
                    className={`calendar-event ${e.kind} ${isExcusedMovie(e) ? "excused" : e.completed ? "completed" : ""} ${!e.completed && e.kind === "assignment" && e.due_at && new Date(e.due_at).getTime() <= Date.now() ? "late" : ""}`}
                    title={`${e.title} / ${status(e)}`}
                    onClick={(click) => {
                      click.stopPropagation();
                      open(e, key);
                    }}
                  >
                    <i />
                    <span className="calendar-event-title">{e.title}</span>
                    {isExcusedMovie(e) && <small className="calendar-attendance">{t("공결")}</small>}
                    {e.manual && <><span data-calendar-edge="start" aria-hidden="true" />
                      <span data-calendar-edge="end" aria-hidden="true" /></>}
                  </button>
                ))}
                {((buckets.get(key)?.length ?? 0) > 3 || week.hidden[weekday] > 0) && (
                  <button
                    className="more-events"
                    title={t("이 날짜의 일정 보기")}
                    aria-label={t("{0} 일정", [key]) + " +" + (Math.max(0, (buckets.get(key)?.length ?? 0) - 3) + week.hidden[weekday])}
                    onClick={event => {
                      event.stopPropagation();
                      viewDay(key);
                    }}
                  >+{Math.max(0, (buckets.get(key)?.length ?? 0) - 3) + week.hidden[weekday]}{t("개")}</button>
                )}
              </div>
            </div>
            ))}
            {week.segments.length > 0 && <div className="calendar-week-ranges">
              {week.segments.map(segment => (
                <button type="button" key={segment.event.key} data-calendar-move={segment.event.key}
                  {...contextActions(segment.event, week.days[segment.from])}
                  data-drag-source={preview?.event?.key === segment.event.key || undefined}
                  className={`calendar-event calendar-span${segment.event.completed ? " completed" : ""}`}
                  data-continues-before={segment.start < week.days[0] || undefined}
                  data-continues-after={segment.end > week.days[6] || undefined}
                  style={{ gridColumn: `${segment.from + 1} / ${segment.to + 2}`, gridRow: segment.lane + 1,
                    "--event-color": segment.event.type_color || "var(--accent)" } as CSSProperties}
                  title={`${segment.event.title} (${segment.start} – ${segment.end})`}
                  onClick={event => open(segment.event,
                    (event.detail && calendarGrid.current &&
                      calendarCellAt(calendarGrid.current, event.clientX, event.clientY)?.dataset.calendarDate) || week.days[segment.from])}>
                  <i /><span className="calendar-event-title">{segment.event.title}</span>
                  {segment.start >= week.days[0] && <span data-calendar-edge="start" aria-hidden="true" />}
                  {segment.end <= week.days[6] && <span data-calendar-edge="end" aria-hidden="true" />}
                </button>
              ))}
            </div>}
            </div>
          ))}
          {preview && <div className="calendar-drag-layer" aria-hidden="true">
            {preview.bars.map((bar, index) => <div key={index} className="calendar-event calendar-span calendar-drag-bar"
              data-continues-before={bar.continuesBefore || undefined} data-continues-after={bar.continuesAfter || undefined}
              style={{ width: bar.width, transform: `translate3d(${bar.x}px, ${bar.y}px, 0)`,
                "--event-color": preview.event?.type_color || "var(--accent)" } as CSSProperties}>
              <i /><span className="calendar-event-title">{preview.event?.title ?? t("일정 추가")}</span>
            </div>)}
          </div>}
        </div>
      </section>
      <section className="glass day-detail" ref={dayDetail} tabIndex={-1} aria-label={t("{0} 일정", [day])}>
        <div className="section-heading">
          <h2>{dayHeading(day)}</h2>
          <div className="toolbar">
            <button type="button" className="text-button" onClick={() => {
              const anchor = calendarGrid.current?.querySelector<HTMLButtonElement>(`[data-calendar-date="${day}"] [data-calendar-add]`);
              anchor?.scrollIntoView({ block: "center", behavior: "instant" });
              anchor?.focus({ preventScroll: true });
            }}><CalendarDays size={16} />{t("달력으로")}</button>
            <button className="text-button" onClick={() => onAdd(day)}>
              <Plus size={16} />{t("일정 추가")}{" "}</button>
          </div>
        </div>
        {labels[day] && <p className="day-observance">{labels[day]}</p>}
        {due.has(day)&&<section className="calendar-check"><h3>{t("체크리스트")}</h3>
          {due.get(day)?.map(task=><div key={task.id}>
            <input type="checkbox" aria-label={t("{0} 완료",[task.title])} checked={task.status_kind==="done"}
              onChange={e=>void mutate("checklist.toggle",{id:task.id,checked:e.target.checked},{quiet:true}).catch(()=>{})}/>
            <button type="button" className="text-button" onClick={()=>checklist(task.id)}>{task.title}</button>
            {task.status_kind==="open"&&<FocusFrom title={task.title} small/>}
          </div>)}
        </section>}
        {(!due.has(day)||shownEvents.length>0)&&<EventRows key={`${day}:${kind}`} events={shownEvents} />}
      </section>
      {menu && <CalendarContextMenu menu={menu} onClose={() => setMenu(null)} actions={(() => {
        const item = menu.event;
        if (!item) return [
          { label: "일정 추가", icon: <Plus size={15} />, run: () => { setDay(menu.day); onAdd(menu.day); } },
          { label: "하루 종일 일정 추가", icon: <CalendarDays size={15} />, run: () => { setDay(menu.day); onAdd(menu.day, menu.day); } },
          { label: "이 날짜의 일정 보기", icon: <Eye size={15} />, run: () => viewDay(menu.day) },
        ];
        const actions: ContextAction[] = [
          { label: item.manual ? "수정" : "상세 일정", icon: item.manual ? <Pencil size={15} /> : <FileText size={15} />, run: () => open(item, menu.day) },
          { label: "숨기기", icon: <EyeOff size={15} />, run: () => hideEvent(item.key) },
        ];
        if (item.manual) actions.push({ label: "삭제", icon: <Trash2 size={15} />, danger: true, run: () => setRemove({ ...menu, event: item }) });
        return actions;
      })()} />}
      {showHidden && <Modal title={t("숨긴 일정")} onClose={closeHidden} beforeClose={() => !restoring}>
        <input type="search" autoComplete="off" data-initial-focus className="hidden-schedule-search"
          aria-label={t("일정, 과목 검색")} placeholder={t("일정, 과목 검색")}
          value={hiddenQuery} onChange={event => setHiddenQuery(event.target.value)} />
        {restoreError && <small className="danger" role="alert">{restoreError}</small>}
        <div className="hidden-schedule-list" key={hiddenQuery}>
          {hiddenRows.map(item => <div className="hidden-schedule-row" key={item.key}>
            <TypeBadge event={item} />
            <div><strong>{item.title}</strong>
              <small>{[item.course_name, item.due_at && dueText(item.due_at)].filter(Boolean).join(" / ")}</small>
            </div>
            <button type="button" disabled={restoring !== null} onClick={() => {
              setRestoring(item.key);
              setRestoreError("");
              void mutate("event.hide", { key: item.key, hidden: false }, { inlineError: true })
                .then(() => {
                  if (hiddenEvents.length === 1) closeHidden();
                  else if (hiddenRows.length === 1) setHiddenQuery("");
                })
                .catch(error => setRestoreError((error as Error).message))
                .finally(() => setRestoring(null));
            }}><Eye size={15} />{t("다시 표시")}</button>
          </div>)}
          {!hiddenRows.length && <div className="empty">{t(hiddenQuery ? "검색 결과 없음" : "일정 없음")}</div>}
        </div>
      </Modal>}
      {remove && <DeleteEventDialog event={remove.event} onDeleted={() => setRemove(null)}
        onClose={() => {
          setRemove(null);
          requestAnimationFrame(() => remove.anchor.focus({ preventScroll: true }));
        }} />}
    </>
  );
}

function DeleteEventDialog({ event, onClose, onDeleted }: {
  event: Pick<EventItem, "key" | "title">;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { mutate } = useCalix();
  const [deleting, setDeleting] = useState(false);
  return <Modal title={t("선택한 항목을 삭제할까요?")} onClose={() => { if (!deleting) onClose(); }}>
    <p>{event.title}</p>
    <div className="dialog-actions">
      <button autoFocus disabled={deleting} onClick={onClose}>{t("취소")}</button>
      <button className="danger" disabled={deleting} onClick={() => {
        setDeleting(true);
        void mutate("event.delete", { key: event.key }).then(onDeleted).catch(() => setDeleting(false));
      }}>{t("삭제")}</button>
    </div>
  </Modal>;
}

function ManualEventDates({ start, due, disabled, onChange }: {
  start: string;
  due: string;
  disabled: boolean;
  onChange: (start: string, due: string) => void;
}) {
  const dueLabel = t(start ? "종료일" : "기한");
  return <div className="form-grid">
    <label>{t("시작일")}
      <DateField label={t("시작일")} value={start} allowClear disabled={disabled}
        onChange={next => onChange(next, due || (next ? `${next}T23:59` : ""))} />
    </label>
    <label>{dueLabel}
      <DateField label={dueLabel} value={due} withTime allowClear disabled={disabled}
        onChange={next => onChange(next ? start : "", next)} />
    </label>
  </div>;
}

function EventDetails({
  event,
  onClose,
  onStudy,
}: {
  event: EventItem;
  onStudy: () => void;
  onClose: () => void;
}) {
  useLanguage();
  const { data, mutate, notify, draft } = useCalix();
  const [saving, setSaving] = useState(false),
    [dirty, setDirty] = useState(false),
    [title, setTitle] = useState(event.title),
    [note, setNote] = useState(event.note),
    [type, setType] = useState(event.type_id?.toString() || ""),
    [start, setStart] = useState(event.start_at ? dateKey(event.start_at) : ""),
    [due, setDue] = useState(localInput(event.due_at)),
    [remove, setRemove] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [saveError, setSaveError] = useState("");
  const invalid = !title.trim() ? t("일정 이름을 입력하세요.")
    : event.manual && start && (!due || due.slice(0, 10) < start) ? t("시작일과 종료일을 확인하세요.") : "";
  const [marking, setMarking] = useState(false);
  const schoolCompletion = !event.manual && (event.kind === "assignment" || event.kind === "movie");
  const canMark = schoolCompletion && (event.manually_completed || (!event.completed && !isExcusedMovie(event)));
  const added = data.tasks.some((t) => t.source_key === event.key);
  const pending = useRef<Promise<boolean> | null>(null),
    saveRef = useRef<() => Promise<void>>(async () => {});
  const save = (quiet = false) => {
    if (pending.current) return pending.current;
    if (invalid) return Promise.resolve(false);
    setSaveError("");
    const task = (async () => {
      setSaving(true);
      try {
        await mutate("event.save", {
          key: event.key,
          title,
          note,
          type_id: type ? Number(type) : null,
          ...(event.manual ? { start_at: start ? `${start}T00:00:00+09:00` : null,
            due_at: due ? due + ":00+09:00" : null } : {}),
        }, { quiet, inlineError: !quiet });
        setDirty(false);
        if (!quiet) notify("저장됨");
        return true;
      } catch (error) {
        setSaveError(error instanceof Error && error.message ? error.message : t("일정을 저장하지 못했습니다."));
        return false;
      } finally {
        setSaving(false);
      }
    })();
    pending.current = task;
    void task.finally(() => {
      pending.current = null;
    });
    return task;
  };
  useAutoSave(async () => {
    if (!dirty || pending.current || remove || discard || marking || invalid) return;
    await save(true);
  });
  saveRef.current = async () => {
    if ((dirty || pending.current) && !(await save()))
      throw new Error("일정을 저장하지 못했습니다.");
  };
  useEffect(() => {
    const guard = () => saveRef.current();
    draft.current = guard;
    return () => {
      if (draft.current === guard) draft.current = null;
    };
  }, [draft]);
  const beforeClose = () => {
    if (pending.current || marking || remove || discard) return false;
    if (!dirty) return true;
    if (invalid || saveError) setDiscard(true);
    else void save().then(ok => { if (ok) onClose(); });
    return false;
  };
  return (
    <>
      <Modal title={t("상세 일정")} onClose={onClose} beforeClose={beforeClose}>
        <div className="detail-context">
          <TypeBadge event={event} />
          <span>{event.course_name || t("개인 일정")}</span>
          <span className={isExcusedMovie(event) ? "count-pill attendance-status excused" : "count-pill"}>{status(event)}</span>
        </div>
        <form
          onChange={() => setSaveError("")}
          onSubmit={(e) => {
            e.preventDefault();
            if (!marking && !invalid) void save();
          }}
        >
          <label>{t("일정 이름")}{" "}<input
              aria-invalid={!title.trim()}
              autoFocus
              maxLength={200}
              required
              disabled={saving}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
            />
          </label>
          {event.manual ? (
              <ManualEventDates start={start} due={due} disabled={saving}
                onChange={(nextStart, nextDue) => {
                  setSaveError("");
                  setStart(nextStart);
                  setDue(nextDue);
                  setDirty(true);
                }} />
            ) : (
              <div className="detail-due"><CalendarDays size={17} />{dueText(event.due_at)}
                {event.kind === "assignment" && !event.completed && canChooseFocusActivity() &&
                  <button type="button" className="study-from-event" onClick={onStudy}
                    disabled={saving || marking || !title.trim()}><Timer size={15} aria-hidden />{t("과제 타이머 열기")}</button>}
              </div>
            )}
          {event.kind === "assignment" && (event.source_completed ?? event.completed) && event.lms_data && (
            <section className="submission-feedback">
              <h3>{status(event)}</h3>
              {event.lms_data.grade && (
                <p>{t("평가")}{" "}<strong>{event.lms_data.grade}</strong>
                </p>
              )}
              {event.lms_data.feedback_available === false && (
                <p className="muted">{t("코멘트 조회 실패. 다시 동기화하세요.")}{" "}</p>
              )}
              {event.lms_data.rubric?.map((r, i) => (
                <blockquote key={`rubric-${i}`}>
                  <strong>{r.title}</strong>
                  <p>{r.text}</p>
                </blockquote>
              ))}
              {event.lms_data.comments?.map((c, i) => (
                <blockquote key={i}>
                  <p>{c.text}</p>
                  <footer>
                    {c.author || t("작성자 미표시")}
                    {c.created_at ? ` / ${dueText(c.created_at)}` : ""}
                  </footer>
                </blockquote>
              ))}
            </section>
          )}
          <label>{t("유형")}{" "}<select
              disabled={saving}
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setDirty(true);
              }}
            >
              {!event.manual && (
                <option value="">
                  {event.kind === "movie" ? t("영상") : t("과제")}{" "}{t("(기본)")}{" "}</option>
              )}
              {data.types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>{t("메모")}{" "}<textarea
              aria-label={t("메모")}
              rows={5}
              disabled={saving}
              maxLength={20000}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setDirty(true);
              }}
              placeholder={t("메모")}
            />
          </label>
          {!event.manual && (
            <button
              type="button"
              className="import-single"
              disabled={added || saving || marking || !!invalid}
              onClick={() => {
                setMarking(true);
                void (async () => {
                  if (dirty && !(await save())) return;
                  await mutate("checklist.import", { keys: [event.key] });
                  notify("체크리스트에 추가됨");
                })().catch(() => {}).finally(() => setMarking(false));
              }}
            >
              {added ? <Check size={17} /> : <Plus size={17} />}{" "}
              {added ? t("체크리스트에 추가됨") : t("체크리스트에 추가")}
            </button>
          )}
          {(invalid || saveError) && <small className="danger" role="alert">{invalid || saveError}</small>}
          <div className="dialog-actions">
            {event.url && (
              <button
                type="button"
                onClick={() =>
                  rpc("event.open", { key: event.key }).catch((e) =>
                    notify(e.message, true),
                  )
                }
              >{t("원본 열기")}{" "}<ArrowUpRight size={15} />
              </button>
            )}
            {event.manual && (
              <button
                type="button"
                className="danger"
                disabled={saving || marking}
                onClick={() => setRemove(true)}
              >{t("삭제")}{" "}</button>
            )}
            {event.manual && (
              <button
                type="button"
                disabled={saving || marking}
                onClick={() => {
                  setMarking(true);
                  void mutate("event.complete", {
                    key: event.key,
                    completed: !event.completed,
                  }).catch(() => {}).finally(() => setMarking(false));
                }}
              >
                {event.completed ? t("완료 취소") : t("완료")}
              </button>
            )}
            {canMark && <button type="button" disabled={saving || marking} onClick={() => {
              setMarking(true);
              void mutate("event.markLocal", { key: event.key, completed: !event.manually_completed })
                .catch(() => {}).finally(() => setMarking(false));
            }}>
              {event.manually_completed ? <Undo2 size={15} /> : <Check size={15} />}
              {t(event.manually_completed ? "수동 표시 해제" : event.kind === "movie" ? "시청 완료로 표시" : "제출 완료로 표시")}
            </button>}
            <span />
            {dirty && !invalid && !saveError && <small>{t("수정 중")}</small>}
            <button type="submit" className="primary" disabled={saving || marking || !!invalid}>
              {saving ? t("저장 중") : t("저장")}
            </button>
          </div>
        </form>
      </Modal>
      {discard && <DiscardDialog resume={() => setDiscard(false)} discard={onClose} />}
      {remove && (
        <DeleteEventDialog event={{ key: event.key, title }} onClose={() => setRemove(false)} onDeleted={onClose} />
      )}
    </>
  );
}
function AddEvent({
  initialDate,
  initialStart,
  onClose,
}: {
  initialDate: string;
  initialStart?: string;
  onClose: () => void;
}) {
  useLanguage();
  const { data, mutate, draft } = useCalix();
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState("");
  const [start, setStart] = useState(initialStart ?? "");
  const [due, setDue] = useState(`${initialDate}T23:59`);
  const formRef = useRef<HTMLFormElement>(null),
    pending = useRef<Promise<unknown> | null>(null),
    saveRef = useRef<() => Promise<void>>(async () => {});
  const exit = useDraftExit(onClose, () => {
    if (!formRef.current) return false;
    const form = new FormData(formRef.current);
    return Boolean(String(form.get("title") || "").trim() || String(form.get("note") || "").trim()
      || Number(form.get("course")) || String(form.get("type") ?? "") !== String(data.types[0]?.id ?? "")
      || start !== (initialStart ?? "") || due !== `${initialDate}T23:59`);
  }, saving);
  const save = () => {
    if (pending.current) return pending.current;
    const element = formRef.current;
    if (!element || !element.reportValidity())
      return Promise.reject(new Error("일정 이름을 입력하세요."));
    const form = new FormData(element);
    const invalid = !String(form.get("title") || "").trim() ? t("일정 이름을 입력하세요.")
      : start && (!due || due.slice(0, 10) < start) ? t("시작일과 종료일을 확인하세요.") : "";
    setAddError(invalid);
    if (invalid) return Promise.reject(new Error(invalid));
    setSaving(true);
    const task = mutate("event.add", {
      title: form.get("title"),
      type_id: Number(form.get("type")),
      course_id: Number(form.get("course")),
      start_at: start ? `${start}T00:00:00+09:00` : null,
      due_at: due ? `${due}:00+09:00` : null,
      note: form.get("note"),
    }, { inlineError: true })
      .then(onClose)
      .catch(error => {
        setAddError(error instanceof Error && error.message ? error.message : t("일정을 저장하지 못했습니다."));
        throw error;
      })
      .finally(() => {
        pending.current = null;
        setSaving(false);
      });
    pending.current = task;
    return task;
  };
  saveRef.current = async () => {
    if (pending.current) {
      await pending.current;
      return;
    }
    const element = formRef.current;
    if (!element) return;
    const form = new FormData(element);
    if (
      String(form.get("title") || "").trim() ||
      String(form.get("note") || "").trim()
    )
      await save();
  };
  useEffect(() => {
    const guard = () => saveRef.current();
    draft.current = guard;
    return () => {
      if (draft.current === guard) draft.current = null;
    };
  }, [draft]);
  return (
    <Modal title={t("일정 추가")} onClose={onClose} beforeClose={exit.beforeClose}>
      <form
        ref={formRef}
        onChange={() => setAddError("")}
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(() => {});
        }}
      >
        <label>{t("일정 이름")}{" "}<input
            name="title"
            disabled={saving}
            autoFocus
            required
            maxLength={200}
            placeholder={t("일정 이름")}
          />
        </label>
        <div className="form-grid">
          <label>{t("유형")}{" "}<select name="type" disabled={saving}>
              {data.types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>{t("과목")}{" "}<select name="course" disabled={saving}>
              <option value="0">{t("개인 일정")}</option>
              {data.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ManualEventDates start={start} due={due} disabled={saving}
          onChange={(nextStart, nextDue) => { setAddError(""); setStart(nextStart); setDue(nextDue); }} />
        <label>{t("메모")}{" "}<textarea name="note" disabled={saving} rows={4} maxLength={20000} />
        </label>
        {addError && <small className="danger" role="alert">{addError}</small>}
        <div className="dialog-actions">
          <span />
          <button type="button" onClick={exit.cancel} disabled={saving}>{t("취소")}{" "}</button>
          <button className="primary" disabled={saving}>{t("추가")}{" "}</button>
        </div>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
