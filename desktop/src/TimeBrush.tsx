import { useEffect, useRef, useState, type PointerEvent } from "react";
import { t } from "./i18n";
import { clock, minute, elapsed, paid, formatMinutes, workClock, type Span } from "./workPay";

export function brushTimes(
  from: number,
  to: number,
  start: number,
  snap: number,
): Pick<Span, "start" | "end"> {
  let a = Math.min(from, to),
    b = Math.max(from, to);
  if (a === b) {
    if (b === 1440) a -= snap;
    else b += snap;
  }
  return { start: clock(start + a), end: clock(start + b) };
}
export function TimeBrush({ span, set }: { span: Span; set: (span: Span) => void }) {
  const [night, overnight] = useState(span.start > span.end && span.end !== "00:00");
  const origin = night ? 720 : 0;
  const [snap, step] = useState(15);
  const [preview, show] = useState<Span>();
  const drag = useRef<{ id: number; start: number } | undefined>(undefined);
  const [overLimit, limit] = useState(false);
  useEffect(() => {
    function stop(e: KeyboardEvent) {
      if (e.key === "Escape" && drag.current) {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    }
    window.addEventListener("keydown", stop, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", stop, true);
      window.removeEventListener("blur", cancel);
    };
  }, []);
  const value = preview ?? span;
  const offset = (minute(value.start) + 1440 - origin) % 1440;
  const length = elapsed(value);
  const end = offset + length;
  const valid = workClock(value.start) && workClock(value.end) && length > 0;
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.min(
      1440,
      Math.max(0, Math.round((1440 * (e.clientX - rect.left)) / (snap * rect.width)) * snap),
    );
  };
  const update = (e: PointerEvent<HTMLDivElement>, save = false) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const to = at(e);
    if (Math.abs(d.start - to) >= 1440) {
      limit(true);
      show(undefined);
      if (save) drag.current = undefined;
      return;
    }
    limit(false);
    const next = { ...span, ...brushTimes(d.start, to, origin, snap) };
    if (save) {
      set(next);
      cancel();
    } else show(next);
  };
  function cancel() {
    if (drag.current) {
      drag.current = undefined;
      show(undefined);
      limit(false);
    }
  }
  const stripe = (x: number, w: number) => <span style={{ left: x / 14.4 + "%", width: w / 14.4 + "%" }} />;
  return (
    <div className="wp-brush">
      <div className="wp-inline">
        <strong>
          <bdi dir="ltr">
            {value.start} – {value.end < value.start ? t("익일") + " " : ""}
            {value.end}
          </bdi>
          {valid && paid(value) > 0 && <small>{formatMinutes(paid(value))}</small>}
        </strong>
        <div className="wp-presets">
          <button type="button" aria-pressed={night} onClick={() => overnight(!night)}>
            {t("야간")}
          </button>
          <select
            value={snap}
            aria-label={t("드래그 시간 간격")}
            onChange={(e) => step(Number(e.target.value))}
          >
            {[5, 10, 15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {formatMinutes(n)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div
        className="wp-brush-line"
        dir="ltr"
        role="img"
        aria-label={t("드래그로 출퇴근 시각 선택")}
        onPointerDown={(e) => {
          if (e.isPrimary && e.button === 0) {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, start: at(e) };
            update(e);
          }
        }}
        onPointerMove={(e) => update(e)}
        onPointerUp={(e) => update(e, true)}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      >
        {valid && stripe(offset, Math.min(length, 1440 - offset))}
        {valid && end > 1440 && stripe(0, end - 1440)}
      </div>
      <div className="wp-brush-hours" dir="ltr">
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((n) => (
          <span key={n}>{n === 24 && !night ? "24" : clock(origin + n * 60).slice(0, 2)}</span>
        ))}
      </div>
      <div className="wp-inline">
        {overLimit ? (
          <small className="wp-warn" role="alert">
            {t("근무 시간을 24시간 미만으로 선택하세요.")}
          </small>
        ) : (
          <small>{t("드래그로 출퇴근 시각 선택")}</small>
        )}
        <div className="wp-presets">
          <small>{t("휴게")}</small>
          {[0, 30, 60].map((n) => (
            <button
              key={n}
              type="button"
              disabled={n > 0 && n >= elapsed(span)}
              aria-pressed={span.pause === n}
              onClick={() => set({ ...span, pause: n })}
            >
              {n ? formatMinutes(n) : t("없음")}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
