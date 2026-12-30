import { dayStamp } from "./dateEra";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Bird,
  BookMarked,
  BookOpen,
  BookPlus,
  Check,
  ChevronRight,
  LibraryBig,
  ImagePlus,
  ImageMinus,
  MoonStar,
  Mountain,
  Orbit,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Quote as Quotation,
  Sailboat,
  Search,
  Sprout,
  Star,
} from "lucide-react";
import { FocusFrom } from "./TodayDesk";
import { useGlassSettings } from "./glassTheme";
import "./reading-shelf.css";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { ColorPicker, ConfirmRemove, Meter, RequiredField, SaveRow, usePlannerDraft, PlanError } from "./PlannerControls";
import {
  numberOf,
  percentage,
  shelves,
  type Book,
  type Color,
  type PlanView,
  type Quote,
  type Shelf,
} from "./plannerData";

const emblems = { mint: Sprout, sky: Sailboat, rose: Bird, iris: Orbit, amber: Mountain, lemon: MoonStar };
type CoverProps = { color: Color; title: string; book?: Book; preview?: string | null };
function Cover({ color, title, book, preview }: CoverProps) {
  const { data } = useCalix();
  const context = data.plannerContext;
  const id = book?.id;
  const stamp = preview === undefined ? book?.cover : undefined;
  const [image, setImage] = useState<{ stamp: string; context?: string; url: string }>();
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!context || !el.current || !stamp || !id) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || !active) return;
      observer.disconnect();
      void rpc<string>("planner.cover", { context, book: id, stamp }).then(url => {
        if (active) setImage({ context, stamp, url });
      }).catch(() => { if (active) setImage(undefined); });
    }, { rootMargin: "80px" });
    observer.observe(el.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [stamp, id, context]);
  const cover = preview === undefined
    ? image && image.stamp === stamp && image.context === context && image.url
    : preview;
  const Emblem = emblems[color];
  return (
    <div ref={el} className="plan-cover" data-tone={color} aria-hidden>
      {cover ? <img alt="" className="book-jacket" decoding="async" src={cover} /> :
        <div className="plan-cover-frame">
          <Emblem size={22} strokeWidth={1.35} />
          <b>{title}</b>
        </div>}
    </div>
  );
}

async function readCover(file: File) {
  if (file.size > 12 * 1024 * 1024) throw new Error("표지 파일은 12MB 이하여야 합니다.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error();
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    if (bitmap.width * bitmap.height > 50_000_000) throw new Error();
    const scale = Math.min(1, 640 / bitmap.width, 960 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(scale * bitmap.width));
    canvas.height = Math.max(1, Math.round(scale * bitmap.height));
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.91, 0.8, 0.65, 0.5, 0.36]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
      if (blob?.type !== "image/webp" || blob.size > 230400) continue;
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error());
        reader.readAsDataURL(blob);
      });
    }
    throw new Error();
  } finally {
    bitmap.close();
  }
}
const bookPage = (page: number) => t("{0}쪽", [numberOf(page)]);
const progressLabel = (book: Book) =>
  book.total ? numberOf(book.page) + " / " + bookPage(book.total) : bookPage(book.page);
function BookProgress({ book }: { book: Book }) {
  return (
    <div className="shelf-progress" data-tone={book.color}>
      <div className="plan-meter-label">
        <span>{progressLabel(book)}</span>
        {!!book.total && <strong>{percentage(book.page, book.total)}%</strong>}
      </div>
      {book.total > 0 && <Meter value={book.page} target={book.total} label={book.title} />}
    </div>
  );
}

type BookDialog =
  { type: "new"; state?: Shelf } | { type: "edit" | "page" | "quote"; book: Book; quote?: Quote };
