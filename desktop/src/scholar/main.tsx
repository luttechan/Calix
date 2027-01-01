import { tx, txSuffix, scholarLocale } from "./labels";
import React, {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  useMemo,
  Component,
  type ReactNode,
} from "react";
import { ArrowLeft } from "lucide-react";
import { dragWindow } from "../windowDrag";
import { useCalix } from "../App";
import { useGlassSettings, glassLooks } from "../glassTheme";
import { entrance } from "../glassScenes";
import { motionReduced } from "../motion";
import { WindowControls } from "../WindowControls";
import {
  Activity,
  Atom,
  BookOpen,
  BookPlus,
  Calculator,
  ChartNoAxesCombined,
  Check,
  CheckCheck,
  ChevronDown,
  CircleAlert,
  CircuitBoard,
  Copy,
  Download,
  FolderClosed,
  History,
  Languages,
  LibraryBig,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sigma,
  Sun,
  Trash2,
  X,
  NotebookPen,
} from "lucide-react";
import {
  type Tool,
  type Desk,
  type Tab,
  Lab,
  Dialog,
  Field,
  Seg,
  Panel,
  Btn,
  IconBtn,
  InfoBox,
  FileBtn,
  Row,
  Empty,
} from "./kit";
import {
  type Id,
  type Workspace,
  type Project,
  type Note,
  names,
  make,
  stamp,
  uid,
  human,
  capture,
  restore,
  workspaceText,
  exportProject,
  printable,
} from "./model";
import {
  loadData,
  saveData,
  serialise,
  readText,
  alertUser,
  download,
  report,
  copy,
} from "./io";
import {
  copies,
  appendProjects,
  readArchive,
  datedName,
  type Archive,
} from "./archive";
import { Capacity, ImportPanel } from "./ArchivePanel";
import { NoteBody, describe } from "./Notes";
import catalog from "./catalog.json";
import logo from "../../../asset/icons/scholar.svg";

