import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCalix } from "./App";
import { rpc } from "./bridge";
import { t } from "./i18n";
import {
  papers,
  record,
  tabOf,
  type Entry,
  type Draft,
  type ResearchTab,
  type ResearchVisit,
  type Stacks,
  type Paper,
  type FileLocation,
} from "./researchData";
import { output, type Output } from "./researchIO";
import type { StudyLink } from "./plannerData";

export type DeskProps = {
  context: string;
  today: string;
  visit: ResearchVisit;
  study: (link: StudyLink) => void;
  planner: (day: string) => void;
};
export type Screen = { tab: ResearchTab; id?: string; serial: number; noteAction?: ResearchVisit["noteAction"] };
export const message = (e: unknown) =>
  t(e instanceof Error ? e.message : typeof e === "string" ? e : "요청을 처리하지 못했습니다.");
const blank: Stacks = { entries: [], files: [], folders: [], job: "", graduate: false };
export function useWorkspace({ context, today, study, planner, visit }: DeskProps) {
  const { notify } = useCalix();
  const [data, setData] = useState<Stacks>();
  const [page, setPage] = useState<Screen>({ tab: visit.tab, id: visit.id, serial: visit.visit });
  const [editing, edit] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [planning, plan] = useState<Entry | null>(null);
  const [remove, confirmDelete] = useState<Entry | null>(null);
  const [folders, setFolders] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState("");
  const [progress, setProgress] = useState(0);
  const [skipCount, setSkipCount] = useState(0);
  const onSelection = useRef<((id:string)=>void) | undefined>(undefined);
  const [individual,setIndividual] = useState(false);
  const [scanError, setScanError] = useState("");
  const updating = useRef(false),
    launching = useRef(false),
    mounted = useRef(true),
    version = useRef(0),
    cancelled = useRef("");
  const stack = data ?? blank;
  const entries = stack.entries;
  const all = useMemo(() => papers(stack), [stack]);
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const projects = useMemo(
    () => new Map(entries.filter((r) => r.kind === "project").map((r) => [r.id, r])),
    [entries],
  );
  const call = useCallback(
    <T>(method: string, p: Record<string, unknown> = {}) => rpc<T>("research." + method, { ...p, context }),
    [context],
  );
  const reload = useCallback(async () => {
    const request = ++version.current;
    try {
      const next = await call<Stacks>("read");
      if (mounted.current && request === version.current) {
        setData(next);
        setError("");
        if (next.job && next.job !== cancelled.current) setScanning(next.job);
      }
    } catch (reason) {
      if (mounted.current && request === version.current) setError(message(reason));
    }
  }, [call]);
  const go = useCallback((tab: ResearchTab, id?: string) => {
    setPage((prev) => ({ tab, id, serial: prev.serial + 1 }));
  }, []);
  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      version.current++;
    };
  }, [reload]);
  useEffect(() => {
    setPage(prev => ({tab:visit.tab, id:visit.id, serial:prev.serial+1, noteAction:visit.noteAction}));
  }, [visit]);
  useEffect(() => {
    if (!scanning) return;
    let current = true,
      timer: number | undefined;
    async function poll() {
      try {
        const res = await call<{ done: boolean; document?:string; single?:boolean; count: number; skipped: number }>("poll", { job: scanning });
        if (!current || cancelled.current === scanning) return;
        setProgress(res.count);
        setSkipCount(res.skipped);
        if (!res.done) {
          timer = window.setTimeout(poll, 420);
          return;
        }
        setScanning("");
        await reload();
        if (!mounted.current) return;
        if (res.document) {
          const receive=onSelection.current;
          onSelection.current=undefined;
          if(receive) receive(res.document);
          else go("library-papers",res.document);
          notify(t("논문 파일 등록 완료"));
        } else
          notify(t("폴더 확인 완료. 파일 {0}개, 제외 {1}개", [res.count - res.skipped, res.skipped]));
      } catch (e) {
        if (!current || cancelled.current === scanning) return;
        setScanError(message(e));
        setScanning("");
        await reload();
      }
    }
    timer = window.setTimeout(poll, 80);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [call, scanning, notify, reload, go]);

  async function scan(id?: string, single=false, receive?:(id:string)=>void) {
    if (launching.current || scanning) return;
    launching.current = true;
    onSelection.current=receive;
    setIndividual(single);
    setScanError("");
    try {
      let params: Record<string, unknown>;
      if (id) params = id === "all" ? { all: true } : { id };
      else {
        if (!isTauri()) throw new Error(t(single?"파일 추가는 Windows용 Calix에서 지원합니다.":"폴더 연결은 Windows용 Calix에서 지원합니다."));
        const ticket = await invoke<string | null>("research_folder", { context, single });
        if (!ticket || !mounted.current) return;
        params = { ticket, single };
      }
      const {job,existing}=await call<{job:string;existing?:string}>("scan",params);
      if(existing) {
        onSelection.current=undefined;
        await reload();
        if(mounted.current) {
          if(receive) receive(existing);
          else go("library-papers",existing);
        }
        return;
      }
      setProgress(0);
      setSkipCount(0);
      setScanning(job);
    } catch (e) {
      setScanError(message(e));
      if (!single) setFolders(true);
      await reload();
    } finally {
      launching.current = false;
    }
  }
  async function cancelScan() {
    cancelled.current = scanning;
    try {
      await call("cancel", { job: scanning });
    } catch (e) {
      setScanError(message(e));
    } finally {
      setScanning("");
      await reload();
    }
  }
  async function detach(id: string) {
    try {
      await call("detach", { id });
      setScanError("");
      await reload();
    } catch (e) {
      setScanError(message(e));
    }
  }

  // Keep the edited record's revision, so an old editor cannot overwrite a new note.
  async function change<T>(method: string, params: Record<string, unknown>): Promise<T> {
    if (updating.current) throw new Error(t("저장 중"));
    updating.current = true;
    setBusy(true);
    try {
      const value = await call<T>(method, params);
      await reload();
      return value;
    } finally {
      updating.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function save(row: Draft) {
    const item = record(row);
    if (!item.title.trim()) throw new Error(t("제목을 입력하세요."));
    return change<Entry>("save", { item });
  }
  async function batch(rows: Draft[]) {
    return change<Entry[]>("batch", { items: rows });
  }
  async function attach(item: Paper, digest: string) {
    const key = await change<string>("attach", { id: item.id, rev: item.rev, digest });
    if (mounted.current) go("library-papers", key);
    return key;
  }
  async function update(item: Entry, patch: Partial<Entry>) {
    try {
      await save({ ...item, ...patch });
    } catch (e) {
      notify(message(e), true);
    }
  }
  async function erase() {
    if (!remove) return;
    try {
      await change("delete", { id: remove.id, rev: remove.rev });
      confirmDelete(null);
      notify(t("삭제 완료"));
    } catch (e) {
      confirmDelete(null);
      notify(message(e), true);
    }
  }
  const opening = useRef(false);
  async function interpreter(paper?: Paper, page?: number) {
    if (opening.current) return;
    opening.current = true;
    try {
      await call("interpreter", paper ? { id: paper.id, page } : {});
      if (paper) await reload();
    } catch (e) {
      notify(message(e), true);
    } finally {
      opening.current = false;
    }
  }
  async function open(paper: Paper, reveal = false, location?: FileLocation) {
    if (opening.current) return;
    opening.current = true;
    try {
      await call(reveal ? "reveal" : "open", { id: paper.id, location });
      if (!reveal) await reload();
    } catch (e) {
      notify(message(e), true);
    } finally {
      opening.current = false;
    }
  }
  async function exportText(format: Output | "ics" | "md", body: string) {
    try {
      if (await output(format, body)) notify(t("파일 저장 완료"));
    } catch (e) {
      notify(message(e), true);
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(t("클립보드 복사 완료"));
    } catch {
      notify(t("클립보드 복사 실패"), true);
    }
  }
  return {
    today,
    context,
    visit,
    study,
    planner,
    notify,
    data,
    stack,
    all,
    entries,
    projects,
    byId,
    ready: !!data,
    busy,
    reload,
    call,
    error,
    save,
    batch,
    update,
    attach,
    edit,
    editing,
    remove,
    confirmDelete,
    erase,
    preview: byId.get(preview),
    setPreview,
    plan,
    planning,
    go,
    page,
    scan,
    cancelScan,
    scanError,
    individual,
    scanning,
    progress,
    skipCount,
    detach,
    folders,
    setFolders,
    open,
    interpreter,
    copy,
    exportText,
    jump: (entry: Entry) => go(tabOf(entry.kind), entry.id),
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
export const WorkspaceContext = createContext<Workspace | null>(null);
export const useDesk = () => useContext(WorkspaceContext)!;
