import { useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { useCalix } from "./App";
import type { Kind, Planner, PlanActions, WeeklyReview } from "./plannerData";

export function usePlanner(today: string, refreshOn = true, initialDay?: string) {
  const { data } = useCalix();
  const [plan, setPlan] = useState<Planner>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<Planner | undefined>(undefined);
  const failedDay = useRef<string | undefined>(undefined);
  const clearError = useCallback(() => {
    failedDay.current = undefined;
    setError("");
  }, []);
  const writing = useRef(false);
  const readInFlight = useRef(false);
  const request = useRef(0);
  const active = useRef(true);
  const workspace = data.plannerContext;
  const attach = (value: Planner) => {
    if (workspace && !value.rev.startsWith(workspace)) return;
    current.current = value;
    setPlan(value);
  };
  const read = useCallback(
    async (day?: string, quiet = false) => {
      if (writing.current || (quiet && readInFlight.current)) return;
      const target = day ?? current.current?.day ?? today;
      const rev = ++request.current;
      readInFlight.current = true;
      if (!quiet) {
        setBusy(true);
        clearError();
      }
      try {
        const next = await rpc<Planner>("planner.read", { day: target });
        if (rev === request.current && active.current) {
          if (
            quiet &&
            current.current &&
            current.current.rev !== next.rev &&
            document.querySelector("dialog[open]")
          )
            return;
          attach(next);
          // Refreshing the visible day must not dismiss a different day's failed request.
          if (!quiet || failedDay.current === target) clearError();
        }
      } catch (e) {
        if (rev === request.current && active.current && (!quiet || !current.current)) {
          failedDay.current = target;
          setError((e as Error).message);
        }
      } finally {
        if (rev === request.current && active.current) {
          readInFlight.current = false;
          setBusy(false);
        }
      }
    },
    [clearError, workspace, today],
  );

  useEffect(() => {
    active.current = true;
    const state = current.current;
    const followToday = state?.day === state?.today;
    const selected = !state ? initialDay : followToday ? today : state.day;
    // Keep the entry date stable while an editor is open across midnight.
    if (!state || !document.querySelector("dialog[open]")) void read(selected);
    // A timer can finish while the user is changing days or editing a record.
    // Wait for that operation and refresh the selected day, not the previous one.
    let pending = false;
    let retry: number | undefined;
    const refresh = () => {
      if (!refreshOn || document.hidden) return;
      // Fullscreen exams and quick entry close after the completion event.
      // A detached dialog doesn't bubble its close event to the document.
      if (writing.current || readInFlight.current || document.querySelector("dialog[open]")) {
        if (pending && retry === undefined)
          retry = window.setTimeout(() => { retry = undefined; if (pending) refresh(); }, 250);
        return;
      }
      pending = false;
      const visible = current.current;
      void read(visible ? (visible.day === visible.today ? today : visible.day) : failedDay.current, true);
    };
    const afterLog = () => { pending = true; refresh(); };
    const resume = () => { if (pending) refresh(); };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("calix:quick-logged", afterLog);
    window.addEventListener("calix:focus-rewards-changed", afterLog);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active.current = false;
      request.current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.clearTimeout(retry);
      window.removeEventListener("calix:quick-logged", afterLog);
      window.removeEventListener("calix:focus-rewards-changed", afterLog);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [read, today, refreshOn, initialDay]);
  async function change(
    kind: Kind,
    payload: { id: string } | { item: object } | { items: object[] } | { monday: string; reflection: WeeklyReview; items: object[] } | { origin: string; wake: string },
  ) {
    if (writing.current || !plan || busy) return null;
    writing.current = true;
    readInFlight.current = false;
    request.current++;
    setBusy(true);
    clearError();
    try {
      const next = await rpc<Planner>(
        "origin" in payload
          ? "planner.wake"
          : "reflection" in payload
            ? "planner.review"
          : "items" in payload
            ? "planner.schedule"
            : "item" in payload
              ? "planner.save"
              : "planner.delete",
        { kind, rev: plan.rev, day: plan.day, ...payload },
      );
      if (!active.current) return null;
      attach(next);
      return next;
    } catch (e) {
      if (active.current) setError((e as Error).message || t("저장하지 못했습니다."));
      return null;
    } finally {
      writing.current = false;
      if (active.current) setBusy(false);
    }
  }
  const actions: PlanActions = {
    read,
    wake: (origin, wake) => change("day", { origin, wake }),
    schedule: (items) => change("block", { items }),
    review: (monday, reflection, items) => change("day", { monday, reflection, items }),
    save: (kind, item) => change(kind, { item }),
    remove: (kind, id) => change(kind, { id }),
    busy,
    error,
    clear: clearError,
    retry: () => read(failedDay.current),
  };
  return { plan, actions };
}
