import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readPlanner, samePlan, updatePlanner, writeCheckIn, type CheckInBatch } from "./plannerRequests";
import { checkIn } from "./plannerData";
import { t } from "./i18n";
import { useCalix } from "./App";
import type { Alcohol, Kind, Planner, PlanActions, WeeklyReview } from "./plannerData";

export function usePlanner(today: string, refreshOn: boolean | "selected-day" = true, initialDay?: string, seed?: Planner) {
  const { data, notify } = useCalix();
  const [plan, setPlan] = useState<Planner | undefined>(() =>
    seed && data.plannerContext && seed.rev.startsWith(data.plannerContext) && seed.day === today
      ? seed : undefined);
  const seeded = useRef(Boolean(plan));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<Planner | undefined>(plan);
  const failedDay = useRef<string | undefined>(undefined);
  const clearError = useCallback(() => {
    failedDay.current = undefined;
    setError("");
  }, []);
  const quick = useRef<CheckInBatch | undefined>(undefined);
  const writing = useRef(false);
  const readInFlight = useRef(false);
  const request = useRef(0);
  const active = useRef(true);
  const workspace = data.plannerContext;
  const shownDay = plan?.day;
  const attach = useCallback((value: Planner) => {
    if (workspace && !value.rev.startsWith(workspace)) return;
    current.current = value;
    setPlan(value);
  }, [workspace]);
  const read = useCallback(
    async (day?: string, quiet = false) => {
      if (writing.current || (quiet && (readInFlight.current || quick.current))) return;
      const target = day ?? current.current?.day ?? today;
      const rev = ++request.current;
      readInFlight.current = true;
      if (!quiet) {
        setBusy(true);
        clearError();
      }
      try {
        const next = await readPlanner(workspace, target);
        if (rev === request.current && active.current) {
          if (
            quiet &&
            current.current &&
            current.current.rev !== next.rev &&
            document.querySelector("dialog[open]")
          )
            return;
          if (!quiet || !current.current || !samePlan(current.current, next)) attach(next);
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
    [attach, clearError, workspace, today],
  );

  useEffect(() => {
    active.current = true;
    const state = current.current;
    const followToday = state?.day === state?.today;
    const selected = refreshOn === "selected-day" || !state ? initialDay : followToday ? today : state.day;
    if (refreshOn === "selected-day" && !selected) {
      // Today's view shares the home widgets' read and event subscriptions.
      if (state) {
        current.current = undefined;
        setPlan(undefined);
      }
      clearError();
      setBusy(false);
      return;
    }
    // Keep the entry date stable while an editor is open across midnight.
    if (!seeded.current && (!state || !document.querySelector("dialog[open]"))) void read(selected);
    seeded.current = false;
    const stop = () => {
      active.current = false;
      request.current++;
      readInFlight.current = false;
    };
    if (!refreshOn) return stop;
    // A timer can finish while the user is changing days or editing a record.
    // Wait for that operation and refresh the selected day, not the previous one.
    let pending = false;
    let retry: number | undefined;
    let dialogWatch: MutationObserver | undefined;
    const refresh = () => {
      if (!active.current || document.hidden) return;
      // Fullscreen exams and quick entry close after the completion event.
      // A detached dialog doesn't bubble its close event to the document.
      const dialog = document.querySelector("dialog[open]");
      if (dialog) {
        // A long editing session should not wake the planner four times a second.
        if (pending && !dialogWatch) {
          dialogWatch = new MutationObserver(() => {
            if (dialog.isConnected && dialog.hasAttribute("open")) return;
            dialogWatch?.disconnect();
            dialogWatch = undefined;
            if (pending) refresh();
          });
          dialogWatch.observe(dialog, {attributes: true, attributeFilter: ["open"]});
          for (let p = dialog.parentNode; p; p = p.parentNode) dialogWatch.observe(p, {childList: true});
        }
        return;
      }
      if (writing.current || quick.current || readInFlight.current) {
        if (pending && retry === undefined)
          retry = window.setTimeout(() => { retry = undefined; if (pending) refresh(); }, 250);
        return;
      }
      pending = false;
      const visible = current.current;
      void read(refreshOn === "selected-day" ? selected :
        visible ? (visible.day === visible.today ? today : visible.day) : failedDay.current, true);
    };
    const afterLog = () => { pending = true; refresh(); };
    const resume = () => { if (pending) refresh(); };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("calix:quick-logged", afterLog);
    window.addEventListener("calix:focus-rewards-changed", afterLog);
    document.addEventListener("visibilitychange", resume);
    return () => {
      stop();
      dialogWatch?.disconnect();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.clearTimeout(retry);
      window.removeEventListener("calix:quick-logged", afterLog);
      window.removeEventListener("calix:focus-rewards-changed", afterLog);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [read, today, refreshOn, initialDay, clearError]);
  const change = useCallback(async (
    kind: Kind,
    payload: { id: string } | { item: object } | { items: object[] } | { monday: string; reflection: WeeklyReview; items: object[] } | { origin: string; wake: string },
  ) => {
    if (writing.current || !shownDay || busy) return null;
    writing.current = true;
    readInFlight.current = false;
    request.current++;
    setBusy(true);
    clearError();
    try {
      const prior = quick.current;
      if (prior) {
        await prior.done;
        if (prior.failed) throw prior.failed;
      }
      const base = current.current;
      if (!base || base.day !== shownDay || !active.current) return null;
      const next = await updatePlanner(base,
        "origin" in payload
          ? "planner.wake"
          : "reflection" in payload
            ? "planner.review"
          : "items" in payload
            ? "planner.schedule"
            : "item" in payload
              ? "planner.save"
              : "planner.delete",
        { kind, ...payload },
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
  }, [attach, busy, clearError, shownDay]);
  const tap = useCallback((change: { habit: string } | { delta: 1 | -1 } | { alcohol: Alcohol }) => {
    const base = current.current;
    if (writing.current || busy || !base || base.day !== shownDay || base.day > base.today) return;
    const row = checkIn(base);
    const value = (quick.current?.value ?? row.water) + ("delta" in change ? change.delta : 0);
    if (value < 0 || value > 99) return;
    const pending = quick.current?.alcohol ?? row.alcohol;
    if ("alcohol" in change && pending === change.alcohol) return quick.current;
    const alcohol = "alcohol" in change ? change.alcohol : quick.current?.alcohol;
    let checks = quick.current?.checks ?? row.checks;
    if ("habit" in change) {
      const id = change.habit;
      checks = checks.includes(id) ? checks.filter(item => item !== id) : [...checks, id];
      // The garden and the daily card must show the same selection immediately.
      // Keep current.current on the last acknowledged revision.
      setPlan({ ...base, journal: { ...base.journal, [base.day]: { ...row, checks } } });
    }
    if (quick.current) {
      quick.current.value = value;
      quick.current.checks = checks;
      quick.current.alcohol = alcohol;
    } else {
      request.current++;
      readInFlight.current = false;
      clearError();
      quick.current = writeCheckIn(base, { value, checks, alcohol }, (confirmed, failure) => {
        quick.current = undefined;
        if (!active.current) return;
        attach(confirmed);
        if (failure) {
          const message = failure.message || t("저장하지 못했습니다.");
          setError(message);
          notify(message, true);
        }
      });
    }
    return quick.current;
  }, [attach, busy, clearError, notify, shownDay]);

  // Handlers read the latest confirmed revision through current.current.
  const actions = useMemo<PlanActions>(() => ({
    read,
    setAlcohol: alcohol => tap({ alcohol }),
    water: delta => tap({ delta }),
    toggleHabit: habit => { tap({ habit }); },
    wake: (origin, wake) => change("day", { origin, wake }),
    schedule: (items) => change("block", { items }),
    review: (monday, reflection, items) => change("day", { monday, reflection, items }),
    save: (kind, item) => change(kind, { item }),
    remove: (kind, id) => change(kind, { id }),
    busy,
    error,
    clear: clearError,
    retry: () => read(failedDay.current),
  }), [read, tap, change, busy, error, clearError]);
  return { plan, actions };
}
