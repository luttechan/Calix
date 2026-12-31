import { Arc, EmptyDesk } from "./DeskReadouts";
import { InlineError } from "./InlineError";
import { locale, t, useLanguage } from "./i18n";
import { PageHeading } from "./PageHeading";
import { findDated } from "./quickFind";
import { PagePicker, usePagedList } from "./PagePicker";
import { formatFullDate } from "./dateEra";
import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, CalendarDays, Check } from "lucide-react";
import { rpc, subscribe } from "./bridge";
import { useCalix } from "./App";
import { dateKey, dueText } from "./dates";
import { ChangedNumber } from "./ChangedNumber";
import { invalidateMenuReads, peekMenuRead, readMenu } from "./menuReads";

export type AttendanceRow = {
  key: string;
  course_id: number;
  course_name: string;
  week: number | null;
  lesson: number | null;
  date: string;
  start_at: string;
  due_at: string;
  title: string;
  source: string;
  kind: string;
  status: string;
  stale: boolean;
  updated_at: string;
};
const labels: Record<string, string> = {
  attendance: "출석",
  late: "지각",
  absent: "결석",
  excused: "공결",
  none: "미확인",
  unknown: "미확인",
};
const summaryStatuses = ["attendance", "excused", "late", "absent", "none"] as const;
type Status = typeof summaryStatuses[number];
const category = (value: string): Status =>
  summaryStatuses.find(status => status === value) ?? "none";
const pageSize = 30;

function shownDay(row: AttendanceRow) {
  const value = row.date || row.start_at;
  return value && Number.isFinite(Date.parse(value)) ? dateKey(value) : "";
}

