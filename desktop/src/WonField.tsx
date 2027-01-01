import { useId, useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n";
import { deleteAtComma, draftWon, groupedWon, pastedWon } from "./wonInput";

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  optional: boolean;
  placeholder?: string;
};

const errors = {
  negative: "음수는 입력할 수 없습니다.",
  digits: "원 단위 정수만 입력하세요.",
  group: "쉼표 위치를 확인하세요.",
  limit: "금액이 너무 큽니다.",
};

export function WonField({ label, value, onChange, min, max, optional, placeholder }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const messageId = useId();
  const [draft, setDraft] = useState<ReturnType<typeof draftWon>>();
  const [hint, warn] = useState("");
  const [composition, compose] = useState<string>();
  // Never overwrite a programmatically selected amount with a previous draft.
  const current = draft && Object.is(value, draft.value) ? draft : undefined;
  const text = composition ?? current?.text ?? (optional && !value ? "" : groupedWon(value));
  const error = current?.error
    ? t(errors[current.error])
    : text !== "" && value < min
      ? t("{0}원 이상", [groupedWon(min)])
      : text !== "" && value > max
        ? t("{0}원 이하", [groupedWon(max)])
        : "";
  useLayoutEffect(() => {
    const input = ref.current;
    if (!input) return;
    input.setCustomValidity(error);
    if (caret.current != null && document.activeElement === input && composition === undefined) {
      input.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
    if (draft && !current) setDraft(undefined);
  }, [draft, error, current, composition, text]);
  function update(raw: string, at: number, inserted = "") {
    const next = draftWon(raw, at, min < 0, inserted, current?.error === "group");
    warn("");
    const amount = next.text === "" && optional ? 0 : next.value;
    caret.current = next.caret;
    setDraft({ ...next, value: amount });
    onChange(amount);
  }
  function replace(from: number, to: number, insert: string) {
    update(text.slice(0, from) + insert + text.slice(to), from + insert.length, insert);
  }
  return (
    <>
      <input
        ref={ref}
        type="text"
        data-money=""
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        aria-label={t(label)}
        aria-invalid={!!error || undefined}
        aria-describedby={error || hint ? messageId : undefined}
        required={!optional}
        value={text}
        placeholder={placeholder}
        onCompositionStart={(e) => compose(e.currentTarget.value)}
        onCompositionEnd={(e) => {
          const input = e.currentTarget;
          compose(undefined);
          update(input.value, input.selectionStart ?? input.value.length, e.data ?? "");
        }}
        onChange={(e) => {
          const input = e.currentTarget;
          const event = e.nativeEvent as InputEvent;
          if (event.isComposing) {
            compose(input.value);
            return;
          }
          update(input.value, input.selectionStart ?? input.value.length, event.data ?? "");
        }}
        onPaste={(e) => {
          e.preventDefault();
          const digits = pastedWon(e.clipboardData.getData("text/plain"));
          if (!digits) {
            warn(t("원 단위 금액 한 개만 붙여 넣으세요."));
            return;
          }
          const input = e.currentTarget;
          replace(input.selectionStart ?? 0, input.selectionEnd ?? text.length, digits);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || current?.error)
            return;
          const { selectionStart, selectionEnd } = e.currentTarget;
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const before = Number.isFinite(value) ? value : 0;
            const next = String(Math.max(min, Math.min(max, before + (e.key === "ArrowUp" ? 1 : -1))));
            update(next, next.length);
          } else if (
            (e.key === "Backspace" || e.key === "Delete") &&
            selectionStart != null &&
            selectionStart === selectionEnd
          ) {
            const span = deleteAtComma(text, selectionStart, e.key === "Backspace");
            if (span) {
              e.preventDefault();
              replace(span.from, span.to, "");
            }
          }
        }}
        onBlur={() => {
          warn("");
          compose(undefined);
          if (!current?.error) setDraft(undefined);
        }}
      />
      {(error || hint) && (
        <span id={messageId} role="status" className={error ? "wp-amount-error" : "wp-amount-hint"}>
          {error || hint}
        </span>
      )}
    </>
  );
}
