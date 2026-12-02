import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";

type AdminStatus = { enabled: boolean; levels: number; override: number | null };

export function FocusAdmin() {
  const [status, setStatus] = useState<AdminStatus>();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let mounted = true;
    void rpc<AdminStatus>("focus.admin.status").then(result => {
      if (mounted) setStatus(result);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  const close = () => {
    if (pending) return;
    setOpen(false);
    setPassword("");
    setError("");
  };
  return <section className="glass settings-panel">
    <div className="settings-heading">
      <ShieldCheck aria-hidden="true" />
      <h2>Growth Administrator</h2>
    </div>
    <button type="button" disabled={!status?.enabled} onClick={() => {
      setLevel(status?.override == null ? "" : String(status.override));
      setOpen(true);
    }}>
      Set growth level
    </button>
    {status && !status.enabled && <p className="muted">Administrator access is unregistered on this Windows account.</p>}
    {open && status?.enabled && <Modal title="Growth Administrator" closeLabel="Close" onClose={close}>
      <form onSubmit={event => {
        event.preventDefault();
        if (pending || !password) return;
        setPending(true);
        setError("");
        const override = level === "" ? null : Number(level);
        void rpc("focus.admin.set", { level: override, password }).then(() => {
          setStatus({ ...status, override });
          setOpen(false);
          window.dispatchEvent(new Event("calix:focus-rewards-changed"));
        }).catch(reason => setError(reason.message || String(reason))).finally(() => {
          setPassword("");
          setPending(false);
        });
      }}>
        <label>Growth level
          <select value={level} onChange={event => setLevel(event.target.value)} disabled={pending}>
            <option value="">Automatic</option>
            {Array.from({ length: status.levels }, (_, index) =>
              <option key={index} value={index}>Level {index + 1}</option>)}
          </select>
        </label>
        <label>Administrator password
          <input type="password" autoComplete="off" autoFocus required minLength={10} maxLength={128}
            value={password} disabled={pending} onChange={event => setPassword(event.target.value)} />
        </label>
        {error && <p className="danger" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" disabled={pending} onClick={close}>Cancel</button>
          <button type="submit" className="primary" disabled={pending || !password}>Apply</button>
        </div>
      </form>
    </Modal>}
  </section>;
}
