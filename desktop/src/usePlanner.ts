import { useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { useCalix } from "./App";
import type { Kind, Planner, PlanActions } from "./plannerData";

export function usePlanner(today: string, refreshOn = true, initialDay?: string) {
  const { data } = useCalix();
  const [plan, setPlan] = useState<Planner>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<Planner | undefined>(undefined);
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
      const rev = ++request.current;
      readInFlight.current = true;
      if (!quiet) {
        setBusy(true);
        setError("");
      }
      try {
        const next = await rpc<Planner>("planner.read", { day: day ?? current.current?.day ?? today });
        if (rev === request.current && active.current) {
          if (
            quiet &&
            current.current &&
            current.current.rev !== next.rev &&
            document.querySelector("dialog[open]")
          )
            return;
          attach(next);
          setError("");
        }
      } catch (e) {
        if (rev === request.current && active.current && (!quiet || !current.current))
          setError((e as Error).message);
      } finally {
        if (rev === request.current && active.current) {
          readInFlight.current = false;
          setBusy(false);
        }
      }
    },
    [workspace, today],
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
      void read(current.current?.day === current.current?.today ? today : undefined, true);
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
    payload: { id: string } | { item: object } | { items: object[] } | { origin: string; wake: string },
  ) {
    if (writing.current || !plan || busy) return null;
    writing.current = true;
    readInFlight.current = false;
    request.current++;
    setBusy(true);
    setError("");
    try {
      const next = await rpc<Planner>(
        "origin" in payload
          ? "planner.wake"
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
    save: (kind, item) => change(kind, { item }),
    remove: (kind, id) => change(kind, { id }),
    busy,
    error,
    clear: () => setError(""),
  };
  return { plan, actions };
}
