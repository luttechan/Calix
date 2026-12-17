import { useId, type ReactNode } from "react";
import { useOrchardTooltip } from "./orchardTooltip";
import "./orchard-progress.css";

export function OrchardProgress({ label, value = 0, max = 1, rows }: {
  label: string; value?: number; max?: number; rows?: readonly [string, ReactNode][];
}) {
  const id = useId();
  const { tooltip, trigger } = useOrchardTooltip("above", Boolean(rows?.length));
  return <div {...trigger} className="orchard-progress" tabIndex={rows?.length ? 0 : undefined}
    aria-label={rows?.length ? label : undefined} aria-describedby={rows?.length ? id : undefined}>
    <progress aria-label={label} max={Math.max(1, max)} value={value} />
    {rows?.length ? <div className="orchard-progress-tooltip" id={id} role="tooltip" ref={tooltip} popover="manual">
      <dl>{rows.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
    </div> : null}
  </div>;
}
