import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { t } from "./i18n";
import { addDays, formatDate, weekday } from "./plannerData";
import { weekOrders } from "./weekOrder";
import { useWeekStart } from "./WeekBeginning";
import { HolidayDates, useDayInk, weekdayInk } from "./calendarInk";
import { monthGrid, shiftMonth, weekdays } from "./dates";
import { displayMonth } from "./dateEra";
import {
  firstDay,
  lastDay,
  formatMinutes,
  maxRepeatDays,
  shiftLabel,
  shiftTags,
  shiftTag,
  shiftsByTag,
  type Shift,
  type Job,
} from "./workPay";
import { firstWorkMonth, lastWorkMonth, selectKeys, totalTime, workDays } from "./workBatch";

export type WorkMonthProps = {
  month: string;
  today: string;
  go: (month: string) => void;
  rows: Map<string, Shift[]>;
  owners: Map<string, Job>;
  value: ReadonlySet<string>;
  setValue: (value: Set<string>) => void;
  edit?: boolean;
  disabled?: boolean;
  compact?: boolean;
  quick?: (date: string, active: Shift[]) => void;
};
type Drag = { id: number; start: string; end: string; initial: ReadonlySet<string>; check: boolean };

export function WorkMonth({
  month,
  today,
  go,
  rows,
  owners,
  value,
  setValue,
  edit = false,
  compact = false,
  disabled = false,
  quick,
}: WorkMonthProps) {
  const start = useWeekStart(),
    order = weekOrders[start],
    ink = useDayInk(month),
    holidays = useContext(HolidayDates);
  const days = useMemo(() => {
    const grid = monthGrid(month, start);
    return grid.slice(0, grid[35].startsWith(month) ? 42 : 35);
  }, [month, start]);
  const current = days.filter((d) => d.startsWith(month));
  const [hint, message] = useState("");
  const [focus, place] = useState(today);
  const target = focus.startsWith(month) ? focus : today.startsWith(month) ? today : current[0];
  const grid = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ date: string; initial: ReadonlySet<string>; check: boolean } | undefined>(
    undefined,
  );
  const drag = useRef<Drag | undefined>(undefined);
  const external = useRef(value);
  useEffect(() => {
    if (
      external.current !== value &&
      (value.size !== external.current.size || [...value].some((id) => !external.current.has(id)))
    )
      anchor.current = undefined;
    external.current = value;
  }, [value]);
  const [preview, paint] = useState<Set<string>>();
  const selected = preview ?? value;
  const keyList = (dates: string[]) =>
    dates.flatMap((day) => (edit ? (rows.get(day) ?? []).map((r) => r.id) : [day]));
  const update = (next: Set<string>) => {
    if (!edit && next.size > maxRepeatDays) {
      message(t("한 번에 3,660일까지 선택할 수 있습니다."));
      return;
    }
    message("");
    external.current = next;
    setValue(next);
  };
  function preset(dates: string[], check?: boolean) {
    anchor.current = undefined;
    update(selectKeys(value, keyList(dates), check));
  }
  function first(date: string, extend: boolean) {
    if (!extend || !anchor.current) {
      const keys = keyList([date]);
      anchor.current = { date, initial: value, check: !keys.length || keys.some((k) => !value.has(k)) };
    }
    return anchor.current;
  }
  function paintRange(initial: ReadonlySet<string>, a: string, b: string, check: boolean) {
    const days = workDays(a, b);
    if (!days.length) {
      return new Set(initial);
    }
    return selectKeys(initial, keyList(days), check);
  }
  function at(node: EventTarget | null) {
    if (!(node instanceof Element)) return;
    const el = node.closest<HTMLElement>("[data-wp-day]");
    const day = el?.dataset.wpDay;
    return el && grid.current?.contains(el) && day && day >= firstDay && day <= lastDay ? day : undefined;
  }
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0 || !e.isPrimary || drag.current) return;
    const day = at(e.target);
    if (!day) return;
    e.preventDefault();
    const { date, initial, check } = first(day, e.shiftKey);
    place(day);
    grid.current
      ?.querySelector<HTMLButtonElement>('[data-wp-day="' + day + '"]')
      ?.focus({ preventScroll: true });
    drag.current = { id: e.pointerId, start: date, end: day, initial, check };
    e.currentTarget.setPointerCapture(e.pointerId);
    paint(paintRange(initial, date, day, check));
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>, commit: boolean) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const day = at(document.elementFromPoint(e.clientX, e.clientY)) ?? d.end;
    if (day === d.end && !commit) return;
    d.end = day;
    const next = paintRange(d.initial, d.start, day, d.check);
    if (commit) {
      drag.current = undefined;
      paint(undefined);
      if (!disabled) update(next);
    } else paint(next);
  }
  function cancel() {
    if (drag.current) {
      drag.current = undefined;
      anchor.current = undefined;
      paint(undefined);
    }
  }
  useEffect(() => {
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, []);
  function moveTo(day: string) {
    if (day < firstDay || day > lastDay) return;
    place(day);
    if (!day.startsWith(month)) go(day.slice(0, 7));
    requestAnimationFrame(() =>
      grid.current
        ?.querySelector<HTMLButtonElement>('[data-wp-day="' + day + '"]')
        ?.focus({ preventScroll: true }),
    );
  }
  function key(e: KeyboardEvent<HTMLButtonElement>, day: string) {
    if (e.key === "Escape" && drag.current) {
      e.stopPropagation();
      e.preventDefault();
      cancel();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || disabled) return;
    const left = getComputedStyle(e.currentTarget).direction === "rtl" ? 1 : -1;
    const col = (order as readonly number[]).indexOf(weekday(day));
    const step: Record<string, number> = {
      ArrowRight: -left,
      ArrowLeft: left,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -col,
      End: 6 - col,
    };
    let next: string;
    if (e.key === "PageUp" || e.key === "PageDown") {
      const m = shiftMonth(day.slice(0, 7), e.key === "PageUp" ? -1 : 1);
      next = m + day.slice(7);
      if (!new Date(next).toISOString().startsWith(next)) next = addDays(shiftMonth(m, 1) + "-01", -1);
    } else if (e.key in step) next = addDays(day, step[e.key]);
    else return;
    e.preventDefault();
    if (next < firstDay || next > lastDay) return;
    if (e.shiftKey) {
      const a = first(day, true);
      update(paintRange(a.initial, a.date, next, a.check));
    } else anchor.current = undefined;
    moveTo(next);
  }
  function changeMonth(m: string) {
    cancel();
    go(m);
  }
  const quickSet = (label: string, dates: string[], check?: boolean) => (
    <button type="button" disabled={disabled || !keyList(dates).length} onClick={() => preset(dates, check)}>
      {t(label)}
    </button>
  );
  const all = keyList(current);
  const monthSelected = all.filter((k) => value.has(k)).length;
  return (
    <div className="wp-board" data-compact={compact} data-edit={edit}>
      <div className="wp-board-top">
        <div className="wp-nav">
          <button
            className="icon-button"
            type="button"
            aria-label={t("근무 달력 이전 달")}
            disabled={disabled || month <= firstWorkMonth}
            onClick={() => changeMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={17} />
          </button>
          <strong aria-live="polite">{displayMonth(month)}</strong>
          <button
            className="icon-button"
            type="button"
            aria-label={t("근무 달력 다음 달")}
            disabled={disabled || month >= lastWorkMonth}
            onClick={() => changeMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={17} />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              changeMonth(today.slice(0, 7));
              moveTo(today);
            }}
          >
            {t("오늘")}
          </button>
        </div>
        <div className="wp-presets">
          {quickSet(all.length && monthSelected === all.length ? "이달 해제" : "이달 전체", current)}
          {quickSet(
            "평일",
            current.filter((d) => weekday(d) < 5),
          )}
          {quickSet(
            "주말",
            current.filter((d) => weekday(d) >= 5),
          )}
        </div>
      </div>
      <div className="wp-day-labels">
        {order.map((i) => {
          const matches = current.filter((d) => weekday(d) === i);
          const label = t("이달 {0}요일 선택", [t(weekdays[i])]);
          return (
            <button
              key={i}
              type="button"
              disabled={disabled || !keyList(matches).length}
              data-calendar-ink={weekdayInk(i)}
              title={label}
              aria-label={label}
              onClick={() => preset(matches)}
            >
              {t(weekdays[i])}
            </button>
          );
        })}
      </div>
      <div
        ref={grid}
        className="wp-grid"
        role="group"
        aria-label={t(edit ? "수정할 근무 선택" : "근무일 선택")}
        onPointerDown={pointerDown}
        onPointerMove={(e) => pointerMove(e, false)}
        onPointerUp={(e) => pointerMove(e, true)}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
      >
        {days.map((day) => {
          const items = rows.get(day) ?? [],
            keys = keyList([day]);
          const count = keys.filter((k) => selected.has(k)).length;
          const single = items.length === 1 ? items[0] : undefined;
          const bands = shiftsByTag(items, owners);
          const done = items.filter((i) => !i.reason && i.done).length;
          const state = items.length
            ? items[0].reason
              ? "removed"
              : done === items.length
                ? "done"
                : done
                  ? "mixed"
                  : "planned"
            : undefined;
          const legend = items.map((i) =>
            [
              owners.get(i.job)?.name,
              shiftLabel(i),
              i.reason ? t("제외") : t(i.done ? "완료" : "예정"),
              t(shiftTags[shiftTag(i, owners.get(i.job))]),
              i.overtime ? t("연장") : "",
            ]
              .filter(Boolean)
              .join(" "),
          );
          const label = [
            formatDate(day, "long"),
            holidays[day],
            ...legend,
            items.length && formatMinutes(totalTime(items)),
          ]
            .filter(Boolean)
            .join("\n");
          const outside = day < firstDay || day > lastDay;
          return (
            <button
              type="button"
              key={day}
              data-wp-day={day}
              tabIndex={day === target ? 0 : -1}
              data-outside={!day.startsWith(month)}
              disabled={disabled || outside}
              aria-pressed={count === 0 ? false : count === keys.length ? true : "mixed"}
              aria-current={day === today ? "date" : undefined}
              aria-label={label}
              title={label}
              data-state={state}
              data-empty={edit && !items.length}
              data-overnight={(single && shiftLabel(single).includes("익일")) || undefined}
              onKeyDown={(e) => key(e, day)}
              onClick={(e) => {
                if (e.detail === 0 && !disabled) {
                  const a = first(day, e.shiftKey);
                  update(paintRange(a.initial, a.date, day, a.check));
                }
              }}
              onContextMenu={(e) => {
                if (quick && !disabled) {
                  e.preventDefault();
                  cancel();
                  quick(day, items);
                }
              }}
            >
              <span className="wp-day-line">
                <b data-calendar-ink={ink(day)}>{Number(day.slice(-2))}</b>
                {!!count ? (
                  <span className="wp-mark">
                    {count === keys.length ? <Check size={12} strokeWidth={3} /> : "–"}
                  </span>
                ) : items.length > 1 ? (
                  <span className="wp-n">{t("{0}건", [items.length])}</span>
                ) : holidays[day] && !compact ? (
                  <small>{holidays[day]}</small>
                ) : single && !compact ? (
                  <span className="wp-duty" data-duty={bands[0].tag}>
                    {t(shiftTags[bands[0].tag])}
                  </span>
                ) : null}
              </span>
              {!!items.length && (
                <span className="wp-hours">
                  <span className="wp-dots" aria-hidden="true">
                    {bands.map(({ tag }) => (
                      <i key={tag} data-duty={tag} />
                    ))}
                  </span>
                  {single && (
                    <bdi dir="ltr" className="wp-span-time">
                      {shiftLabel(single)}
                    </bdi>
                  )}
                  <bdi className={single ? "wp-short-time" : ""}>{formatMinutes(totalTime(items))}</bdi>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="wp-board-bottom">
        <span className="wp-key">{edit ? t("드래그로 여러 건 선택") : t("근무일을 드래그하세요")}</span>
        {!edit && (
          <div className="wp-presets">
            {quickSet(
              "공휴일 제외",
              current.filter((d) => ink(d) === "holiday" && value.has(d)),
              false,
            )}
            {quickSet(
              "근무일 제외",
              current.filter((d) => rows.has(d) && value.has(d)),
              false,
            )}
          </div>
        )}
        {value.size > 0 && (
          <button
            type="button"
            className="wp-clear"
            disabled={disabled}
            onClick={() => {
              cancel();
              anchor.current = undefined;
              update(new Set());
            }}
          >
            <X size={14} />
            {t("선택 해제")}
          </button>
        )}
      </div>
      {hint && (
        <span className="wp-warn" role="alert">
          {hint}
        </span>
      )}
    </div>
  );
}
