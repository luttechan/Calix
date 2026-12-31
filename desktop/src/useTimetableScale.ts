import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export function fitHourSize(available: number, start: number, end: number) {
  // The grid extends before 08:00 and after 19:00 for early and late classes.
  const hours = Math.max(1, (end - start) / 60);
  return Math.max(38, Math.min(64, available / hours));
}

export function useTimetableScale(
  start: number,
  end: number,
  ready = true,
  fixedUnit = 0,
  hasOnline = false,
) {
  const panel = useRef<HTMLElement>(null);
  const [fitUnit, setFitUnit] = useState(64);
  const lastUnit = useRef(64);
  useLayoutEffect(() => {
    const element = panel.current;
    if (!ready || !element || fixedUnit) return;
    const header = element.querySelector(".week-headers");
    const online = element.querySelector(".online-courses");
    const measure = () => {
      const available = element.clientHeight - (header?.clientHeight ?? 0) - (online?.clientHeight ?? 0);
      const next = fitHourSize(available, start, end);
      if (Math.abs(lastUnit.current - next) <= 0.2) return;
      lastUnit.current = next;
      // Commit sizes before this paint. Calling measure during mount would
      // force synchronous layout, deferring state would flash 64px rows.
      flushSync(() => setFitUnit(next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (header) observer.observe(header);
    if (online) observer.observe(online);
    return () => observer.disconnect();
  }, [ready, fixedUnit, hasOnline, start, end]);
  const unit = fixedUnit || fitUnit;
  return { panel, unit, height: ((end - start) / 60) * unit };
}
