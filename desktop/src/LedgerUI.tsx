import { createContext, useContext, useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronRight, Pencil, Trash2, X } from "lucide-react";
import { Modal, useDraftExit } from "./App";
import { t } from "./i18n";
import { displayYear } from "./dateEra";
import { formatDate } from "./plannerData";
import { currentTerm, type Entry, type LedgerData, type LedgerWrite } from "./ledgerData";
import type { LedgerTab } from "./ledgerMenu";
import type { BookStore, WorkStore } from "./useWorkPay";
import type { PeriodState } from "./FinancePeriod";
import { DateBox, NumberBox, WorkError } from "./WorkPayTerms";
import { won } from "./workPay";

export type LedgerView = {
  today: string;
  day: string;
  chooseDay: (value: string) => void;
  period: PeriodState;
  data: LedgerData;
  book: BookStore;
  work: WorkStore;
  open: (tab: LedgerTab, date?: string, awardId?: string) => void;
  calendar: (day: string) => void;
  record: (row: Entry) => void;
};
export const LedgerContext = createContext<LedgerView | null>(null);
export function useLedger() {
  const context = useContext(LedgerContext);
  if (!context) throw new Error("가계부를 열 수 없습니다.");
  return context;
}
export const amt = (v: number) => Number.isInteger(v) && v > 0 && v <= 999999999999;
export function CashField({
  label,
  value,
  set,
  zero = false,
  negative = false,
}: {
  label: string;
  value: number;
  set: (value: number) => void;
  zero?: boolean;
  negative?: boolean;
}) {
  return (
    <NumberBox
      label={label}
      min={negative ? -999999999999 : zero ? 0 : 1}
      max={999999999999}
      value={value}
      onChange={set}
      optional={!!zero}
      placeholder={zero ? "0" : undefined}
    />
  );
}
export function Percent({
  label,
  value,
  set,
  max = 100,
}: {
  label: string;
  value: number;
  set: (value: number) => void;
  max?: number;
}) {
  return (
    <NumberBox
      label={label}
      min={0}
      max={max}
      step={0.01}
      unit="%"
      value={value / 100}
      onChange={(n) => set(Math.round(n * 100))}
    />
  );
}
export function SelectField<T extends string>({
  label,
  items,
  value,
  set,
}: {
  label: string;
  items: Record<T, string>;
  value: T;
  set: (v: T) => void;
}) {
  return (
    <label className="wp-field">
      <span>{t(label)}</span>
      <select value={value} aria-label={t(label)} onChange={(e) => set(e.target.value as T)}>
        {Object.entries(items).map(([v, s]) => (
          <option key={v} value={v}>
            {t(s as string)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function TextField({
  label,
  value,
  set,
  placeholder,
  note = false,
  focus = false,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  placeholder?: string;
  note?: boolean;
  focus?: boolean;
}) {
  return (
    <label className="wp-field">
      <span>{t(label)}</span>
      {note ? (
        <textarea
          rows={2}
          aria-label={t(label)}
          value={value}
          maxLength={480}
          onChange={(e) => set(e.target.value)}
        />
      ) : (
        <input
          aria-label={t(label)}
          placeholder={placeholder ? t(placeholder) : ""}
          value={value}
          maxLength={60}
          required
          data-initial-focus={focus || undefined}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </label>
  );
}
export function Switch({
  children,
  on,
  toggle,
}: {
  children: ReactNode;
  on: boolean;
  toggle: (v: boolean) => void;
}) {
  return (
    <label className="wp-check">
      <input type="checkbox" checked={on} onChange={(e) => toggle(e.target.checked)} />
      {children}
    </label>
  );
}
export function OptionalDate({
  label,
  value,
  set,
  initial,
}: {
  label: string;
  value: string;
  set: (day: string) => void;
  initial?: string;
}) {
  const { day } = useLedger();
  return (
    <div className="lg-optional-date">
      {value ? (
        <>
          <DateBox label={label} day={value} onChange={set} />
          <button
            type="button"
            className="icon-button"
            aria-label={t(label) + " " + t("지우기")}
            onClick={() => set("")}
          >
            <X size={15} />
          </button>
        </>
      ) : (
        <button type="button" onClick={() => set(initial || day)}>
          <CalendarDays size={15} />
          {t(label)} {t("추가")}
        </button>
      )}
    </div>
  );
}
export function AccountField({
  label = "계좌와 카드",
  value,
  set,
}: {
  label?: string;
  value: string;
  set: (v: string) => void;
}) {
  const { data } = useLedger();
  return (
    <label className="wp-field">
      <span>{t(label)}</span>
      <select value={value} aria-label={t(label)} onChange={(e) => set(e.target.value)}>
        <option value="">{t("기본 지갑")}</option>
        {data.accounts
          .filter((a) => !a.archived || a.id === value)
          .map((a) => (
            <option value={a.id} key={a.id}>
              {a.name}
            </option>
          ))}
      </select>
    </label>
  );
}
export function TermField({ value, set }: { value: string; set: (v: string) => void }) {
  const { data, today } = useLedger();
  const year = Number(currentTerm(today).slice(0, 4));
  const options = new Set([value, ...data.tuition.map((r) => r.term), ...data.awards.map((a) => a.term)]);
  for (let i = Math.max(1900, year - 35); i <= Math.min(2200, year + 10); i++)
    for (const term of [1, 2]) options.add(i + "-" + term);
  return (
    <select aria-label={t("학기")} value={value} onChange={(e) => set(e.target.value)}>
      {[...options]
        .sort()
        .reverse()
        .map((k) => (
          <option value={k} key={k}>
            {displayYear(k.slice(0, 4))} {k.slice(5)}
            {t("학기")}
          </option>
        ))}
    </select>
  );
}
export function BookDialog({
  title,
  children,
  original,
  current,
  valid,
  writes,
  close,
  save = "저장",
  wide = false,
  left,
  after,
  cancelRemoval,
}: {
  title: string;
  children: ReactNode;
  original: unknown;
  current: unknown;
  valid: boolean;
  writes: LedgerWrite[];
  close: () => void;
  save?: string;
  wide?: boolean;
  left?: ReactNode;
  after?: () => void;
  cancelRemoval?: () => void;
}) {
  const { book } = useLedger();
  const exit = useDraftExit(close, () => JSON.stringify(original) !== JSON.stringify(current), book.busy);
  return (
    <Modal
      title={t(title)}
      onClose={cancelRemoval ?? close}
      beforeClose={cancelRemoval ? () => !book.busy : exit.beforeClose}
      className={"wp-dialog lg-dialog" + (wide ? " wp-job-modal" : "")}
      wide={wide}
    >
      <form
        className="wp-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || exit.confirmation || book.busy || !writes.length) return;
          if (cancelRemoval && !(e.nativeEvent as SubmitEvent).submitter?.matches("[data-confirm-removal]")) return;
          if (await book.save({ writes })) {
            close();
            after?.();
          }
        }}
      >
        {children}
        <WorkError store={book} />
        <footer className="wp-actions">
          {left}
          <span />
          <button key={cancelRemoval ? "back" : "cancel"} type="button" disabled={book.busy}
            autoFocus={!!cancelRemoval} onClick={cancelRemoval ?? exit.cancel}>
            {t("취소")}
          </button>
          <button type="submit" className={cancelRemoval ? "danger" : "primary"}
            data-confirm-removal={cancelRemoval ? "" : undefined} disabled={book.busy || !valid || !writes.length}>
            {cancelRemoval ? <Trash2 size={16} /> : <Check size={16} />}
            {t(save)}
          </button>
        </footer>
      </form>
      {exit.confirmation}
    </Modal>
  );
}
export function Edit({ title, click }: { title: string; click: () => void }) {
  return (
    <button type="button" className="icon-button" onClick={click} title={title} aria-label={title}>
      <Pencil size={15} />
    </button>
  );
}
export function Jump({ label, tab }: { label: string; tab: LedgerTab }) {
  const { open } = useLedger();
  return (
    <button type="button" className="text-button lg-jump" onClick={() => open(tab)}>
      {t(label)}
      <ChevronRight size={15} />
    </button>
  );
}
export function Metric({
  label,
  amount,
  tone,
  sub,
}: {
  label: string;
  amount: number | string;
  tone?: "in" | "out" | "warn";
  sub?: ReactNode;
}) {
  return (
    <div className="lg-metric" data-tone={tone}>
      <span>{t(label)}</span>
      <strong>{typeof amount === "number" ? won(amount) : amount}</strong>
      {sub !== undefined && <small>{sub}</small>}
    </div>
  );
}
export function Summary({ children }: { children: ReactNode }) {
  return <div className="lg-summary">{children}</div>;
}
export function Panel({
  title,
  action,
  children,
  wide = false,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <section className={"glass lg-panel" + (wide ? " lg-wide" : "")}>
      <header className="wp-inline">
        <h2>{t(title)}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function NoRows({ children }: { children: ReactNode }) {
  return <p className="lg-empty">{children}</p>;
}
export function CalendarLink({ day, label }: { day: string; label?: string }) {
  const { calendar } = useLedger();
  return (
    <button
      type="button"
      className="text-button lg-date-link"
      title={t("달력에서 보기")}
      onClick={() => calendar(day)}
    >
      <CalendarDays size={14} />
      {label ?? formatDate(day, "long")}
    </button>
  );
}
export function useFormRow<T extends object>(original: T) {
  const [row, set] = useState(original);
  return [row, (patch: Partial<T>) => set((prev) => ({ ...prev, ...patch }))] as const;
}
