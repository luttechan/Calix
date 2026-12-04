import { useEffect, useState } from "react";
import { FlaskConical, Plug } from "lucide-react";
import { InlineError } from "./InlineError";
import { rpc } from "./bridge";
import { DeveloperRow, DeveloperSection } from "./DeveloperSection";

export function FocusAdmin() {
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

  return <DeveloperSection title="Growth Tester" icon={FlaskConical}>
    <DeveloperRow title="Tester Token" icon={Plug} action={
      <button type="button" disabled={pending} onClick={() => void toggle()}>{enabled ? "Disconnect" : "Enable"}</button>
    }>
      <p className="developer-row-detail">{enabled ? "Connected. Adjust values in the Token app." : "Open the Calix 1.9.4 Growth Tester Token."}</p>
      <InlineError message={error} />
    </DeveloperRow>
  </DeveloperSection>;
}
