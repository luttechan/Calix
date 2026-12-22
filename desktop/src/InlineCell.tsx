import { SuggestField } from "./SuggestField";
import { useLanguage } from "./i18n";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";

type Props = {
  value: string | number | null;
  label: string;
  display?: string;
  type?: "text" | "datetime-local";
  suggestions?: readonly string[];
  maxLength?: number;
  options?: { value: number; label: string }[];
  color?: string;
  onCommit: (value: string | number | null) => void;
};

export function InlineCell({
  value, label, display, type = "text", suggestions, maxLength = 200, options, color, onCommit,
}: Props) {
  useLanguage();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const displayButton = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  const saved = String(value ?? "");

  if (options)
    return (
      <select aria-label={label} className="inline-status" value={value ?? ""} title={display}
        style={{ "--status-color": color } as CSSProperties}
        onChange={(event) => onCommit(Number(event.target.value))}>
        {!options.some((option) => option.value === value) && <option value={value ?? ""}>{display || "—"}</option>}
        {options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
      </select>
    );

  const focusDisplay = () => requestAnimationFrame(() => displayButton.current?.focus({ preventScroll: true }));
  const finish = (next: string, restoreFocus = false) => {
    if (cancelled.current) return;
    cancelled.current = true;
    setEditing(false);
    if (next !== saved) onCommit(next || null);
    if (restoreFocus) focusDisplay();
  };
  const begin = () => {
    cancelled.current = false;
    flushSync(() => {
      setDraft(saved);
      setEditing(true);
    });
    input.current?.focus();
    if (type === "datetime-local") {
      try { input.current?.showPicker(); } catch { /* Keep the focused input available. */ }
    }
  };

  if (!editing)
    return (
      <button ref={displayButton} type="button" className={`cell-value ${value ? "" : "cell-empty"}`}
        aria-label={label} title={display || saved} onClick={begin}>
        {display || saved || "—"}
      </button>
    );

  const cancel = () => {
    cancelled.current = true;
    setEditing(false);
    focusDisplay();
  };
  if (type === "text" && suggestions?.length) {
    return <SuggestField ref={input} label={label} value={draft} items={suggestions}
      maxLength={maxLength} setValue={setDraft} cancel={cancel} commit={finish} />;
  }
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    } else if (event.key === "Enter") {
      event.preventDefault();
      finish(draft, true);
    }
  };
  return (
    <input ref={input} aria-label={label} type={type} value={draft} maxLength={maxLength}
      onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} onBlur={() => finish(draft)} />
  );
}
