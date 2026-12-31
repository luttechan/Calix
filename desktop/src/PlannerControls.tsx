import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, RefreshCw, Trash2, X } from "lucide-react";
import { Modal, useDraftExit } from "./App";
import { DateField } from "./ChecklistDeadline";
import { t } from "./i18n";
import {
  addDays,
  colorNames,
  colors,
  formatDate,
  percentage,
  type Color,
  type PlanActions,
  type PlanView,
} from "./plannerData";

// Only the counter tracks unacknowledged taps. The rest of the page keeps
// its focus and interactive state while the engine persists the check-in.
export function useWaterCount({ plan, actions }: PlanView) {
  const [pending, show] = useState<{ day: string; value: number }>();
  const waitingFor = useRef<Promise<void> | undefined>(undefined);
  const value = pending?.day === plan.day ? pending.value : plan.journal[plan.day]?.water ?? 0;
  const step = (delta: 1 | -1) => {
    const batch = actions.water(delta);
    if (!batch) return;
    const hint = { day: plan.day, value: batch.value };
    show(hint);
    // A burst of taps shares one save. Release the preview once per batch.
    if (waitingFor.current !== batch.done) {
      waitingFor.current = batch.done;
      void batch.done.then(() => {
        if (waitingFor.current !== batch.done) return;
        waitingFor.current = undefined;
        show(undefined);
      });
    }
  };
  return { value, step };
}

export function PlanError({ actions, inline = false }: { actions: PlanActions; inline?: boolean }) {
  if (!actions.error) return null;
  return (
    <div className="plan-alert" role="alert">
      <span>{t(actions.error)}</span>
      {!inline && (
        <button
          className="icon-button"
          type="button"
          title={t("새로고침")}
          aria-label={t("새로고침")}
          disabled={actions.busy}
          onClick={actions.retry}
        >
          <RefreshCw size={15} />
        </button>
      )}
    </div>
  );
}
export function PlanLoading({ actions }: { actions: PlanActions }) {
  return actions.error ? (
    <PlanError actions={actions} />
  ) : (
    <div className="plan-placeholder" role="status" aria-label={t("불러오는 중")}>
      <i />
      <i />
      <i />
    </div>
  );
}
export function RequiredField({ label }: { label: string }) {
  return (
    <span>
      {t(label)}{" "}
      <small className="input-need" aria-hidden="true">
        {t("필수")}
      </small>
    </span>
  );
}

// Compare only the fields being edited. Opening a picker or undoing an
// edit should not trigger a discard prompt. Nothing is persisted here.
export function usePlannerDraft(close: () => void, busy: boolean, fields: unknown[]) {
  const initial = useRef(fields);
  return useDraftExit(close, () => JSON.stringify(initial.current) !== JSON.stringify(fields), busy);
}

export function SaveRow({
  actions,
  close,
  valid = true,
  label = "저장",
  children,
}: {
  actions: PlanActions;
  close: () => void;
  valid?: boolean;
  label?: string;
  children?: ReactNode;
}) {
  return (
    <>
      <PlanError actions={actions} inline />
      <footer className="plan-save-row">
        {children}
        <button type="button" className="plan-cancel" disabled={actions.busy} onClick={close}>
          {t("취소")}
        </button>
        <button className="primary" type="submit" disabled={actions.busy || !valid}>
          <Check size={16} />
          {t(label)}
        </button>
      </footer>
    </>
  );
}
export function ConfirmRemove({
  actions,
  title,
  detail,
  remove,
}: {
  actions: PlanActions;
  title: string;
  detail?: string;
  remove: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="quiet plan-remove"
        type="button"
        title={t("삭제")}
        aria-label={t("삭제")}
        disabled={actions.busy}
        onClick={() => setOpen(true)}
      >
        <Trash2 size={16} />
      </button>
      {open && (
        <Modal
          title={t("삭제할까요?")}
          className="plan-confirm"
          onClose={() => {
            if (!actions.busy) setOpen(false);
          }}
        >
          <p>{title}</p>
          <p className="muted">{detail && <>{t(detail)} </>}{t("되돌릴 수 없습니다.")}</p>
          <PlanError actions={actions} inline />
          <div className="dialog-actions">
            <button autoFocus type="button" onClick={() => setOpen(false)} disabled={actions.busy}>
              {t("취소")}
            </button>
            <button
              type="button"
              disabled={actions.busy}
              className="danger"
              onClick={async () => {
                if (await remove()) setOpen(false);
              }}
            >
              {t("삭제")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function ColorPicker({ color, choose }: { color: Color; choose: (color: Color) => void }) {
  return (
    <div className="plan-colors" role="group" aria-label={t("색상")}>
      {colors.map((c, i) => (
        <button
          type="button"
          key={c}
          data-tone={c}
          aria-pressed={color === c}
          aria-label={t(colorNames[i])}
          title={t(colorNames[i])}
          onClick={() => choose(c)}
        >
          {color === c && <Check size={15} />}
        </button>
      ))}
    </div>
  );
}
export function Meter({ value, target, label }: { value: number; target: number; label: string }) {
  return (
    <div
      className="plan-meter"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percentage(value, target)}
      aria-label={label}
    >
      <i style={{ width: Math.min(100, target > 0 ? (value * 100) / target : 0) + "%" }} />
    </div>
  );
}
export function PlanDay({ plan, actions }: PlanView) {
  const [error, setError] = useState(false);
  const { today, day } = plan;
  return (
    <div className="plan-day-group">
      <div className="plan-day">
        <button
          type="button"
          title={t("이전 날")}
          aria-label={t("이전 날")}
          className="icon-button"
          disabled={actions.busy || day <= "1900-01-01"}
          onClick={() => {
            setError(false);
            actions.read(addDays(day, -1));
          }}
        >
          <ChevronLeft size={16} />
        </button>
        <div title={formatDate(day, "long")}>
          <DateField
            label={t("날짜 선택")}
            disabled={actions.busy}
            value={day}
            onChange={(date) => {
              if (date > today || date < "1900-01-01") {
                setError(true);
                return;
              }
              setError(false);
              actions.read(date);
            }}
          />
        </div>
        <button
          className="icon-button"
          type="button"
          title={t("다음 날")}
          aria-label={t("다음 날")}
          disabled={actions.busy || day >= today}
          onClick={() => {
            setError(false);
            actions.read(addDays(day, 1));
          }}
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          aria-pressed={day === addDays(today, -1)}
          disabled={actions.busy || day === addDays(today, -1)}
          onClick={() => {
            setError(false);
            actions.read(addDays(today, -1));
          }}
        >
          {t("어제")}
        </button>
        <button
          type="button"
          aria-pressed={day === today}
          disabled={actions.busy || today === day}
          onClick={() => {
            setError(false);
            actions.read(today);
          }}
        >
          {t("오늘")}
        </button>
      </div>
      {error && (
        <small role="alert">
          {t("오늘과 지난 날짜만 기록 가능")}
          <button
            type="button"
            className="icon-button"
            aria-label={t("닫기")}
            onClick={() => setError(false)}
          >
            <X size={14} />
          </button>
        </small>
      )}
    </div>
  );
}