export function AttendancePage() {
  const language = useLanguage();
  const { data, notify, soundError } = useCalix();
  const [rows, setRows] = useState<AttendanceRow[] | null>(() => peekMenuRead("attendance.read") ?? null),
    [loading, setLoading] = useState(() => peekMenuRead("attendance.read") === undefined),
    [error, setError] = useState("");
  const [course, setCourse] = useState(""),
    [view, setView] = useState("date"),
    [source, setSource] = useState("canvas"),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState<Status | "">(""),
    [index, setIndex] = useState(0);
  useEffect(() => {
    let alive = true,
      sequence = 0;
    const load = () => {
      const id = ++sequence;
      setLoading(peekMenuRead("attendance.read") === undefined);
      void readMenu<AttendanceRow[]>("attendance.read")
        .then((r) => {
          if (alive && sequence === id) {
            setRows(r);
            setError("");
          }
        })
        .catch((e) => {
          if (alive && sequence === id) {
            setError(String(e));
            soundError();
          }
        })
        .finally(() => {
          if (alive && sequence === id) setLoading(false);
        });
    };
    load();
    const off = subscribe((e) => {
      if (e.event === "data-changed") {
        invalidateMenuReads("attendance.read");
        load();
      }
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  const activeCourse = data.courses.some(c => String(c.id) === course) ? course : "";
  useEffect(() => {
    if (course !== activeCourse) { setCourse(activeCourse); setIndex(0); }
  }, [course, activeCourse]);
  const ordered = useMemo(() => {
    const entries = rows ?? [];
    const itemCourses = source !== "canvas" ? null :
      new Set(entries.filter(row => row.source === "item").map(row => row.course_id));
    return entries.filter(row =>
      (!activeCourse || String(row.course_id) === activeCourse) &&
      row.source === (itemCourses ? (itemCourses.has(row.course_id) ? "item" : "lesson") : source))
        .sort((a, b) =>
          view === "date"
            ? (a.date || a.start_at || "9999").localeCompare(
                b.date || b.start_at || "9999",
              ) || a.course_name.localeCompare(b.course_name)
            : a.course_name.localeCompare(b.course_name) ||
              (view === "lesson"
                ? (a.lesson ?? 999) - (b.lesson ?? 999) ||
                  (a.week ?? 999) - (b.week ?? 999)
                : (a.week ?? 999) - (b.week ?? 999) ||
                  (a.lesson ?? 999) - (b.lesson ?? 999)),
        );
  }, [rows, activeCourse, view, source]);
  const selected = useMemo(() => {
    const text = query.trim();
    if (!text) return ordered;
    const find = findDated(text);
    const byDate = /\d/.test(text.normalize("NFKC"));
    return ordered.filter(r => find(byDate ? shownDay(r) : "", r.title ?? "", r.course_name ?? "",
      t(labels[category(r.status)]), r.week == null ? "" : t("{0}주차", [r.week]),
      r.lesson == null ? "" : t(" / {0}차시", [r.lesson])));
  }, [ordered, query, language]);
  const totals = useMemo(() => {
    const counts = { attendance: 0, excused: 0, late: 0, absent: 0, none: 0 };
    for (const row of selected) counts[category(row.status)]++;
    return counts;
  }, [selected]);
  const filtered = useMemo(() => status ? selected.filter(row => category(row.status) === status) : selected, [selected, status]);
  const restricted = Boolean(query || activeCourse || status || source !== "canvas");
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(index, pages - 1);
  const pager = usePagedList(page, setIndex);
  const controls = pages > 1 && <PagePicker label={t("출결 기록 페이지")} pages={pages} page={page + 1} onChange={pager.go} />;
  const reset = () => {
    setCourse("");
    setSource("canvas");
    setQuery("");
    setStatus("");
    setIndex(0);
  };
  return (
    <section className="learning-page">
      <PageHeading title={t("출결 현황")}>
        <button
          onClick={() => void rpc("sync").catch((e) => notify(String(e), true))}
        >
          <RefreshCw size={16} />{t("동기화")}{" "}</button>
      </PageHeading>
      <div className="glass learning-toolbar">
        <label className="search">
          <Search size={16} />
          <input
            type="search" autoComplete="off"
            aria-label={t("출결 검색")}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            placeholder={t("수업, 날짜, 출결 검색")}
            onKeyDown={event => {
              if (event.key === "Escape" && query && !event.nativeEvent.isComposing) {
                event.preventDefault(); event.stopPropagation(); setQuery(""); setIndex(0);
              }
            }}
          />
        </label>
        <select
          aria-label={t("출결 과목")}
          value={activeCourse}
          onChange={(e) => { setCourse(e.target.value); setIndex(0); }}
        >
          <option value="">{t("전체 과목")}</option>
          {data.courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label={t("출결 항목")}
          value={source}
          onChange={(e) => { setSource(e.target.value); setIndex(0); }}
        >
          <option value="canvas">{t("Canvas 기준")}</option>
          <option value="lesson">{t("수업별")}</option>
          <option value="item">{t("활동별")}</option>
        </select>
        <select
          aria-label={t("출결 정렬")}
          value={view}
          onChange={(e) => { setView(e.target.value); setIndex(0); }}
        >
          <option value="date">{t("일자순")}</option>
          <option value="week">{t("주차순")}</option>
          <option value="lesson">{t("차시순")}</option>
        </select>
      </div>
      <InlineError message={error} />
      <div className="attendance-summary" data-page-loading={loading && rows === null}>
        {summaryStatuses.map((s) => (
          <button type="button" className={`glass attendance-total ${s}`} key={s}
            aria-controls="attendance-list" aria-pressed={status === s}
            disabled={rows === null || (totals[s] === 0 && status !== s)}
            onClick={() => { setStatus(status === s ? "" : s); setIndex(0); }}>
            <span>{t(labels[s])}
              {status === s && <Check size={16} aria-hidden="true" />}
            </span>
            <Arc value={totals[s]} total={selected.length}/>
            <strong><ChangedNumber value={rows === null && loading ? null : totals[s]} /></strong>
          </button>
        ))}
      </div>
      {filtered.some(r => r.stale) && <p className="attendance-warning" role="status">{t("일부 출결 갱신 필요")}</p>}
      <div id="attendance-list" className="attendance-report" tabIndex={-1} ref={pager.list}>
        {(pages > 1 || restricted) && <div className="attendance-count">
          <span role="status">{t("총 {0}건", [filtered.length.toLocaleString(locale())])}</span>
          {controls}
          {restricted && filtered.length > 0 && <button className="text-button" type="button" onClick={reset}>
            {t("필터 초기화")}
          </button>}
        </div>}
        <div className="glass attendance-table">
          <table>
            <thead>
              <tr>
                <th>{t("일자")}</th>
                <th>{t("수업")}</th>
                <th>{t("주차 / 차시")}</th>
                <th>{t("항목")}</th>
                <th>{t("출결")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * pageSize, (page + 1) * pageSize).map((r) => (
                <tr key={r.key}>
                  <td>
                    {r.date ? (
                      formatFullDate(r.date, data.preferences.date_era)
                    ) : r.start_at ? (
                      <>
                        {formatFullDate(r.start_at, data.preferences.date_era)}
                        <small>{t("수강 시작")}</small>
                      </>
                    ) : (
                      t("일자 미지정")
                    )}
                  </td>
                  <td>{r.course_name}</td>
                  <td>
                    {r.week === null ? "—" : t("{0}주차", [String(r.week)])}
                    {r.lesson !== null ? t(" / {0}차시", [r.lesson]) : ""}
                  </td>
                  <td>
                    {r.title}
                    {r.source === "item" && r.due_at && (
                      <small>{t("마감")}{" "}{dueText(r.due_at)}</small>
                    )}
                  </td>
                  <td>
                    <span className={`attendance-status ${r.status}`}>
                      {t(labels[r.status] || "미확인")}
                    </span>
                    {r.stale && <small>{t("이전 결과")}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty">
              {!loading && <EmptyDesk/>}
              <CalendarDays size={32} />
              <p>{loading ? t("출결을 불러오는 중") : t(restricted ? "검색 결과 없음" : "출결 기록 없음")}</p>
              {restricted && !loading && <button type="button" onClick={reset}>{t("필터 초기화")}</button>}
            </div>
          )}
        </div>
        {controls}
      </div>
    </section>
  );
}
