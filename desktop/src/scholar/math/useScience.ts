import { useEffect, useRef, useState } from "react";
import { primeWorker, scholarLocale, tx } from "../labels";
import type { Job, Outcome, Request } from "./scienceJob";

// A new keystroke invalidates the old result immediately. Reuse an idle
// worker, but cancel a costly earlier integration instead of queuing input.
export function useScience<T extends Request>(query: T | null) {
  const worker = useRef<Worker | null>(null);
  const key = query ? JSON.stringify(query) : "";
  const language = scholarLocale();
  const [last, save] = useState<{ key: string; lang: string; result: Outcome<Job<T>> }>();
  useEffect(() => {
    return () => {
      worker.current?.terminate();
      worker.current = null;
    };
  }, [language]);
  useEffect(() => {
    if (!key) return;
    let busy = false,
      stopped = false,
      timeout = 0;
    function stop() {
      worker.current?.terminate();
      worker.current = null;
      busy = false;
    }
    function done(result: Outcome<Job<T>>) {
      if (stopped) return;
      window.clearTimeout(timeout);
      busy = false;
      save({ key, lang: language, result });
    }
    function failure() {
      if (stopped) return;
      stop();
      done({ ok: false, error: tx("계산을 완료하지 못했습니다. 수식을 나누어 입력하세요.") });
    }
    const timer = window.setTimeout(() => {
      try {
        if (!worker.current) {
          worker.current = new Worker(new URL("./science.worker.ts", import.meta.url), {
            type: "module",
          });
          primeWorker(worker.current);
        }
        worker.current.onmessage = (ev) => done(ev.data);
        worker.current.onerror = failure;
        worker.current.onmessageerror = failure;
        timeout = window.setTimeout(failure, 8000);
        busy = true;
        worker.current.postMessage(JSON.parse(key));
      } catch {
        failure();
      }
    }, 85);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      if (busy) stop();
    };
  }, [key, language]);
  const available = key && last?.lang === language ? last : undefined;
  return {
    current: available?.key === key ? available.result : undefined,
    previous: available?.key !== key && available?.result.ok ? available.result.value : undefined,
  };
}
