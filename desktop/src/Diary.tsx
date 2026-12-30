import { dayStamp } from "./dateEra";
import { EmptyDesk } from "./DeskReadouts";
import { t, useLanguage } from "./i18n";
import { PageHeading } from "./PageHeading";
import { ColorField } from "./ColorField";
import { CredentialPrompt, PrivateDiaryMigration, SecuritySettings } from "./Security";
import { pinLength } from "./PinKeypad";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { findDated } from "./quickFind";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import DOMPurify from "dompurify";
import {
  Bold,
  Italic,
  Underline,
  Plus,
  Lock,
  Unlock,
  Trash2,
  Check,
  BookOpen,
  Search,
} from "lucide-react";
import { Modal, useAutoSave, useCalix } from "./App";
import { rpc } from "./bridge";
import { dateKey } from "./dates";
import { DateField } from "./ChecklistDeadline";
import type { Summary, Journal } from "./types";
export function DiaryPage({ active = true }: { active?: boolean }) {
  useLanguage();
  const { data, notify, leave, mutate, soundError } = useCalix();
  const [secret, setSecret] = useState(false),
    [unlocked, setUnlocked] = useState(false),
    [migration, setMigration] = useState(false),
    [entries, setEntries] = useState<Summary[]>(data.journals),
    [id, setId] = useState<string | null>(null),
    [title, setTitle] = useState(""),
    [date, setDate] = useState(dateKey()),
    [dirty, setDirty] = useState(false),
    [pending, setBusy] = useState(false),
    [writing, setWriting] = useState(false),
    [locking, setLocking] = useState(false),
    [error, setError] = useState(""),
    [remove, setRemove] = useState(false);
  const switching = pending || locking;
  const busy = switching || writing;
  const draft = useRef({ id, date, title });
  const revision = useRef(0);
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const filtered = useMemo(() => {
    if (!query.trim()) return entries;
    const find = findDated(query);
    return entries.filter(entry => find(entry.date, entry.title ?? ""));
  }, [entries, query]);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [query, secret, unlocked]);
  useEffect(() => {
    if (!active || (secret && !unlocked)) return;
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey ||
          event.isComposing || event.key.toLowerCase() !== "s" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (!event.repeat) saveButton.current?.click();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [active, secret, unlocked]);
  const loading = useRef(false),
    closing = useRef<Promise<void> | null>(null),
    accessRevision = useRef(0),
    saveRef = useRef<() => Promise<void>>(async () => {}),
    dirtyRef = useRef(false),
    secretRef = useRef(false),
    saving = useRef<Promise<void> | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      TextStyle,
      Color,
    ],
    content: "",
    editorProps: {
      attributes: { class: "journal-editor", "aria-label": t("일기 본문") },
    },
    onUpdate: () => {
      if (!loading.current) {
        revision.current++;
        setDirty(true);
        dirtyRef.current = true;
      }
    },
  });
  const reload = async (currentSecret = secret) => {
    const request = accessRevision.current;
    const list = await rpc<Summary[]>("diary.list", { secret: currentSecret });
    if (request === accessRevision.current && secretRef.current === currentSecret) setEntries(list);
  };
  const loadDocument = (html: string) => {
    if (!editor || editor.isDestroyed) return;
    loading.current = true;
    try {
      editor.commands.setContent(html, { emitUpdate: false });
      // setContent replaces the text but retains undo/redo. Reinitialize plugin
      // state at each document boundary, including lock, delete and new entry.
      const state = editor.state;
      editor.view.updateState(state.reconfigure({ plugins: [] }).reconfigure({ plugins: state.plugins }));
    } finally {
      loading.current = false;
    }
  };
  const clear = () => {
    setQuery("");
    setId(null);
    setRemove(false);
    setTitle("");
    draft.current = { id: null, date: dateKey(), title: "" };
    setDate(draft.current.date);
    loadDocument("");
    setDirty(false);
    dirtyRef.current = false;
  };
  const saveEntry = async (quiet: boolean) => {
    if (!editor || !dirtyRef.current) return;
    setWriting(true);
    try {
      // Keep both editors live through slow saves. Only the snapshot that was
      // acknowledged is clean. Changes made in flight reuse the assigned id.
      while (dirtyRef.current) {
        const { id, date, title } = draft.current;
        const version = revision.current;
        const body = editor.getText();
        const html = editor.getHTML();
        if (!id && !title.trim() && !body.trim() && !html.includes("<hr")) {
          setDirty(false);
          dirtyRef.current = false;
          return;
        }
        const value = {
          date,
          title: title.trim() || t("제목 없음"),
          body,
          html: DOMPurify.sanitize(html, {
            FORBID_TAGS: ["img", "iframe", "video", "audio", "style"],
            FORBID_ATTR: ["src", "srcset"],
          }),
        };
        const key = (await mutate("diary.save", { secret, value, id }, { quiet })) as string;
        draft.current.id = key;
        setId(key);
        if (revision.current === version) {
          setDirty(false);
          dirtyRef.current = false;
          await reload();
        }
      }
    } finally {
      setWriting(false);
    }
  };
  const save = (quiet = false) => {
    if (saving.current) return saving.current;
    const task = saveEntry(quiet);
    saving.current = task;
    void task
      .finally(() => {
        saving.current = null;
      })
      .catch(() => {});
    return task;
  };
  useEffect(() => {
    editor?.setEditable(!switching, false);
  }, [editor, switching]);
  useAutoSave(() => busy || remove ? Promise.resolve() : save(true), active && (!secret || unlocked));
  saveRef.current = save;
  secretRef.current = secret;
  // Manual lock, blur and navigation can overlap. Conceal the editor first
  // and share one save/lock operation. A failed save keeps the draft intact.
  const lockDiary = () => {
    if (closing.current) return closing.current;
    if (!secretRef.current) return Promise.resolve();
    ++accessRevision.current;
    setLocking(true);
    setRemove(false);
    const task = saveRef.current()
      .then(() => rpc("vault.lock"))
      .then(() => {
        clear();
        setEntries([]);
        setUnlocked(false);
      })
      .finally(() => {
        closing.current = null;
        setLocking(false);
      });
    closing.current = task;
    return task;
  };
  useEffect(() => {
    if (!active) return;
    const guard = () => secretRef.current ? lockDiary() : saveRef.current();
    leave.current = guard;
    return () => {
      if (leave.current === guard) leave.current = null;
    };
  }, [leave, editor, active]);
  useEffect(() => {
    if (active && !secret) setEntries(data.journals);
  }, [active, data.journals, secret]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const lock = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void lockDiary().catch((e) => notify(e.message, true));
      }, 500);
    };
    const visibility = () => {
      if (document.hidden) lock();
    };
    window.addEventListener("blur", lock);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("blur", lock);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [editor]);
  const switchMode = async (next: boolean) => {
    if (next === secret || busy) return;
    const request = ++accessRevision.current;
    try {
      await save();
      if (request !== accessRevision.current) return;
      setBusy(true);
      await rpc("vault.lock");
      if (request !== accessRevision.current) return;
      clear();
      setSecret(next);
      secretRef.current = next;
      setUnlocked(false);
      setError("");
      if (next) setEntries([]);
      else await reload(false);
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const unlockDiary = async (password: string) => {
    const request = ++accessRevision.current;
    setBusy(true);
    setError("");
    try {
      await rpc("vault.unlock", { password });
      if (request !== accessRevision.current) return;
      const summaries = await rpc<Summary[]>("diary.list", { secret: true });
      if (request === accessRevision.current) {
        setEntries(summaries);
        setUnlocked(true);
      }
    } catch (error) {
      if (request === accessRevision.current) {
        setError((error as Error).message);
        soundError();
      }
    } finally {
      setBusy(false);
    }
  };
  const open = async (key: string) => {
    if (busy) return;
    const request = ++accessRevision.current;
    try {
      await save();
      if (request !== accessRevision.current) return;
      setBusy(true);
      const value = await rpc<Journal>("diary.read", { secret, id: key });
      // The vault may have been locked while the engine was reading.
      if (request !== accessRevision.current) return;
      draft.current = { id: key, date: value.date, title: value.title };
      setId(key);
      setDate(value.date);
      setTitle(value.title);
      loadDocument(
        DOMPurify.sanitize(
          value.html ||
            `<p>${value.body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll("\n", "</p><p>")}</p>`,
          {
            FORBID_TAGS: ["img", "iframe", "video", "audio", "style"],
            FORBID_ATTR: ["src", "srcset"],
          },
        ),
      );
      setDirty(false);
      dirtyRef.current = false;
      const main = paper.current?.closest("main");
      if (main && paper.current && paper.current.getBoundingClientRect().top < main.getBoundingClientRect().top)
        main.scrollTop = 0;
    } catch (e) {
      if (request === accessRevision.current) notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeading title={t("일기장")}>
        <div className="toolbar">
          <div className="segmented diary-mode" role="group" aria-label={t("일기장")}>
            <button type="button" className={!secret ? "selected" : ""} aria-pressed={!secret}
              disabled={busy} onClick={() => void switchMode(false)}>
              <BookOpen size={15} aria-hidden="true" /><span>{t("일반 일기")}</span>
            </button>
            <button type="button" className={secret ? "selected" : ""} aria-pressed={secret}
              disabled={busy} onClick={() => void switchMode(true)}>
              <Lock size={15} aria-hidden="true" /><span>{t("비밀 일기")}</span>
            </button>
          </div>
          {(!secret || unlocked) && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                const request = ++accessRevision.current;
                void save().then(() => {
                  if (request !== accessRevision.current) return;
                  clear();
                  document.querySelector<HTMLInputElement>(".journal-title")?.focus();
                }).catch((e) => notify(e.message, true));
              }}
            >
              <Plus size={17} />{t("새 일기")}{" "}</button>
          )}
        </div>
      </PageHeading>
      {locking && <p className="empty" role="status">{t("잠금")}</p>}
      {secret && !unlocked ? (
        <section className="glass vault-panel">
          <div className="vault-symbol">
            <Lock size={31} />
          </div>
          <h2>{t("비밀 일기")}</h2>
          {data.privateDiaryMigration ? <>
            <button type="button" className="primary" onClick={() => setMigration(true)}>{t("비밀 일기 암호 변경")}</button>
            {migration && <PrivateDiaryMigration onClose={() => setMigration(false)} />}
          </> : !data.security?.configured ? <SecuritySettings setupOnly />
            : <CredentialPrompt label={pinLength(data.security.credential_mode) ? "PIN" : "비밀번호"}
              mode={data.security.credential_mode} pending={busy} error={error} nextLabel="잠금 해제"
              onSubmit={password => void unlockDiary(password)} />}
        </section>
      ) : (
        <section className="glass diary-workspace" style={locking ? { display: "none" } : undefined}>
          <aside className="journal-sidebar">
            <div className="journal-list-title">
              <BookOpen size={17} />
              <span role="status">{query.trim() && `${filtered.length} / `}{entries.length}{t("개 기록")}</span>
              {secret && (
                <button
                  className="icon-button"
                  title={t("잠금")}
                  disabled={locking}
                  onClick={() => void lockDiary().catch((e) => notify(e.message, true))}
                >
                  <Lock size={15} />
                </button>
              )}
            </div>
            <div className="journal-search">
              <Search size={15} aria-hidden="true" />
              <input type="search" autoComplete="off" spellCheck={false} aria-label={t("일기 검색")}
                placeholder={t("제목, 날짜 검색")} value={query} onChange={e => setQuery(e.currentTarget.value)} />
            </div>
            <div className="journal-list" ref={list}>
              {filtered.map((entry) => (
                <button
                  disabled={busy}
                  key={entry.id}
                  aria-current={id === entry.id ? "true" : undefined}
                  title={entry.title}
                  className={id === entry.id ? "selected" : ""}
                  onClick={() => void open(entry.id)}
                >
                  <small>{dayStamp(entry.date, ". ")}</small>
                  <strong>{entry.title}</strong>
                </button>
              ))}
              {!entries.length && <p className="empty"><EmptyDesk/>{t("작성한 일기 없음")}</p>}
              {!!entries.length && !filtered.length && <p className="empty">{t("검색 결과 없음")}</p>}
            </div>
          </aside>
          <div className="journal-paper" ref={paper}>
            <div className="journal-meta">
              <DateField
                disabled={busy}
                label={t("일기 날짜")}
                value={date}
                onChange={(value) => {
                  revision.current++;
                  draft.current.date = value;
                  setDate(value);
                  setDirty(true);
                  dirtyRef.current = true;
                }}
              />
              <span>{busy ? t("저장 중") : dirty ? t("수정 중") : id ? t("저장됨") : t("새 일기")}</span>
              <button
                className="icon-button"
                disabled={!id || busy}
                title={t("일기 삭제")}
                onClick={() => setRemove(true)}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <input
              disabled={switching}
              className="journal-title"
              aria-label={t("일기 제목")}
              placeholder={t("오늘의 제목")}
              maxLength={200}
              value={title}
              onChange={(e) => {
                revision.current++;
                draft.current.title = e.target.value;
                setTitle(e.target.value);
                setDirty(true);
                dirtyRef.current = true;
              }}
            />
            <div className="format-bar">
              <button disabled={busy}
                title={t("굵게 (Ctrl+B)")}
                aria-pressed={editor?.isActive("bold")}
                onClick={() => editor?.chain().focus().toggleBold().run()}
              >
                <Bold size={16} />
              </button>
              <button disabled={busy}
                title={t("기울임 (Ctrl+I)")}
                aria-pressed={editor?.isActive("italic")}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
              >
                <Italic size={16} />
              </button>
              <button disabled={busy}
                title={t("밑줄 (Ctrl+U)")}
                aria-pressed={editor?.isActive("underline")}
                onClick={() => editor?.chain().focus().toggleUnderline().run()}
              >
                <Underline size={16} />
              </button>
              <ColorField label={t("글자 색")} disabled={busy} onChange={value => editor?.chain().setColor(value).run()} />
              <span />
              <button
                ref={saveButton}
                title={t("저장") + " (Ctrl+S)"}
                aria-keyshortcuts="Control+S"
                className="save-entry"
                disabled={busy || !dirty}
                onClick={() =>
                  void save()
                    .then(() => notify("일기 저장됨"))
                    .catch((e) => notify(e.message, true))
                }
              >
                <Check size={15} />{t("저장")}{" "}</button>
            </div>
            <EditorContent editor={editor} />
          </div>
        </section>
      )}
      {remove && (
        <Modal title={t("일기를 삭제할까요?")} onClose={() => setRemove(false)}>
          <p>{title}</p>
          <p className="muted">{t("되돌릴 수 없습니다.")}</p>
          <div className="dialog-actions">
            <span />
            <button autoFocus onClick={() => setRemove(false)}>{t("취소")}</button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                const request = ++accessRevision.current;
                setBusy(true);
                void mutate("diary.delete", { secret, id })
                  .then(() => {
                    if (request !== accessRevision.current) return;
                    clear();
                    return reload();
                  })
                  .catch((e) => notify(e.message, true))
                  .finally(() => setBusy(false));
              }}
            >{t("삭제")}{" "}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
