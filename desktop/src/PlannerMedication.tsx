import { useState, type FormEvent } from "react";
import {
  Bell,
  BellOff,
  Check,
  ChevronRight,
  CircleMinus,
  Clock,
  Pencil,
  Pill,
  Plus,
  X,
  History,
  Pause,
  Play,
} from "lucide-react";
import { Modal, useCalix } from "./App";
import { DateField } from "./ChecklistDeadline";
import { ConfirmRemove, PlanError, SaveRow, usePlannerDraft } from "./PlannerControls";
import { checkIn, formatDate, kstClock, type Dose, type Medicine, type PlanView } from "./plannerData";
import { dailyDoses, emptyDose, updateDose, type DailySlot } from "./dayRecord";
import { t } from "./i18n";

type EditorProps = PlanView & { close: () => void };
const reminderRange = (m: Medicine) =>
  m.until
    ? formatDate(m.start, "long") + " – " + formatDate(m.until, "long")
    : t("{0}부터 계속", [formatDate(m.start, "long")]);
function ReminderInfo() {
  const { data } = useCalix();
  const enabled = data.preferences.reminders?.enabled;
  return (
    <p className="dose-notice" data-off={enabled === false}>
      {enabled === false ? <BellOff size={15} /> : <Bell size={15} />}
      {enabled === false
        ? t("복약 알림을 받으려면 설정에서 알림을 켜세요.")
        : t("Calix가 실행 중이고 앱 잠금이 풀려 있을 때만 알립니다.")}
    </p>
  );
}

