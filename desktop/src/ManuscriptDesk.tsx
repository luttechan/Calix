import { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  BookCopy,
  BookOpen,
  FilePenLine,
  FileText,
  FolderPlus,
  Network,
  Pencil,
  Plus,
  Quote,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Modal } from "./App";
import { t } from "./i18n";
import { useDesk, message } from "./researchController";
import {
  type Entry,
  type Manuscript,
  type Paper,
  type RefGroup,
  statusName,
  clip,
} from "./researchData";
import { paperText } from "./researchIO";
import {
  references,
  roles,
  roleName,
  newGroup,
  movePaper,
  setPapers,
} from "./manuscripts";
import { CollectionEditor, WorkEditor, PaperPicker } from "./ManuscriptForms";
import { ArxivDialog } from "./ArxivDialog";

type Draft = Entry & { manuscript: Manuscript };
type Edit =
  | { mode: "group" | "create" | "pick" | "delete" | "arxiv"; group: RefGroup }
  | { mode: "move" | "unlink"; group: RefGroup; paper: Paper };

function OpenPaper({ item }: { item: Paper }) {
  const { open, interpreter } = useDesk();
  if (!item.file) return null;
  const pdf = item.file.locations.some((l) =>
    l.name.toLowerCase().endsWith(".pdf"),
  );
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={t("원문 열기")}
      title={pdf ? "Calix Interpreter" : t("원문 열기")}
      onClick={() => void (pdf ? interpreter(item) : open(item))}
    >
      <FileText size={15} />
    </button>
  );
}

