import { locale, t, useLanguage } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { CirclePause, Play, Search, Terminal } from "lucide-react";
import "./console.css";
import { InlineError } from "./InlineError";

export type LogRow = {
  id: number;
  time: string;
  source: "engine" | "sync" | "ui" | "bridge";
  level: "info" | "warn" | "error";
  message: string;
};
export type ConsoleState = {
  rows: LogRow[];
  enabled: boolean;
  busy: boolean;
  requesting: boolean;
  force: boolean;
  error: string;
};
export type ConsoleAction = "ready" | "sync" | "force" | "dismiss" | "cancel" | "capture" | "pause";
export const emptyConsole: ConsoleState = { rows: [], enabled: false, busy: false, requesting: false, force: false, error: "" };

export function ConsoleView({
  state,
  onAction,
}: {
  state: ConsoleState;
  onAction: (action: ConsoleAction) => void;
}) {
  useLanguage();
  const [filter, setFilter] = useState("");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [follow, setFollow] = useState(true);
  const list = useRef<HTMLDivElement>(null);
  const query = filter.trim().toLowerCase();
  const visible = state.rows.filter((row) =>
    (!onlyIssues || (row.level ?? "info") !== "info") &&
    (!query || `${row.source ?? "engine"} ${row.level ?? "info"} ${row.message}`.toLowerCase().includes(query)),
  );
  useEffect(() => {
    if (follow && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [state.rows, filter, onlyIssues, follow]);
  return (
    <section className="console-view" aria-label="Calix Console">
      <header className="console-heading">
        <h1><Terminal size={19} aria-hidden="true" /> Calix Console</h1>
        <span className="console-status" data-live={state.enabled}>{state.enabled ? t("로그 기록 중") : t("일시정지")}</span>
      </header>
      <div className="console-toolbar">
        <button type="button" onClick={() => onAction(state.enabled ? "pause" : "capture")}>
          {state.enabled ? <CirclePause size={15} /> : <Play size={15} />}
          {state.enabled ? t("일시정지") : t("로그 기록")}
        </button>
        <button type="button" disabled={state.requesting} onClick={() => onAction("sync")}>{t("동기화")}</button>
        <button type="button" disabled={!state.busy || state.requesting} onClick={() => onAction("cancel")}>{t("동기화 중단")}</button>
        <label className="console-search">
          <Search size={15} aria-hidden="true" />
          <input aria-label={t("로그 검색")} placeholder={t("로그 검색")} value={filter} onChange={(event) => setFilter(event.target.value)} />
        </label>
        <button type="button" aria-pressed={onlyIssues} onClick={() => setOnlyIssues(!onlyIssues)}>{t("문제만 보기")}</button>
        <button type="button" aria-pressed={follow} onClick={() => setFollow(!follow)}>{t("최신 로그 따라가기")}</button>
      </div>
      {(state.force || state.error) && <div className="console-notices">
      {state.force && (
        <div className="console-prompt" role="alert">
          <span>{t("동기화가 이미 진행 중입니다.")}</span>
          <button type="button" disabled={state.requesting} onClick={() => onAction("dismiss")}>{t("취소")}</button>
          <button type="button" disabled={state.requesting} onClick={() => onAction("force")}>{t("동기화 다시 시작")}</button>
        </div>
      )}
      <InlineError message={state.error} />
      </div>}
      <div className="console-logs" ref={list} aria-label={t("실행 로그")} tabIndex={0}>
        {visible.length === 0 && <p>{state.rows.length ? t("일치하는 로그가 없습니다.") : t("기록된 로그가 없습니다.")}</p>}
        {visible.map((row) => (
          <div key={row.id} className="console-line" data-level={row.level ?? "info"}>
            <time dateTime={row.time}>{new Date(row.time).toLocaleTimeString(locale(), { hour12: false })}</time>
            <span>{(row.source ?? "engine").toUpperCase()}</span>
            <span>{(row.level ?? "info").toUpperCase()}</span>
            <span>{row.message}</span>
          </div>
        ))}
      </div>
      <footer className="console-footer">
        <span>{t("로그 {0} / {1}개", [visible.length, state.rows.length])}</span>
        <span>{state.busy ? t("동기화 중") : t("동기화 대기")}</span>
      </footer>
    </section>
  );
}
