import { useEffect, useState } from "react";
import { FlaskConical, Gauge } from "lucide-react";
import { InlineError } from "./InlineError";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { DeveloperRow, DeveloperSection } from "./DeveloperSection";

type AdminStatus = { enabled: boolean; levels: number; override: number | null; sceneryOverride: number | null; hyperOverride: number | null; paidBalance: number };
const actions = [
  { id: "add", label: "Add points" },
  { id: "remove", label: "Remove points" },
  { id: "set", label: "Set points" },
  { id: "level", label: "Set growth level" },
  { id: "scenery", label: "Set background unlock days" },
  { id: "hyper", label: "Set Hyper unlock days" },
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

  const changingUnlocks = action === "scenery" || action === "hyper";
  const close = () => {
    if (pending) return;
    setOpen(false);
    setError("");
  };

  return <DeveloperSection title="Growth Tester" icon={FlaskConical}>
    <DeveloperRow title="Points, levels and unlocks" icon={Gauge} action={status?.enabled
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
          if (changingUnlocks) {
            await rpc("focus.admin.unlocks", { kind: action, days: amount === "" ? null : Number(amount) });
          } else if (action === "level") {
            await rpc("focus.admin.set", { level: override });
          } else {
            await rpc("focus.admin.points", { operation: action, amount: Number(amount) });
          }
          await refresh().catch(() => {});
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
            const selected = event.target.value as Action;
            setAction(selected);
            const saved = selected === "scenery" ? status.sceneryOverride : selected === "hyper" ? status.hyperOverride : null;
            setAmount(saved == null ? "" : String(saved));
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
        </label> : changingUnlocks ? <label>Unlock days
          <input type="number" inputMode="numeric" step="1" min={0} max={action === "scenery" ? 365 : 300}
            placeholder="Use actual records" value={amount} onChange={event => setAmount(event.target.value)} disabled={pending} />
        </label> : <label>Points
          <input type="number" inputMode="numeric" step="1" min={action === "set" ? 0 : 1}
            max={action === "remove" ? status.paidBalance : 1_000_000} required
            value={amount} onChange={event => setAmount(event.target.value)} disabled={pending} />
        </label>}
        <InlineError message={error} />
        <div className="dialog-actions">
          <button type="button" disabled={pending} onClick={close}>Cancel</button>
          <button type="submit" className="primary" disabled={pending || (action !== "level" && !changingUnlocks && amount === "")}>Apply</button>
        </div>
      </form>
    </Modal>}
  </DeveloperSection>;
}