function ManuscriptTree({
  draft,
  editWork,
}: {
  draft: Draft;
  editWork: () => void;
}) {
  const { save, go, byId, busy, notify, exportText, all } = useDesk();
  const work = draft.manuscript;
  const [groupId, pick] = useState(work.groups[0].id);
  const active = work.groups.find((g) => g.id === groupId) ?? work.groups[0];
  const [editor, show] = useState<Edit>();
  const [target, to] = useState("");
  const [take, showMore] = useState(18);
  const close = () => show(undefined);
  const activate = (key: string) => {
    pick(key);
    showMore(18);
  };
  const source = byId.get(work.source);
  const cited = references(work, "cite").flatMap((k) => byId.get(k) ?? []);
  const ids = references(work);
  const finished = ids.filter((id) => byId.get(id)?.status === "done").length;
  const entries = active.papers.flatMap((k) => byId.get(k) ?? []);
  const commit = async (next: Manuscript) => {
    await save({ ...draft, manuscript: next });
    close();
  };
  const operate = (next: Manuscript) =>
    void commit(next).catch((e) => notify(message(e), true));
  const select = (group: RefGroup) => show({ mode: "pick", group });
  const eligible = all.some((p) => p.id !== work.source && !p.archived);
  return (
    <>
      <div className="ms-tree glass">
        <section className="ms-center">
          <div className="ms-emblem">
            <FilePenLine size={24} />
          </div>
          <div>
            <small>{t("집필 원고")}</small>
            <h2>{draft.title}</h2>
            <div className="ms-stats">
              <span>{t("문헌 {0}편", [ids.length])}</span>
              <span>{t("읽음 {0}편", [finished])}</span>
              <button type="button" onClick={() => go("projects", draft.id)}>
                {t("연구 과제")}
              </button>
            </div>
            {source && (
              <div className="ms-source">
                <button
                  type="button"
                  onClick={() => go("library-papers", source.id)}
                >
                  {source.title}
                </button>
                <OpenPaper item={source} />
              </div>
            )}
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t("원고 설정")}
            title={t("원고 설정")}
            onClick={editWork}
          >
            <Pencil size={15} />
          </button>
        </section>
        <div className="ms-branches">
          {roles.map((role) => {
            const Icon = role === "cite" ? Quote : BookOpen;
            return (
              <section className="ms-branch" key={role} data-role={role}>
                <header>
                  <Icon size={16} />
                  <strong>{roleName(role)}</strong>
                  <b>{references(work, role).length}</b>
                  <span className="lab-flex" />
                  <button
                    type="button"
                    disabled={busy || work.groups.length >= 48}
                    aria-label={roleName(role) + " / " + t("하위 분류 추가")}
                    title={t("하위 분류 추가")}
                    onClick={() =>
                      show({ mode: "create", group: newGroup(role, "") })
                    }
                  >
                    <FolderPlus size={15} />
                    {t("분류 추가")}
                  </button>
                </header>
                <div className="ms-groups">
                  {work.groups
                    .filter((g) => g.role === role)
                    .map((g) => (
                      <button
                        type="button"
                        key={g.id}
                        aria-pressed={active.id === g.id}
                        onClick={() => activate(g.id)}
                      >
                        <span>{g.name}</span>
                        <b>{g.papers.length}</b>
                      </button>
                    ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <section className="glass ms-collection">
        <header className="lab-line">
          <small>{roleName(active.role)} / </small>
          <h3>{active.name}</h3>
          <button
            type="button"
            className="icon-button"
            aria-label={t("분류 이름 변경")}
            title={t("분류 이름 변경")}
            onClick={() => show({ mode: "group", group: active })}
          >
            <Pencil size={14} />
          </button>
          {work.groups.filter((g) => g.role === active.role).length > 1 && (
            <button
              type="button"
              className="icon-button"
              aria-label={t("분류 삭제")}
              title={t("분류 삭제")}
              onClick={() => show({ mode: "delete", group: active })}
            >
              <Trash2 size={14} />
            </button>
          )}
          <div className="lab-flex" />
          <button
            type="button"
            disabled={busy}
            onClick={() => show({ mode: "arxiv", group: active })}
          >
            <Search size={15} />
            {t("arXiv 검색")}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              eligible || entries.length ? select(active) : go("library-papers")
            }
          >
            <BookCopy size={15} />
            {t(eligible || entries.length ? "문헌 선택" : "논문 서재")}
          </button>
        </header>
        {!entries.length && (
          <p className="ms-blank">{t("이 분류에 담은 문헌이 없습니다.")}</p>
        )}
        {entries.slice(0, take).map((p) => (
          <div className="ms-row" key={p.id}>
            <button
              className="ms-item"
              type="button"
              onClick={() => go("library-papers", p.id)}
            >
              <strong>{p.title}</strong>
              <small>
                {[p.year, p.author || p.venue].filter(Boolean).join(" / ")}
              </small>
            </button>
            <small className="ms-state" data-state={p.status}>
              {p.archived ? t("보관 중") : statusName("paper", p.status)}
            </small>
            <OpenPaper item={p} />
            <button
              type="button"
              disabled={busy}
              title={t("분류 이동")}
              aria-label={t("분류 이동")}
              className="icon-button"
              onClick={() => {
                to(work.groups.find((g) => g.role !== active.role)!.id);
                show({ mode: "move", group: active, paper: p });
              }}
            >
              <ArrowRightLeft size={15} />
            </button>
            <button
              type="button"
              disabled={busy}
              className="icon-button"
              title={t("분류에서 제외")}
              aria-label={t("분류에서 제외")}
              onClick={() => show({ mode: "unlink", group: active, paper: p })}
            >
              <X size={15} />
            </button>
          </div>
        ))}
        {entries.length > take && (
          <button type="button" onClick={() => showMore(take + 24)}>
            {t("더 보기")}
          </button>
        )}
      </section>
      <div className="ms-export lab-line">
        <Quote size={14} />
        <small>{t("참고문헌 {0}편 내보내기", [cited.length])}</small>
        {(["bib", "ris", "txt"] as const).map((f) => (
          <button
            type="button"
            disabled={!cited.length}
            key={f}
            onClick={() => void exportText(f, paperText(cited, f))}
          >
            {f === "bib" ? "BibTeX" : f.toUpperCase()}
          </button>
        ))}
      </div>
      {editor && (editor.mode === "create" || editor.mode === "group") && (
        <CollectionEditor
          group={editor.group}
          create={editor.mode === "create"}
          close={close}
          finish={async (group) => {
            const groups =
              editor.mode === "create"
                ? [...work.groups, group]
                : work.groups.map((g) => (g.id === group.id ? group : g));
            await commit({ ...work, groups });
            activate(group.id);
          }}
        />
      )}
      {editor?.mode === "pick" && (
        <PaperPicker
          group={editor.group}
          work={work}
          close={close}
          finish={(group) => commit(setPapers(work, group, group.papers))}
        />
      )}
      {editor?.mode === "arxiv" && (
        <ArxivDialog
          close={close}
          onPick={async (key) => {
            if (key === work.source)
              throw Error(t("집필 원고는 참고문헌에서 제외하세요."));
            if (editor.group.papers.includes(key))
              throw Error(t("이미 분류에 포함된 문헌입니다."));
            await commit(
              setPapers(work, editor.group, [...editor.group.papers, key]),
            );
          }}
        />
      )}
      {editor?.mode === "delete" && (
        <Modal
          title={t("분류를 삭제할까요?")}
          onClose={close}
          beforeClose={() => !busy}
        >
          <strong>{editor.group.name}</strong>
          <p>{t("분류만 삭제합니다. 문헌은 서재에서 계속 볼 수 있습니다.")}</p>
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={close}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() =>
                operate({
                  ...work,
                  groups: work.groups.filter((g) => g.id !== editor.group.id),
                })
              }
            >
              {t("삭제")}
            </button>
          </div>
        </Modal>
      )}
      {editor && (editor.mode === "move" || editor.mode === "unlink") && (
        <Modal
          title={t(editor.mode === "move" ? "분류 이동" : "분류에서 제외")}
          onClose={close}
          beforeClose={() => !busy}
          className="lab-dialog ms-editor"
        >
          <div className="lab-stack">
            <strong className="lab-break">{editor.paper.title}</strong>
            {editor.mode === "move" ? (
              <select
                value={target}
                onChange={(e) => to(e.target.value)}
                aria-label={t("이동할 분류")}
              >
                {work.groups
                  .filter((g) => g.id !== active.id)
                  .map((g) => (
                    <option value={g.id} key={g.id}>
                      {roleName(g.role)} / {g.name}
                    </option>
                  ))}
              </select>
            ) : (
              <p>{t("이 분류에서만 제외합니다.")}</p>
            )}
          </div>
          <div className="dialog-actions">
            <button type="button" disabled={busy} onClick={close}>
              {t("취소")}
            </button>
            <button
              className="primary"
              type="button"
              disabled={busy}
              onClick={() => {
                const next = work.groups.find((g) => g.id === target);
                if (editor.mode === "move" && next)
                  void commit(movePaper(work, active, next, editor.paper.id))
                    .then(() => activate(target))
                    .catch((e) => notify(message(e), true));
                else if (editor.mode === "unlink")
                  operate(
                    setPapers(
                      work,
                      active,
                      active.papers.filter((id) => id !== editor.paper.id),
                    ),
                  );
              }}
            >
              {t(editor.mode === "move" ? "이동" : "제외")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function ManuscriptDesk() {
  const { page, projects, go } = useDesk();
  const manuscripts = useMemo(
    () =>
      [...projects.values()].filter(
        (r): r is Draft => !!r.manuscript && !r.archived,
      ),
    [projects],
  );
  const item = manuscripts.find((w) => w.id === page.id) ?? manuscripts[0];
  const [editor, show] = useState<"new" | "edit">();
  return (
    <>
      <header className="lab-line lab-bar ms-header">
        <h2>
          <Network size={18} />
          {t("집필 논문")}
        </h2>
        {item && (
          <select
            aria-label={t("원고 선택")}
            value={item.id}
            onChange={(e) => go("manuscripts", e.target.value)}
          >
            {manuscripts.map((w) => (
              <option key={w.id} value={w.id}>
                {clip(w.title, 100)}
              </option>
            ))}
          </select>
        )}
        <div className="lab-flex" />
        <button type="button" className="primary" onClick={() => show("new")}>
          <Plus size={16} />
          {t("집필 논문 추가")}
        </button>
      </header>
      {item ? (
        <ManuscriptTree
          key={item.id}
          draft={item}
          editWork={() => show("edit")}
        />
      ) : (
        <section className="glass ms-start">
          <div aria-hidden="true">
            <FilePenLine size={28} />
            <span />
            <Quote size={21} />
            <BookOpen size={21} />
          </div>
          <h2>{t("참고문헌과 검토 중인 논문을 한눈에")}</h2>
          <p>{t("원고를 정하고 주제별로 문헌을 분류하세요.")}</p>
          <button type="button" onClick={() => show("new")}>
            <FilePenLine size={16} />
            {t("원고 선택")}
          </button>
        </section>
      )}
      {editor && (
        <WorkEditor
          close={() => show(undefined)}
          item={editor === "edit" ? item : undefined}
        />
      )}
    </>
  );
}
