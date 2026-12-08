import { useEffect, useState } from "react";
import { FlaskConical, Plug } from "lucide-react";
import { InlineError } from "./InlineError";
import { rpc } from "./bridge";
import { DeveloperRow, DeveloperSection } from "./DeveloperSection";
import { t, useLanguage } from "./i18n";

export function FocusAdmin() {
  useLanguage();
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const disconnected = () => setEnabled(false);
    void rpc<{ enabled: boolean }>("focus.admin.status").then(result => {
      if (alive) setEnabled(result.enabled);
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
      <p className="developer-row-detail">{t(enabled ? "연결됨. Kit에서 배지와 성장 수치를 조정하세요." : "Calix Master Developer Kit에서 연결 대기를 켜세요.")}</p>
      <InlineError message={error} />
    </DeveloperRow>
  </DeveloperSection>;
}