export function DoseEditor({ plan, actions, close, initial }: EditorProps & { initial?: DailySlot }) {
  const [entry] = useState(() => checkIn(plan));
  const [now] = useState(() => (entry.id === plan.today ? kstClock() : ""));
  const [value, set] = useState<Dose>(() =>
    initial ? { ...initial.dose, at: initial.index < 0 ? now : initial.dose.at } : emptyDose(now),
  );
  const patch = (items: Partial<Dose>) => set((d) => ({ ...d, ...items }));
  const index = initial?.index ?? -1;
  const pending = !initial
    ? dailyDoses(entry.id, plan.medicines, entry.doses).filter((row) => row.index < 0)
    : [];
  const recent = Array.from(
    new Set(
      Object.values(plan.journal)
        .sort((a, b) => b.id.localeCompare(a.id))
        .flatMap((e) => e.doses.map((d) => d.name))
        .filter(Boolean),
    ),
  ).slice(0, 5);
  const update = async (next: Dose | null) => {
    const result = await actions.save("day", { id: entry.id, doses: updateDose(entry.doses, index, next) });
    if (result) close();
    return result;
  };
  const full = index < 0 && entry.doses.length >= 256;
  const exit = usePlannerDraft(close, actions.busy, [value]);
  return (
    <Modal
      title={t(index < 0 ? "복용 기록" : "복용 기록 수정")}
      className="plan-modal moment-dialog"
      onClose={close} beforeClose={exit.beforeClose}
    >
      <form inert={actions.busy}
        className="plan-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!full) void update(value);
        }}
      >
        <div className="moment-date">
          <Pill size={16} />
          {formatDate(entry.id, "long")}
          {initial?.dose.slot && <strong>{initial.dose.slot}</strong>}
        </div>
        {pending.length > 0 && (
          <div className="dose-suggest">
            {pending.map(({ key, dose }) => {
              const active = dose.medicine === value.medicine && dose.slot === value.slot;
              return (
                <button
                  type="button"
                  key={key}
                  aria-pressed={active}
                  onClick={() =>
                    patch(
                      active
                        ? { medicine: "", name: "", slot: "" }
                        : { medicine: dose.medicine, name: dose.name, slot: dose.slot },
                    )
                  }
                >
                  <Bell size={13} />
                  {dose.slot} {dose.name}
                </button>
              );
            })}
          </div>
        )}
        <label>
          {t("약 이름")}
          <input
            autoFocus={!initial}
            value={value.name}
            placeholder={t("선택 사항")}
            maxLength={80}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        {!value.medicine && !value.name && recent.length > 0 && (
          <div className="dose-suggest" aria-label={t("최근 기록")}>
            {recent.map((name) => (
              <button key={name} type="button" onClick={() => patch({ name })}>
                <History size={13} />
                {name}
              </button>
            ))}
          </div>
        )}
        <div className="plan-filters moment-choice" role="group" aria-label={t("복용 여부")}>
          <button
            type="button"
            aria-pressed={value.state === "taken"}
            onClick={() => patch({ state: "taken" })}
          >
            <Check size={15} />
            {t("복용함")}
          </button>
          <button
            type="button"
            aria-pressed={value.state === "skipped"}
            onClick={() => patch({ state: "skipped" })}
          >
            <CircleMinus size={15} />
            {t("건너뜀")}
          </button>
        </div>
        {value.state === "taken" && (
          <label className="moment-time">
            {t("복용 시각")}
            <input type="time" step={60} value={value.at} onChange={(e) => patch({ at: e.target.value })} />
          </label>
        )}
        <label>
          {t("메모")}
          <input value={value.note} maxLength={160} onChange={(e) => patch({ note: e.target.value })} />
        </label>
        {full && <p role="alert">{t("더 이상 기록을 추가할 수 없습니다.")}</p>}
        <SaveRow valid={!full} actions={actions} close={exit.cancel}>
          {index >= 0 && (
            <ConfirmRemove
              title={value.name || t("복용 기록")}
              actions={actions}
              remove={() => update(null)}
            />
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

function ReminderEditor({ plan, actions, initial, close }: EditorProps & { initial?: Medicine }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [times, setTimes] = useState(initial?.times ?? [""]);
  const [start, setStart] = useState(initial?.start ?? plan.today);
  const [until, setUntil] = useState(initial?.until ?? "");
  const [showName, setShowName] = useState(initial?.showName ?? false);
  const [paused, setPaused] = useState(initial?.paused ?? false);
  const duplicate = new Set(times.filter(Boolean)).size < times.filter(Boolean).length;
  const past = !!until && until < start;
  const valid = !!name.trim() && times.every(Boolean) && !duplicate && !past;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (
      valid &&
      (await actions.save("medicine", { id: initial?.id, name, times, start, until, paused, showName }))
    )
      close();
  }
  const exit = usePlannerDraft(close, actions.busy, [name, times, start, until, paused, showName]);
  return (
    <Modal
      title={t(initial ? "복용 알림 수정" : "매일 복용 알림")}
      className="plan-modal moment-dialog"
      onClose={close} beforeClose={exit.beforeClose}
    >
      <form inert={actions.busy} className="plan-form med-repeat" onSubmit={submit}>
        <label>
          <span>
            {t("약 이름")}{" "}
            <small className="input-need" aria-hidden="true">
              {t("필수")}
            </small>
          </span>
          <input
            required
            aria-label={t("약 이름")}
            autoFocus
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="plan-input">
          <div className="plan-label">
            <span>
              <Clock size={15} />
              {t("알림 시각")}{" "}
              <small className="input-need" aria-hidden="true">
                {t("필수")}
              </small>
            </span>
            {times.length < 8 && (
              <button className="plan-text" type="button" onClick={() => setTimes([...times, ""])}>
                <Plus size={14} />
                {t("시간 추가")}
              </button>
            )}
          </div>
          <div className="dose-times">
            {times.map((time, i) => (
              <div key={i}>
                <input
                  required
                  type="time"
                  aria-label={t("알림 시각") + " " + (i + 1)}
                  step={60}
                  value={time}
                  onChange={(e) => setTimes(times.map((v, k) => (k === i ? e.target.value : v)))}
                />
                {times.length > 1 && (
                  <button
                    className="icon-button"
                    aria-label={t("삭제") + " " + (i + 1)}
                    type="button"
                    onClick={() => setTimes(times.filter((_, k) => k !== i))}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {duplicate && <small role="alert">{t("중복된 알림 시각이 있습니다.")}</small>}
        </div>
        <div className="plan-two dose-dates">
          <div className="plan-input">
            <span>{t("시작일")}</span>
            <DateField label={t("시작일")} value={start} onChange={(v) => setStart(v || plan.today)} />
          </div>
          <div className="plan-input">
            <span>{t("종료일")}</span>
            {until ? (
              <div>
                <DateField label={t("종료일")} value={until} onChange={setUntil} />
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setUntil("")}
                  title={t("종료일 없음")}
                  aria-label={t("종료일 없음")}
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button className="dose-until" type="button" onClick={() => setUntil(start)}>
                <Plus size={14} />
                {t("종료일 지정")}
              </button>
            )}
          </div>
        </div>
        <small className="dose-range" role={past ? "alert" : undefined}>
          {past
            ? t("종료일이 시작일보다 빠릅니다.")
            : until
              ? t("{0}까지 매일", [formatDate(until, "long")])
              : t("직접 끌 때까지 매일")}
        </small>
        <label className="dose-toggle">
          <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
          {t("알림에 약 이름 표시")}
        </label>
        {initial && (
          <label className="dose-toggle">
            <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} />
            {t("알림 일시정지")}
          </label>
        )}
        <ReminderInfo />
        <SaveRow valid={valid} actions={actions} close={exit.cancel}>
          {initial && (
            <ConfirmRemove
              title={initial.name}
              detail="반복 알림만 삭제하고 복용 기록은 남깁니다."
              actions={actions}
              remove={async () => {
                const result = await actions.remove("medicine", initial.id);
                if (result) close();
                return result;
              }}
            />
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

export function ReminderSettings({ plan, actions, close }: EditorProps) {
  const [edit, setEdit] = useState<Medicine | null | undefined>(plan.medicines.length ? undefined : null);
  if (edit !== undefined)
    return (
      <ReminderEditor
        plan={plan}
        actions={actions}
        initial={edit ?? undefined}
        close={() => {
          actions.clear();
          if (plan.medicines.length) setEdit(undefined);
          else close();
        }}
      />
    );
  return (
    <Modal
      title={t("복용 알림")}
      className="plan-modal moment-dialog"
      onClose={() => {
        if (!actions.busy) close();
      }}
    >
      <div className="plan-form">
        <div className="med-list">
          {plan.medicines.map((m) => {
            const expired = !!m.until && m.until < plan.today;
            const icon = m.paused ? t("알림 재개") : t("알림 일시정지");
            return (
              <div key={m.id} data-paused={m.paused || expired}>
                <button
                  className="med-change"
                  type="button"
                  onClick={() => setEdit(m)}
                  disabled={actions.busy}
                >
                  <strong>
                    {m.name}{" "}
                    {expired ? <small>{t("종료")}</small> : m.paused ? <small>{t("일시정지")}</small> : null}
                  </strong>
                  <b>{m.times.join("   ")}</b>
                  <small>{reminderRange(m)}</small>
                </button>
                {!expired && (
                  <button
                    className="icon-button"
                    type="button"
                    title={icon}
                    aria-label={icon + " " + m.name}
                    disabled={actions.busy}
                    onClick={() => void actions.save("medicine", { id: m.id, paused: !m.paused })}
                  >
                    {m.paused ? <Play size={15} /> : <Pause size={15} />}
                  </button>
                )}
                <button
                  className="icon-button"
                  type="button"
                  title={t("복용 알림 수정")}
                  aria-label={t("복용 알림 수정") + " " + m.name}
                  onClick={() => setEdit(m)}
                  disabled={actions.busy}
                >
                  <Pencil size={15} />
                </button>
              </div>
            );
          })}
        </div>
        <ReminderInfo />
        <PlanError actions={actions} inline />
        <footer className="plan-save-row">
          <button type="button" className="plan-cancel" disabled={actions.busy} onClick={close}>
            {t("닫기")}
          </button>
          <button type="button" className="primary" disabled={actions.busy} onClick={() => setEdit(null)}>
            <Plus size={15} />
            {t("알림 추가")}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
export function Medication(view: PlanView) {
  const { plan, actions } = view;
  const [edit, setEdit] = useState<DailySlot | null>();
  const [settings, setSettings] = useState(false);
  const entry = checkIn(plan);
  const slots = dailyDoses(plan.day, plan.medicines, entry.doses);
  const close = () => {
    setEdit(undefined);
    setSettings(false);
    actions.clear();
  };
  const log = (row: DailySlot, state: Dose["state"]) => {
    if (actions.busy || row.index !== -1) return;
    const at = state === "taken" && plan.day === plan.today ? kstClock() : "";
    void actions.save("day", {
      id: plan.day,
      doses: updateDose(entry.doses, -1, { ...row.dose, state, at }),
    });
  };
  return (
    <section className="glass plan-panel plan-medicine" data-tone="rose">
      <header>
        <h2>
          <Pill size={17} />
          {t("약 복용")}
        </h2>
        <button type="button" className="plan-text" disabled={actions.busy} onClick={() => setSettings(true)}>
          <Bell size={14} />
          {t("복용 알림")}
          {plan.medicines.length > 0 && <small>{plan.medicines.length}</small>}
          <ChevronRight size={13} />
        </button>
      </header>
      {slots.length > 0 && (
        <div className="med-list med-day">
          {slots.map((row) => {
            const { dose, index } = row;
            return (
              <div key={row.key} data-state={index < 0 ? "waiting" : dose.state}>
                <button
                  className="med-change"
                  type="button"
                  disabled={actions.busy}
                  onClick={() => setEdit(row)}
                >
                  <strong>
                    {!!dose.slot && <time>{dose.slot}</time>} {dose.name || t("약 복용")}
                  </strong>
                  {dose.note && <small>{dose.note}</small>}
                </button>
                {index < 0 ? (
                  <div className="med-actions">
                    <button type="button" onClick={() => log(row, "skipped")} disabled={actions.busy}>
                      {t("건너뜀")}
                    </button>
                    <button type="button" onClick={() => log(row, "taken")} disabled={actions.busy}>
                      <Check size={15} />
                      {t("복용")}
                    </button>
                  </div>
                ) : (
                  <button
                    className="med-state"
                    type="button"
                    disabled={actions.busy}
                    onClick={() => setEdit(row)}
                  >
                    {dose.state === "taken" ? (
                      <>
                        <Check size={15} />
                        {dose.at} {t("복용함")}
                      </>
                    ) : (
                      <>
                        <CircleMinus size={14} />
                        {t("건너뜀")}
                      </>
                    )}
                    <Pencil size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <button className="med-add" type="button" disabled={actions.busy} onClick={() => setEdit(null)}>
        <Plus size={15} />
        {t("복용 기록")}
      </button>
      {edit !== undefined && (
        <DoseEditor key={edit?.key ?? "new"} {...view} initial={edit ?? undefined} close={close} />
      )}
      {settings && <ReminderSettings {...view} close={close} />}
    </section>
  );
}
