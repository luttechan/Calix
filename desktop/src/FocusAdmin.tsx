import { useEffect, useState } from "react";
import { FlaskConical, Plug } from "lucide-react";
import { InlineError } from "./InlineError";
import { rpc } from "./bridge";
import { DeveloperRow, DeveloperSection } from "./DeveloperSection";
import { t, useLanguage } from "./i18n";

export type KitIssue = "pulse-delay" | "pulse-timeout" | "session-ended" | "transport";

export function kitIssueLabel(issue: KitIssue) {
  switch (issue) {
    case "pulse-delay": return t("Dev Kit 응답 지연. 연결 확인 중…");
    case "pulse-timeout": return t("Dev Kit 응답 시간 초과. Kit에서 ‘연결 대기’를 다시 켜세요.");
    case "session-ended": return t("Dev Kit가 연결을 끊었거나 실행 상태를 확인할 수 없습니다.");
    case "transport": return t("Dev Kit 상태 확인 실패. 연결 확인 중…");
  }
}

export function useMasterKitConnection(allowed: boolean) {
  const [connected, setConnected] = useState(false);
  const [issue, setIssue] = useState<KitIssue | null>(null);
  useEffect(() => {
    if (!allowed) { setConnected(false); setIssue(null); return; }
    let generation = 0;
    let timer: ReturnType<typeof setTimeout>;
    const stop = () => {
      generation++;
      clearTimeout(timer);
    };
    const disconnected = (event: Event) => {
      stop();
      setConnected(false);
      setIssue((event as CustomEvent<KitIssue>).detail ?? null);
    };
    const poll = async (current: number) => {
      try {
        const result = await rpc<{ enabled: boolean; changed: boolean; issue?: KitIssue }>("focus.admin.poll", {}, 5000);
        if (current !== generation) return;
        if (result.changed) window.dispatchEvent(new Event("calix:focus-rewards-changed"));
        if (result.enabled) {
          setConnected(true);
          setIssue(result.issue ?? null);
          timer = setTimeout(() => void poll(current), 500);
        } else {
          window.dispatchEvent(new CustomEvent("calix:tester-disconnected", { detail: result.issue }));
        }
      } catch {
        if (current === generation) {
          setIssue("transport");
          timer = setTimeout(() => void poll(current), 1000);
        }
      }
    };
    const start = () => {
      clearTimeout(timer);
      void poll(++generation);
    };
    window.addEventListener("calix:tester-connected", start);
    window.addEventListener("calix:tester-disconnected", disconnected);
    start();
    return () => {
      stop();
      window.removeEventListener("calix:tester-connected", start);
      window.removeEventListener("calix:tester-disconnected", disconnected);
    };
  }, [allowed]);
  return { connected: allowed && connected, issue: allowed ? issue : null };
}

export function FocusAdmin() {
  useLanguage();
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [issue, setIssue] = useState<KitIssue | null>(null);

  useEffect(() => {
    let alive = true;
    const disconnected = (event: Event) => {
      setEnabled(false);
      setIssue((event as CustomEvent<KitIssue>).detail ?? null);
    };
    void rpc<{ enabled: boolean; issue?: KitIssue }>("focus.admin.status").then(result => {
      if (alive) { setEnabled(result.enabled); setIssue(result.issue ?? null); }
    }).catch(reason => { if (alive) setError(String(reason)); })
      .finally(() => { if (alive) setPending(false); });
    window.addEventListener("calix:tester-disconnected", disconnected);
    return () => { alive = false; window.removeEventListener("calix:tester-disconnected", disconnected); };
  }, []);

  async function toggle() {
    setPending(true);
    setError("");
    try {
      const result = await rpc<{ enabled: boolean }>(enabled ? "focus.admin.disable" : "focus.admin.enable");
      setEnabled(result.enabled);
      setIssue(null);
      window.dispatchEvent(new Event(result.enabled ? "calix:tester-connected" : "calix:tester-disconnected"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setPending(false);
    }
  }

  return <DeveloperSection title="Calix Master Developer Kit" icon={FlaskConical}>
    <DeveloperRow title={t("Master Kit 연결")} icon={Plug} action={
      <button type="button" disabled={pending} onClick={() => void toggle()}>{t(enabled ? "연결 끊기" : "연결")}</button>
    }>
      <p className="developer-row-detail">{t(enabled ? "Dev Kit 연결됨. 배지와 성장 수치는 Kit에서 조정합니다." : "Calix Master Developer Kit에서 ‘연결 대기’를 켜세요.")}</p>
      {issue && !enabled && <p className="developer-row-detail" role="status">{kitIssueLabel(issue)}</p>}
      <InlineError message={error} />
    </DeveloperRow>
  </DeveloperSection>;
}
