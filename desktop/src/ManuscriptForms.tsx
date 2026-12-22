import { useDeferredValue, useMemo, useState } from "react";
import { BookOpen, Check, Search } from "lucide-react";
import { Modal, useDraftExit } from "./App";
import { InlineError } from "./InlineError";
import { PagePicker } from "./PagePicker";
import { t } from "./i18n";
import { quickFind } from "./quickFind";
import {
  type Entry,
  type Manuscript,
  type RefGroup,
  clip,
} from "./researchData";
import { useDesk, message } from "./researchController";
import { freshWork, references, roleName } from "./manuscripts";

type Props = { close: () => void };
export function WorkEditor({ item, close }: Props & { item?: Entry }) {
  const { projects, all, save, busy, go, byId } = useDesk();
  const [title, name] = useState(item?.title ?? "");
  const [project, link] = useState("");
  const [source, select] = useState(item?.manuscript?.source ?? "");
  const [problem, fail] = useState("");
  const [query, search] = useState("");
  const [work] = useState(() => item?.manuscript ?? freshWork());
  const exit = useDraftExit(
    close,
    () => title !== (item?.title ?? "") || source !== work.source || !!project,
    busy,
  );
  const previous = [...projects.values()].filter(
    (p) => !p.archived && !p.manuscript,
  );
  const filter = quickFind(useDeferredValue(query.trim()));
  const candidates = useMemo(() => {
    const used = new Set(references(work));
    return all
      .filter(
        (p) =>
          (p.file || p.id === source) &&
          !p.archived &&
          !used.has(p.id) &&
          (!query.trim() || filter(p.title, p.author, ...p.tags)),
      )
      .slice(0, 12);
  }, [all, query, work, filter, source]);
  const existing = projects.get(project);
  const submit = async () => {
    if (!title.trim() || busy) return;
    try {
      if (project && (!existing || existing.manuscript || existing.archived))
        throw Error(t("다시 선택하세요."));
      const saved = await save({
        kind: "project",
        ...(item ?? existing),
        title: title.trim(),
        manuscript: { ...work, source },
      });
      close();
      go("manuscripts", saved.id);
    } catch (e) {
      fail(message(e));
    }
  };
  return (
    <Modal
      title={t(item ? "원고 설정" : "집필 논문 추가")}
      onClose={close}
      beforeClose={exit.beforeClose}
      className="lab-dialog ms-editor"
    >
      <div className="lab-stack">
        {!item && previous.length > 0 && (
          <label>
            {t("연구 과제 연결")}
            <select
              value={project}
              onChange={(e) => {
                link(e.target.value);
                name(projects.get(e.target.value)?.title ?? "");
              }}
            >
              <option value="">{t("새 연구 과제")}</option>
              {previous.map((p) => (
                <option key={p.id} value={p.id}>
                  {clip(p.title, 100)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t("원고 제목")}
          <input
            maxLength={300}
            autoFocus={!project}
            required
            disabled={!!project}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <label>
          {t("원고 파일")} <small>{t("선택 사항")}</small>
        </label>
        {source ? (
          <div className="ms-current">
            <BookOpen size={16} />
            <strong>{byId.get(source)?.title}</strong>
            <button type="button" onClick={() => select("")}>
              {t("연결 해제")}
            </button>
          </div>
        ) : (
          <>
            <input
              type="search"
              placeholder={t("서재에서 원고 검색")}
              aria-label={t("서재에서 원고 검색")}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {candidates.length > 0 ? (
              <div className="ms-choices">
                {candidates.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      select(p.id);
                      if (!title.trim()) name(p.title);
                    }}
                  >
                    {p.title}
                  </button>
                ))}
              </div>
            ) : (
              <small>
                {t(
                  query
                    ? "검색 결과 없음"
                    : "서재에 등록한 원고를 선택할 수 있습니다.",
                )}
              </small>
            )}
          </>
        )}
        <InlineError message={problem} />
      </div>
      <div className="dialog-actions">
        <button type="button" disabled={busy} onClick={exit.cancel}>
          {t("취소")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy || !title.trim()}
          onClick={() => void submit()}
        >
          {t("저장")}
        </button>
      </div>
      {exit.confirmation}
    </Modal>
  );
}

type DialogActions = Props & {
  group: RefGroup;
  finish: (next: RefGroup) => Promise<void>;
};
export function CollectionEditor({
  group,
  create,
  finish,
  close,
}: DialogActions & { create: boolean }) {
  const { busy } = useDesk();
  const [name, edit] = useState(group.name);
  const [problem, fail] = useState("");
  const exit = useDraftExit(close, () => name !== group.name, busy);
  return (
    <Modal
      title={t(create ? "하위 분류 추가" : "분류 이름 변경")}
      className="lab-dialog ms-editor"
      onClose={close}
      beforeClose={exit.beforeClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim())
            void finish({ ...group, name: name.trim() }).catch((e) =>
              fail(message(e)),
            );
        }}
      >
        <label>
          {roleName(group.role)}
          <input
            aria-label={t("분류명")}
            placeholder={t("분류명")}
            value={name}
            maxLength={60}
            required
            autoFocus
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <InlineError message={problem} />
        <div className="dialog-actions">
          <button disabled={busy} type="button" onClick={exit.cancel}>
            {t("취소")}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={busy || !name.trim()}
          >
            {t("저장")}
          </button>
        </div>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

export function PaperPicker({
  group,
  work,
  finish,
  close,
}: DialogActions & { work: Manuscript }) {
  const { all, busy, byId } = useDesk();
  const [picked, pick] = useState(() => new Set(group.papers));
  const [query, input] = useState("");
  const [only, limit] = useState(false);
  const [problem, fail] = useState("");
  const [index, turn] = useState(1);
  const search = useDeferredValue(query.trim());
  const rows = useMemo(() => {
    const filter = quickFind(search);
    return all.filter(
      (p) =>
        p.id !== work.source &&
        (!p.archived || group.papers.includes(p.id)) &&
        (!only || picked.has(p.id)) &&
        (!search ||
          filter(
            p.title,
            p.author,
            p.year,
            p.venue,
            p.doi,
            p.arxiv ?? "",
            ...p.tags,
          )),
    );
  }, [all, group, work.source, picked, only, search]);
  const pages = Math.max(1, Math.ceil(rows.length / 10)),
    page = Math.min(index, pages);
  const changed =
    picked.size !== group.papers.length ||
    group.papers.some((id) => !picked.has(id));
  const exit = useDraftExit(close, () => changed, busy);
  return (
    <Modal
      title={t("문헌 선택")}
      className="lab-dialog ms-picker"
      onClose={close}
      beforeClose={exit.beforeClose}
    >
      <div className="lab-stack">
        <strong className="lab-break">
          {roleName(group.role)} / {group.name}
        </strong>
        <div className="lab-line">
          <label className="lab-search lab-flex">
            <Search size={16} />
            <input
              aria-label={t("문헌 검색")}
              type="search"
              autoFocus
              value={query}
              placeholder={t("제목, 저자, 태그")}
              onChange={(e) => {
                input(e.target.value);
                turn(1);
              }}
            />
          </label>
          <button
            type="button"
            aria-pressed={only}
            onClick={() => {
              limit(!only);
              turn(1);
            }}
          >
            {t("선택 항목")} {picked.size}
          </button>
        </div>
        <div className="ms-picklist">
          {rows.slice((page - 1) * 10, page * 10).map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={picked.has(p.id)}
              onClick={() => {
                const next = new Set(picked);
                if (next.has(p.id)) next.delete(p.id);
                else next.add(p.id);
                pick(next);
              }}
            >
              <span>
                <strong>{p.title}</strong>
                <small>
                  {[p.year, p.author, p.arxiv].filter(Boolean).join(" / ")}
                </small>
              </span>
              {picked.has(p.id) && <Check size={18} />}
            </button>
          ))}
          {!rows.length && <small>{t("검색 결과 없음")}</small>}
        </div>
        {pages > 1 && (
          <PagePicker
            page={page}
            pages={pages}
            label={t("문헌")}
            onChange={turn}
          />
        )}
        <InlineError message={problem} />
      </div>
      <div className="dialog-actions">
        <button type="button" disabled={busy} onClick={exit.cancel}>
          {t("취소")}
        </button>
        <button
          type="button"
          disabled={busy || !changed || picked.size > 1000}
          className="primary"
          onClick={() =>
            void finish({
              ...group,
              papers: Array.from(picked).filter((key) => byId.has(key)),
            }).catch((e) => fail(message(e)))
          }
        >
          {t("적용")}
        </button>
      </div>
      {exit.confirmation}
    </Modal>
  );
}
