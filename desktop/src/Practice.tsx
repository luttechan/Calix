import { useGuideSection } from "./MenuGuide";
import { createPortal } from "react-dom";
import { memo, useCallback, useState, useRef, useEffect, useMemo, type ReactNode } from "react";
import {
  Bookmark,
  BookOpenCheck,
  Check,
  History,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { rpc } from "./bridge";
import { Modal, useCalix } from "./App";
import { PageHeading } from "./PageHeading";
import { t, useLanguage } from "./i18n";
import { duration } from "./plannerData";
import { ExamBackgroundPicker } from "./ClockEditor";
import {
  type Paper,
  type Published,
  type Attempt,
  type Plan,
  customPaper,
  validatePaper,
  copyPaper,
  paperSlice,
  revision,
} from "./practiceModel";
import { papers, byCode } from "./practiceCatalogue";
import { clockText, schedule, isCsat } from "./practiceTime";
import { Browse, SavedPapers, Attempts, ChooseFormat } from "./PracticeBrowse";
import { SoundWindow, Readiness, missingSignal } from "./PracticeSignals";
import { AssessmentDialog } from "./PracticeGrade";
import { Timetable, labelFor } from "./PracticeEditor";
import { ExamTimer, ExamBackdrop } from "./PracticeTimer";
import { usePracticeTimer, errorText } from "./usePracticeTimer";
import "./practice.css";

// The timer ticks while the catalogue is open. Keep its rows stable between ticks.
const ExamLibrary = memo(Browse);

type Sheet = "sound" | "background" | "saved" | "save" | "start" | "attempt" | "finish" | "reset";
type Current = { paper: Paper; plan?: Plan; preset?: Published };
function SavePlan({
  current,
  close,
  done,
  context,
}: {
  current: Current;
  close: () => void;
  done: (p: Plan) => void;
  context: string;
}) {
  const [title, set] = useState(current.paper.title);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const save = async (overwrite: boolean) => {
    if (busy || !title.trim()) return;
    try {
      wait(true);
      fail("");
      const plan = await rpc<Plan>("practice.save", {
        context,
        kind: "plan",
        paper: { ...current.paper, title },
        ...(overwrite && current.plan ? revision(current.plan) : {}),
      });
      done(plan);
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  };
  return (
    <Modal
      title={t("시간표 저장")}
      className="exam-dialog exam-small"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="exam-body">
        <label>
          <span>
            {t("시험 이름")}{" "}
            <small className="exam-needed" aria-hidden="true">
              {t("필수")}
            </small>
          </span>
          <input
            aria-label={t("시험 이름")}
            required
            autoFocus
            type="text"
            maxLength={90}
            value={title}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {error && (
          <p className="exam-warning" role="alert">
            {t(error)}
          </p>
        )}
      </div>
      <div className="exam-foot">
        <button type="button" disabled={busy} onClick={close}>
          {t("취소")}
        </button>
        {current.plan && (
          <button type="button" disabled={busy || !title.trim()} onClick={() => void save(false)}>
            {t("새로 저장")}
          </button>
        )}
        <button
          type="button"
          disabled={busy || !title.trim()}
          className="primary"
          onClick={() => void save(!!current.plan)}
        >
          {t(current.plan ? "덮어쓰기" : "저장")}
        </button>
      </div>
    </Modal>
  );
}
const standard = (item: Published): Current => {
  const paper = copyPaper(item);
  paper.title = labelFor(item);
  for (const row of [...paper.stages, ...paper.fields]) row.name = t(row.name);
  return { paper, preset: item };
};
export default function Practice({
  visible,
  context,
  open,
}: {
  visible: boolean;
  context: string;
  open: () => void;
}) {
  const language = useLanguage();
  const { data } = useCalix();
  const [choice, setCurrent] = useState<Current>(() => standard(papers[0]));
  const current = useMemo(() => (choice.preset ? standard(choice.preset) : choice), [choice, language]);
  const [round, setRound] = useState("");
  const [from, pick] = useState(0);
  const [one, only] = useState(false);
  const [sheet, show] = useState<Sheet>();
  const [previous, edit] = useState<Attempt>();
  const [finished, result] = useState<Attempt>();
  const [version, reload] = useState(0);
  const [history, records] = useState(false);
  useGuideSection("practice", visible && history ? "exam-log" : undefined);
  const [edited, touch] = useState(false);
  const [pending, ask] = useState<Current>();
  const [feedback, tell] = useState("");
  const ref = useRef<HTMLElement>(null);
  const timer = usePracticeTimer(context, (attempt) => {
    result(attempt);
    reload((v) => v + 1);
  });
  useEffect(() => {
    if (finished && !sheet && visible) {
      edit(finished);
      result(undefined);
      show("finish");
    }
  }, [sheet, finished, visible]);
  useEffect(() => {
    if (!feedback) return;
    const id = window.setTimeout(() => tell(""), 4000);
    return () => window.clearTimeout(id);
  }, [feedback]);
  const clear = useCallback(() => {
    edit(undefined);
    show(undefined);
  }, []);
  const load = useCallback((value: Current) => {
    setCurrent(value);
    setRound("");
    pick(0);
    only(false);
    clear();
    ask(undefined);
    records(false);
    touch(false);
    tell("");
  }, [clear]);
  const switchPaper = useCallback((next: Current) => {
    if (edited) {
      ask(next);
      show("reset");
    } else load(next);
  }, [edited, load]);
  const choose = useCallback((item: Published) => switchPaper(standard(item)), [switchPaper]);
  const custom = useCallback(() => {
    const paper = customPaper();
    paper.fields[0].name = paper.stages[0].name = t("{0}교시", [1]);
    switchPaper({ paper });
  }, [switchPaper]);
  const myPlans = useCallback(() => show("saved"), []);
  const paper = current.paper;
  const selected = useMemo(() => paperSlice(paper, from, one), [paper, from, one]);
  const clock = useMemo(() => schedule(selected), [selected]);
  const problem = useMemo(() => validatePaper(paper), [paper]);
  if (!visible)
    return finished ? (
      createPortal(
        <div className="exam-done" role="status">
          <button type="button" onClick={open}>
            <Check size={16} />
            {t("시험 종료")}
          </button>
          <button
            type="button"
            title={t("닫기")}
            aria-label={t("닫기")}
            onClick={() => {
              timer.stop();
              result(undefined);
            }}
          >
            <X size={15} />
          </button>
        </div>,
        document.body,
      )
    ) : (
      <ExamTimer timer={timer} visible={false} />
    );
  const source = byCode.get(paper.code);
  const patch = (changes: Partial<Paper>) => {
    touch(true);
    tell("");
    if (changes.stages && changes.stages.length !== paper.stages.length) {
      pick(0);
      only(false);
    }
    setCurrent({ plan: current.plan, paper: { ...paper, ...changes } });
  };
  const csat = isCsat(paper);
  const audio = !!timer.sound.volume && !timer.sound.muted;
  const missing = audio && missingSignal(selected, timer);
  const alert =
    (paper.code !== "custom" || edited ? problem : "") ||
    timer.error ||
    timer.notice ||
    (missing ? "교시 설정에서 종료음을 다시 선택하세요." : "");
  const first = clock.phases.find((p) => p.kind === "exam");
  const sample = clockText(first ? first.end - first.start : 0);
  const editAttempt = (item?: Attempt) => {
    edit(item);
    show("attempt");
  };
  const onDelete = (id: string) => {
    if (current.plan?.id === id) setCurrent({ paper });
    reload((n) => n + 1);
  };
  const list = { context, version, onDelete };
  const bg = () => show("background"),
    sound = () => {
      timer.clear();
      timer.stop();
      show("sound");
    };
  const tab = (b: boolean, label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-pressed={history === b}
      onClick={() => {
        records(b);
        tell("");
      }}
    >
      {icon}
      {t(label)}
    </button>
  );
  const preview = (
    <div className="exam-preview" data-ink={data.examStyle?.ink ?? "white"}>
      <ExamBackdrop />
      <div>
        <small>{from || one ? t(first?.name ?? "시험 시간") : t("첫 교시")}</small>
        <b data-long={sample.length > 5}>{sample}</b>
      </div>
      <button type="button" onClick={bg} title={t("시험 시계 배경")} aria-label={t("시험 시계 배경")}>
        <ImageIcon size={16} />
      </button>
    </div>
  );
  return (
    <>
      <section className="practice-page" data-page-loading={!timer.ready && !timer.error} ref={ref}>
        <PageHeading title={t("실전 모의고사")}>
          <div className="exam-tabs">
            {tab(false, "시험 준비", <Timer size={15} />)}
            {tab(true, "응시 기록", <History size={15} />)}
          </div>
        </PageHeading>
        <ExamTimer timer={timer} visible />
        {!!feedback && (
          <div className="exam-saved" role="status">
            <Check size={16} />
            {t(feedback)}
          </div>
        )}
        {history ? (
          <Attempts
            {...list}
            paper={paper}
            edit={editAttempt}
            add={() => {
              if (problem) {
                records(false);
                tell(problem);
              } else editAttempt();
            }}
            repeat={(a) => switchPaper({ paper: copyPaper(a.paper) })}
          />
        ) : (
          <div className="exam-workspace">
            <ExamLibrary selected={paper} choose={choose} custom={custom} myPlans={myPlans} />
            <section className="exam-detail glass">
              <div className="exam-overview">
                <div className="exam-main-info">
                  {source && (
                    <div className="exam-family-name">
                      <h2>{t(source.family)}</h2>
                      <ChooseFormat current={source} choose={choose} />
                    </div>
                  )}
                  {(!source || current.plan) && (
                    <label className="exam-name-row">
                      <span>
                        {t("시험 이름")}{" "}
                        <small className="exam-needed" aria-hidden="true">
                          {t("필수")}
                        </small>
                      </span>
                      <input
                        className="exam-custom-title"
                        type="text"
                        required
                        aria-label={t("시험 이름")}
                        value={paper.title}
                        maxLength={90}
                        placeholder={t("시험 이름")}
                        onChange={(e) => patch({ title: e.target.value })}
                      />
                    </label>
                  )}
                  <div className="exam-summary">
                    <span>
                      <b>{duration(clock.end / 1000)}</b>
                    </span>
                    {clock.end !== clock.work ? (
                      <span>
                        {t("풀이")} {duration(clock.work / 1000)}
                      </span>
                    ) : (
                      <span>{t("{0}개 교시", [selected.stages.length])}</span>
                    )}
                    {clock.end !== clock.work && (
                      <span>
                        {t("준비 및 휴식")} {duration((clock.end - clock.work) / 1000)}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    className="exam-round"
                    maxLength={90}
                    aria-label={t("회차")}
                    placeholder={t("회차 또는 교재명 (선택)")}
                    value={round}
                    onChange={(e) => setRound(e.target.value)}
                  />
                </div>
                {preview}
              </div>
              <div className="exam-actions">
                <button
                  type="button"
                  className="exam-sound-button"
                  onClick={sound}
                  title={t("시험 소리")}
                  aria-label={t("시험 소리")}
                  disabled={!!timer.run || !timer.ready}
                >
                  {audio ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  {audio ? timer.sound.volume + "%" : t("무음")}
                </button>
                <button type="button" className="exam-add" onClick={() => editAttempt()} disabled={!!problem}>
                  <BookOpenCheck size={16} />
                  {t("가채점")}
                </button>
                <button type="button" className="exam-save" onClick={() => show("save")} disabled={!!problem}>
                  <Bookmark size={16} />
                  {t("시간표 저장")}
                </button>
                {(edited || current.plan) && (
                  <button
                    type="button"
                    className="icon-button"
                    title={t("처음 설정으로")}
                    aria-label={t("처음 설정으로")}
                    onClick={() => (source ? choose(source) : custom())}
                  >
                    <RotateCcw size={16} />
                  </button>
                )}
                <button
                  type="button"
                  className="primary exam-begin"
                  disabled={!timer.ready || timer.busy || !!timer.run || !!problem}
                  onClick={() => {
                    timer.clear();
                    show("start");
                  }}
                >
                  <Play size={16} fill="currentColor" />
                  {t("시험 시작")}
                </button>
              </div>
              {alert && (
                <div className="exam-warning" role="alert">
                  {t(alert)}
                  {!timer.ready && timer.error && (
                    <button type="button" onClick={timer.retry}>
                      {t("다시 시도")}
                    </button>
                  )}
                </div>
              )}
              {paper.stages.length > 1 && (
                <div className="exam-range">
                  <label>
                    {t("시작 교시")}
                    <select
                      aria-label={t("시작 교시")}
                      value={from}
                      onChange={(e) => pick(Number(e.target.value))}
                    >
                      {paper.stages.map((s, i) => (
                        <option key={i} value={i}>
                          {t(s.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="exam-check-line">
                    <input type="checkbox" checked={one} onChange={(e) => only(e.target.checked)} />
                    {t("이 교시만 풀기")}
                  </label>
                </div>
              )}
              <Timetable
                key={paper.code + "-" + (current.plan?.id ?? "")}
                paper={paper}
                source={source}
                timer={timer}
                from={from}
                one={one}
                patch={patch}
                openAudio={sound}
              />
            </section>
          </div>
        )}
      </section>
      {sheet === "saved" && (
        <SavedPapers {...list} close={clear} choose={(p) => switchPaper({ paper: p.paper, plan: p })} />
      )}
      {sheet === "save" && (
        <SavePlan
          context={context}
          current={current}
          close={clear}
          done={(p) => {
            setCurrent({ paper: p.paper, plan: p });
            clear();
            touch(false);
            tell("시간표 저장 완료");
          }}
        />
      )}
      {sheet === "start" && <Readiness timer={timer} paper={selected} label={round} close={clear} />}
      {sheet === "background" && <ExamBackgroundPicker onClose={clear} sample={sample} />}
      {sheet === "sound" && <SoundWindow timer={timer} csat={csat} close={clear} />}
      {(sheet === "attempt" || sheet === "finish") && (
        <AssessmentDialog
          context={context}
          timer={timer}
          existing={previous}
          label={round}
          justFinished={sheet === "finish"}
          paper={previous?.paper ?? selected}
          close={clear}
          done={() => {
            reload((v) => v + 1);
            tell("응시 기록 저장 완료");
            records(true);
          }}
        />
      )}
      {sheet === "reset" && pending && (
        <Modal title={t("시험 시간표를 교체할까요?")} className="exam-dialog exam-small" onClose={clear}>
          <div className="exam-body">
            <p>{t("저장하지 않은 시간표 변경 사항이 삭제됩니다.")}</p>
          </div>
          <div className="exam-foot">
            <button type="button" onClick={clear}>
              {t("취소")}
            </button>
            <button type="button" className="primary" onClick={() => load(pending)}>
              {t("바꾸기")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
