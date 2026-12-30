import { useEffect, useRef, useState, type FormEvent } from "react";
import { Activity, ChevronRight, Droplet, History, HeartPulse, Pencil, Plus, Wine } from "lucide-react";
import { Modal } from "./App";
import { ConfirmRemove, SaveRow, usePlannerDraft } from "./PlannerControls";
import { readingHistory } from "./dayRecord";
import {
  addDays,
  checkIn,
  formatDate,
  kstClock,
  type Alcohol,
  type GlucoseUnit,
  type Measurement,
  type ReadingContext,
  type ReadingKind,
  type PlanView,
} from "./plannerData";
import { t } from "./i18n";

const glucoseContexts = { "": "미지정", fasting: "공복", before: "식전", after: "식후", bedtime: "취침 전" };
const alcoholStates = { "": "미기록", yes: "마심", no: "안 마심" };
export const readingKinds = { glucose: "혈당", pressure: "혈압" };
const units: GlucoseUnit[] = ["mg/dL", "mmol/L"];

export function AlcoholRow({ plan, actions, done }: PlanView & { done?: () => void }) {
  const [preview, show] = useState<{ day: string; value: Alcohol }>();
  const waiting = useRef<Promise<void> | undefined>(undefined);
  // Leaving the quick-entry sheet must not close a different editor after a slow write.
  useEffect(() => () => { waiting.current = undefined; }, []);
  const selected = preview?.day === plan.day ? preview.value : (plan.journal[plan.day]?.alcohol ?? "");
  const choose = (value: Alcohol) => {
    if (value === selected) return;
    const batch = actions.setAlcohol(value);
    if (!batch) return;
    show({ day: plan.day, value });
    if (waiting.current === batch.done) return;
    waiting.current = batch.done;
    void batch.done.then(() => {
      if (waiting.current !== batch.done) return;
      waiting.current = undefined;
      show(undefined);
      if (!batch.failed) done?.();
    });
  };
  return (
    <div className="alcohol-row">
      <span>
        <Wine size={16} />
        {t("음주")}
      </span>
      <div className="plan-filters moment-choice" role="group" aria-label={t("음주 여부")}>
        {(Object.keys(alcoholStates) as Alcohol[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={selected === key}
            disabled={actions.busy}
            onClick={() => choose(key)}
          >
            {t(alcoholStates[key])}
          </button>
        ))}
      </div>
    </div>
  );
}

export type MeasureTarget = { part: ReadingKind; index?: number; day?: string };
type EditProps = PlanView & { target: MeasureTarget; close: () => void };
function MeasureInput({
  label,
  value,
  onChange,
  unit,
  decimal = false,
  optional = false,
  focus = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  decimal?: boolean;
  optional?: boolean;
  focus?: boolean;
}) {
  return (
    <label className="reading-value">
      <span>
        {t(label)}
        {!optional && (
          <small aria-hidden="true" className="input-need">
            {t("필수")}
          </small>
        )}
      </span>
      <span>
        <input
          type="text"
          aria-label={t(label)}
          autoFocus={focus}
          autoComplete="off"
          spellCheck={false}
          inputMode={decimal ? "decimal" : "numeric"}
          required={!optional}
          pattern={decimal ? "[0-9]{1,4}([.,][0-9]{1,2})?" : "[0-9]{1,3}"}
          placeholder="—"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  );
}

