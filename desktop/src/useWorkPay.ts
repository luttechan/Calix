import { useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "./bridge";
import type { LedgerChange, LedgerData } from "./ledgerData";
import type { Change, Shift, WorkData, WorkSeries, RateKind } from "./workPay";

export type WorkIntent = {
  kind: "add" | "edit" | "remove" | "finish" | "job" | "rate" | "batch";
  batch?: { action: "remove" | "edit" | "reset"; ids: string[]; rev: string; scope: string };
  day: string;
  days?: string[];
  copyOf?: string;
  record?: boolean;
  job?: string;
  shift?: string;
  series?: WorkSeries;
  scale?: RateKind;
  calculator?: boolean;
  scholarship?: boolean;
};
function useLocalBook<T extends { rev: string }, Write, Intent>(
  method: "workPay" | "ledger",
  context?: string,
) {
  const [raw, setRaw] = useState<T>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [generation, reset] = useState(0);
  const [intent, setIntent] = useState<Intent>();
  const sequence = useRef(0);
  const saving = useRef(false);
  const data = context && raw?.rev.startsWith(context) ? raw : undefined;
  const retry = useCallback(async () => {
    if (!context || saving.current) return;
    const rev = ++sequence.current;
    setError("");
    try {
      const next = await rpc<T>(method + ".read", { context });
      if (rev === sequence.current && next.rev.startsWith(context)) {
        setRaw(next);
        reset((g) => g + 1);
      }
    } catch (err) {
      if (rev === sequence.current) setError((err as Error).message);
    }
  }, [method, context]);
  useEffect(() => {
    setRaw(undefined);
    setIntent(undefined);
    saving.current = false;
    setBusy(false);
    void retry();
    return () => {
      sequence.current++;
    };
  }, [retry]);
  const save = async (change: Write, committed?: (data: T) => void) => {
    if (!data || !context || saving.current) return false;
    const rev = ++sequence.current;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await rpc<T>(method + ".change", { context, rev: data.rev, change });
      if (rev !== sequence.current || !next.rev.startsWith(context)) return false;
      setRaw(next);
      committed?.(next);
      return true;
    } catch (err) {
      if (rev === sequence.current) setError((err as Error).message);
      return false;
    } finally {
      if (rev === sequence.current) {
        saving.current = false;
        setBusy(false);
      }
    }
  };
  const open = (value: Intent) => {
    if (saving.current) return;
    if (data) setError("");
    setIntent(value);
  };
  const close = () => {
    if (saving.current) return;
    if (data) setError("");
    setIntent(undefined);
  };
  return {
    data,
    generation,
    error: !context ? "사용자 정보를 다시 불러오세요." : error,
    busy,
    save,
    retry,
    intent,
    open,
    close,
  };
}
export function useWorkPay(context?: string) {
  const book = useLocalBook<WorkData, Change, WorkIntent>("workPay", context);
  const [last, remember] = useState<{ scope: string; generation: number; before: Shift[]; label: string }>();
  const previous = last?.scope === context && book.generation === last?.generation ? last : undefined;
  useEffect(() => remember(undefined), [context, book.generation]);
  const save = async (change: Change) => {
    if (!book.data || !context) return false;
    const rows =
      "editShifts" in change
        ? change.editShifts
        : "addShifts" in change
          ? change.addShifts
          : "shifts" in change
            ? change.shifts
            : [];
    if (!(await book.save(change))) return false;
    if (!rows.length) remember(undefined);
    else {
      const existing = new Map(book.data.shifts.map((r) => [r.id, r]));
      const before = rows.map((s) => existing.get(s.id) ?? { ...s, reason: "deleted" as const });
      const label = rows.every((s) => s.reason)
        ? "근무 {0}건 제외"
        : before.every((s) => s.reason) && rows.every((s) => existing.has(s.id))
          ? "근무 {0}건 복구"
          : "근무 {0}건 저장";
      remember({ scope: context, generation: book.generation, before, label });
    }
    return true;
  };
  async function undo() {
    if (!previous || book.intent || book.busy) return;
    if (await book.save({ editShifts: previous.before })) remember(undefined);
  }
  return { ...book, save, undo, previous, dismiss: () => remember(undefined) };
}
export const useHousehold = (context?: string) =>
  useLocalBook<LedgerData, LedgerChange, never>("ledger", context);
export type BookStore = ReturnType<typeof useHousehold>;
export type WorkStore = ReturnType<typeof useWorkPay>;
