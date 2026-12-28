import { useGuideSection } from "./MenuGuide";
import { lazy, Suspense } from "react";
import { PageLoading } from "./PageLoading";
import {
  BookMarked,
  FilePenLine,
  ChartSpline,
  CalendarDays,
  FolderKanban,
  GraduationCap,
  NotebookPen,
  Network,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Modal } from "./App";
import { useLanguage, t } from "./i18n";
import { PageHeading } from "./PageHeading";
import { InlineError } from "./InlineError";
import { ProgramControl } from "./SemesterSettings";
import { useWorkspace, WorkspaceContext, type DeskProps } from "./researchController";
import { Library, FolderManager } from "./ResearchLibrary";
import { Editor, Schedule } from "./ResearchForms";
import { Reader } from "./ResearchReader";
import { Projects, Notebooks, Degree } from "./ResearchBoard";
import { ResearchCalendar } from "./ResearchCalendar";
import { ManuscriptDesk } from "./ManuscriptDesk";
import "./research.css";
import "./manuscript.css";

const ConnectedNotes = lazy(() => import("./ConnectedNotes"));

const tabs = [
  ["library-papers", "논문 서재", BookMarked],
  ["manuscripts","집필 논문", FilePenLine],
  ["projects", "연구 과제", FolderKanban],
  ["research-notes", "노트와 미팅", NotebookPen],
  ["linked-notes", "연결 노트", Network],
  ["graduate", "학위 과정", GraduationCap],
  ["research-calendar", "연구 일정", CalendarDays],
] as const;

export default function ResearchPage(props: DeskProps & { openScholar?: () => void }) {
  useLanguage();
  const desk = useWorkspace(props);
  const {
    page,
    ready,
    stack,
    go,
    error,
    reload,
    busy,
    editing,
    edit,
    planning,
    plan,
    preview,
    setPreview,
    folders,
    remove,
    confirmDelete,
    erase,
  } = desk;
  const current = ready && !stack.graduate && page.tab === "graduate" ? "library-papers" : page.tab;
  useGuideSection("research", current === "library-papers" ? undefined : current);
  return (
    <WorkspaceContext.Provider value={desk}>
      <section className="lab-shell">
        <PageHeading title={t("연구실")}>
          {props.openScholar && (
            <button type="button" className="scholar-open" onClick={props.openScholar} aria-label="Calix Scholar">
              <ChartSpline size={17} aria-hidden="true" />
              <span>Calix Scholar</span>
            </button>
          )}
          <ProgramControl />
        </PageHeading>
        <nav className="lab-tabs" aria-label={t("연구실")}>
          {tabs
            .filter(([id]) => id !== "graduate" || stack.graduate)
            .map(([id, text, Icon]) => (
              <button
                type="button"
                key={id}
                data-lab={id}
                onClick={() => go(id)}
                aria-current={id === current ? "page" : undefined}
              >
                <Icon size={17} />
                {t(text)}
              </button>
            ))}
          <div className="lab-flex" />
          <button
            type="button"
            className="lab-refresh"
            disabled={busy}
            title={t("새로고침")}
            aria-label={t("새로고침")}
            onClick={() => void reload()}
          >
            <RefreshCw size={15} />
          </button>
        </nav>
        <InlineError message={error} />
        {!ready && !error && <PageLoading />}
        {ready &&
          (current === "library-papers" ? (
            <Library />
          ) : current === "manuscripts" ? (
            <ManuscriptDesk />
          ) : current === "projects" ? (
            <Projects />
          ) : current === "research-notes" ? (
            <Notebooks />
          ) : current === "linked-notes" ? (
            <Suspense fallback={<PageLoading />}><ConnectedNotes /></Suspense>
          ) : current === "research-calendar" ? (
            <ResearchCalendar />
          ) : (
            <Degree />
          ))}
      </section>
      {folders && <FolderManager />}
      {preview && <Reader key={preview.id} paper={preview} onClose={() => setPreview("")} />}
      {editing && <Editor key={editing.id ?? editing.kind} draft={editing} close={() => edit(null)} />}
      {planning && <Schedule row={planning} close={() => plan(null)} />}
      {remove && (
        <Modal
          title={t("기록을 삭제할까요?")}
          className="lab-dialog"
          beforeClose={() => !busy}
          onClose={() => confirmDelete(null)}
        >
          <strong className="lab-break">{remove.title}</strong>
          <p className="muted">
            {t(
              remove.kind === "paper"
                ? "서지와 메모만 삭제합니다. 원본 파일은 보존합니다."
                : "삭제한 기록은 복구할 수 없습니다.",
            )}
          </p>
          <div className="dialog-actions">
            <button disabled={busy} onClick={() => confirmDelete(null)}>
              {t("취소")}
            </button>
            <button className="danger" disabled={busy} onClick={() => void erase()}>
              <Trash2 size={15} />
              {t("삭제")}
            </button>
          </div>
        </Modal>
      )}
    </WorkspaceContext.Provider>
  );
}
