import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pin, Plus, Search, StickyNote, X } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { ColorPicker, ConfirmRemove, SaveRow } from "./PlannerControls";
import {
  formatDate,
  numberOf,
  type Color,
  type PlanActions,
  type PlannerMemo,
  type PlanView,
} from "./plannerData";

type MemoPage = { items: PlannerMemo[]; page: number; pages: number; total: number };
type EditProps = {
  actions: PlanActions;
  memo?: PlannerMemo;
  close: () => void;
  created?: () => void;
};

export function MemoEditor({ actions, memo, close, created }: EditProps) {
  const [text, setText] = useState(memo?.text ?? "");
  const [color, setColor] = useState<Color>(memo?.color ?? "lemon");
  const [pinned, setPinned] = useState(memo?.pinned ?? true);
  const [discarding, setDiscarding] = useState(false);
  const dirty = memo
    ? text.trim() !== memo.text || pinned !== memo.pinned || color !== memo.color
    : Boolean(text.trim());

  function cancel() {
    if (actions.busy) return;
    if (dirty) setDiscarding(true);
    else close();
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!dirty || !text.trim() || actions.busy || discarding) return;
    if (await actions.save("memo", { id: memo?.id, text: text.trim(), color, pinned })) {
      if (!memo) created?.();
      close();
    }
  }

  return (
    <Modal className="plan-modal memo-editor" title={t(memo ? "메모 수정" : "메모 추가")} onClose={cancel}>
      <form className="plan-form" onSubmit={save}>
        <div className="memo-paper" data-tone={color}>
          <textarea
            autoFocus
            aria-label={t("메모 내용")}
            maxLength={2000}
            placeholder={t("메모를 입력하세요")}
            value={text}
            disabled={actions.busy}
            onChange={(e) => setText(e.target.value.replace(/\t/g, " "))}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <small>
            {numberOf(text.length)} / {numberOf(2000)}
          </small>
        </div>
        <div className="memo-options">
          <ColorPicker color={color} choose={setColor} />
          <button
            type="button"
            aria-pressed={pinned}
            disabled={actions.busy}
            onClick={() => setPinned(!pinned)}
          >
            <Pin size={14} fill={pinned ? "currentColor" : "none"} />
            {t("플래너에 고정")}
          </button>
        </div>
        <SaveRow actions={actions} close={cancel} valid={dirty && Boolean(text.trim())}>
          {memo && (
            <ConfirmRemove
              actions={actions}
              title={memo.text.length > 100 ? memo.text.slice(0, 100) + "…" : memo.text}
              remove={async () => {
                const next = await actions.remove("memo", memo.id);
                if (next) close();
                return next;
              }}
            />
          )}
        </SaveRow>
      </form>
      {discarding && (
        <Modal
          className="plan-confirm"
          title={t("저장하지 않고 닫을까요?")}
          onClose={() => setDiscarding(false)}
        >
          <div className="dialog-actions">
            <button type="button" onClick={() => setDiscarding(false)}>
              {t("계속 작성")}
            </button>
            <button type="button" className="danger" onClick={close}>
              {t("저장하지 않고 닫기")}
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}

function NoteCard({
  memo,
  edit,
  toggle,
  disabled,
}: {
  memo: PlannerMemo;
  edit: () => void;
  toggle: () => void;
  disabled: boolean;
}) {
  const date = memo.updated.slice(0, 10);
  const pinLabel = t(memo.pinned ? "고정 해제" : "플래너에 고정");
  return (
    <article className="memo-paper" data-tone={memo.color}>
      <button type="button" className="memo-read" disabled={disabled} onClick={edit}>
        <time dateTime={memo.updated} title={formatDate(date, "long")}>
          {formatDate(date)}
        </time>
        <span dir="auto">{memo.text}</span>
      </button>
      <button
        type="button"
        className="memo-pin"
        aria-pressed={memo.pinned}
        title={pinLabel}
        aria-label={pinLabel}
        disabled={disabled}
        onClick={toggle}
      >
        <Pin size={16} fill={memo.pinned ? "currentColor" : "none"} />
      </button>
    </article>
  );
}

export function PlannerMemos({ plan, actions, openMemos }: PlanView & { openMemos?: () => void }) {
  const preview = Boolean(openMemos);
  const [editor, edit] = useState<PlannerMemo | "new">();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [failure, setFailure] = useState("");
  const [result, setResult] = useState<MemoPage>();
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const rev = plan.rev;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailure("");
    const timer = window.setTimeout(
      async () => {
        try {
          const notes = await rpc<MemoPage>("planner.memos", { rev, page, query, preview });
          if (active) {
            setResult(notes);
            setPage(notes.page);
          }
        } catch (error) {
          if (active) setFailure((error as Error).message || t("메모를 불러오지 못했습니다."));
        } finally {
          if (active) setLoading(false);
        }
      },
      query ? 160 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [rev, page, query, preview, retry]);

  function search(value: string) {
    setQuery(value);
    setPage(1);
  }
  const disabled = actions.busy || loading;
  const title = preview ? "고정한 메모" : "메모장";
  return (
    <section className={preview ? "memo-board memo-dock" : "memo-board"} aria-label={t(title)}>
      <header>
        <h2>
          <StickyNote size={17} />
          {t(title)}
          {result && !failure && <small>{numberOf(result.total)}</small>}
        </h2>
        {!preview && (
          <div className="memo-search">
            <Search size={16} />
            <input
              aria-label={t("메모 검색")}
              placeholder={t("메모 검색")}
              maxLength={100}
              value={query}
              onChange={(e) => search(e.target.value.replace(/\t/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !e.nativeEvent.isComposing) search("");
              }}
            />
            {query && (
              <button type="button" aria-label={t("검색어 지우기")} onClick={() => search("")}>
                <X size={15} />
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          className={preview ? "plan-text memo-add" : "primary memo-add"}
          disabled={actions.busy}
          onClick={() => edit("new")}
        >
          <Plus size={16} />
          {t(preview ? "메모 붙이기" : "메모 추가")}
        </button>
        {preview && (
          <button type="button" className="plan-text" onClick={openMemos}>
            {t("전체 보기")}
            <ArrowRight size={14} />
          </button>
        )}
      </header>
      {failure ? (
        <div className="plan-alert" role="alert">
          <span>{t(failure)}</span>
          <button
            type="button"
            onClick={() => {
              actions.read();
              setRetry((n) => n + 1);
            }}
          >
            {t("다시 시도")}
          </button>
        </div>
      ) : (
        <div className="memo-grid" aria-busy={loading}>
          {result?.items.map((memo) => (
            <NoteCard
              key={memo.id}
              memo={memo}
              disabled={disabled}
              edit={() => edit(memo)}
              toggle={() => void actions.save("memo", { id: memo.id, pinned: !memo.pinned })}
            />
          ))}
          {!preview &&
            !loading &&
            result?.total === 0 &&
            (query.trim() ? (
              <p className="memo-empty" role="status">
                {t("일치하는 메모 없음")}
              </p>
            ) : (
              <button type="button" className="memo-empty" onClick={() => edit("new")}>
                <StickyNote size={28} />
                {t("첫 메모 쓰기")}
              </button>
            ))}
        </div>
      )}
      {!preview && result && result.pages > 1 && !failure && (
        <div className="memo-pages">
          <button
            type="button"
            className="icon-button"
            aria-label={t("이전 페이지")}
            disabled={disabled || result.page === 1}
            onClick={() => setPage(result.page - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <span aria-live="polite">
            {result.page} / {result.pages}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label={t("다음 페이지")}
            disabled={disabled || result.page === result.pages}
            onClick={() => setPage(result.page + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
      {editor && (
        <MemoEditor
          actions={actions}
          memo={editor === "new" ? undefined : editor}
          created={() => search("")}
          close={() => {
            edit(undefined);
            actions.clear();
          }}
        />
      )}
    </section>
  );
}