type DialogProps = PlanView & {
  dialog: BookDialog;
  close: () => void;
  after?: (id: string, state: Shelf) => void;
};
function BookEditor({ dialog, plan, actions, close, after }: DialogProps) {
  const book = dialog.type === "new" ? undefined : dialog.book;
  const quick = dialog.type === "page";
  const [title, setTitle] = useState(book?.title ?? "");
  const [author, setAuthor] = useState(book?.author ?? "");
  const [page, setPage] = useState(String(book?.page ?? 0));
  const [total, setTotal] = useState(book?.total ? String(book.total) : "");
  const [color, setColor] = useState<Color>(book?.color ?? "sky");
  const [shelf, setShelf] = useState<Shelf>(
    dialog.type === "new" ? (dialog.state ?? "reading") : dialog.book.state,
  );
  const [pin, setPin] = useState(book?.pinned ?? !plan.books.some((b) => b.pinned));
  const upload = useRef<HTMLInputElement>(null);
  const [coverPhoto, setPhoto] = useState<string | null>();
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const hasPhoto = coverPhoto === undefined ? !!book?.cover : !!coverPhoto;
  async function choose(file?: File) {
    if (!file || preparing) return;
    setPhotoError("");
    setPreparing(true);
    try {
      setPhoto(await readCover(file));
    } catch {
      setPhotoError(file.size > 12 * 1024 * 1024
        ? "표지 파일은 12MB 이하여야 합니다." : "JPG, PNG, WebP 이미지를 선택하세요.");
    } finally {
      setPreparing(false);
    }
  }
  const newPage = shelf === "later" ? 0 : shelf === "finished" && +total ? +total : +page;
  const beyond = !!+total && newPage > +total;
  const complete = shelf === "finished" || (shelf === "reading" && +total > 0 && +total === newPage);
  const state = complete ? "finished" : shelf;
  const valid = !preparing && !!title.trim() && !beyond && newPage >= 0;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const result = await actions.save("book", {
      id: book?.id,
      title,
      author,
      page: newPage,
      total: +total,
      state,
      color,
      pinned: pin && state === "reading",
      coverPhoto,
    });
    if (result) {
      after?.(result.changed!, state);
      close();
    }
  };
  const exit = usePlannerDraft(close, actions.busy, [title, author, page, total, color, shelf, pin, coverPhoto]);
  return (
    <Modal
      title={t(quick ? "책갈피 이동" : book ? "책 정보 수정" : "책 추가")}
      className="plan-modal"
      onClose={close} beforeClose={exit.beforeClose}
    >
      <form inert={actions.busy} className="plan-form book-editor" onSubmit={save}>
        {quick ? (
          <div className="editing-book">
            <Cover book={book} preview={coverPhoto} color={color} title={title} />
            <div>
              <strong>{title}</strong>
              <small>{progressLabel(book!)}</small>
            </div>
          </div>
        ) : (
          <>
            <div className="book-identity">
              <Cover book={book} preview={coverPhoto} color={color} title={title} />
              <div>
                <label>
                  <RequiredField label="책 제목" />
                  <input
                    aria-label={t("책 제목")}
                    autoFocus
                    required
                    value={title}
                    maxLength={140}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  {t("지은이")}
                  <input value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} />
                </label>
              </div>
            </div>
            <div className="jacket-tools">
              <input type="file" ref={upload} hidden accept="image/jpeg,image/png,image/webp" aria-label={t("표지 파일")}
                onChange={event => {
                  void choose(event.currentTarget.files?.[0]);
                  event.currentTarget.value = "";
                }} />
              <button type="button" onClick={() => upload.current?.click()} disabled={preparing}>
                <ImagePlus size={16} />
                {t(preparing ? "불러오는 중" : hasPhoto ? "표지 교체" : "표지 등록")}
              </button>
              {hasPhoto && <button type="button" onClick={() => {
                setPhotoError("");
                setPhoto(book?.cover ? null : undefined);
              }} disabled={preparing}>
                <ImageMinus size={15} />{t("표지 삭제")}
              </button>}
              <small>JPG / PNG / WebP</small>
            </div>
            {photoError && <small role="alert">{t(photoError)}</small>}
            <div className="plan-inline">
              <ColorPicker choose={setColor} color={color} />
              {state === "reading" && (
                <button type="button" className="plan-pin" aria-pressed={pin} onClick={() => setPin(!pin)}>
                  <Pin size={14} />
                  {t("홈에 고정")}
                </button>
              )}
            </div>
            <div className="plan-filters book-states" role="group" aria-label={t("독서 상태")}>
              {(Object.keys(shelves) as Shelf[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={shelf === key}
                  disabled={key === "later" && !!book?.page}
                  onClick={() => setShelf(key)}
                >
                  {t(shelves[key])}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="plan-two">
          {shelf !== "later" && (
            <label>
              {t("현재 쪽")}
              <input
                type="number"
                min={0}
                max={+total || 1000000}
                autoFocus={quick}
                onFocus={(e) => e.target.select()}
                placeholder="0"
                disabled={shelf === "finished" && !!+total}
                value={shelf === "finished" && +total ? total : page}
                onChange={(e) => setPage(e.target.value)}
              />
            </label>
          )}
          <label>
            {t("전체 쪽수")}
            <input
              type="number"
              min={1}
              max={1000000}
              placeholder={t("선택")}
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
        </div>
        {+total > 0 && (
          <div data-tone={color}>
            <Meter value={newPage} target={+total} label={title || t("읽은 쪽수")} />
          </div>
        )}
        {beyond ? (
          <small role="alert">{t("전체 쪽수를 초과했습니다.")}</small>
        ) : complete ? (
          <small className="plan-hint">{t("완독 목록으로 이동합니다.")}</small>
        ) : !book && newPage > 0 ? (
          <small className="plan-hint">{t("등록 후 읽은 쪽수만 집계")}</small>
        ) : book && newPage < book.page ? (
          <small className="plan-hint">{t("읽은 위치를 이전 쪽으로 바꾸면 그만큼 최근 독서량에서 차감합니다.")}</small>
        ) : null}
        <SaveRow
          actions={actions}
          close={exit.cancel}
          valid={valid}
          label={complete && book?.state !== "finished" ? "완독" : "저장"}
        >
          {quick ? (
            <button
              type="button"
              aria-pressed={shelf === "finished"}
              onClick={() => setShelf(shelf === "finished" ? "reading" : "finished")}
            >
              <Check size={14} />
              {t("완독으로 표시")}
            </button>
          ) : (
            book && (
              <ConfirmRemove
                actions={actions}
                title={book.title}
                detail="저장한 구절과 독서 기록도 삭제합니다."
                remove={async () => {
                  if (await actions.remove("book", book.id)) {
                    close();
                    return true;
                  }
                }}
              />
            )
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
function QuoteEditor({ dialog, actions, close }: DialogProps) {
  const { book, quote } = dialog as Extract<BookDialog, { book: Book }>;
  const [text, setText] = useState(quote?.text ?? "");
  const [star, setStar] = useState(quote?.star ?? true);
  const [page, setPage] = useState(
    quote?.page ? String(quote.page) : !quote && book.page ? String(book.page) : "",
  );
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await actions.save("quote", { book: book.id, id: quote?.id, page: +page, star, text })) close();
  };
  const exit = usePlannerDraft(close, actions.busy, [text, star, page]);
  return (
    <Modal title={t(quote ? "구절 수정" : "구절 추가")} className="plan-modal" onClose={close} beforeClose={exit.beforeClose}>
      <form inert={actions.busy} className="plan-form" onSubmit={save}>
        <div className="editing-book">
          <BookOpen size={18} />
          <strong>{book.title}</strong>
        </div>
        <label>
          <RequiredField label="기억할 구절" />
          <textarea
            aria-label={t("기억할 구절")}
            required
            autoFocus
            value={text}
            maxLength={1500}
            rows={6}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="plan-inline">
          <label>
            {t("쪽수")}
            <input
              type="number"
              value={page}
              min={1}
              max={book.total || 1000000}
              placeholder={t("선택")}
              onChange={(e) => setPage(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="plan-pin quote-star"
            aria-pressed={star}
            onClick={() => setStar(!star)}
          >
            <Star size={15} fill={star ? "currentColor" : "none"} />
            {t("좋아하는 구절")}
          </button>
        </div>
        <SaveRow actions={actions} close={exit.cancel} valid={!!text.trim()}>
          {quote && (
            <ConfirmRemove
              actions={actions}
              title={quote.text}
              remove={async () => {
                if (await actions.remove("quote", quote.id)) {
                  close();
                  return true;
                }
              }}
            />
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
function BookModal(props: DialogProps) {
  return props.dialog.type === "quote" ? <QuoteEditor {...props} /> : <BookEditor {...props} />;
}

export function HomeBook({ plan, actions, open }: PlanView & { open: () => void }) {
  const [dialog, setDialog] = useState<BookDialog>();
  const {enabled}=useGlassSettings();
  const [reading,showReading]=useState<string>();
  const selected=plan.books.find(b=>b.id===reading);
  const book = plan.books.find((b) => b.state === "reading");
  const quote = plan.favorite;
  return (
    <section className="glass plan-widget plan-reading" data-tone={book?.color ?? "amber"}>
      <header>
        <button type="button" className="plan-jump" onClick={open}>
          <BookOpen size={17} />
          {t("읽고 있는 책")}
          <ChevronRight size={14} />
        </button>
        {book && (
          <button
            type="button"
            className="icon-button"
            title={t("구절 추가")}
            aria-label={t("구절 추가")}
            onClick={() => setDialog({ type: "quote", book })}
          >
            <Quotation size={16} />
          </button>
        )}
      </header>
      {book ? (
        <>
          <button
            type="button"
            className="shelf-preview"
            title={book.title + " / " + t(enabled?"독서 기록":"책갈피 이동")}
            aria-label={enabled?t("독서 기록")+" "+book.title:t("책갈피 이동")}
            onClick={() => enabled?showReading(book.id):setDialog({ type: "page", book })}
          >
            <Cover book={book} color={book.color} title={book.title} />
            <div>
              <strong>{book.title}</strong>
              <BookProgress book={book} />
            </div>
          </button>
          {quote ? (
            <button
              type="button"
              className="home-quote"
              title={quote.text}
              onClick={() => setDialog({ type: "quote", book, quote })}
            >
              {quote.star ? <Star size={13} fill="currentColor" /> : <Quotation size={13} />}
              <span>{quote.text}</span>
            </button>
          ) : (
            <button className="plan-text" type="button" onClick={() => setDialog({ type: "quote", book })}>
              <Plus size={13} />
              {t("구절 추가")}
            </button>
          )}
        </>
      ) : (
        <button type="button" className="plan-new-widget" onClick={() => setDialog({ type: "new" })}>
          <BookPlus size={21} />
          {t("책 추가")}
        </button>
      )}
      {selected&&<Modal title={t("독서 기록")} className="garden-world garden-bookmarks"
          onClose={()=>{actions.clear();showReading(undefined)}} beforeClose={()=>!actions.busy}>
        <BookDetails book={selected} plan={plan} actions={actions} open={setDialog}/>
        <PlanError actions={actions} inline/>
      </Modal>}
      {dialog && (
        <BookModal
          dialog={dialog}
          plan={plan}
          actions={actions}
          close={() => {
            setDialog(undefined);
            actions.clear();
          }}
        />
      )}
    </section>
  );
}

function BookDetails({
  book,
  plan,
  actions,
  open,
}: PlanView & { book: Book; open: (d: BookDialog) => void }) {
  const [quotes, setQuotes] = useState<Quote[]>();
  const [starred, setStarred] = useState(false);
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setFailed("");
    if (!book.quotes) {
      setQuotes([]);
      return;
    }
    void rpc<Quote[]>("planner.quotes", { book: book.id, rev: plan.rev })
      .then((items) => {
        if (alive) setQuotes(items);
      })
      .catch((e) => {
        if (alive) setFailed(e.message);
      });
    return () => {
      alive = false;
    };
  }, [book.id, book.quotes, plan.rev, retry]);
  const shown = quotes?.filter(
    (q) => (!starred || q.star) && q.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  const pin = book.pinned ? "홈 고정 해제" : "홈에 고정";
  return (
    <section className="glass plan-panel book-detail" data-tone={book.color}>
      <div className="book-detail-hero">
        <Cover book={book} color={book.color} title={book.title} />
        <div>
          <div className="book-detail-title">
            <small>
              {t(shelves[book.state])} {book.finished}
            </small>
            {book.state === "reading" && (
              <button
                type="button"
                className="icon-button"
                title={t(pin)}
                aria-label={t(pin)}
                disabled={actions.busy}
                aria-pressed={book.pinned}
                onClick={() => void actions.save("book", { id: book.id, pinned: !book.pinned })}
              >
                {book.pinned ? <PinOff size={16} /> : <Pin size={16} />}
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              title={t("책 정보 수정")}
              aria-label={t("책 정보 수정")}
              onClick={() => open({ type: "edit", book })}
            >
              <Pencil size={15} />
            </button>
          </div>
          <h2>{book.title}</h2>
          {book.author && <p>{book.author}</p>}
          {book.state !== "later" && <BookProgress book={book} />}
        </div>
      </div>
      <div className="plan-inline">
        <button type="button" onClick={() => open({ type: "quote", book })}>
          <Quotation size={15} />
          {t("구절 추가")}
        </button>
        {book.state==="reading"&&<FocusFrom source="library" id={String(book.id)} title={book.title}/>}
        {book.state === "reading" ? (
          <button type="button" className="primary" onClick={() => open({ type: "page", book })}>
            <BookMarked size={15} />
            {t("책갈피 이동")}
          </button>
        ) : book.state === "later" ? (
          <button
            type="button"
            className="primary"
            onClick={() => open({ type: "page", book: { ...book, state: "reading", pinned: true } })}
          >
            <BookOpen size={15} />
            {t("읽기 시작")}
          </button>
        ) : null}
      </div>
      <header className="quote-list-title">
        <h2>
          <Quotation size={16} />
          {t("구절")} <span>{book.quotes}</span>
        </h2>
        <button
          className="plan-pin quote-star"
          type="button"
          aria-pressed={starred}
          onClick={() => setStarred(!starred)}
        >
          <Star size={14} />
          {t("좋아하는 구절")}
        </button>
      </header>
      {((quotes?.length ?? 0) > 3 || search) && (
        <input
          type="search"
          aria-label={t("구절 검색")}
          placeholder={t("구절 검색")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      {failed ? (
        <div className="plan-alert" role="alert">
          {t(failed)}
          <button type="button" onClick={() => setRetry((n) => n + 1)}>
            {t("다시 시도")}
          </button>
        </div>
      ) : !shown ? (
        <span role="status">{t("불러오는 중")}</span>
      ) : !shown.length ? (
        <div className="plan-empty">{t("저장한 구절 없음")}</div>
      ) : (
        <ol className="quote-list">
          {shown.map((q) => (
            <li key={q.id}>
              <blockquote>{q.text}</blockquote>
              <footer>
                <time dateTime={q.day}>{dayStamp(q.day)}</time>
                {!!q.page && <small>{bookPage(q.page)}</small>}
                <button
                  type="button"
                  className="icon-button quote-star"
                  title={t("좋아하는 구절")}
                  aria-label={t("좋아하는 구절")}
                  aria-pressed={q.star}
                  disabled={actions.busy}
                  onClick={() => void actions.save("quote", { id: q.id, star: !q.star })}
                >
                  <Star size={15} fill={q.star ? "currentColor" : "none"} />
                </button>
                <button
                  type="button"
                  title={t("구절 수정")}
                  aria-label={t("구절 수정")}
                  className="icon-button"
                  onClick={() => open({ type: "quote", book, quote: q })}
                >
                  <Pencil size={15} />
                </button>
              </footer>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function Library({ plan, actions }: PlanView) {
  const [dialog, setDialog] = useState<BookDialog>();
  const [filter, setFilter] = useState<Shelf | "all">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const books = plan.books.filter(
    (b) =>
      (filter === "all" || filter === b.state) &&
      (b.title + " " + b.author).toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()),
  );
  const book = books.find((b) => b.id === selected) ?? books.find((b) => b.state === "reading") ?? books[0];
  return (
    <>
      <div className="plan-tools">
        <div className="plan-filters">
          {(["all", "reading", "later", "finished"] as const).map((key) => (
            <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {t(key === "all" ? "전체" : shelves[key])}{" "}
              <span>{plan.books.filter((b) => key === "all" || b.state === key).length}</span>
            </button>
          ))}
        </div>
        <button
          className="primary"
          type="button"
          onClick={() => setDialog({ type: "new", state: filter === "all" ? "reading" : filter })}
        >
          <Plus size={16} />
          {t("책 추가")}
        </button>
      </div>
      {plan.books.length ? (
        <div className="library-layout">
          <section className="glass plan-panel bookshelf">
            <label className="plan-search">
              <Search size={16} />
              <input
                type="search"
                aria-label={t("제목, 지은이 검색")}
                value={query}
                placeholder={t("제목, 지은이 검색")}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="books">
              {books.map((b) => (
                <button
                  type="button"
                  key={b.id}
                  data-tone={b.color}
                  onClick={() => setSelected(b.id)}
                  aria-pressed={b.id === book?.id}
                  title={b.title}
                >
                  <Cover book={b} color={b.color} title={b.title} />
                  <div>
                    <strong>{b.title}</strong>
                    {b.author && <small>{b.author}</small>}
                    <span>
                      {t(shelves[b.state])}{" "}
                      {b.state === "reading" &&
                        (b.total ? percentage(b.page, b.total) + "%" : bookPage(b.page))}
                    </span>
                  </div>
                  {b.pinned ? <Pin size={14} /> : <ChevronRight size={14} />}
                </button>
              ))}
              {!books.length && <div className="plan-empty">{t("표시할 책 없음")}</div>}
            </div>
          </section>
          {book && <BookDetails key={book.id} book={book} plan={plan} actions={actions} open={setDialog} />}
        </div>
      ) : (
        <div className="glass plan-zero library-empty">
          <div>
            <LibraryBig size={27} />
            <h2>{t("지금 읽고 있는 책")}</h2>

            <button type="button" onClick={() => setDialog({ type: "new" })}>
              <BookPlus size={16} />
              {t("첫 책 추가")}
            </button>
          </div>
          <div className="book-display" aria-hidden>
            {(["iris", "sky", "mint", "amber", "rose"] as const).map((color) => (
              <Cover color={color} key={color} title="" />
            ))}
          </div>
        </div>
      )}
      {dialog && (
        <BookModal
          dialog={dialog}
          plan={plan}
          actions={actions}
          after={(id, state) => {
            setSelected(id);
            if (filter !== "all") setFilter(state);
            setQuery("");
          }}
          close={() => {
            setDialog(undefined);
            actions.clear();
          }}
        />
      )}
    </>
  );
}
