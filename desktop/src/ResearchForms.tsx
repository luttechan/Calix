import { useMemo, useRef, useState } from "react";
import { BookOpenText, CalendarPlus, Check, CircleX, Link2, Pin, Search } from "lucide-react";
import { Modal, useCalix } from "./App";
import { InlineError } from "./InlineError";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { quickFind } from "./quickFind";
import { addDays, type Planner } from "./plannerData";
import { useDesk, message } from "./researchController";
import {
  clip,
  degrees,
  fields,
  kinds,
  meetingTypes,
  noteTypes,
  phases,
  record,
  statusName,
  studyLink,
  tagList,
  type Entry,
  type TextField,
  type Draft,
} from "./researchData";

export function Discard({ back, close }: { back: () => void; close: () => void }) {
  return (
    <Modal title={t("저장하지 않고 닫을까요?")} onClose={back} className="lab-dialog">
      <div className="dialog-actions">
        <button type="button" onClick={back}>
          {t("계속 작성")}
        </button>
        <button className="danger" type="button" onClick={close}>
          {t("저장하지 않고 닫기")}
        </button>
      </div>
    </Modal>
  );
}

function LinkPicker({
  id,
  selected,
  set,
}: {
  id: string;
  selected: string[];
  set: (list: string[]) => void;
}) {
  const { all, byId } = useDesk();
  const [query, setQuery] = useState("");
  const list = useMemo(() => {
    const find = quickFind(query);
    return all
      .filter(
        (p) =>
          p.id !== id &&
          !p.archived &&
          !selected.includes(p.id) &&
          (!query || find(p.title, p.author, p.doi, ...p.tags)),
      )
      .slice(0, 8);
  }, [all, query, id, selected]);
  if (!all.length && !selected.length) return null;
  return (
    <details className="lab-linker" open={selected.length ? true : undefined}>
      <summary>
        <Link2 size={15} />
        {t("연결한 논문")} ({selected.length})
      </summary>
      <div className="lab-links">
        {selected.map((key) => (
          <button key={key} type="button" onClick={() => set(selected.filter((k) => k !== key))}>
            <span>{byId.get(key)?.title || t("연결이 끊긴 논문")}</span>
            <CircleX size={15} />
          </button>
        ))}
      </div>
      <label className="lab-search">
        <Search size={15} />
        <input
          type="search"
          aria-label={t("논문 검색")}
          placeholder={t("논문 검색")}
          maxLength={140}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="lab-link-options">
        {list.map((p) => (
          <button
            type="button"
            key={p.id}
            disabled={selected.length >= 100}
            onClick={() => {
              set([...selected, p.id]);
              setQuery("");
            }}
          >
            <BookOpenText size={15} />
            <span>{p.title}</span>
            <small>{p.author || p.year}</small>
          </button>
        ))}
        {!list.length && <small>{t("검색 결과 없음")}</small>}
      </div>
    </details>
  );
}

