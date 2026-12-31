import { useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "./bridge";
import type { LedgerChange, LedgerData } from "./ledgerData";
import type { Change, WorkData, WorkSeries, RateKind } from "./workPay";

export type WorkIntent = {
  kind: "add" | "edit" | "remove" | "finish" | "job" | "rate";
  day: string;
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
  const save = async (change: Write) => {
    if (!data || !context || saving.current) return false;
    const rev = ++sequence.current;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await rpc<T>(method + ".change", { context, rev: data.rev, change });
      if (rev !== sequence.current || !next.rev.startsWith(context)) return false;
      setRaw(next);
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
export const useWorkPay = (context?: string) =>
  useLocalBook<WorkData, Change, WorkIntent>("workPay", context);
export const useHousehold = (context?: string) =>
  useLocalBook<LedgerData, LedgerChange, never>("ledger", context);
export type BookStore = ReturnType<typeof useHousehold>;
export type WorkStore = ReturnType<typeof useWorkPay>;
