import { displayMonth, currentDateEra } from "./dateEra";
import { useWeekStart } from "./WeekBeginning";
import { weekColumn, weekOrders } from "./weekOrder";
import { useDayInk, weekdayInk } from "./calendarInk";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePenLine,
  GraduationCap,
  ListChecks,
  Plus,
  Users,
} from "lucide-react";
import { t, locale } from "./i18n";
import { addDays, dateFrom, endOfMonth, formatDate, weekday } from "./plannerData";
import { useDesk } from "./researchController";
import { calendarText } from "./researchIO";
import { dueText, kinds, meetingTypes, nextResearchDates, type Entry, type Kind } from "./researchData";
import { Empty, Small } from "./ResearchParts";

const filters = [
  ["all", "전체"],
  ["meeting", "미팅"],
  ["work", "연구 과제"],
  ["paper", "논문"],
  ["degree", "학위 과정"],
] as const;
type Filter = (typeof filters)[number][0];
const symbols = { meeting: Users, work: ListChecks, paper: BookOpen, degree: GraduationCap };
const group = (kind: Kind) =>
  kind === "paper" || kind === "meeting" ? kind : kind === "project" || kind === "task" ? "work" : "degree";

function stepMonth(day: string, step: number) {
  const date = dateFrom(day.slice(0, 7) + "-01");
  date.setUTCMonth(date.getUTCMonth() + step);
  const month = date.toISOString().slice(0, 7);
  const next = month + day.slice(-3);
  return next > endOfMonth(month) ? endOfMonth(month) : next;
}

function Row({ item }: { item: Entry }) {
  const { jump, plan, edit, projects, today } = useDesk();
  const category = group(item.kind);
  const Icon = symbols[category];
  const label =
    item.kind === "meeting" ? meetingTypes[item.type as keyof typeof meetingTypes] : kinds[item.kind];
  return (
    <div className="lab-meeting" data-category={category} data-done={item.status === "done"}>
      <button className="lab-go" type="button" onClick={() => jump(item)}>
        <small>
          {item.status === "done" ? <Check size={14} /> : <Icon size={14} />}
          {t(label)}
          <time>{item.at || dueText(item.day, today, false)}</time>
        </small>
        <strong>
          {item.title}
          <ArrowUpRight size={13} />
        </strong>
        {!!(item.location || projects.has(item.project)) && (
          <span>{[projects.get(item.project)?.title, item.location].filter(Boolean).join(" / ")}</span>
        )}
      </button>
      <div>
        <Small label="편집" onClick={() => edit(item)}>
          <FilePenLine size={15} />
        </Small>
        <Small label="플래너에 추가" onClick={() => plan(item)}>
          <CalendarPlus size={15} />
        </Small>
      </div>
    </div>
  );
}

