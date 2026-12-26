import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FilePlus2,
  FolderClosed,
  FolderOpen,
  FolderPlus,
  History,
  Import,
  Layers,
  ListFilter,
  Paperclip,
  Network,
  PanelRightOpen,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Star,
  Table2,
  Unlink2,
  X,
} from "lucide-react";
import { Modal } from "./App";
import { ArxivDialog, ArxivLink } from "./ArxivDialog";
import { quickFind } from "./quickFind";
import { InlineError } from "./InlineError";
import { PagePicker } from "./PagePicker";
import { t, locale } from "./i18n";
import { useDesk, message } from "./researchController";
import {
  cite,
  cleanFilters,
  counts,
  matching,
  shortlist,
  relations,
  relationText,
  phases,
  statusName,
  pageProgress,
  type Folder,
  type Paper, canInterpret,
  type Criteria,
  type Shelf,
  type Sort,
  type Entry,
} from "./researchData";
import { paperText, readRIS, type Output } from "./researchIO";
import { Comparison, Insights } from "./ResearchInsights";
import { Empty, EntryActions, Meter, PinButton, Small, Status, Topics } from "./ResearchParts";

const shelfLabels: Record<Shelf, string> = {
  all: "전체",
  pinned: "고정",
  frequent: "자주 보는 논문",
  recent: "최근 열람",
  todo: "읽을 논문",
  doing: "읽는 중",
  done: "읽음",
  missing: "서지만 등록",
  duplicates: "중복 파일",
  archive: "보관함",
};
const order: Record<Sort, string> = {
  default: "기본 순서",
  last: "최근 열람순",
  hits: "전체 열람순",
  title: "제목순",
  year: "최신 발행순",
  modified: "최근 편집순",
};
const filesLabel = "PDF / Markdown / TXT / DOCX / EPUB / DOC / HWP / HWPX / DJVU";
const dateTime = (date: string) =>
  new Date(date).toLocaleString(locale(), {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const source = (p: Paper) =>
  [p.author, p.year, p.venue].filter(Boolean).join(" / ") || p.file?.locations[0]?.name || t("서지만 등록");
const isPDF = (p: Paper) => p.file?.locations.some((f) => f.name.toLowerCase().endsWith(".pdf"));
const size = (bytes: number) =>
  bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";

function ScanStatus() {
  const { scanning, cancelScan, progress, skipCount, individual } = useDesk();
  if (!scanning) return null;
  return (
    <div className="lab-scan" role="status">
      <RefreshCw className="lab-rotate" size={15} />
      <span>
        {individual ? t("파일 읽는 중") : t("폴더 읽는 중")+" "+progress.toLocaleString()}
      </span>
      {skipCount > 0 && <small>{t("제외 {0}개", [skipCount])}</small>}
      <span className="lab-flex" />
      <button type="button" onClick={() => void cancelScan()}>
        {t("중지")}
      </button>
    </div>
  );
}
export function FolderManager() {
  const { scan, stack, scanning, scanError, setFolders, detach } = useDesk();
  const [unlink, setUnlink] = useState<Folder>();
  return (
    <Modal title={t("논문 폴더")} className="lab-dialog lab-folders" wide onClose={() => setFolders(false)}>
      <div className="lab-line">
        <button type="button" disabled={!!scanning} className="primary" onClick={() => void scan()}>
          <FolderPlus size={16} />
          {t("폴더 연결")}
        </button>
        <button type="button" disabled={!!scanning || !stack.folders.length} onClick={() => void scan("all")}>
          <RefreshCw size={15} />
          {t("전체 다시 읽기")}
        </button>
        <span className="lab-flex" />
        <small>{stack.folders.length} / 24</small>
      </div>
      <p className="muted">{t("하위 폴더 포함. 논문 파일과 경로는 이 PC에만 저장합니다.")}</p>
      <small>{filesLabel}</small>
      <ScanStatus />
      <InlineError message={scanError} />
      <div className="lab-folder-list">
        {stack.folders.map((folder) => (
          <div className="lab-line" key={folder.id}>
            <FolderClosed size={19} />
            <div className="lab-flex">
              <strong>{folder.name}</strong>
              <span className="lab-break">{folder.path}</span>
              <small>
                {t("파일 {0}개", [folder.count])} / {dateTime(folder.scanned)}
              </small>
            </div>
            <Small label="다시 읽기" disabled={!!scanning} onClick={() => void scan(folder.id)}>
              <RefreshCw size={15} />
            </Small>
            <Small label="연결 해제" disabled={!!scanning} onClick={() => setUnlink(folder)}>
              <Unlink2 size={15} />
            </Small>
          </div>
        ))}
      </div>
      {unlink && (
        <Modal
          title={t("폴더 연결을 해제할까요?")}
          className="lab-dialog"
          onClose={() => setUnlink(undefined)}
        >
          <strong className="lab-break">{unlink.name}</strong>
          <p>{t("폴더 연결만 해제합니다. 원본 파일, 수정한 서지와 메모, 열람 기록은 유지됩니다.")}</p>
          <div className="dialog-actions">
            <button onClick={() => setUnlink(undefined)}>{t("취소")}</button>
            <button
              className="danger"
              onClick={() => {
                void detach(unlink.id);
                setUnlink(undefined);
              }}
            >
              {t("연결 해제")}
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}

function PaperMark({ p }: { p: Paper }) {
  const format = p.file?.locations[0]?.name.split(".").pop()?.toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="lab-paper-mark"
      data-color={format === "PDF" ? "salmon" : format ? "sky" : "mint"}
    >
      <FileText size={21} />
      <b>{format || "REF"}</b>
    </span>
  );
}

function ShelfStrip({
  choose,
  active,
  filter,
}: {
  choose: (id: string) => void;
  active: string;
  filter: (x: Shelf) => void;
}) {
  const { all, open } = useDesk();
  const [group, show] = useState<"pinned" | "frequent" | "recent">(() =>
    all.some((p) => !p.archived && (p.file ?? p.history)?.hits) ? "frequent" : "pinned",
  );
  const list = useMemo(() => shortlist(all, group), [all, group]);
  const total = all.some((p) => !p.archived && (p.pinned || (p.file ?? p.history)?.hits));
  if (!total) return null;
  return (
    <section className="glass lab-strip">
      <div className="lab-line">
        <div className="lab-chips" role="group" aria-label={t("빠른 열람")}>
          {(
            [
              ["frequent", History],
              ["pinned", Pin],
              ["recent", Clock3],
            ] as const
          ).map(([id, Icon]) => (
            <button type="button" key={id} aria-pressed={group === id} onClick={() => show(id)}>
              <Icon size={14} />
              {t(shelfLabels[id])}
            </button>
          ))}
        </div>
        <div className="lab-flex" />
        {group === "frequent" && <small>{t("최근 30일 우선")}</small>}
        {!!list.length && (
          <button className="lab-plain" onClick={() => filter(group)}>
            {t("전체 보기")}
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {list.length ? (
        <div className="lab-fast-list">
          {list.slice(0, 3).map((p, i) => (
            <div data-active={p.id === active} key={p.id}>
              <button type="button" className="lab-fast-main" title={p.title} onClick={() => choose(p.id)}>
                <b>{String(i + 1).padStart(2, "0")}</b>
                <span>
                  <strong>{p.title}</strong>
                  <small>
                    {group === "frequent"
                      ? t("30일 {0}회 / 전체 {1}회", [(p.file ?? p.history)?.recentHits || 0, (p.file ?? p.history)?.hits || 0])
                      : group === "recent" && (p.file ?? p.history)?.last
                        ? dateTime((p.file ?? p.history)!.last)
                        : source(p)}
                  </small>
                </span>
              </button>
              {p.file && (
                <Small
                  label="원문 열기"
                  onClick={() => {
                    choose(p.id);
                    void open(p);
                  }}
                >
                  <ArrowUpRight size={17} />
                </Small>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">{t(group === "pinned" ? "고정한 논문 없음" : "최근 열람한 논문 없음")}</p>
      )}
    </section>
  );
}

function AttachFile({
  item,
  close,
  linked,
}: {
  item: Paper;
  close: () => void;
  linked: (digest: string) => void;
}) {
  const { all, busy, attach, stack, notify, setFolders, scan, scanning,scanError,individual } = useDesk();
  const [text, search] = useState("");
  const [digest, select] = useState("");
  const [error, setError] = useState("");
  const [index, turn] = useState(1);
  const query = useDeferredValue(text.trim());
  const [selectedFile,setSelectedFile]=useState("");
  useEffect(()=>{
    if(!selectedFile||query)return;
    const index=options.findIndex(p=>p.id===selectedFile);
    if(index>=0) {select(selectedFile);turn(Math.floor(index/8)+1);setError("");}
    else if(item.id===selectedFile){linked(selectedFile);}
    else {setError(t("이미 서지가 연결된 파일입니다."));}
    setSelectedFile("");
  },[selectedFile,query,all]);
  const options = useMemo(() => {
    const norm = (x: string) =>
      x
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "");
    const key = norm(item.title);
    const test = quickFind(query);
    const score = (p: Paper) => {
      const title = norm(p.title);
      if (key && title === key) return 2;
      return Number(key.length > 4 && title.length > 4 && (key.includes(title) || title.includes(key)));
    };
    return all
      .filter(
        (p) =>
          !!p.file && !p.rev && (!query || test(p.title, p.author, ...p.file.locations.map((l) => l.name))),
      )
      .sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title, undefined, { numeric: true }));
  }, [query, item.title, all]);
  const pages = Math.max(1, Math.ceil(options.length / 8)),
    page = Math.min(pages, index);
  const submit = async () => {
    try {
      const key = await attach(item, digest);
      linked(key);
      notify(t("원문 파일 연결 완료"));
    } catch (e) {
      setError(message(e));
    }
  };
  return (
    <Modal
      className="lab-dialog lab-folders"
      title={t("원문 파일 연결")}
      onClose={close}
      beforeClose={() => !busy}
    >
      <div className="lab-stack">
        <strong className="lab-break">{item.title}</strong>
        <button type="button" disabled={busy||!!scanning} onClick={()=>void scan(undefined,true,key=>{search("");setSelectedFile(key);})}>
          <FilePlus2 size={16}/>{t("PC에서 파일 선택")}
        </button>
        {individual&&<><ScanStatus/><InlineError message={scanError}/></>}
        <label className="lab-search">
          <Search size={16} />
          <input
            type="search"
            aria-label={t("제목 또는 파일명")}
            placeholder={t("제목 또는 파일명")}
            value={text}
            onChange={(e) => {
              search(e.target.value);
              turn(1);
              select("");
            }}
          />
        </label>
        {options.length ? (
          <div className="lab-attach-list">
            {options.slice((page - 1) * 8, page * 8).map((p) => {
              const loc = p.file!.locations[0];
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={p.id === digest}
                  onClick={() => select(p.id)}
                  disabled={busy}
                >
                  <FileText size={18} />
                  <span>
                    <strong>{p.title}</strong>
                    <small>
                      {loc.direct || [stack.folders.find((f) => f.id === loc.root)?.name,loc.name].filter(Boolean).join(" / ")} ({size(loc.size)})
                    </small>
                  </span>
                  {p.id === digest && <Check size={16} />}
                </button>
              );
            })}
          </div>
        ) : (
          <Empty title={query ? "일치하는 검색 결과 없음" : "연결 가능한 파일 없음"}>
            {!query && (
              <button
                type="button"
                onClick={() => {
                  close();
                  setFolders(true);
                }}
              >
                <FolderPlus size={16} />
                {t("논문 폴더")}
              </button>
            )}
          </Empty>
        )}
        {pages > 1 && (
          <PagePicker
            page={page}
            pages={pages}
            label={t("원문 파일")}
            onChange={(n) => {
              turn(n);
              select("");
            }}
          />
        )}
        <InlineError message={error} />
      </div>
      <div className="dialog-actions">
        <button disabled={busy} onClick={close}>
          {t("취소")}
        </button>
        <button
          className="primary"
          disabled={busy || !digest || !options.some((p) => p.id === digest)}
          onClick={() => void submit()}
        >
          <Paperclip size={15} />
          {t("연결")}
        </button>
      </div>
    </Modal>
  );
}

function Details({
  item,
  choose,
  filter,
  insights,
  connect,
}: {
  connect: () => void;
  item: Paper;
  choose: (id: string) => void;
  filter: (patch: Partial<Criteria>) => void;
  insights: () => void;
}) {
  const { projects, all, entries, open, interpreter, setPreview, go, jump, copy, detach, scanning } = useDesk();
  const [unlink,setUnlink]=useState("");
  const works = entries.filter(e=>e.manuscript&&!e.archived&&
    (e.manuscript.source===item.id||e.manuscript.groups.some(g=>g.papers.includes(item.id))));
  const related = useMemo(() => relations(item, all).slice(0, 4), [item, all]);
  const notes = entries.filter((r) => r.kind === "note" && !r.archived && r.links.includes(item.id));
  const progress = pageProgress(item);
  const project = projects.get(item.project);
  return (
    <aside className="glass lab-details" aria-label={t("논문 상세")}>
      <div className="lab-line">
        <span className="lab-label">{t("논문 상세")}</span>
        <span className="lab-flex" />
        <Small label="인용 복사" onClick={() => void copy(cite(item))}>
          <Copy size={15} />
        </Small>
        {!item.archived && <PinButton entry={item} />}
      </div>
      <h3>{item.title}</h3>
      <p className="lab-source">{source(item)}</p>
      {item.arxiv && <ArxivLink id={item.arxiv}/>}
      {works.length>0 && <div className="lab-ms-links">
        <small>{t("집필 논문")}</small>
        {works.map(w=><button key={w.id} type="button" onClick={()=>go("manuscripts",w.id)}>{w.title}</button>)}
      </div>}
      {item.doi && (
        <button className="lab-doi" type="button" title={t("DOI 복사")} onClick={() => void copy(item.doi)}>
          DOI {item.doi}
          <Copy size={12} />
        </button>
      )}
      {item.file ? (
        <div className="lab-line lab-open">
          {canInterpret(item) && (
            <button type="button" className="primary lab-interpreter" onClick={() => void interpreter(item)}>
              <FileText size={16} />
              Calix Interpreter
            </button>
          )}
          <button type="button" className={canInterpret(item) ? "" : "primary"} onClick={() => void open(item)}>
            <ExternalLink size={15} />
            {t("원문 열기")}
          </button>
          {isPDF(item) && !!item.file.pages && !item.archived && (
            <button type="button" onClick={() => setPreview(item.id)}>
              <BookOpen size={15} />
              {t("미리보기")}
            </button>
          )}
          <Small label="폴더 열기" onClick={() => void open(item, true)}>
            <FolderOpen size={16} />
          </Small>
        </div>
      ) : item.id.length === 64 ? (
        <small className="lab-label">
          <CircleAlert size={14} />
          {t("파일 연결 끊김")}
        </small>
      ) : null}
      {!item.file && !item.archived && (
        <button type="button" onClick={connect}>
          <Paperclip size={15} />
          {t("원문 파일 연결")}
        </button>
      )}
      {unlink&&<Modal title={t("파일 연결을 해제할까요?")} onClose={()=>setUnlink("")}>
        <p>{t("원본 파일과 서지 기록은 삭제하지 않습니다.")}</p>
        <div className="dialog-actions"><button type="button" onClick={()=>setUnlink("")}>{t("취소")}</button>
          <button type="button" className="danger" onClick={()=>{void detach(unlink);setUnlink("");}}>{t("연결 해제")}</button></div>
      </Modal>}
      {item.file && (
        <details className="lab-locations">
          <summary>
            {t("원본 위치")} ({item.file.locations.length})
          </summary>
          {item.file.locations.map((loc) => (
            <div className="lab-line" key={loc.root + loc.name}>
              <span className="lab-flex lab-break">
                {loc.direct||loc.name}
                <small>{size(loc.size)}</small>
              </span>
              {(loc.direct||loc.directRoot)&&<Small label="파일 연결 해제" disabled={!!scanning} onClick={()=>setUnlink(loc.directRoot||loc.root)}>
                <Unlink2 size={14}/>
              </Small>}
              <Small label="폴더 열기" onClick={() => void open(item, true, loc)}>
                <FolderOpen size={14} />
              </Small>
              <Small label="원문 열기" onClick={() => void open(item, false, loc)}>
                <ArrowUpRight size={14} />
              </Small>
            </div>
          ))}
        </details>
      )}
      {!item.archived && (
        <>
          <hr />
          <Status entry={item} />
          {item.target > 0 && (
            <div className="lab-page-meter">
              <span>
                <Bookmark size={13} />
                {item.current} / {t("{0}쪽", [item.target])}
              </span>
              <b>{progress}%</b>
              <Meter value={progress} total={100} label={t("읽은 쪽")} />
            </div>
          )}
          <div className="lab-footnote">
            {(item.file || item.history) && <span>{t("전체 {0}회", [(item.file ?? item.history)!.hits])}</span>}
            {(item.file ?? item.history)?.last && <time>{dateTime((item.file ?? item.history)!.last)}</time>}
          </div>
        </>
      )}
      <EntryActions entry={item} compact />
      {project && (
        <button className="lab-plain" onClick={() => go("projects", project.id)}>
          {project.title}
          <ChevronRight size={13} />
        </button>
      )}
      <Topics tags={item.tags} select={(tag) => filter({ tag })} />
      {(["question", "method", "finding", "limits", "quote", "note"] as const).map((k) =>
        item[k] ? (
          <details key={k} className="lab-excerpt" open={k === "finding"}>
            <summary>
              {t(
                {
                  question: "연구 질문",
                  method: "연구 방법",
                  finding: "주요 결과",
                  limits: "한계",
                  quote: "인용 구절",
                  note: "메모",
                }[k],
              )}
            </summary>
            <p>{item[k]}</p>
          </details>
        ) : null,
      )}
      {notes.length > 0 && (
        <>
          <hr />
          <h4>{t("문헌 노트")}</h4>
          {notes.slice(0, 4).map((p) => (
            <button key={p.id} className="lab-relation" onClick={() => jump(p)}>
              <span>{p.title}</span>
              <small>{p.day}</small>
            </button>
          ))}
        </>
      )}
      {!!related.length && !item.archived && (
        <>
          <hr />
          <button type="button" className="lab-plain" onClick={insights}>
            <Network size={15} />
            {t("연결 지도")}
            <ChevronRight size={14} />
          </button>
          {related.map((p) => (
            <button key={p.item.id} className="lab-relation" onClick={() => choose(p.item.id)}>
              <span>{p.item.title}</span>
              <small>{relationText(p)}</small>
            </button>
          ))}
        </>
      )}
    </aside>
  );
}

function ImportDialog({ value, close }: { value: ReturnType<typeof readRIS>; close: () => void }) {
  const { batch, busy, notify } = useDesk();
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState(new Set(value.rows.slice(0, 120).map((_, i) => i)));
  const [page, go] = useState(1);
  async function add() {
    if (!chosen.size || busy) return;
    try {
      const saved = await batch(value.rows.filter((_, i) => chosen.has(i)));
      notify(t("논문 {0}편 등록 완료", [saved.length]));
      close();
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <Modal className="lab-dialog" title={t("RIS 가져오기")} beforeClose={() => !busy} onClose={close}>
      <p>{t("선택 {0}편 / 중복 {1}편 / 제목 누락 {2}편", [chosen.size, value.repeated, value.discarded])}</p>
      {value.shortened > 0 && <p>{t("일부 필드가 생략되거나 줄어든 논문 {0}편", [value.shortened])}</p>}
      {value.rows.length > 120 && <p>{t("한 번에 최대 120편 등록 가능")}</p>}
      {!value.rows.length && !value.repeated && (
        <InlineError message={t("유효한 서지 정보 없음")} />
      )}
      <div className="lab-import-list">
        {value.rows.slice((page - 1) * 12, page * 12).map((row, pos) => {
          const i = pos + (page - 1) * 12;
          return (
            <label key={i}>
              <input
                type="checkbox"
                checked={chosen.has(i)}
                disabled={busy || (!chosen.has(i) && chosen.size >= 120)}
                onChange={() => {
                  const next = new Set(chosen);
                  if (next.has(i)) next.delete(i);
                  else next.add(i);
                  setChosen(next);
                }}
              />
              <span>
                {row.title}
                <small>
                  {row.author} {row.year}
                </small>
              </span>
            </label>
          );
        })}
      </div>
      {value.rows.length > 12 && (
        <PagePicker page={page} pages={Math.ceil(value.rows.length / 12)} label={t("논문")} onChange={go} />
      )}
      <InlineError message={error} />
      <div className="dialog-actions">
        <button disabled={busy} type="button" onClick={close}>
          {t("취소")}
        </button>
        <button disabled={busy || !chosen.size} type="button" className="primary" onClick={() => void add()}>
          {t("가져오기")}
        </button>
      </div>
    </Modal>
  );
}

export function Library() {
  const {
    page,
    all,
    stack,
    byId,
    projects,
    setFolders,
    open,
    interpreter,
    scan,
    scanning,
    edit,
    notify,
    exportText,
    batch,
    busy,
  } = useDesk();
  const [arxiv, setArxiv]=useState(false);
  const {scanError,individual}=useDesk();
  const [filters, setFilters] = useState<Criteria>(cleanFilters);
  const [more, expand] = useState(false);
  const [id, select] = useState(page.id || "");
  const [picked, pick] = useState(new Set<string>());
  const [screen, show] = useState<"matrix" | "graph" | "export" | "collection" | null>(null);
  const [imported, showImport] = useState<ReturnType<typeof readRIS>>();
  const [pageNr, turn] = useState(1);
  const [format, setFormat] = useState<Output>("bib");
  const [collection, assign] = useState("");
  const [linking, link] = useState<Paper>();
  const input = useRef<HTMLInputElement>(null);
  const pageTop = useRef<HTMLDivElement>(null);
  const perPage = 12;
  const active = useMemo(() => all.filter((p) => !p.archived), [all]);
  const tags = useMemo(() => counts(active.flatMap((p) => p.tags)), [active]);
  const years = useMemo(
    () => counts(active.map((p) => p.year)).sort(([a], [b]) => b.localeCompare(a)),
    [active],
  );
  const slow = useDeferredValue(filters);
  const filtered = useMemo(() => matching(all, slow, projects), [all, slow, projects]);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const cur = Math.min(pages, pageNr);
  const rows = filtered.slice((cur - 1) * perPage, cur * perPage);
  const item = rows.find((p) => p.id === id) || rows[0];
  const graphItem = item && !item.archived ? item : active[0];
  const chosen = useMemo(() => all.filter((p) => picked.has(p.id)), [all, picked]);
  const exportRows = chosen.length ? chosen : filtered;
  const filter = (patch: Partial<Criteria>, reset = false) => {
    turn(1);
    select("");
    setFilters((prev) => ({ ...(reset ? cleanFilters : prev), ...patch }));
  };
  function choose(key: string) {
    let index = filtered.findIndex((p) => p.id === key);
    if (index < 0) {
      const fresh = {
        ...cleanFilters,
        shelf: byId.get(key)?.archived ? ("archive" as const) : ("all" as const),
      };
      setFilters(fresh);
      index = matching(all, fresh, projects).findIndex((p) => p.id === key);
    }
    select(key);
    turn(Math.max(1, 1 + Math.floor(index / perPage)));
  }
  useEffect(() => {
    if (page.id && byId.has(page.id)) choose(page.id);
  }, [page.serial]);
  useEffect(() => {
    if (id && byId.has(id)) {
      const pos = filtered.findIndex((row) => row.id === id);
      if (pos >= 0) turn(Math.floor(pos / perPage) + 1);
    }
  }, [id, filtered, byId]);
  useEffect(() => {
    if (filters.folder && !stack.folders.some((x) => x.id === filters.folder)) filter({ folder: "" });
  }, [stack.folders, filters.folder]);
  async function importRIS(file?: File) {
    if (!file) return;
    try {
      if (!file.name.toLowerCase().endsWith(".ris") || file.size > 3 * 1024 * 1024)
        throw new Error(t("3MB 이하의 RIS 파일을 선택하세요."));
      const source = await file.text();
      if (source.includes("\ufffd")) throw new Error(t("UTF-8로 저장한 RIS 파일을 선택하세요."));
      showImport(readRIS(source, all));
    } catch (e) {
      notify(message(e), true);
    }
  }
  async function assignProject() {
    try {
      const saved = await batch(
        chosen.map((p) =>
          p.rev
            ? { kind: "paper", id: p.id, rev: p.rev, project: collection }
            : {
                kind: "paper",
                id: p.id,
                title: p.title,
                author: p.author,
                target: p.target,
                project: collection,
              },
        ),
      );
      show(null);
      pick(new Set());
      notify(t("논문 {0}편 정리 완료", [saved.length]));
    } catch (e) {
      notify(message(e), true);
    }
  }
  function flip(key: string) {
    const next = new Set(picked);
    if (next.has(key)) next.delete(key);
    else if (next.size < 120) next.add(key);
    else {
      notify(t("한 번에 최대 120편 등록 가능"), true);
      return;
    }
    pick(next);
  }
  const options = Object.entries(shelfLabels) as [Shelf, string][];
  const extras = filters.tag || filters.folder || filters.project || filters.year;
  const has = all.length > 0;
  return (
    <>
      <input
        type="file"
        hidden
        accept=".ris"
        ref={input}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void importRIS(file);
        }}
      />
      {arxiv&&<ArxivDialog close={()=>setArxiv(false)}/>}
      <div className="lab-line lab-bar lab-paper-actions">
        <h2>
          {t("논문 서재")} <small>{active.length.toLocaleString()}</small>
        </h2>
        <div className="lab-flex" />
        <button type="button" onClick={()=>setArxiv(true)}>
          <Search size={15}/>{t("arXiv 검색")}
        </button>
        <button type="button" onClick={() => void interpreter()} title="Calix Interpreter">
          <FileText size={15} />
          {t("문서 열기")}
        </button>
        <button type="button" onClick={() => setFolders(true)}>
          <FolderOpen size={15} />
          {t("논문 폴더")} {stack.folders.length || ""}
        </button>
        <button type="button" onClick={() => input.current?.click()}>
          <Import size={15} />
          {t("RIS 가져오기")}
        </button>
        {has && (
          <Small label="내보내기" onClick={() => show("export")} disabled={!exportRows.length}>
            <Download size={16} />
          </Small>
        )}
        <button type="button" onClick={() => edit({ kind: "paper" })}>
          <Plus size={16} />
          {t("서지 입력")}
        </button>
        <button className="primary" type="button" disabled={!!scanning} onClick={()=>void scan(undefined,true)}>
          <FilePlus2 size={16}/>{t("파일 추가")}
        </button>
      </div>
      <ScanStatus />
      {individual&&<InlineError message={scanError}/>}
      {!has ? (
        <section className="glass">
          <Empty
            art
            title={stack.folders.length ? "연결된 폴더에 논문 없음" : "등록한 논문 없음"}
            hint="하위 폴더 포함. 논문 파일과 경로는 이 PC에만 저장합니다."
          >
            <button type="button" disabled={!!scanning} onClick={()=>void scan(undefined,true)}>
              <FilePlus2 size={17}/>{t("파일 추가")}
            </button>
            <button type="button" className="primary" disabled={!!scanning} onClick={() => void scan()}>
              <FolderPlus size={17} />
              {t("폴더 연결")}
            </button>
            {stack.folders.length > 0 && (
              <button disabled={!!scanning} type="button" onClick={() => void scan("all")}>
                <RefreshCw size={15} />
                {t("다시 읽기")}
              </button>
            )}
            <small>{filesLabel}</small>
          </Empty>
        </section>
      ) : (
        <>
          <ShelfStrip active={item?.id || ""} choose={choose} filter={(shelf) => filter({ shelf }, true)} />
          <div className="lab-list-detail">
            <section className="glass lab-library" ref={pageTop}>
              <div className="lab-line lab-tool">
                <label className="lab-search">
                  <Search size={16} />
                  <input
                    type="search"
                    value={filters.q}
                    aria-label={t("논문 검색")}
                    onChange={(e) => filter({ q: e.target.value })}
                    maxLength={140}
                    placeholder={t("제목, 저자, 태그, 노트 검색")}
                  />
                </label>
                <Small label="상세 필터" active={!!extras || more} onClick={() => expand(!more)}>
                  <ListFilter size={16} />
                </Small>
                <button type="button" disabled={!graphItem} onClick={() => show("graph")}>
                  <ChartNoAxesColumn size={16} />
                  {t("서재 분석")}
                </button>
              </div>
              {more && (
                <div className="lab-filters">
                  <label>
                    {t("폴더")}
                    <select value={filters.folder} onChange={(e) => filter({ folder: e.target.value })}>
                      <option value="">{t("전체")}</option>
                      {stack.folders.map((f) => (
                        <option value={f.id} key={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("연구 과제")}
                    <select value={filters.project} onChange={(e) => filter({ project: e.target.value })}>
                      <option value="">{t("전체")}</option>
                      {[...projects.values()].map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("태그")}
                    <select value={filters.tag} onChange={(e) => filter({ tag: e.target.value })}>
                      <option value="">{t("전체")}</option>
                      {tags.map(([tag, n]) => (
                        <option key={tag} value={tag}>
                          {tag} ({n})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t("발행 연도")}
                    <select value={filters.year} onChange={(e) => filter({ year: e.target.value })}>
                      <option value="">{t("전체")}</option>
                      {years.map(([year, n]) => (
                        <option key={year} value={year}>
                          {year} ({n})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              <div className="lab-line lab-sorts">
                <select
                  aria-label={t("서재 분류")}
                  value={filters.shelf}
                  onChange={(e) => filter({ shelf: e.target.value as Shelf })}
                >
                  {options.map(([v, text]) => (
                    <option key={v} value={v}>
                      {t(text)}
                    </option>
                  ))}
                </select>
                <small aria-live="polite">{t("{0}편", [filtered.length.toLocaleString()])}</small>
                <span className="lab-flex" />
                <select
                  aria-label={t("정렬")}
                  value={filters.sort}
                  onChange={(e) => filter({ sort: e.target.value as Sort })}
                >
                  {Object.entries(order).map(([k, v]) => (
                    <option key={k} value={k}>
                      {t(v)}
                    </option>
                  ))}
                </select>
              </div>
              {!!extras && (
                <div className="lab-tags">
                  {(
                    [
                      ["folder", stack.folders.find((f) => f.id === filters.folder)?.name],
                      ["project", projects.get(filters.project)?.title],
                      ["year", filters.year],
                      ["tag", filters.tag],
                    ] as const
                  ).map(
                    ([k, v]) =>
                      v && (
                        <button key={k} type="button" onClick={() => filter({ [k]: "" })}>
                          {v} <X size={12} />
                        </button>
                      ),
                  )}
                </div>
              )}
              {chosen.length > 0 && (
                <div className="lab-line lab-pick">
                  <small>{t("선택 {0}편", [chosen.length])}</small>
                  <button
                    disabled={chosen.length < 2 || chosen.length > 12}
                    title={t("2~12편 선택")}
                    onClick={() => show("matrix")}
                  >
                    <Table2 size={14} />
                    {t("비교")}
                  </button>
                  <button
                    onClick={() => {
                      assign("");
                      show("collection");
                    }}
                  >
                    <Layers size={14} />
                    {t("과제 연결")}
                  </button>
                  <Small label="내보내기" onClick={() => show("export")}>
                    <Download size={15} />
                  </Small>
                  <Small label="전체 해제" onClick={() => pick(new Set())}>
                    <X size={15} />
                  </Small>
                </div>
              )}
              {rows.map((p) => (
                <div className="lab-paper-row" key={p.id} data-active={p.id === item?.id}>
                  <input
                    type="checkbox"
                    checked={picked.has(p.id)}
                    onChange={() => flip(p.id)}
                    aria-label={t("{0} 선택", [p.title])}
                  />
                  <button
                    type="button"
                    className="lab-paper"
                    onClick={() => select(p.id)}
                    onDoubleClick={() => (p.file ? void open(p) : edit(p))}
                    title={p.title}
                    aria-pressed={p.id === item?.id}
                  >
                    <PaperMark p={p} />
                    <span>
                      <strong>
                        {p.pinned && <Pin size={12} />}
                        {p.title}
                      </strong>
                      <small>{source(p)}</small>
                    </span>
                  </button>
                  <span className="lab-state" data-phase={p.status}>
                    {statusName("paper", p.status)}
                  </span>
                  {p.file ? (
                    <Small
                      label="원문 열기"
                      onClick={() => {
                        select(p.id);
                        void open(p);
                      }}
                    >
                      <ArrowUpRight size={16} />
                    </Small>
                  ) : (
                    <Small label="논문 상세" onClick={() => select(p.id)}>
                      <PanelRightOpen size={15} />
                    </Small>
                  )}
                </div>
              ))}
              {!rows.length && (
                <Empty title="검색 결과 없음">
                  <button onClick={() => filter({}, true)}>{t("필터 초기화")}</button>
                </Empty>
              )}
              {pages > 1 && (
                <div className="lab-pager">
                  <PagePicker
                    page={cur}
                    pages={pages}
                    label={t("논문 목록")}
                    onChange={(n) => {
                      select("");
                      turn(n);
                      if (pageTop.current && pageTop.current.getBoundingClientRect().top < 50)
                        pageTop.current.scrollIntoView({ block: "start" });
                    }}
                  />
                </div>
              )}
            </section>
            {item ? (
              <Details
                key={item.id}
                item={item}
                choose={choose}
                connect={() => link(item)}
                filter={(p) => filter(p, true)}
                insights={() => show("graph")}
              />
            ) : (
              <aside className="glass lab-details">
                <Empty title="논문 상세" hint="목록에서 논문을 선택하세요." />
              </aside>
            )}
          </div>
        </>
      )}
      {linking && (
        <AttachFile
          item={linking}
          close={() => link(undefined)}
          linked={(digest) => {
            link(undefined);
            choose(digest);
            if (picked.has(linking.id)) {
              const next = new Set(picked);
              next.delete(linking.id);
              next.add(digest);
              pick(next);
            }
          }}
        />
      )}
      {screen === "matrix" && <Comparison items={chosen} done={() => show(null)} choose={choose} />}
      {screen === "graph" && graphItem && (
        <Insights
          center={graphItem}
          choose={choose}
          done={() => show(null)}
          filter={(p) => filter(p, true)}
        />
      )}
      {screen === "export" && (
        <Modal title={t("내보내기")} className="lab-dialog" onClose={() => show(null)}>
          <p>{t(chosen.length ? "선택 {0}편" : "검색 결과 {0}편", [exportRows.length])}</p>
          <label>
            {t("파일 형식")}
            <select value={format} onChange={(e) => setFormat(e.target.value as Output)}>
              <option value="bib">BibTeX (.bib)</option>
              <option value="ris">RIS (.ris)</option>
              <option value="csv">{t("문헌 비교표")} (.csv)</option>
              <option value="txt">{t("참고문헌")} (.txt)</option>
            </select>
          </label>
          {format === "csv" && <p>{t("비교표에 메모와 인용 구절 포함")}</p>}
          <div className="dialog-actions">
            <button onClick={() => show(null)}>{t("취소")}</button>
            <button
              className="primary"
              onClick={() => {
                show(null);
                void exportText(format, paperText(exportRows, format));
              }}
            >
              <Download size={15} />
              {t("저장")}
            </button>
          </div>
        </Modal>
      )}
      {screen === "collection" && (
        <Modal
          title={t("과제 연결")}
          className="lab-dialog"
          onClose={() => show(null)}
          beforeClose={() => !busy}
        >
          <p>{t("선택 {0}편", [chosen.length])}</p>
          <label>
            {t("연구 과제")}
            <select value={collection} onChange={(e) => assign(e.target.value)}>
              <option value="">{t("미지정")}</option>
              {[...projects.values()]
                .filter((x) => !x.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </label>
          <div className="dialog-actions">
            <button disabled={busy} onClick={() => show(null)}>
              {t("취소")}
            </button>
            <button className="primary" disabled={busy} onClick={() => void assignProject()}>
              <Check size={15} />
              {t(collection ? "연결" : "연결 해제")}
            </button>
          </div>
        </Modal>
      )}
      {imported && <ImportDialog value={imported} close={() => showImport(undefined)} />}
    </>
  );
}