export function MeasurementEditor({ plan, actions, target, close }: EditProps) {
  const [entry] = useState(() => checkIn(plan, target.day));
  const { part: kind, index = -1 } = target;
  const value = entry.readings[index];
  const glucose = kind === "glucose";
  const [at, setAt] = useState(() => value?.at ?? (entry.id === plan.today ? kstClock() : ""));
  const [note, setNote] = useState(value?.note ?? "");
  const [systolic, setSystolic] = useState(value?.kind === "pressure" ? String(value.systolic) : "");
  const [diastolic, setDiastolic] = useState(value?.kind === "pressure" ? String(value.diastolic) : "");
  const [pulse, setPulse] = useState(value?.kind === "pressure" && value.pulse ? String(value.pulse) : "");
  const [sugar, setSugar] = useState(value?.kind === "glucose" ? String(value.value) : "");
  const [unit, setUnit] = useState<GlucoseUnit>(value?.kind === "glucose" ? value.unit : "mg/dL");
  const [context, setContext] = useState<ReadingContext>(value?.kind === "glucose" ? value.context : "");
  const number = Number(sugar.replace(",", "."));
  const sugarOk = /^\d{1,4}([.,]\d{1,2})?$/.test(sugar) && number > 0;
  const positive = (v: string) => /^\d{1,3}$/.test(v) && Number(v) > 0;
  const valid = glucose ? sugarOk : positive(systolic) && positive(diastolic) && (!pulse || positive(pulse));
  const invalid = glucose ? sugar && !sugarOk : [systolic, diastolic, pulse].some((v) => v && !positive(v));
  const full = index < 0 && entry.readings.length >= 256;
  async function update(row?: Measurement) {
    const readings = row
      ? index === -1
        ? [...entry.readings, row]
        : entry.readings.map((item, i) => (index === i ? row : item))
      : entry.readings.filter((_, i) => i !== index);
    const result = await actions.save("day", { id: entry.id, readings });
    if (result) close();
    return result;
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || full || actions.busy) return;
    void update(
      glucose
        ? { kind: "glucose", at, note, unit, context, value: number }
        : {
            kind: "pressure",
            at,
            note,
            systolic: Number(systolic),
            diastolic: Number(diastolic),
            pulse: pulse ? Number(pulse) : null,
          },
    );
  }
  const title = t(readingKinds[kind]);
  const exit = usePlannerDraft(close, actions.busy, [at, note, systolic, diastolic, pulse, sugar, unit, context]);
  return (
    <Modal
      title={t(value ? "{0} 수정" : "{0} 기록", [title])}
      className="plan-modal moment-dialog"
      onClose={close} beforeClose={exit.beforeClose}
    >
      <form inert={actions.busy} className="plan-form measurement-form" onSubmit={submit}>
        <div className="moment-date">
          {glucose ? <Droplet size={16} /> : <Activity size={16} />}
          {formatDate(entry.id, "long")}
        </div>
        {glucose ? (
          <div className="reading-glucose">
            <MeasureInput label="혈당" value={sugar} onChange={setSugar} focus decimal />
            <div className="plan-filters moment-choice" role="group" aria-label={t("단위")}>
              {units.map((u) => (
                <button key={u} type="button" aria-pressed={u === unit} onClick={() => setUnit(u)}>
                  {u}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="plan-two">
            <MeasureInput label="수축기" unit="mmHg" value={systolic} onChange={setSystolic} focus />
            <MeasureInput label="이완기" unit="mmHg" value={diastolic} onChange={setDiastolic} />
          </div>
        )}
        {invalid && (
          <small role="alert">
            {t(
              glucose
                ? "0보다 큰 수를 소수점 아래 둘째 자리까지 입력하세요."
                : "1~999 사이의 정수를 입력하세요.",
            )}
          </small>
        )}
        {glucose ? (
          <div className="plan-input">
            <span>{t("측정 조건")}</span>
            <div className="plan-filters moment-choice" role="group" aria-label={t("측정 조건")}>
              {(Object.keys(glucoseContexts) as ReadingContext[]).map((k) => (
                <button type="button" key={k} aria-pressed={context === k} onClick={() => setContext(k)}>
                  {t(glucoseContexts[k])}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <MeasureInput label="맥박" unit="bpm" value={pulse} onChange={setPulse} optional />
        )}
        <label className="moment-time">
          {t("측정 시각")}
          <input type="time" step={60} value={at} onChange={(e) => setAt(e.target.value)} />
        </label>
        <label>
          {t("메모")}
          <input value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} />
        </label>
        {full && <small role="alert">{t("더 이상 기록을 추가할 수 없습니다.")}</small>}
        <SaveRow valid={valid && !full} actions={actions} close={exit.cancel}>
          {value && <ConfirmRemove title={title + " " + at} actions={actions} remove={() => update()} />}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

type ReadingItem = ReturnType<typeof readingHistory>[number];
type ReadingListProps = { open: (target: MeasureTarget) => void; busy: boolean };

function MeasurementButton({
  item: { row, index, day },
  open,
  busy,
}: ReadingListProps & { item: ReadingItem }) {
  return (
    <button
      type="button"
      data-kind={row.kind}
      disabled={busy}
      onClick={() => open({ part: row.kind, index, day })}
    >
      <span>
        {row.kind === "glucose" ? <Droplet size={15} /> : <Activity size={15} />}
        {t(readingKinds[row.kind])}
      </span>
      <span>
        {row.kind === "glucose" ? (
          <>
            <b>{row.value}</b> {row.unit} {row.context && t(glucoseContexts[row.context])}
          </>
        ) : (
          <>
            <b>
              {row.systolic}/{row.diastolic}
            </b>{" "}
            mmHg {row.pulse && <>{row.pulse} bpm</>}
          </>
        )}
        {row.note && <small>{row.note}</small>}
      </span>
      {row.at ? <time>{row.at}</time> : <Pencil size={13} />}
    </button>
  );
}

const groupLabels = { all: "전체", ...readingKinds };
const historyPage = 30;

function MeasurementHistory({ plan, actions, close }: PlanView & { close: () => void }) {
  const [edit, setEdit] = useState<MeasureTarget>();
  const [period, setPeriod] = useState(30);
  const [kind, setKind] = useState<keyof typeof groupLabels>("all");
  const [limit, setLimit] = useState(historyPage);
  if (edit)
    return (
      <MeasurementEditor
        plan={plan}
        actions={actions}
        target={edit}
        close={() => {
          actions.clear();
          setEdit(undefined);
        }}
      />
    );
  const rows = readingHistory(plan, period, kind);
  return (
    <Modal title={t("측정 기록")} className="plan-modal reading-history" onClose={close}>
      <div className="plan-tools">
        <div className="plan-filters" role="group" aria-label={t("측정 항목")}>
          {(Object.keys(groupLabels) as (keyof typeof groupLabels)[]).map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k);
                setLimit(historyPage);
              }}
            >
              {t(groupLabels[k])}
            </button>
          ))}
        </div>
        <div className="plan-filters" role="group" aria-label={t("기간")}>
          {[7, 30].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={period === n}
              onClick={() => {
                setPeriod(n);
                setLimit(historyPage);
              }}
            >
              {t("{0}일", [n])}
            </button>
          ))}
        </div>
      </div>
      <div className="plan-inline plan-hint" aria-live="polite">
        <span>
          {formatDate(addDays(plan.day, 1 - period))} – {formatDate(plan.day)}
        </span>
        <span>{t("{0}회", [rows.length])}</span>
      </div>
      <div className="reading-list" key={kind + period} data-tone="sky">
        {!rows.length && <p className="plan-hint">{t("선택한 기간에 측정 기록 없음")}</p>}
        {rows.slice(0, limit).map((item, i) => (
          <div key={item.day + "-" + item.index}>
            {rows[i - 1]?.day !== item.day && <h3>{formatDate(item.day, "long")}</h3>}
            <MeasurementButton item={item} open={setEdit} busy={actions.busy} />
          </div>
        ))}
        {limit < rows.length && (
          <button className="plan-text" type="button" onClick={() => setLimit(limit + historyPage)}>
            {t("더 보기")}
          </button>
        )}
      </div>
    </Modal>
  );
}