export function ResearchCalendar() {
  const { today, entries, stack, projects, edit, exportText } = useDesk();
  const [day, setDay] = useState(today);
  const dateInk = useDayInk(day);
  const [selected, filter] = useState<Filter>("all");
  const [project, assign] = useState("");
  const [activeOnly, toggle] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const month = day.slice(0, 7);
  const date = month + "-01";
  const origin = useWeekStart();
  const offset = weekColumn(weekday(date),origin);
  const first = addDays(date, -offset);
  const language = locale();
  const era = currentDateEra();
  const heading = displayMonth(day);
  const { weekLabels, dates } = useMemo(() => {
    const formatWeek = new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" });
    const length = Math.ceil((offset + Number(endOfMonth(month).slice(-2))) / 7) * 7;
    return {
      weekLabels: Array.from({ length: 7 }, (_, i) => formatWeek.format(dateFrom(addDays(first, i)))),
      dates: Array.from({ length }, (_, i) => {
        const key = addDays(first, i);
        return { key, label: formatDate(key, "long") };
      }),
    };
  }, [date, first, language, month, offset, era]);
  const choice = projects.get(project)?.archived || !projects.has(project) ? "" : project;
  const filtered = useMemo(
    () =>
      entries
        .filter(
          (e) =>
            e.day &&
            e.kind !== "note" &&
            !e.archived &&
            (!choice || e.id === choice || e.project === choice) &&
            (!activeOnly || e.status !== "done") &&
            (selected === "all" || group(e.kind) === selected),
        )
        .sort(
          (a, b) =>
            a.day.localeCompare(b.day) ||
            (a.at || "24:00").localeCompare(b.at || "24:00") ||
            a.title.localeCompare(b.title),
        ),
    [entries, choice, activeOnly, selected],
  );
  const byDay = useMemo(() => {
    const data = new Map<string, Entry[]>();
    for (const entry of filtered) {
      const group = data.get(entry.day);
      if (group) group.push(entry);
      else data.set(entry.day, [entry]);
    }
    return data;
  }, [filtered]);
  const current = byDay.get(day) || [];
  const monthly = useMemo(() => filtered.filter(e => e.day.startsWith(month)), [filtered, month]);
  const focus = (next: string, move = false) => {
    if (next < "1900-01-01" || next > "2200-12-31") return;
    setDay(next);
    if (move)
      requestAnimationFrame(() =>
        grid.current?.querySelector<HTMLButtonElement>('[data-day="' + next + '"]')?.focus(),
      );
  };
  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    const anchor = event.currentTarget.dataset.day || day;
    const offset: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekColumn(weekday(anchor),origin),
      End: 6 - weekColumn(weekday(anchor),origin),
    };
    const target = Object.hasOwn(offset, event.key)
      ? addDays(anchor, offset[event.key])
      : event.key === "PageDown"
        ? stepMonth(anchor, 1)
        : event.key === "PageUp"
          ? stepMonth(anchor, -1)
          : "";
    if (target) {
      event.preventDefault();
      focus(target, true);
    }
  }
  const starts = nextResearchDates(filtered, day);
  function add(kind: "task" | "meeting") {
    if (selected !== "all" && selected !== group(kind)) filter("all");
    edit({ kind, project: choice, day });
  }
  return (
    <>
      <div className="lab-line lab-bar lab-agenda-control">
        <h2>{t("연구 일정")}</h2>
        {projects.size > 0 && (
          <select aria-label={t("연구 과제")} value={choice} onChange={(e) => assign(e.target.value)}>
            <option value="">{t("전체 과제")}</option>
            {Array.from(projects.values())
              .filter((r) => !r.archived)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
          </select>
        )}
        <span className="lab-flex" />
        <button
          type="button"
          disabled={!monthly.length}
          onClick={() => void exportText("ics", calendarText(monthly))}
        >
          <Download size={15} />
          {t("이달 일정 저장")} (.ics)
        </button>
      </div>
      <div className="lab-month">
        <section className="glass lab-month-main">
          <div className="lab-line">
            <h3 aria-live="polite">{heading}</h3>
            <span className="lab-flex" />
            <Small label="이전 달" disabled={month === "1900-01"} onClick={() => focus(stepMonth(day, -1))}>
              <ChevronLeft size={17} />
            </Small>
            <button type="button" onClick={() => focus(today)}>
              {t("오늘")}
            </button>
            <Small label="다음 달" disabled={month === "2200-12"} onClick={() => focus(stepMonth(day, 1))}>
              <ChevronRight size={17} />
            </Small>
          </div>
          <div className="lab-line lab-month-filters">
            {filters
              .filter(([key]) => key !== "degree" || stack.graduate)
              .map(([key, name]) => (
                <button
                  type="button"
                  data-category={key}
                  aria-pressed={selected === key}
                  onClick={() => filter(key)}
                  key={key}
                >
                  {key !== "all" && <i />}
                  {t(name)}
                </button>
              ))}
            <span className="lab-flex" />
            <label className="lab-check">
              <input type="checkbox" checked={activeOnly} onChange={(e) => toggle(e.target.checked)} />
              {t("미완료만")}
            </label>
          </div>
          <div ref={grid} className="lab-dates" role="group" aria-label={heading}>
            {weekLabels.map((label, i) => (
              <span key={i} data-calendar-ink={weekdayInk(weekOrders[origin][i])}>{label}</span>
            ))}
            {dates.map(({ key, label }) => {
              const list = byDay.get(key) || [];
              return (
                <button
                  type="button"
                  key={key}
                  data-day={key}
                  aria-pressed={key === day}
                  data-out={!key.startsWith(month)}
                  aria-current={key === today ? "date" : undefined}
                  disabled={key < "1900-01-01" || key > "2200-12-31"}
                  aria-label={label + ", " + t("일정 {0}건", [list.length])}
                  tabIndex={key === day ? 0 : -1}
                  onClick={() => focus(key)}
                  onKeyDown={navigate}
                >
                  <b data-calendar-ink={dateInk(key)}>{Number(key.slice(-2))}</b>
                  {list.slice(0, 2).map((e) => (
                    <span
                      key={e.id}
                      data-category={group(e.kind)}
                      title={e.title}
                      data-done={e.status === "done"}
                    >
                      <i />
                      {e.at ? e.at + " " : ""}
                      {e.title}
                    </span>
                  ))}
                  {list.length > 2 && <small>+{list.length - 2}</small>}
                </button>
              );
            })}
          </div>
        </section>
        <aside className="glass lab-day">
          <h3 data-calendar-ink={dateInk(day)}>{formatDate(day, "long")}</h3>
          <div className="lab-line">
            <button type="button" className="primary" onClick={() => add("meeting")}>
              <Plus size={15} />
              {t("미팅 추가")}
            </button>
            <button type="button" onClick={() => add("task")}>
              <Plus size={15} />
              {t("할 일 추가")}
            </button>
          </div>
          {current.length ? (
            <div className="lab-day-list">
              {current.map((row) => (
                <Row key={row.id} item={row} />
              ))}
            </div>
          ) : (
            <Empty title="등록된 일정 없음" />
          )}
          {starts.length > 0 && (
            <div className="lab-following">
              <h4>{t("다가오는 일정")}</h4>
              {starts.map((e) => (
                <button type="button" data-category={group(e.kind)} onClick={() => focus(e.day)} key={e.id}>
                  <time>{formatDate(e.day, "small")}</time>
                  <span>{e.title}</span>
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
