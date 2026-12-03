import { useEffect, useState } from "react";
import { FlaskConical, Gauge } from "lucide-react";
import { InlineError } from "./InlineError";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { DeveloperRow, DeveloperSection } from "./DeveloperSection";

type AdminStatus = { enabled: boolean; levels: number; override: number | null; paidBalance: number };
const actions = [
  { id: "add", label: "Add points" },
  { id: "remove", label: "Remove points" },
  { id: "set", label: "Set points" },
  { id: "level", label: "Set growth level" },
] as const;
type Action = typeof actions[number]["id"];

export function FocusAdmin() {
  const [status, setStatus] = useState<AdminStatus>();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<Action>("add");
  const [level, setLevel] = useState("");
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [statusFailed, setStatusFailed] = useState(false);
  const [activationError, setActivationError] = useState("");

  async function refresh() {
    const result = await rpc<AdminStatus>("focus.admin.status");
    setStatus(result);
    return result;
  }

  useEffect(() => { void refresh().catch(() => setStatusFailed(true)); }, []);

  const close = () => {
    if (pending) return;
    setOpen(false);
    setError("");
  };

  return <DeveloperSection title="Growth Tester" icon={FlaskConical}>
    <DeveloperRow title="Points and levels" icon={Gauge} action={status?.enabled
      ? <button type="button" onClick={() => {
        setPending(true);
        setOpen(true);
        void refresh().then(result => {
          setLevel(result.override == null ? "" : String(result.override));
        }).catch(() => setError("Could not read growth data.")).finally(() => setPending(false));
      }}>Open tester</button>
      : <button type="button" disabled={!status || pending || statusFailed} onClick={async () => {
        setPending(true);
        setActivationError("");
        try {
          setStatus(await rpc<AdminStatus>("focus.admin.enable"));
        } catch (reason) {
          setActivationError(reason instanceof Error ? reason.message : String(reason));
        } finally {
          setPending(false);
        }
      }}>Enable</button>}>
      {status?.enabled && <p className="developer-row-detail">
        {status.override == null ? "Automatic level" : `Level ${status.override + 1}`}
      </p>}
      {statusFailed && <p role="status">Unavailable</p>}
      <InlineError message={activationError} />
    </DeveloperRow>
    {open && status?.enabled && <Modal title="Growth Tester" closeLabel="Close" onClose={close}>
      <form className="developer-tool-form" onSubmit={async event => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError("");
        const override = level === "" ? null : Number(level);
        try {
          const result = action === "level"
            ? await rpc<{ paidBalance: number }>("focus.admin.set", { level: override })
            : await rpc<{ paidBalance: number }>("focus.admin.points", { operation: action, amount: Number(amount) });
          setStatus({ ...status, paidBalance: result.paidBalance, override: action === "level" ? override : status.override });
          setOpen(false);
          setAmount("");
          window.dispatchEvent(new Event("calix:focus-rewards-changed"));
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : String(reason));
          void refresh().then(next => { if (!next.enabled) { setOpen(false); setActivationError('Open the token and select Enable.'); } }).catch(() => {});
        } finally {
          setPending(false);
        }
      }}>
        <p className="developer-row-detail">Spendable points <strong>{new Intl.NumberFormat().format(status.paidBalance)}</strong></p>
        <label>Action
          <select value={action} onChange={event => {
            setAction(event.target.value as Action);
            setAmount("");
            setError("");
          }} disabled={pending}>
            {actions.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {action === "level" ? <label>Growth level
          <select value={level} onChange={event => setLevel(event.target.value)} disabled={pending}>
            <option value="">Automatic</option>
            {Array.from({ length: status.levels }, (_, index) =>
              <option key={index} value={index}>Level {index + 1}</option>)}
          </select>
        </label> : <label>Points
          <input type="number" inputMode="numeric" step="1" min={action === "set" ? 0 : 1}
            max={action === "remove" ? status.paidBalance : 1_000_000} required
            value={amount} onChange={event => setAmount(event.target.value)} disabled={pending} />
        </label>}
        <InlineError message={error} />
        <div className="dialog-actions">
          <button type="button" disabled={pending} onClick={close}>Cancel</button>
          <button type="submit" className="primary" disabled={pending || (action !== "level" && amount === "")}>Apply</button>
        </div>
      </form>
    </Modal>}
  </DeveloperSection>;
}