export function Editor({ draft, close }: { draft: Draft; close: () => void }) {
  const { save, jump, projects, byId, page } = useDesk();
  const [initial] = useState(() => record(draft));
  const [row, set] = useState(initial);
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [error, setError] = useState("");
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<"record" | "review">("record");
  const lock = useRef(false);
  const { kind } = row;
  const paper = kind === "paper",
    degree = kind === "degree",
    note = kind === "note",
    meeting = kind === "meeting",
    project = kind === "project";
  const file = byId.get(row.id)?.file;
  const subtype = note ? noteTypes : meeting ? meetingTypes : degree ? degrees : undefined;
  const selected = row.type || Object.keys(subtype || {})[0] || "";
  const experiment = note && (selected === "experiment" || selected === "analysis");
  const dirty = tags !== initial.tags.join(", ") || JSON.stringify(row) !== JSON.stringify(initial);
  const update = (patch: Partial<Entry>) => {
    set((old) => ({ ...old, ...patch }));
    setError("");
  };
  function canClose() {
    if (lock.current) return false;
    if (dirty) {
      setDiscard(true);
      return false;
    }
    return true;
  }
  function input(key: TextField, label: string, lines = 0, hint = "") {
    const props = {
      value: row[key],
      maxLength: fields[key],
      disabled: saving,
      placeholder: t(hint),
      required: key === "title",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ [key]: e.target.value }),
    };
    return (
      <label className={lines ? "lab-full" : ""}>
        <span>
          {t(label)}
          {key === "title" && <span aria-hidden="true"> *</span>}
        </span>
        {lines ? (
          <textarea rows={lines} {...props} />
        ) : (
          <input type="text" data-initial-focus={key === "title" ? "" : undefined} {...props} />
        )}
      </label>
    );
  }
  const progress = (key: "current" | "target", label: string) => (
    <label>
      {t(label)}
      <input
        type="number"
        min={0}
        max={paper && file?.pages ? file.pages : 9999999}
        step={1}
        placeholder="0"
        value={row[key] || ""}
        readOnly={key === "target" && !!file?.pages}
        onChange={(e) => update({ [key]: Number(e.target.value) })}
      />
    </label>
  );
  async function submit() {
    if (lock.current) return;
    const tagsArray = tagList(tags);
    if (!row.title.trim()) {
      setSection("record");
      setError(t("제목을 입력하세요."));
      return;
    }
    if (tagsArray.length > 18 || tagsArray.some((s) => s.length > 40)) {
      setError(t("태그는 40자 이내로 18개까지 입력하세요."));
      return;
    }
    if (paper && row.target > 0 && row.current > row.target) {
      setError(t("전체 쪽수를 확인하세요."));
      return;
    }
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      const value = await save({
        ...row,
        tags: tagsArray,
        type: subtype ? selected : undefined,
        current: paper && row.status === "done" && row.target ? row.target : row.current,
        at: row.day ? row.at : "",
      });
      close();
      if (!row.id && page.tab !== "research-calendar") jump(value);
    } catch (e) {
      setSection("record");
      setError(message(e));
      setSaving(false);
    } finally {
      lock.current = false;
    }
  }
  return (
    <Modal
      wide
      title={t(kinds[kind]) + " / " + t(row.rev ? "편집" : "추가")}
      onClose={close}
      beforeClose={canClose}
      className="lab-dialog lab-editor"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={saving}>
          <div className="lab-title-row">
            {input(
              "title",
              degree
                ? "학위논문 주제"
                : meeting
                  ? "미팅 이름"
                  : kind === "requirement"
                    ? "요건 이름"
                    : "제목",
            )}
            {!degree && (
              <button
                type="button"
                aria-pressed={row.pinned}
                aria-label={t("고정")}
                title={t("고정")}
                onClick={() => update({ pinned: !row.pinned })}
              >
                <Pin size={16} />
              </button>
            )}
          </div>
          {paper && (
            <div className="lab-phase">
              <button type="button" aria-pressed={section === "record"} onClick={() => setSection("record")}>
                {t("서지 정보")}
              </button>
              <button type="button" aria-pressed={section === "review"} onClick={() => setSection("review")}>
                {t("문헌 노트")}
              </button>
            </div>
          )}
          {section === "record" && (
            <div className="lab-formgrid">
              {subtype && (
                <label>
                  {t(degree ? "과정" : "유형")}
                  <select value={selected} onChange={(e) => update({ type: e.target.value })}>
                    {Object.entries(subtype).map(([v, key]) => (
                      <option key={v} value={v}>
                        {t(key)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!degree && !note && (
                <label>
                  {t("상태")}
                  <select
                    value={row.status}
                    onChange={(e) => update({ status: e.target.value as Entry["status"] })}
                  >
                    {phases.map((k) => (
                      <option key={k} value={k}>
                        {statusName(kind, k)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!project && !degree && (
                <label>
                  {t("연구 과제")}
                  <select value={row.project} onChange={(e) => update({ project: e.target.value })}>
                    <option value="">{t("미지정")}</option>
                    {[...projects.values()]
                      .filter((p) => !p.archived || p.id === row.project)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {paper && (
                <>
                  {input("author", "저자", 0, "여러 명은 세미콜론으로 구분")}
                  {input("venue", "학술지")}
                  <label>
                    {t("발행 연도")}
                    <input
                      inputMode="numeric"
                      pattern="[12][0-9]{3}"
                      maxLength={4}
                      value={row.year}
                      placeholder={file?.yearHint ? t("파일명에서 찾은 연도 {0}", [file.yearHint]) : "YYYY"}
                      onChange={(e) => update({ year: e.target.value })}
                    />
                  </label>
                  {input("doi", "DOI", 0, "10.1234/…")}
                </>
              )}
              {degree && (
                <>
                  {input("people", "지도교수")}
                  {input("location", "연구실")}
                  {input("topic", "전공")}
                </>
              )}
              {project && input("people", "참여자")}
              {meeting && (
                <>
                  {input("people", "참석자")}
                  {input("location", "장소")}
                </>
              )}
              {note && input("topic", experiment ? "시료 또는 데이터" : "주제")}
              <label>
                {t(
                  degree
                    ? "학위 취득 목표일"
                    : meeting
                      ? "미팅 날짜"
                      : note
                        ? "기록일"
                        : paper
                          ? "완독 목표일"
                          : "마감일",
                )}
                <input
                  type="date"
                  min="1900-01-01"
                  max="2200-12-31"
                  value={row.day}
                  onChange={(e) => update({ day: e.target.value })}
                />
              </label>
              {meeting && (
                <label>
                  {t("시작 시각")}
                  <input
                    type="time"
                    value={row.at}
                    disabled={!row.day}
                    onChange={(e) => update({ at: e.target.value })}
                  />
                </label>
              )}
              {degree && progress("target", "목표 학점")}
              {paper && (
                <>
                  {progress("current", "읽은 쪽")}
                  {progress("target", "전체 쪽수")}
                </>
              )}
              {kind === "chapter" && (
                <>
                  {progress("current", "작성한 글자 수")}
                  {progress("target", "목표 글자 수")}
                </>
              )}
              {!degree && (
                <label className="lab-full">
                  {t("태그")}
                  <input
                    type="text"
                    value={tags}
                    maxLength={760}
                    placeholder={t("쉼표로 구분")}
                    onChange={(e) => setTags(e.target.value)}
                  />
                </label>
              )}
              {(meeting || project || experiment) &&
                input("question", meeting ? "안건" : experiment ? "가설과 목표" : "연구 질문", 2)}
              {(experiment || project) && input("method", experiment ? "실험 조건과 절차" : "연구 방법", 3)}
              {(meeting || experiment) && input("finding", meeting ? "논의 결과" : "관찰 결과", 3)}
              {experiment && input("limits", "오차와 한계", 2)}
              {!paper && input("note", note && !experiment ? "내용" : "메모", note && !experiment ? 7 : 3)}
              {(meeting || note || project || kind === "chapter") && input("action", "후속 작업", 2)}
            </div>
          )}
          {paper && section === "review" && (
            <div className="lab-formgrid">
              {input("question", "연구 질문", 2)}
              {input("method", "연구 방법", 3)}
              {input("finding", "주요 결과", 3)}
              {input("limits", "한계", 2)}
              {input("quote", "인용 구절", 3)}
              {input("note", "메모", 4)}
            </div>
          )}
          {!degree && <LinkPicker id={row.id} selected={row.links} set={(links) => update({ links })} />}
        </fieldset>
        <InlineError message={error} />
        <div className="dialog-actions">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (canClose()) close();
            }}
          >
            {t("취소")}
          </button>
          <button type="submit" disabled={saving} className="primary">
            <Check size={16} />
            {t(saving ? "저장 중" : "저장")}
          </button>
        </div>
      </form>
      {discard && (
        <Discard
          back={() => setDiscard(false)}
          close={() => {
            setDiscard(false);
            close();
          }}
        />
      )}
    </Modal>
  );
}

export function Schedule({ row, close }: { row: Entry; close: () => void }) {
  const { projects, today, context, planner } = useDesk();
  const { mutate } = useCalix();
  const initial = studyLink(row, projects.get(row.project));
  const [day, setDay] = useState(row.day >= today ? row.day : today),
    [at, setAt] = useState(row.at || "");
  const [duration, setDuration] = useState(row.kind === "meeting" ? 60 : 30),
    [title, setTitle] = useState(initial.title);
  const [series, setSeries] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const current = await rpc<Planner>("planner.read", { day });
      if (!current.rev.startsWith(context))
        throw new Error(t("연구 기록이 변경되었습니다. 새로고침 후 다시 시도하세요."));
      const items = (series ? [0, 1, 3, 7] : [0]).map((delta) => ({
        ...initial,
        title: clip(title.trim(), 96),
        day: addDays(day, delta),
        at,
        duration,
        priority: row.pinned,
        category: delta ? "review" : initial.category,
        color: delta ? "iris" : "mint",
      }));
      await mutate("planner.schedule", { rev: current.rev, day, items }, { inlineError: true });
      close();
      planner(day);
    } catch (e) {
      setBusy(false);
      setError(message(e));
    }
  }
  return (
    <Modal title={t("플래너에 추가")} className="lab-dialog" beforeClose={() => !busy} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="lab-formgrid">
          <label className="lab-full">
            {t("제목")}
            <input value={title} required maxLength={96} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            {t("날짜")}
            <input type="date" value={day} required onChange={(e) => setDay(e.target.value)} />
          </label>
          <label>
            {t("시작 시각")}
            <input type="time" value={at} onChange={(e) => setAt(e.target.value)} />
          </label>
          <label>
            {t("시간(분)")}
            <input
              type="number"
              min={1}
              max={1440}
              required
              value={duration || ""}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </label>
          {row.kind === "paper" && (
            <label className="lab-check">
              <input type="checkbox" checked={series} onChange={(e) => setSeries(e.target.checked)} />
              {t("1일, 3일, 7일 뒤 복습")}
            </label>
          )}
        </div>
        <InlineError message={error} />
        <div className="dialog-actions">
          <button type="button" disabled={busy} onClick={close}>
            {t("취소")}
          </button>
          <button className="primary" type="submit" disabled={busy}>
            <CalendarPlus size={15} />
            {t("추가")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
