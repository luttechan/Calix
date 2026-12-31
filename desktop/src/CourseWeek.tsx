import { Clock3 } from "lucide-react";
import { Classroom } from "./CourseLabels";
import { courseText } from "./catalogPlan";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { weekdayInk } from "./calendarInk";
import { courseArea, type CourseTopic } from "./catalogDesk";
import { weekdays } from "./dates";
import { slotAt, type TimetableSeed } from "./deskData";
import { isolateLtr, t } from "./i18n";
import { sessionLanes } from "./planningState";
import {
  norm,
  type Candidate,
  type Registered,
  type Sheet,
} from "./enrollment";

const minutes = (value: string) => +value.slice(0, 2) * 60 + +value.slice(3, 5);

type Props = {
  doc: Sheet;
  term: string;
  rows: Candidate[];
  live: Registered[];
  kept: Set<string>;
  preview?: Candidate;
  previewTopic?: CourseTopic;
  selected?: string;
  pick: (row: Candidate) => void;
  create?: (slot: TimetableSeed) => void;
};

export function CourseWeek({
  doc,
  term,
  live,
  rows,
  kept,
  preview,
  previewTopic,
  selected,
  pick,
  create,
}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const [hint, point] = useState<number>();
  const [showWeekend, weekend] = useState(false);
  const { blocks, start, end, days, lanes } = useMemo(() => {
    const existing = live.filter(
      (s) =>
        !s.is_online &&
        !rows.some((r) => kept.has(r.id) && norm(r.title) === norm(s.title)),
    );
    const blocks = [
      ...existing.map((s) => ({
        ...s,
        row: undefined as Candidate | undefined,
        topic: "live",
        tentative: false,
      })),
      ...(preview ? [...rows, preview] : rows).flatMap((row) =>
        row.slots.map((slot) => ({
          title: row.title,
          row,
          day: slot.day,
          start_time: slot.start,
          end_time: slot.end,
          room: slot.room,
          professor: row.professor,
          is_online: 0,
          topic:
            row === preview && previewTopic
              ? previewTopic
              : courseArea(row, doc, term).topic,
          tentative: row === preview,
        })),
      ),
    ].map((b, id) => ({ ...b, id, course_id: 0, semester: term, color: "" }));
    return {
      blocks,
      start: Math.min(
        9,
        ...blocks.map((b) => Math.floor(minutes(b.start_time) / 60)),
      ),
      end: Math.max(
        18,
        ...blocks.map((b) => Math.ceil(minutes(b.end_time) / 60)),
      ),
      days: showWeekend || blocks.some((b) => b.day >= 5) ? 7 : 5,
      lanes: sessionLanes(blocks, 34),
    };
  }, [rows, live, kept, preview, doc, term, showWeekend, previewTopic]);

  useLayoutEffect(() => {
    const pane = viewport.current,
      slot = pane?.querySelector<HTMLElement>("[data-chosen]");
    if (!pane || !slot) return;
    const reveal = () => {
      const outer = pane.getBoundingClientRect(),
        inner = slot.getBoundingClientRect();
      if (inner.top < outer.top + 30 || inner.bottom > outer.bottom - 4)
        pane.scrollTop +=
          inner.top -
          outer.top -
          Math.max(34, (outer.height - inner.height) / 2);
      if (inner.left < outer.left || inner.right > outer.right)
        pane.scrollLeft +=
          inner.left - outer.left - (outer.width - inner.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [selected, preview?.id, days, start, end]);
  const callout =
    hint ?? blocks.find((b) => b.row && b.row.id === selected)?.id;
  const span = end - start;
  return (
    <div
      className="cd-week"
      ref={viewport}
      role="region"
      tabIndex={0}
      aria-label={t("주간 미리보기")}
    >
      <div
        className="cd-grid"
        style={{ "--cd-days": days, "--cd-hours": span } as CSSProperties}
      >
        <div className="cd-days">
          <button
            type="button"
            disabled={blocks.some((b) => b.day >= 5)}
            aria-pressed={days === 7}
            title={t("주말 표시")}
            aria-label={t("주말 표시")}
            onClick={() => weekend(!showWeekend)}
          >
            {t("{0}일", [days])}
          </button>
          {weekdays.slice(0, days).map((d, i) => (
            <span key={d} data-calendar-ink={weekdayInk(i)}>
              {t(d)}
            </span>
          ))}
        </div>
        <div className="cd-body">
          <div className="cd-axis">
            {Array.from({ length: span }, (_, k) => (
              <span key={k}>{String(start + k).padStart(2, "0")}</span>
            ))}
          </div>
          <div className="cd-slots">
            {weekdays.slice(0, days).map((d, i) => (
              <div
                key={d}
                className="cd-day"
                onDoubleClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const slot = slotAt(
                    i,
                    e.clientY - rect.top,
                    rect.height / span,
                    start * 60,
                    end * 60,
                  );
                  if (slot) create?.(slot);
                }}
              />
            ))}
            {blocks.map((b) => {
              const { lane, count } = lanes.get(b.id)!;
              const pos = (b.day + lane / count) / days;
              const width = 1 / (days * count);
              const duration = minutes(b.end_time) - minutes(b.start_time);
              const range = b.start_time + "–" + b.end_time;
              const label = [
                b.title,
                b.row?.section && t("{0}분반", [b.row.section]),
                t(weekdays[b.day]),
                isolateLtr(range),
                b.professor,
                b.room,
                b.row?.memo,
              ]
                .filter(Boolean)
                .join(" / ");
              const active = !!b.row && b.row.id === selected;
              return (
                <div
                  key={(b.row?.id ?? b.title) + "-" + b.id}
                  data-chosen={active || undefined}
                  data-topic={b.topic}
                  className="cd-cell"
                  data-preview={b.tentative || undefined}
                  data-hint={callout === b.id || undefined}
                  onMouseEnter={() => point(b.id)}
                  onMouseLeave={() => point(undefined)}
                  style={{
                    insetInlineStart: pos * 100 + "%",
                    width: width * 100 + "%",
                    top:
                      ((minutes(b.start_time) - 60 * start) / (60 * span)) *
                        100 +
                      "%",
                    height: (duration / (60 * span)) * 100 + "%",
                  }}
                >
                  <button
                    type="button"
                    className="cd-slot"
                    data-short={duration < 70 || undefined}
                    onFocus={() => point(b.id)}
                    onBlur={() => point(undefined)}
                    aria-label={label}
                    aria-pressed={b.row ? active : undefined}
                    aria-disabled={!b.row || b.tentative || undefined}
                    onClick={() => {
                      if (b.row && !b.tentative) pick(b.row);
                    }}
                  >
                    <b>{b.title}</b>
                    {duration >= 100 &&
                      b.row &&
                      courseText(b.row).department && (
                        <span className="cd-department">
                          {courseText(b.row).department}
                        </span>
                      )}
                    {duration >= 70 && <span className="cd-hour" dir="ltr">{range}</span>}
                    {duration >= 105 &&
                      (b.room ? (
                        <Classroom room={b.room} />
                      ) : (
                        <span className="cd-teacher">{b.professor}</span>
                      ))}
                  </button>
                  {callout === b.id && (
                    <span
                      className="cd-range"
                      data-left={pos + width / 2 > 0.5 || undefined}
                    >
                      <span>
                        <Clock3 aria-hidden size={13} />
                        {t(weekdays[b.day])} <bdi dir="ltr">{range}</bdi>
                      </span>
                      <Classroom room={b.room} />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