const icons = {
  graph: Activity,
  calculator: Calculator,
  mathematics: Sigma,
  statistics: ChartNoAxesCombined,
  physics: Atom,
  engineering: CircuitBoard,
  linguistics: Languages,
};
const all: Record<Id, () => Promise<{ default: Tool }>> = {
  graph: () => import("./graph"),
  calculator: () => import("./calculator"),
  linguistics: () => import("./linguistics"),
  physics: () => import("./physics"),
  engineering: () => import("./engineering"),
  mathematics: () => import("./mathematics"),
  statistics: () => import("./statistics"),
};
const cache = new Map<Id, Tool>();
const tool = (key: Id) => {
  const entry = catalog.find((d) => d.id === key)!;
  return { ...entry, title: tx(entry.title), summary: tx(entry.summary), advanced: tx(entry.advanced) };
};
const when = (date: string) =>
  new Date(date).toLocaleString(scholarLocale(), {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
type Popup =
  | "archive"
  | "tools"
  | "shelf"
  | "notes"
  | "help"
  | "search"
  | "new"
  | "rename"
  | "remove"
  | null;
type Disk = { state: Workspace; revision: string; recovery?: boolean };
function Win({ close, children, backLabel }: { close: () => void; children?: ReactNode; backLabel?: string }) {
  return (
    <header className="titlebar" onMouseDown={dragWindow}>
      <button type="button" className="btn flat back" title={backLabel ?? tx("연구실로 돌아가기")} aria-label={backLabel ?? tx("연구실로 돌아가기")} onClick={close}>
        <ArrowLeft size={16} /><span>{backLabel ? "Calix" : tx("연구실")}</span>
      </button>
      <div className="brand">
        <img src={logo} alt="" />
        <b>Calix</b> Scholar
      </div>
      {children}
      <div className="spacer" />
      <WindowControls closeDesk={close}/>
    </header>
  );
}
class Catch extends Component<
  { children: ReactNode; reset: () => void },
  { e?: string }
> {
  state: { e?: string } = {};
  static getDerivedStateFromError(e: Error) {
    return { e: human(e) };
  }
  render() {
    return this.state.e ? (
      <Panel title={tx("입력 자료를 확인하세요")}>
        <InfoBox error>{this.state.e}</InfoBox>
        <Btn onClick={() => this.setState({ e: undefined })}>{tx("다시 시도")}</Btn>
        <Btn onClick={this.props.reset}>{tx("새 프로젝트")}</Btn>
      </Panel>
    ) : (
      this.props.children
    );
  }
}
type Host = { closeDesk: () => void; onGuide: () => void; backLabel?: string };
export default function Shell({closeDesk, onGuide, backLabel}: Host) {
  const [initial, set] = useState<Disk | null>(null),
    [error, fail] = useState("");
  async function start(recovery = false) {
    try {
      fail("");
      set({ ...(await loadData(recovery)), recovery });
    } catch (e) {
      fail(human(e));
    }
  }
  useEffect(() => {
    void start();
  }, []);
  if (!initial)
    return (
      <div className="scholar-sheet">
        <Win backLabel={backLabel} close={closeDesk} />
        <div className="startup">
          {error ? (
            <Panel title={tx("연구 자료를 열 수 없습니다")}>
              <InfoBox error>{error}</InfoBox>
              <p>{tx("저장본 변경 없음")}</p>
              <Row>
                <Btn onClick={() => void start()}>{tx("다시 시도")}</Btn>
                <Btn look="primary" onClick={() => void start(true)}>
                  {tx("이전 저장본 열기")}
                </Btn>
              </Row>
            </Panel>
          ) : (
            <img src={logo} alt="" />
          )}
        </div>
      </div>
    );
  return <App initial={initial} closeDesk={closeDesk} onGuide={onGuide} backLabel={backLabel} />;
}
function App({ initial, closeDesk, onGuide, backLabel }: { initial: Disk } & Host) {
  const { leave } = useCalix();
  const [w, set] = useState(initial.state);
  const [popup, open] = useState<Popup>(initial.recovery ? "shelf" : null);
  const [incoming, queueArchive] = useState<Archive | null>(null);
  const importPending = useRef(0);
  useEffect(() => {
    if (popup !== "shelf") importPending.current++;
  }, [popup]);
  const [toast, show] = useState({ text: "", failure: false }),
    [small, fold] = useState(false);
  const [entry, highlight] = useState(0);
  const finder = useRef<HTMLDivElement>(null);
  const queryField = useRef<HTMLInputElement>(null);
  const projectName = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (popup !== "new" && popup !== "rename") return;
    projectName.current?.focus();
    projectName.current?.select();
  }, [popup]);
  const [query, search] = useState(""),
    [title, changeTitle] = useState(""),
    [selected, select] = useState(""),
    [lost, loss] = useState("");
  const [saved, mark] = useState(initial.recovery ? tx("이전 저장본") : tx("저장됨"));
  const [quit, askQuit] = useState(false);
  const rev = useRef(initial.revision),
    last = useRef(initial.state),
    present = useRef(initial.state),
    recover = useRef(!!initial.recovery);
  const saving = useRef<Promise<void> | null>(null),
    closeLock = useRef(false);
  const [osDark, osToggle] = useState(
    () => matchMedia("(prefers-color-scheme:dark)").matches,
  );
  const project = w.projects.find((p) => p.id === w.current)!;
  const id = w.enabled.includes(project.tool) ? project.tool : w.enabled[0];
  const active = tool(id);
  const [mounted, render] = useState(0),
    [loadError, setLoadError] = useState("");
  const [commandItems, index] = useState<{ tool: Id; tab: Tab }[]>([]);
  const [indexing, setIndexing] = useState(false);
  const [indexError, setIndexError] = useState("");
  const [attempt, retryIndex] = useState(0);
  const mod = cache.get(id);
  const tab = mod?.tabs.find((v) => v.id === project.tabs[id]) || mod?.tabs[0];
  const glass = useGlassSettings();
  const hostDark = !glassLooks.find(x => x.id === glass.look)!.light;
  const dark = w.theme === "dark" || (w.theme === "system" && (glass.enabled ? hostDark : osDark));
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (glass.enabled && tab) return entrance(main.current,"scholar");
  }, [glass.enabled,id,tab?.id]);
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme:dark)"),
      f = () => osToggle(q.matches);
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, []);
  useEffect(() => {
    let live = true;
    setLoadError("");
    if (!cache.has(id))
      all[id]()
        .then((m) => {
          cache.set(id, m.default);
          if (live) render((x) => x + 1);
        })
        .catch((e) => {
          if (live) setLoadError(human(e));
        });
    return () => {
      live = false;
    };
  }, [id, mounted]);
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [id, tab?.id, w.current]);
  useEffect(() => {
    if (popup !== "search") return;
    let live = true;
    setIndexError("");
    setIndexing(true);
    void Promise.allSettled(
      w.enabled.map(async (key) => {
        const mod = cache.get(key) ?? (await all[key]()).default;
        cache.set(key, mod);
        return mod.tabs.map((tab) => ({ tool: key, tab }));
      }),
    ).then((results) => {
      if (!live) return;
      const failed = results.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") setIndexError(human(failed.reason));
      index(results.flatMap((result) => result.status === "fulfilled" ? result.value : []));
      setIndexing(false);
      if (cache.has(id)) setLoadError("");
    });
    return () => {
      live = false;
    };
  }, [popup, w.enabled, attempt, id]);
  const later = useRef<number>(0);
  useEffect(() => {
    const f = (e: Event) => {
      show((e as CustomEvent).detail);
      clearTimeout(later.current);
      later.current = window.setTimeout(
        () => show({ text: "", failure: false }),
        4100,
      );
    };
    window.addEventListener("scholar:notice", f);
    return () => {
      window.removeEventListener("scholar:notice", f);
      clearTimeout(later.current);
    };
  }, []);
  function persist() {
    if (saving.current) return saving.current;
    const run = async () => {
      while (last.current !== present.current || recover.current) {
        mark(tx("저장 중"));
        const next = present.current;
        try {
          const version = await saveData(
            serialise(next),
            rev.current,
            recover.current,
          );
          rev.current = version;
          last.current = next;
          recover.current = false;
          mark(tx("저장됨"));
          loss("");
        } catch (e) {
          loss(human(e));
          mark(tx("저장 실패"));
          throw e;
        }
      }
    };
    saving.current = run().finally(() => {
      saving.current = null;
    });
    return saving.current;
  }
  function clickSave() {
    void persist()
      .then(() => alertUser(tx("변경 사항을 저장했습니다.")))
      .catch(report);
  }
  useLayoutEffect(() => {
    present.current = w;
    if (recover.current || w === last.current) return;
    mark(tx("저장 대기"));
    const t = setTimeout(() => {
      void persist().catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [w]);
  async function close() {
    if (closeLock.current) return;
    closeLock.current = true;
    try {
      if (recover.current) {
        askQuit(true);
        return;
      }
      await persist();
      closeDesk();
    } catch {
      askQuit(true);
    } finally {
      closeLock.current = false;
    }
  }
  useLayoutEffect(() => {
    const previous = leave.current;
    const save = async () => {
      // Opening a recovery snapshot never commits it on lock, blur or host exit.
      if (!recover.current) await persist();
      if (previous) await previous();
    };
    leave.current = save;
    const flush = () => { if (!recover.current) void persist().catch(() => {}); };
    window.addEventListener("blur", flush);
    return () => {
      window.removeEventListener("blur", flush);
      if (leave.current === save) leave.current = previous;
      flush();
    };
  }, [leave]);
  const patch: Desk["patch"] = (fn) =>
    set((x) => ({
      ...x,
      projects: x.projects.map((p) =>
        p.id === project.id ? { ...fn(p), updated: stamp() } : p,
      ),
    }));
  const route: Desk["route"] = (tool, tab, values) => {
    set((x) => ({
      ...x,
      enabled: x.enabled.includes(tool) ? x.enabled : [...x.enabled, tool],
      projects: x.projects.map((p) =>
        p.id === project.id
          ? {
              ...p,
              tool,
              ...(values ? { updated: stamp() } : {}),
              tabs: tab ? { ...p.tabs, [tool]: tab } : p.tabs,
              data: values ? { ...p.data, ...values } : p.data,
            }
          : p,
      ),
    }));
    open(null);
  };
  function add(p: Project) {
    try {
      set(appendProjects(present.current, { projects: [p], current: p.id }));
      open(null);
    } catch (e) {
      report(e);
    }
  }
  function addCopies(source: Archive, chosen: Set<string>) {
    const next = appendProjects(present.current, copies(source, chosen));
    set(next);
    queueArchive(null);
    open(null);
    alertUser(tx("프로젝트 {0}개를 추가했습니다.", chosen.size));
  }
  async function importFile([f]: File[]) {
    const job = ++importPending.current;
    const source = readArchive(await readText(f, 64));
    if (job !== importPending.current) return;
    if (source.single) {
      addCopies(source, new Set([source.current]));
      return;
    }
    queueArchive(source);
    open("archive");
  }
  function saveAll() {
    try {
      void download(datedName(), "json", workspaceText(present.current));
    } catch (e) {
      report(e);
    }
  }
  function findTool() {
    search("");
    highlight(0);
    setIndexing(true);
    setIndexError("");
    open("search");
  }
  function newProject() {
    changeTitle("");
    open("new");
  }
  function backup(p = project) {
    void download(p.title, "json", exportProject(p));
  }
  function toggle(k: Id, enabled: boolean) {
    if (!enabled && w.enabled.length === 1) return;
    const e = names.filter((n) => (n === k ? enabled : w.enabled.includes(n)));
    set((x) => ({ ...x, enabled: e }));
  }
  function note() {
    if (!tab || !main.current) return;
    const content = main.current;
    if (content.querySelector('[aria-busy="true"]')) {
      alertUser(tx("분석 완료 후 기록 가능"), true);
      return;
    }
    if (content.querySelector(".info.warn")) {
      alertUser(tx("입력값을 확인하세요."), true);
      return;
    }
    if (project.notes.length >= 500) {
      alertUser(tx("프로젝트당 기록은 최대 500개입니다."), true);
      return;
    }
    const n = capture(
      project,
      id,
      tab.id,
      active.title + " / " + tab.title,
      describe(content) || tab.detail,
    );
    patch((p) => ({ ...p, notes: [n, ...p.notes] }));
    alertUser(tx("연구 기록에 추가했습니다."));
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.shiftKey || e.repeat) return;
      const guide = e.key === "F1" && !(e.ctrlKey || e.metaKey);
      if (!guide && !(e.ctrlKey || e.metaKey)) return;
      const root = main.current?.getRootNode();
      if (!(root instanceof ShadowRoot)) return;
      // Chromium returns focus to the host dialog or body on non-focusable text.
      const frame = root.host.closest("dialog:modal");
      const blank = frame && (e.target === frame || (e.target === document.body &&
        document.querySelectorAll("dialog:modal").length === 1));
      if (!blank && !e.composedPath().includes(root)) return;
      if (guide) {
        e.preventDefault();
        if (!root.querySelector("dialog[open]")) onGuide();
        return;
      }
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (recover.current) open("shelf");
        else clickSave();
        return;
      }
      if (root.querySelector("dialog[open]")) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        findTool();
      }
      if (e.key.toLowerCase() === "j") {
        e.preventDefault();
        note();
      }
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        newProject();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const closePop = () => {
    open(null);
    select("");
  };
  const titleFor = (s: string) =>
    Array.from(s.trim())
      .slice(0, 90)
      .join("")
      .slice(0, 120)
      .replace(/[\uD800-\uDBFF]$/, "");
  function submitTitle() {
    const name = titleFor(title);
    if (!name) return;
    if (popup === "new") add(make(name, id));
    else if (popup === "rename") {
      if (name !== project.title) patch((p) => ({ ...p, title: name }));
      closePop();
    }
  }
  const language = scholarLocale();
  const searchable = useMemo(() => {
    if (popup !== "search") return [];
    const titles = new Map(w.enabled.map((key) => [key, tool(key)]));
    return commandItems.flatMap((item) => {
      const label = titles.get(item.tool);
      if (!label) return [];
      const text = [label.name, label.title, item.tab.title, item.tab.detail]
        .join(" ").normalize("NFKC").toLocaleLowerCase(language);
      return [{ ...item, category: label.title, text }];
    });
  }, [commandItems, popup, language, w.enabled]);
  const filtered = useMemo(() => {
    const terms = query.normalize("NFKC").toLocaleLowerCase(language).trim().split(/\s+/);
    return searchable.filter(({ text }) => terms.every((term) => text.includes(term)));
  }, [searchable, query, language]);
  const cursor = Math.min(entry, filtered.length - 1);
  useLayoutEffect(() => {
    if (popup === "search")
      finder.current?.children[cursor]?.scrollIntoView({ block: "nearest" });
  }, [popup, cursor, query, commandItems]);
  const changeMemo = (n: Note, memo: string) =>
    patch((p) => ({
      ...p,
      notes: p.notes.map((x) => (x.id === n.id ? { ...x, memo } : x)),
    }));
  const day = project.notes;
  return (
    <Lab.Provider
      value={{
        project,
        id,
        workspace: w,
        tab: tab?.id || "",
        patch,
        route,
        dark,
        create: add,
        jump: (k) =>
          set((x) =>
            x.projects.some((p) => p.id === k) ? { ...x, current: k } : x,
          ),
      }}
    >
      <div className={"app scholar-sheet" + (small ? " folded" : "")} data-theme={dark ? "dark" : "light"}
        data-glass={glass.enabled ? (hostDark === dark ? "inherit" : "independent") : undefined}
        data-animate={glass.enabled && !motionReduced() || undefined}
        style={{"--tone": active.color} as React.CSSProperties}>
        <Win backLabel={backLabel} close={() => void close()}>
          <button className="current-project" onClick={() => open("shelf")}>
            <FolderClosed />
            <span>{project.title}</span>
            <ChevronDown />
          </button>
          <span className="save-status" data-fail={!!lost}>
            <CheckCheck />
            {saved}
          </span>
          <div className="spacer" />
          <IconBtn
            label={tx("도구 찾기  Ctrl K")}
            onClick={findTool}
          >
            <Search />
          </IconBtn>
          <IconBtn
            label={dark ? tx("밝은 화면") : tx("어두운 화면")}
            onClick={() =>
              set((x) => ({ ...x, theme: dark ? "light" : "dark" }))
            }
          >
            {dark ? <Sun /> : <Moon />}
          </IconBtn>
          <IconBtn label={tx("사용 안내")} onClick={() => open("help")}>
            <BookOpen />
          </IconBtn>
        </Win>
        <div className="body">
          <aside className="navrail">
            <div className="rail-heading">
              <span>{tx("연구 도구")}</span>
              <IconBtn
                label={tx("메뉴 접기 또는 펼치기")}
                onClick={() => fold((v) => !v)}
              >
                {small ? <PanelLeftOpen /> : <PanelLeftClose />}
              </IconBtn>
            </div>
            <nav>
              {names
                .filter((k) => w.enabled.includes(k))
                .map((k) => {
                  const I = icons[k],
                    m = tool(k);
                  return (
                    <button
                      key={k}
                      title={m.title}
                      aria-label={m.title}
                      aria-current={k === id ? "page" : undefined}
                      style={{ "--item": m.color } as React.CSSProperties}
                      onClick={() => route(k)}
                    >
                      <I />
                      <span>{m.title}</span>
                    </button>
                  );
                })}
            </nav>
            <div className="spacer" />
            <nav>
              <button
                title={tx("연구 기록")}
                aria-label={tx("연구 기록")}
                onClick={() => open("notes")}
              >
                <NotebookPen />
                <span>{tx("연구 기록")}</span>
                {day.length > 0 && <small>{day.length}</small>}
              </button>
              <button
                title={tx("프로젝트")}
                aria-label={tx("프로젝트")}
                onClick={() => open("shelf")}
              >
                <LibraryBig />
                <span>{tx("프로젝트")}</span>
              </button>
              <button
                title={tx("도구 관리")}
                aria-label={tx("도구 관리")}
                onClick={() => open("tools")}
              >
                <Settings2 />
                <span>{tx("도구 관리")}</span>
              </button>
            </nav>
          </aside>
          <main ref={main}>
            {recover.current && !lost && (
              <div className="save-error recovery">
                <History />
                <span>{tx("이전 저장본 미리보기 / 자동 저장 중지")}</span>
                <Btn look="primary" onClick={clickSave}>
                  {tx("이전본 사용")}
                </Btn>
              </div>
            )}
            {lost && (
              <div className="save-error">
                <CircleAlert />
                <span>{lost}</span>
                <Btn onClick={clickSave}>{tx("다시 시도")}</Btn>
                <Btn onClick={() => backup()}>{tx("내보내기")}</Btn>
              </div>
            )}
            <div className="page">
              <div className="page-top">
                <div>
                  <h1>{active.title}</h1>
                </div>
                <Btn
                  icon={<BookPlus />}
                  onClick={note}
                  title={tx("현재 분석 기록  Ctrl J")}
                  disabled={!tab || !mod}
                >
                  {tx("기록 추가")}
                </Btn>
              </div>
              {loadError ? (
              <InfoBox error>
                {loadError} <Btn onClick={() => render(x => x + 1)}>{tx("다시 시도")}</Btn>
              </InfoBox>
              ) : mod && tab ? (
                <>
                  <div
                    className="tabs"
                    role="navigation"
                    aria-label={tx("{0} 도구", active.title)}
                  >
                    {mod.tabs.map((z) => (
                      <button
                        key={z.id}
                        aria-current={tab.id === z.id ? "page" : undefined}
                        onClick={() => route(id, z.id)}
                      >
                        {z.title}
                      </button>
                    ))}
                  </div>
                  <Catch key={project.id + id + tab.id} reset={newProject}>
                    <mod.Panel tab={tab.id} />
                  </Catch>
                </>
              ) : (
                <div className="blank">{tx("도구를 여는 중")}</div>
              )}
            </div>
          </main>
        </div>
      {popup === "new" || popup === "rename" ? (
        <Dialog
          title={popup === "new" ? tx("새 프로젝트") : tx("프로젝트 이름")}
          close={closePop}
          actions={
            <>
              <Btn onClick={closePop}>{tx("취소")}</Btn>
              <Btn
                look="primary"
                disabled={!titleFor(title)}
                onClick={submitTitle}
              >
                {popup === "new" ? tx("만들기") : tx("저장")}
              </Btn>
            </>
          }
        >
          <Field
            label={tx("프로젝트 이름")}
            value={title}
            set={changeTitle}
            inputRef={projectName}
            onEnter={submitTitle}
            maxLength={90}
          />
        </Dialog>
      ) : null}
      {popup === "shelf" && (
        <Dialog
          title={tx("프로젝트")}
          close={closePop}
          actions={
            <>
              <Btn icon={<Download />} onClick={saveAll}>
                {tx("전체 백업")}
              </Btn>
              <FileBtn accept=".json" onFiles={importFile}>
                {tx("불러오기")}
              </FileBtn>
              <Btn look="primary" icon={<Plus />} onClick={newProject}>
                {tx("새 프로젝트")}
              </Btn>
            </>
          }
        >
          {recover.current && (
            <InfoBox error>
              {tx("자동 저장이 중지되었습니다. 이전본을 사용하면 손상된 파일은 따로 보관합니다.")} <Btn onClick={clickSave}>{tx("이전본 사용")}</Btn>
            </InfoBox>
          )}
          <Capacity w={w} />
          <div className="stack">
            {w.projects.map((p) => (
              <div
                className={
                  "project-line " + (p.id === project.id ? "selected" : "")
                }
                key={p.id}
              >
                <button
                  className="open-project"
                  onClick={() => {
                    set((x) => ({ ...x, current: p.id }));
                    closePop();
                  }}
                >
                  <b>{p.title}</b>
                  <small>
                    {tool(p.tool).title} {tx("/ 기록")} {p.notes.length}{txSuffix("개 /")}{" "}
                    {when(p.updated)}
                  </small>
                </button>
                {p.id === w.current && (
                  <IconBtn
                    label={tx("이름 변경")}
                    onClick={() => {
                      changeTitle(p.title);
                      open("rename");
                    }}
                  >
                    <Pencil />
                  </IconBtn>
                )}
                <IconBtn
                  label={tx("복제")}
                  onClick={() =>
                    add({
                      ...p,
                      id: uid(),
                      title: tx("{0} 복사본", p.title.slice(0, 77)),
                      created: stamp(),
                      updated: stamp(),
                    })
                  }
                >
                  <Copy />
                </IconBtn>
                <IconBtn label={tx("프로젝트 내보내기")} onClick={() => backup(p)}>
                  <Download />
                </IconBtn>
                <IconBtn
                  label={tx("프로젝트 삭제")}
                  disabled={w.projects.length === 1}
                  onClick={() => {
                    select(p.id);
                    open("remove");
                  }}
                >
                  <Trash2 />
                </IconBtn>
              </div>
            ))}
          </div>
          <p className="muted">
            {tx("자동 저장본은 현재 Windows 계정에서만 열립니다. 전체 백업과 개별 JSON의 원문과 입력값은 암호화되지 않습니다.")}
          </p>
        </Dialog>
      )}
      {popup === "archive" && incoming && (
        <ImportPanel
          archive={incoming}
          accept={(ids) => addCopies(incoming, ids)}
          back={() => {
            queueArchive(null);
            open("shelf");
          }}
        />
      )}
      {popup === "remove" && (
        <Dialog
          title={tx("프로젝트를 삭제할까요?")}
          close={closePop}
          actions={
            <>
              <Btn onClick={closePop}>{tx("취소")}</Btn>
              <Btn
                look="danger"
                onClick={() => {
                  set((x) => {
                    const projects = x.projects.filter(
                      (p) => p.id !== selected,
                    );
                    return {
                      ...x,
                      projects,
                      current:
                        x.current === selected ? projects[0].id : x.current,
                    };
                  });
                  closePop();
                }}
              >
                {tx("삭제")}
              </Btn>
            </>
          }
        >
          <b>{w.projects.find((p) => p.id === selected)?.title}</b>
          <p>{tx("이 프로젝트의 입력 자료와 연구 기록이 함께 삭제됩니다.")} {tx("되돌릴 수 없습니다.")}</p>
        </Dialog>
      )}
      {popup === "tools" && (
        <Dialog
          wide
          title={tx("도구 관리")}
          close={closePop}
          actions={
            <>
              <Btn onClick={() => set((x) => ({ ...x, enabled: [...names] }))}>
                {tx("모두 표시")}
              </Btn>
              <Btn look="primary" onClick={closePop}>
                {tx("완료")}
              </Btn>
            </>
          }
        >
          <Row>
            <span>{tx("화면")}</span>
            <Seg
              label={tx("화면")}
              items={[
                ["system", tx("시스템")],
                ["light", tx("밝게")],
                ["dark", tx("어둡게")],
              ]}
              value={w.theme}
              set={(t) =>
                set((x) => ({ ...x, theme: t as Workspace["theme"] }))
              }
            />
          </Row>
          <div className="tools-grid">
            {names.map((k) => {
              const m = tool(k),
                I = icons[k];
              return (
                <label key={k}>
                  <I style={{ color: m.color }} />
                  <div>
                    <b>{m.title}</b>
                    <small>{m.advanced}</small>
                  </div>
                  <input
                    type="checkbox"
                    checked={w.enabled.includes(k)}
                    disabled={w.enabled.length === 1 && w.enabled[0] === k}
                    onChange={(e) => toggle(k, e.target.checked)}
                  />
                </label>
              );
            })}
          </div>
        </Dialog>
      )}
      {popup === "search" && (
        <Dialog title={tx("도구 찾기")} close={closePop}>
          <div className="finder-box">
            <input
              ref={queryField}
              autoFocus
            role="combobox"
            aria-label={tx("도구 찾기")}
            aria-controls="tool-matches"
            aria-expanded
            aria-autocomplete="list"
            aria-activedescendant={cursor >= 0 ? "tool-option-" + cursor : undefined}
            placeholder={tx("회귀, FFT, 미분, 연어…")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              highlight(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || cursor < 0) return;
              const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
              if (step) {
                e.preventDefault();
                highlight((cursor + step + filtered.length) % filtered.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                route(filtered[cursor].tool, filtered[cursor].tab.id);
              }
            }}
            />
            {query && <IconBtn label={tx("검색어 지우기")} onClick={() => {
              search(""); highlight(0); queryField.current?.focus();
            }}><X /></IconBtn>}
          </div>
          {indexError && <InfoBox error>
            {indexError} <Btn onClick={() => retryIndex(n => n + 1)}>{tx("다시 시도")}</Btn>
          </InfoBox>}
          <div className="finder" id="tool-matches" ref={finder} role="listbox" aria-label={tx("검색 결과")} aria-busy={indexing}>
            {filtered.map(({ tool: id, tab, category }, i) => (
              <button key={id + tab.id} role="option" tabIndex={-1} id={"tool-option-" + i}
                aria-selected={i === cursor} onClick={() => route(id, tab.id)}>
                <span>{category}</span>
                <b>{tab.title}</b>
              </button>
            ))}
          </div>
          {!filtered.length && !indexError && (
            <div className="finder-empty">
              <span role="status">{indexing ? tx("도구를 여는 중") : tx("검색 결과 없음")}</span>
              {!indexing && <Btn onClick={() => open("tools")}><Settings2 />{tx("도구 관리")}</Btn>}
            </div>
          )}
        </Dialog>
      )}
      {popup === "notes" && (
        <Dialog
          title={tx("연구 기록")}
          close={closePop}
          wide
          actions={
            <>
              <Btn
                icon={<Download />}
                onClick={() =>
                  void download(
                    tx("{0}-노트", project.title),
                    "md",
                    printable(project),
                  )
                }
              >
                {tx("노트 내보내기")}
              </Btn>
              <Btn look="primary" onClick={closePop}>
                {tx("닫기")}
              </Btn>
            </>
          }
        >
          <Field
            label={tx("프로젝트 메모")}
            area={3}
            value={project.memo}
            set={(memo) => patch((p) => ({ ...p, memo }))}
          />
          {day.length > 0 && <p className="muted">{tx("복원본은 새 프로젝트로 열립니다. 원음은 포함되지 않습니다.")}</p>}
          {day.map((n, i) => (
            <details key={n.id} className="record" onToggle={(e) => {
              if (!e.currentTarget.open && selected === n.id) select("");
            }}>
              <summary>
                {n.title}
                <small>{when(n.at)}</small>
              </summary>
              <NoteBody current={n} all={day} index={i} />
              <Field
                label={tx("관찰 메모")}
                area={2}
                value={n.memo}
                set={(v) => changeMemo(n, v)}
              />
              <Row>
                <Btn
                  onClick={() => add(restore(project, n))}
                  icon={<RotateCcw />}
                >
                  {tx("복원본 열기")}
                </Btn>
                <Btn onClick={() => void copy(n.summary)}>{tx("결과 복사")}</Btn>
                {selected === n.id ? (
                  <>
                    <small role="status">{tx("되돌릴 수 없습니다.")}</small>
                    <Btn key="cancel" autoFocus onClick={() => select("")}>{tx("취소")}</Btn>
                    <Btn look="danger" onClick={() => {
                      patch((p) => ({ ...p, notes: p.notes.filter((e) => e.id !== n.id) }));
                      select("");
                    }}>{tx("기록 삭제 확인")}</Btn>
                  </>
                ) : (
                  <Btn look="subtle" onClick={() => select(n.id)}>{tx("삭제")}</Btn>
                )}
              </Row>
            </details>
          ))}
          {day.length === 0 && (
            <Empty>{tx("연구 기록 없음")}</Empty>
          )}
        </Dialog>
      )}
      {popup === "help" && (
        <Dialog title="Calix Scholar" close={closePop}>
          <div className="help">
            <Btn look="primary" onClick={() => { closePop(); onGuide(); }}>
              {tx("메뉴 안내　F1")}
            </Btn>
            <b>{tx("단축키")}</b>
            <p>
              {tx("Ctrl K　도구 찾기")}
              <br />
              {tx("Ctrl N　새 프로젝트")}
              <br />
              {tx("Ctrl S 저장")}
              <br />
              {tx("Ctrl J　현재 분석 기록")}
            </p>
            <b>{tx("저장 및 이전")}</b>
            <p>{tx("프로젝트 저장 한도 24 MiB")}</p>
            <p>{tx("PC 이전　프로젝트 → 전체 백업")}</p>
          </div>
        </Dialog>
      )}
      {quit && (
        <Dialog
          title={tx("저장하지 않은 변경 사항")}
          close={() => askQuit(false)}
          actions={
            <>
              <Btn onClick={() => askQuit(false)}>{tx("계속 작업")}</Btn>
              <Btn onClick={saveAll}>{tx("전체 백업")}</Btn>
              <Btn onClick={() => backup()}>{tx("프로젝트 내보내기")}</Btn>
              <Btn
                look="danger"
                onClick={closeDesk}
              >
                {tx("저장하지 않고 닫기")}
              </Btn>
            </>
          }
        >
          <InfoBox error>
            {lost || tx("이전 저장본의 변경 내용을 확인하세요.")}
          </InfoBox>
        </Dialog>
      )}
      {toast.text && (
        <div className={"toast " + (toast.failure ? "bad" : "")} role="status">
          {toast.failure ? <CircleAlert /> : <Check />}
          {toast.text}
        </div>
      )}
      </div>
    </Lab.Provider>
  );
}