export function Measurements(view: PlanView) {
  const { plan, actions } = view;
  const [edit, setEdit] = useState<MeasureTarget>();
  const [history, setHistory] = useState(false);
  const rows = readingHistory(plan, 1);
  return (
    <section className="glass plan-panel plan-measures" data-tone="sky">
      <header>
        <h2>
          <HeartPulse size={17} />
          {t("측정 기록")}
        </h2>
        {rows.length > 0 && <span>{t("{0}회", [rows.length])}</span>}
        <button className="plan-text" disabled={actions.busy} type="button" onClick={() => setHistory(true)}>
          <History size={14} />
          {t("모아 보기")}
          <ChevronRight size={13} />
        </button>
      </header>
      {rows.length > 0 && (
        <div className="reading-list">
          {rows.map((item) => (
            <MeasurementButton key={item.index} item={item} open={setEdit} busy={actions.busy} />
          ))}
        </div>
      )}
      <div className="reading-add">
        <button
          type="button"
          data-tone="sky"
          onClick={() => setEdit({ part: "glucose" })}
          disabled={actions.busy}
        >
          <Droplet size={16} />
          {t("혈당")}
          <Plus size={14} />
        </button>
        <button
          type="button"
          data-tone="rose"
          onClick={() => setEdit({ part: "pressure" })}
          disabled={actions.busy}
        >
          <Activity size={16} />
          {t("혈압")}
          <Plus size={14} />
        </button>
      </div>
      {edit && (
        <MeasurementEditor
          {...view}
          target={edit}
          close={() => {
            setEdit(undefined);
            actions.clear();
          }}
        />
      )}
      {history && <MeasurementHistory {...view} close={() => setHistory(false)} />}
    </section>
  );
}
