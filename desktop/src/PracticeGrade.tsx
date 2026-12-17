import { useRef, useState } from "react";
import {
  BookOpenCheck,
  Check,
  ChevronDown,
  CircleCheck,
  ClipboardCheck,
  Headphones,
  NotebookPen,
  Star,
} from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { t, locale } from "./i18n";
import { duration } from "./plannerData";
import {
  type Paper,
  type Assessment,
  type Attempt,
  type Field,
  type Mark,
  blankGrade,
  blankMark,
  revision,
} from "./practiceModel";
import { report, ratings, displayPoint, type evaluate } from "./practiceScore";
import { creditedSeconds, minute } from "./practiceTime";
import { errorText, type ExamController } from "./usePracticeTimer";
const korea = 9 * 60 * minute;
const when = (s: number) => new Date(s + korea).toISOString().slice(0, 16);
export const stampText = (stamp: number) =>
  new Intl.DateTimeFormat(locale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Seoul",
  }).format(stamp);

export function briefScore(p: Paper, a: Assessment) {
  const { score, any, max, checked, hits, rows } = report(p, a);
  if (p.rule === "rating") return a.rating || t("채점 전");
  if (score !== null) return displayPoint(score) + " / " + displayPoint(max);
  if (any)
    return rows
      .filter((x) => x.value !== null)
      .map((x) => displayPoint(x.value!))
      .join(" / ");
  return checked ? t("정답 {0} / {1}", [hits, checked]) : t("채점 전");
}
const numeric = (s: string) => (s.trim() === "" ? null : Number(s));
type GradeRow = {
  f: Field;
  m: Mark;
  update: (m: Partial<Mark>) => void;
  row: ReturnType<typeof evaluate>;
  band: boolean;
};
function SubjectMark({ f, m, update, row, band }: GradeRow) {
  const [shown, expand] = useState(!!(m.answers || m.key || m.weights));
  const counted = !!(row.answerLength || row.keyLength);
  const calculated = row.automatic !== null;
  const compare = f.count > 0 && f.method !== "manual";
  const name = t(f.name);
  const max = f.count * 12 + 150;
  const label = t(f.method === "scale" ? "환산 점수" : "점수");
  return (
    <section className="exam-mark-row">
      <div className="exam-mark-top">
        <div>
          <b>{name}</b>
          {f.cut > 0 && <small>{t("최저 {0}점", [f.cut])}</small>}
        </div>
        {compare ? (
          <button
            type="button"
            className="exam-check"
            aria-expanded={shown}
            aria-label={name + " " + t("답안 대조")}
            onClick={() => expand((v) => !v)}
          >
            <ClipboardCheck size={14} />
            {t("답안 대조")}
            <ChevronDown size={12} />
          </button>
        ) : (
          <span />
        )}
        {compare ? (
          <label className="exam-split">
            <span>{t("정답 수")}</span>
            <div>
              <input
                type="number"
                min={0}
                max={f.count}
                aria-label={name + " " + t("정답 수")}
                placeholder="–"
                disabled={counted}
                value={(counted ? row.hits : m.hits) ?? ""}
                onChange={(e) => update({ hits: numeric(e.target.value) })}
              />
              <span>/ {f.count}</span>
            </div>
          </label>
        ) : (
          <span />
        )}
        <label className="exam-split">
          <span>{label}</span>
          <div>
            <input
              type="number"
              min={0}
              max={f.full}
              disabled={calculated}
              step={band ? 0.5 : "any"}
              placeholder="–"
              aria-label={name + " " + label}
              value={calculated ? displayPoint(row.automatic!) : (m.value ?? "")}
              onChange={(e) => update({ value: numeric(e.target.value) })}
            />
            <span>/ {f.full}</span>
          </div>
        </label>
      </div>
      {shown && compare && (
        <div className="exam-answers">
          <p>{t("문항 순서대로 입력하세요. 빈 답은 ‘-’로 표시하고 두 자리 이상인 답은 띄어 쓰세요.")}</p>
          <label>
            {t("정답")}
            <textarea
              rows={2}
              spellCheck={false}
              value={m.key}
              maxLength={max}
              aria-label={name + " " + t("정답")}
              placeholder="1 3 2 4 5 …"
              onChange={(e) => update({ key: e.target.value, hits: null })}
            />
            <small>
              {row.keyLength} / {f.count}
            </small>
          </label>
          <label>
            {t("내 답")}
            <textarea
              rows={2}
              spellCheck={false}
              value={m.answers}
              maxLength={max}
              aria-label={name + " " + t("내 답")}
              placeholder="1 3 - 4 5 …"
              onChange={(e) => update({ answers: e.target.value, hits: null })}
            />
            <small>
              {row.answerLength} / {f.count}
            </small>
          </label>
          {f.method === "points" && (
            <label>
              {t("배점")}
              <textarea
                rows={2}
                spellCheck={false}
                value={m.weights}
                maxLength={max}
                aria-label={name + " " + t("배점")}
                placeholder={t("선택 입력")}
                onChange={(e) => update({ weights: e.target.value })}
              />
              <small>
                {displayPoint(row.weightSum)} / {f.full}
              </small>
            </label>
          )}
          {row.correct.length + row.wrong.length > 0 && !row.error && (
            <div className="exam-wrong">
              {row.wrong.length ? (
                <>
                  <b>{t("오답")}</b>
                  {row.wrong.map((n) => (
                    <span key={n}>{n}</span>
                  ))}
                </>
              ) : (
                <b>{t("모두 정답")}</b>
              )}
            </div>
          )}
        </div>
      )}
      {row.error ? (
        <p role="alert" className="exam-warning">
          {t(row.error)}
        </p>
      ) : row.fail ? (
        <p className="exam-warning">{t("영역별 기준 미달")}</p>
      ) : row.rate !== null ? (
        <p className="exam-hit">{t("정답률 {0}%", [displayPoint(row.rate)])}</p>
      ) : null}
    </section>
  );
}
export type AssessmentProps = {
  timer: ExamController;
  context: string;
  paper: Paper;
  existing?: Attempt;
  label: string;
  done?: (record: Attempt) => void;
  close: () => void;
  justFinished?: boolean;
};
export function AssessmentDialog({
  timer,
  context,
  paper,
  existing,
  label,
  close,
  done,
  justFinished,
}: AssessmentProps) {
  const [round, setRound] = useState(existing?.label ?? label);
  const [stamp, changeStamp] = useState(() => when(existing?.stamp ?? Date.now()));
  const [spent, changeTime] = useState(() => existing?.spent ?? 0);
  const [assessment, change] = useState<Assessment>(() => existing?.assessment ?? blankGrade());
  const [saving, wait] = useState(false);
  const [dirty, touch] = useState(false);
  const [discard, ask] = useState(false);
  const [error, fail] = useState("");
  const savingRef = useRef(false);
  const date =
    stamp === when(existing?.stamp ?? 1) && existing ? existing.stamp : Date.parse(stamp + "+09:00");
  const result = report(paper, assessment);
  const valid =
    !!date &&
    date > 0 &&
    date <= Date.now() + minute &&
    Number.isInteger(spent) &&
    spent >= 0 &&
    spent <= 1440 * minute;
  const closeNow = () => {
    if (justFinished) timer.stop();
    close();
  };
  const dismiss = () => {
    if (!saving) {
      if (dirty) ask(true);
      else closeNow();
    }
  };
  const patch = (diff: Partial<Assessment>) => {
    touch(true);
    ask(false);
    fail("");
    change((a) => ({ ...a, ...diff }));
  };
  const update = (index: number, diff: Partial<Mark>) => {
    const marks = paper.fields.map((_, i) => assessment.marks[i] ?? blankMark());
    marks[index] = { ...marks[index], ...diff };
    if (!result.rows[index].automatic && diff.value === undefined && paper.fields[index].method === "equal")
      marks[index].value = null;
    patch({ marks, overall: null });
  };
  const save = async () => {
    if (!valid || savingRef.current || result.error) return;
    savingRef.current = true;
    try {
      wait(true);
      fail("");
      const item = await rpc<Attempt>("practice.save", {
        kind: "record",
        context,
        paper,
        assessment,
        label: round,
        stamp: date,
        spent,
        ...(existing ? revision(existing) : {}),
      });
      done?.(item);
      closeNow();
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
      savingRef.current = false;
    }
  };
  const byScore = !["rating", "separate"].includes(paper.rule);
  const isBand = paper.rule === "band";
  return (
    <Modal
      title={t(justFinished ? "시험을 마쳤습니다" : existing ? "응시 기록" : "기록 추가")}
      onClose={dismiss}
      className="exam-dialog exam-grade"
      wide
    >
      <div className="exam-body">
        <div className="exam-grade-brief">
          <h3>{paper.title}</h3>
          {justFinished && timer.playing !== undefined && (
            <button type="button" onClick={timer.stop}>
              <Headphones size={15} />
              {t("소리 끄기")}
            </button>
          )}
        </div>
        <div className="exam-meta">
          <label>
            <span>
              {t("응시 일시")}{" "}
              <small className="exam-needed" aria-hidden="true">
                {t("필수")}
              </small>
            </span>
            <input
              aria-label={t("응시 일시")}
              required
              type="datetime-local"
              value={stamp}
              max={when(Date.now())}
              onChange={(e) => {
                touch(true);
                changeStamp(e.target.value);
              }}
            />
          </label>
          <label>
            {t("회차")}
            <input
              type="text"
              maxLength={90}
              value={round}
              placeholder={t("선택 입력")}
              onChange={(e) => {
                touch(true);
                setRound(e.target.value);
              }}
            />
          </label>
          {existing ? (
            <div>
              <span>{t("풀이 시간")}</span>
              <strong>{spent >= 1000 ? duration(creditedSeconds(spent)) : t("{0}초", [0])}</strong>
            </div>
          ) : (
            <label>
              {t("풀이 시간(분)")}
              <input
                type="number"
                min="0"
                max="1440"
                placeholder={t("선택 입력")}
                value={spent / minute || ""}
                onChange={(e) => {
                  touch(true);
                  changeTime(Number(e.target.value) * minute);
                }}
              />
            </label>
          )}
        </div>
        <div className="exam-section-heading">
          <h3>
            <BookOpenCheck size={17} />
            {t("가채점")}
          </h3>
          {paper.target > 0 && <small>{t("기준 {0}점", [paper.target])}</small>}
        </div>
        {paper.fields.some((f) => f.method === "scale") && (
          <p className="exam-hint">{t("성적표나 해당 회차의 공식 환산표에 나온 점수를 입력하세요.")}</p>
        )}
        {paper.fields.some((f) => f.method === "points") && (
          <p className="exam-hint">
            {t("배점을 입력하면 점수가 자동으로 계산됩니다. 배점을 모르면 점수만 입력하세요.")}
          </p>
        )}
        {paper.rule === "rating" ? (
          <div className="exam-ratings">
            {ratings.map((r) => (
              <button
                type="button"
                key={r}
                aria-pressed={assessment.rating === r}
                onClick={() => patch({ rating: r === assessment.rating ? "" : r })}
              >
                {r}
              </button>
            ))}
          </div>
        ) : (
          <div className="exam-marks">
            {paper.fields.map((f, i) => (
              <SubjectMark
                f={f}
                key={i}
                band={isBand}
                m={assessment.marks[i] ?? blankMark()}
                row={result.rows[i]}
                update={(diff) => update(i, diff)}
              />
            ))}
          </div>
        )}
        {byScore && paper.fields.length > 1 && (
          <div className="exam-result">
            <div>
              <b>{t(isBand ? "종합 점수" : paper.rule === "mean" ? "평균" : "총점")}</b>
              {result.complete ? (
                <strong>{displayPoint(result.score!)}</strong>
              ) : (
                <input
                  aria-label={t("총점")}
                  type="number"
                  min={0}
                  step={isBand ? 0.5 : "any"}
                  max={result.max}
                  placeholder="–"
                  value={assessment.overall ?? ""}
                  onChange={(e) => patch({ overall: numeric(e.target.value) })}
                />
              )}
              <span>/ {result.max}</span>
            </div>
            {result.groups && (
              <span>
                {t("영역군별 점수")} {result.groups.map(displayPoint).join(" / ")}
              </span>
            )}
          </div>
        )}
        <div className="exam-section-heading">
          <h3>
            <NotebookPen size={17} />
            {t("시험 후기")}
          </h3>
          <div className="exam-stars" role="group" aria-label={t("만족도")}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className="icon-button"
                aria-label={t("만족도 {0}점", [n])}
                aria-pressed={assessment.stars === n}
                onClick={() => patch({ stars: n === assessment.stars ? 0 : n })}
              >
                <Star size={21} fill={assessment.stars >= n ? "currentColor" : "none"} />
              </button>
            ))}
          </div>
        </div>
        <textarea
          rows={3}
          aria-label={t("시험 후기")}
          maxLength={2500}
          value={assessment.note}
          placeholder={t("헷갈린 문제, 다음 시험에서 보완할 점")}
          onChange={(e) => patch({ note: e.target.value })}
        />
      </div>
      <div className="exam-foot">
        {discard ? (
          <>
            <span>{t("변경 사항을 버릴까요?")}</span>
            <button type="button" onClick={() => ask(false)}>
              {t("계속 작성")}
            </button>
            <button type="button" className="exam-danger" onClick={closeNow}>
              {t("버리기")}
            </button>
          </>
        ) : (
          <>
            {error || !valid || result.error ? (
              <span role="alert" className="exam-warning">
                {t(error || (!valid ? "응시 일시와 풀이 시간을 확인하세요." : result.error))}
              </span>
            ) : (
              <div className="exam-verdict" aria-live="polite">
                {result.pass !== null && (
                  <span data-pass={result.pass}>
                    <CircleCheck size={15} />
                    {t(result.pass ? "기준 충족" : "기준 미달")}
                  </span>
                )}
                {result.level && <b>{t("{0}급", [result.level])}</b>}
                {justFinished && !dirty && <small>{t("학습 기록에는 풀이 시간만 반영했습니다.")}</small>}
              </div>
            )}
            <button type="button" disabled={saving} onClick={dismiss}>
              {t(justFinished && !dirty ? "나중에 채점" : "취소")}
            </button>
            <button
              type="button"
              disabled={saving || !valid || !!result.error}
              className="primary"
              onClick={() => void save()}
            >
              <Check size={15} />
              {t("저장")}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
