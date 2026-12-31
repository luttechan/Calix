import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  ChevronDown,
  CircleHelp,
  Clipboard,
  CopyCheck,
  Headphones,
  ListOrdered,
  Plus,
  Radio,
  Settings2,
  Timer,
  Trash2,
} from "lucide-react";
import { Modal } from "./App";
import { t } from "./i18n";
import {
  type Stage,
  type Field,
  type Paper,
  type Published,
  type Signal,
  type Method,
  stage,
  field,
  paperSlice,
} from "./practiceModel";
import { schedule, referenceStart, isCsat, minute, hhmm, type Clip } from "./practiceTime";
import { slotIds } from "./practiceAudio";
import { type ExamController } from "./usePracticeTimer";
import { signalName } from "./PracticeSignals";

const methods: Record<Method, string> = {
  equal: "균등 배점",
  points: "문항별 배점",
  scale: "환산 점수",
  manual: "점수 입력",
};
export const labelFor = (p: Published) => t(p.family) + (p.option ? " " + t(p.option) : "");
function NumberField({
  value,
  label,
  min = 0,
  max,
  change,
  decimal = false,
}: {
  value: number;
  label: string;
  min?: number;
  max: number;
  change: (n: number) => void;
  decimal?: boolean;
}) {
  const [empty, clear] = useState(false);
  return (
    <input
      type="number"
      min={min}
      max={max}
      step={decimal ? "any" : 1}
      aria-label={label}
      value={!value && (empty || min > 0) ? "" : value}
      placeholder="0"
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => clear(false)}
      onChange={(e) => {
        clear(e.target.value === "");
        change(Number(e.target.value));
      }}
    />
  );
}
type TimetableProps = {
  paper: Paper;
  patch: (diff: Partial<Paper>) => void;
  timer: ExamController;
  source?: Published;
  openAudio: () => void;
  from: number;
  one: boolean;
};
function GradeFields({ paper, patch }: { paper: Paper; patch: TimetableProps["patch"] }) {
  const change = (i: number, diff: Partial<Field>) =>
    patch({ fields: paper.fields.map((f, j) => (i === j ? { ...f, ...diff } : f)) });
  return (
    <details className="exam-extra" open={paper.code === "custom" ? true : undefined}>
      <summary>
        <ListOrdered size={16} />
        {t("가채점 설정")}
        <small>{t("영역 {0}개", [paper.fields.length])}</small>
        <ChevronDown size={15} />
      </summary>
      <div className="exam-field-set">
        {paper.rule === "rating" ? (
          <p>{t("등급으로 기록")}</p>
        ) : (
          <>
            <div className="exam-field-head">
              <span>
                {t("영역")}
                <small className="exam-star" title={t("필수")}>
                  *
                </small>
              </span>
              <span>{t("문항 수")}</span>
              <span>
                {t("만점")}
                <small className="exam-star" title={t("필수")}>
                  *
                </small>
              </span>
              <span>{t("채점 방식")}</span>
              <span>{t("최저점")}</span>
            </div>
            {paper.fields.map((f, i) => (
              <div className="exam-field" key={i}>
                <input
                  type="text"
                  maxLength={48}
                  required
                  value={f.name}
                  aria-label={t("영역") + " " + (i + 1)}
                  onChange={(e) => change(i, { name: e.target.value })}
                />
                <NumberField
                  label={f.name + " " + t("문항 수")}
                  value={f.count}
                  max={500}
                  change={(count) => change(i, { count })}
                />
                <NumberField
                  label={f.name + " " + t("만점")}
                  value={f.full}
                  min={0.1}
                  max={10000}
                  decimal
                  change={(full) => change(i, { full })}
                />
                <select
                  aria-label={f.name + " " + t("채점 방식")}
                  value={f.method}
                  onChange={(e) => change(i, { method: e.target.value as Method })}
                >
                  {Object.entries(methods).map(([id, name]) => (
                    <option key={id} value={id}>
                      {t(name)}
                    </option>
                  ))}
                </select>
                <NumberField
                  label={f.name + " " + t("최저점")}
                  value={f.cut}
                  max={f.full}
                  decimal
                  change={(cut) => change(i, { cut })}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={f.name + " " + t("영역 삭제")}
                  title={t("영역 삭제")}
                  disabled={paper.fields.length < 2}
                  onClick={() => patch({ fields: paper.fields.filter((_, j) => i !== j) })}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <div className="exam-group exam-field-actions">
              <button
                type="button"
                disabled={paper.fields.length >= 24}
                onClick={() =>
                  patch({
                    fields: [
                      ...paper.fields,
                      field(t("영역") + " " + (paper.fields.length + 1), 20, 100, "equal"),
                    ],
                  })
                }
              >
                <Plus size={15} />
                {t("영역 추가")}
              </button>
              {paper.code === "custom" && (
                <label>
                  {t("집계")}
                  <select
                    value={paper.rule}
                    onChange={(e) => {
                      const rule = e.target.value as Paper["rule"];
                      patch(rule === "separate" ? { rule, target: 0 } : { rule });
                    }}
                  >
                    <option value="sum">{t("합계")}</option>
                    <option value="mean">{t("평균")}</option>
                    <option value="separate">{t("영역별")}</option>
                  </select>
                </label>
              )}
              {paper.rule !== "separate" && (
                <label>
                  {t("기준 점수")}
                  <NumberField
                    value={paper.target}
                    label={t("기준 점수")}
                    max={100000}
                    decimal
                    change={(target) => patch({ target })}
                  />
                </label>
              )}
            </div>
          </>
        )}
      </div>
    </details>
  );
}

function SourceList({ source }: { source: Published }) {
  const [copied, set] = useState("");
  return (
    <details className="exam-extra">
      <summary>
        <CircleHelp size={16} />
        {t("시험 안내 출처")}
        <ChevronDown size={15} />
      </summary>
      <div className="exam-ref-list">
        {source.refs.map((url) => (
          <button
            type="button"
            key={url}
            title={url}
            onClick={() =>
              void navigator.clipboard.writeText(url).then(
                () => set(url),
                () => set("fail"),
              )
            }
          >
            <span>{new URL(url).hostname}</span>
            {copied === url ? (
              <>
                <CopyCheck size={14} />
                {t("복사됨")}
              </>
            ) : (
              <>
                <Clipboard size={14} />
                {t("주소 복사")}
              </>
            )}
          </button>
        ))}
        {copied === "fail" && <p>{source.refs.join("\n")}</p>}
      </div>
    </details>
  );
}
function startName(s: Stage) {
  return t(s.name);
}
function BroadcastLog({ paper, timer }: { paper: Paper; timer: ExamController }) {
  const base = referenceStart(paper);
  const audio = schedule(paper).cues;
  const hint = (clip: Clip) =>
    clip === "bell"
      ? t("종소리")
      : clip === "english"
        ? timer.slots.english || t("미등록")
        : typeof clip === "number"
          ? String(clip).padStart(3, "0") + ".mp3"
          : timer.slots[clip];
  return (
    <details className="exam-extra">
      <summary>
        <Radio size={16} />
        {t("방송 시간표")}
        <small>{t("{0}개", [audio.length])}</small>
        <ChevronDown size={15} />
      </summary>
      <ol className="exam-cues">
        {audio.map((c) => (
          <li key={c.at + "-" + c.stage + "-" + c.label}>
            <time>{hhmm(base + c.at / minute)}</time>
            <span>{startName(paper.stages[c.stage])}</span>
            <b>{t(c.label)}</b>
            <small>{hint(c.clip)}</small>
          </li>
        ))}
      </ol>
    </details>
  );
}
function StageOptions({
  stage: s,
  csat,
  index,
  total,
  timer,
  close,
  patch,
  move,
  remove,
  openAudio,
}: {
  stage: Stage;
  csat: boolean;
  index: number;
  total: number;
  timer: ExamController;
  close: () => void;
  patch: (diff: Partial<Stage>) => void;
  move: (dir: number) => void;
  remove: () => void;
  openAudio: () => void;
}) {
  const [confirm, ask] = useState(false);
  return (
    <Modal title={t("교시 설정")} className="exam-dialog exam-small" onClose={close}>
      <div className="exam-body">
        <label>
          <span>
            {t("교시 이름")}{" "}
            <small className="exam-needed" aria-hidden="true">
              {t("필수")}
            </small>
          </span>
          <input
            aria-label={t("교시 이름")}
            required
            type="text"
            maxLength={48}
            value={s.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          {t("종료음")}
          <select value={s.sound} onChange={(e) => patch({ sound: e.target.value as Signal })}>
            <option value="auto">{t(csat ? "시간표 방송" : "기본 종료음")}</option>
            <option value="bell">{t("종소리")}</option>
            <option value="silent">{t("무음")}</option>
            {slotIds
              .slice(1)
              .filter((id) => !!timer.slots[id] || id === s.sound)
              .map((id) => (
                <option key={id} value={id}>
                  {timer.slots[id] || t("음원 없음")}
                </option>
              ))}
          </select>
        </label>
        <button type="button" disabled={!!timer.run} onClick={openAudio}>
          <Headphones size={15} />
          {t("시험 소리")}
        </button>
        {index < total - 1 && (
          <label>
            {t("다음 교시 준비 시간(분)")}
            <NumberField label={t("준비 시간")} max={120} value={s.prep} change={(prep) => patch({ prep })} />
          </label>
        )}
        {!csat && total > 1 && (
          <div className="exam-group">
            <button type="button" disabled={!index} onClick={() => move(-1)}>
              <ArrowUp size={15} />
              {t("앞으로")}
            </button>
            <button type="button" disabled={index === total - 1} onClick={() => move(1)}>
              <ArrowDown size={15} />
              {t("뒤로")}
            </button>
          </div>
        )}
      </div>
      <div className="exam-foot">
        {total > 1 && (
          <button type="button" className="exam-danger" onClick={() => (confirm ? remove() : ask(true))}>
            <Trash2 size={15} />
            {t(confirm ? "삭제 확인" : "교시 삭제")}
          </button>
        )}
        <button type="button" className="primary" onClick={close}>
          {t("완료")}
        </button>
      </div>
    </Modal>
  );
}

export function Timetable({ paper, patch, timer, source, openAudio, from, one }: TimetableProps) {
  const [editing, set] = useState<number>();
  const csat = isCsat(paper);
  const first = referenceStart(paper),
    clock = schedule(paper);
  const phases = clock.phases.filter((p) => p.kind === "exam");
  const stages = paper.stages;
  const sync =
    paper.fields.length === stages.length && paper.fields.every((f, i) => f.name === stages[i].name);
  const change = (index: number, diff: Partial<Stage>) => {
    const fields =
      diff.name !== undefined && sync
        ? paper.fields.map((f, i) => (index === i ? { ...f, name: diff.name! } : f))
        : paper.fields;
    patch({ stages: stages.map((s, i) => (index === i ? { ...s, ...diff } : s)), fields });
  };
  const selected = editing === undefined ? undefined : stages[editing];
  const close = () => set(undefined);
  const remove = (index: number) => {
    patch({
      stages: stages.filter((_, i) => i !== index),
      ...(sync ? { fields: paper.fields.filter((_, i) => i !== index), target: 0 } : {}),
    });
    close();
  };
  const move = (from: number, to: number) => {
    const swap = <T,>(a: T[]) => a.map((s, i) => (i === from ? a[to] : i === to ? a[from] : s));
    patch({ stages: swap(stages), ...(sync ? { fields: swap(paper.fields) } : {}) });
    set(to);
  };
  const range = paperSlice(paper, from, one);
  const extra = csat || stages.slice(0, -1).some((s) => s.prep > 0);
  return (
    <>
      <div className="exam-section-heading">
        <h3>
          <Timer size={16} />
          {t("시간표")}
          <small>{t("분 단위")}</small>
        </h3>
        {csat ? (
          from === 0 && (
            <label className="exam-check-line">
              <input
                type="checkbox"
                checked={!!paper.intro}
                onChange={(e) =>
                  patch({ intro: e.currentTarget.checked ? (stages[0].call === "korean" ? 35 : 15) : 0 })
                }
              />
              {t("입실부터 시작")}
            </label>
          )
        ) : (
          <button
            type="button"
            disabled={stages.length >= 20}
            onClick={() => {
              const title = t("{0}교시", [stages.length + 1]);
              patch({
                stages: [...stages, stage(title, 60)],
                ...(sync && paper.code === "custom"
                  ? { fields: [...paper.fields, field(title, 20, 100, "equal")] }
                  : {}),
              });
            }}
          >
            <Plus size={14} />
            {t("교시 추가")}
          </button>
        )}
      </div>
      <div className="exam-lines" data-extra={extra} data-csat={csat}>
        <div className="exam-lines-head">
          <span>{t(csat ? "시각" : "순서")}</span>
          <span>
            {t("과목")}
            {!csat && (
              <small className="exam-star" title={t("필수")}>
                *
              </small>
            )}
          </span>
          <span>
            {t("시험")}
            <small className="exam-star" title={t("필수")}>
              *
            </small>
          </span>
          <span>{t("휴식")}</span>
          {extra && <span>{t("준비")}</span>}
          <span />
        </div>
        {range.intro > 0 && (
          <div className="exam-lines-intro">
            <time>{hhmm(first)}</time>
            <b>{t("입실 및 준비")}</b>
            <span>{t("{0}분", [paper.intro])}</span>
          </div>
        )}
        {stages.map((s, i) => {
          const label = startName(s) || t("{0}교시", [i + 1]);
          const opt = label + " " + t("교시 설정"),
            last = i === stages.length - 1;
          return (
            <div className="exam-line" key={i} data-skipped={i < from || (one && i !== from)}>
              <time>
                {csat
                  ? hhmm(first + (phases.find((p) => p.stage === i)?.start ?? 0) / minute)
                  : String(i + 1).padStart(2, "0")}
              </time>
              <div>
                {csat ? (
                  <b>{label}</b>
                ) : (
                  <input
                    type="text"
                    value={s.name}
                    required
                    maxLength={48}
                    aria-label={t("교시 이름") + " " + (i + 1)}
                    onChange={(e) => change(i, { name: e.target.value })}
                  />
                )}
                {s.sound !== "auto" && (
                  <small>
                    <Bell size={11} />
                    {signalName(s, csat, timer.slots)}
                  </small>
                )}
              </div>
              <NumberField
                label={label + " " + t("시험 시간")}
                min={1}
                max={720}
                value={s.minutes}
                change={(minutes) => change(i, { minutes })}
              />
              {last ? (
                <span>–</span>
              ) : (
                <NumberField
                  label={label + " " + t("쉬는 시간")}
                  max={240}
                  value={s.rest}
                  change={(rest) => change(i, { rest })}
                />
              )}
              {extra &&
                (last ? (
                  <span>–</span>
                ) : (
                  <NumberField
                    label={label + " " + t("준비 시간")}
                    max={120}
                    value={s.prep}
                    change={(prep) => change(i, { prep })}
                  />
                ))}
              <button
                type="button"
                className="icon-button"
                title={opt}
                aria-label={opt}
                onClick={() => set(i)}
              >
                <Settings2 size={16} />
              </button>
            </div>
          );
        })}
      </div>
      {source?.note && <p className="exam-hint">{t(source.note)}</p>}
      {csat && <BroadcastLog paper={range} timer={timer} />}
      <GradeFields paper={paper} patch={patch} />
      {source && <SourceList source={source} />}
      {selected && editing !== undefined && (
        <StageOptions
          stage={selected}
          csat={csat}
          index={editing}
          total={stages.length}
          timer={timer}
          patch={(d) => change(editing, d)}
          close={close}
          move={(dir) => move(editing, editing + dir)}
          remove={() => remove(editing)}
          openAudio={() => {
            close();
            openAudio();
          }}
        />
      )}
    </>
  );
}
