import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  AlarmClock,
  ChevronRight,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipForward,
  Square,
  X,
} from "lucide-react";
import { useCalix } from "./App";
import { t } from "./i18n";
import { useClockPhoto } from "./ClockEditor";
import { Backdrop } from "./ClockScenes";
import { defaultStyle } from "./clockStyle";
import { clockParts } from "./clockThemes";
import { Volume } from "./PracticeSignals";
import {
  clockText,
  referenceStart,
  phaseTitle,
  periodNumber,
  hhmm,
  isCsat,
  minute,
  type Phase,
} from "./practiceTime";
import { type ExamController } from "./usePracticeTimer";

export function ExamBackdrop({ sample = false }: { sample?: boolean }) {
  const { data } = useCalix();
  const style = data.examStyle ?? defaultStyle;
  const { photo } = useClockPhoto(style.photoKey, true);
  return <Backdrop style={style} photo={photo} hour={clockParts(Date.now()).h} sample={sample} />;
}
function Caption({ phase }: { phase: Phase }) {
  return <>{t(phaseTitle(phase))}</>;
}
function RunningClock({ timer }: { timer: ExamController }) {
  const { run, phase, position, index, clock, busy, control, screen } = timer;
  const { data } = useCalix();
  const [intent, ask] = useState<{ action: "next" | "finish"; at: number }>();
  const node = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const refocus = useRef<HTMLButtonElement>(null);
  const active = intent?.at === index ? intent : undefined;
  useLayoutEffect(() => {
    const dialog = node.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useLayoutEffect(() => {
    if (active) cancel.current?.focus();
    else refocus.current?.focus();
  }, [active]);
  if (!run || !clock) return null;
  const paper = run.paper;
  const next = index >= 0 ? clock.phases[index + 1] : undefined;
  const csat = isCsat(paper);
  const offset = csat ? referenceStart(paper) : 0;
  const left = phase ? Math.max(0, phase.end - position) : 0;
  const text = clockText(left);
  const paused = !run.since;
  const switchPause = () => {
    if (!active && !busy) void control(paused ? "resume" : "pause");
  };
  const skip = () => {
    if (!next) ask({ action: "finish", at: index });
    else if (phase?.kind === "exam") ask({ action: "next", at: index });
    else void control("next", index);
  };
  const first = phase?.kind === "intro";
  const gap = phase?.kind !== "exam";
  const leading = t("{0}교시", [periodNumber(paper, phase?.stage ?? 0)]);
  const showNumber = phase && t(phaseTitle(phase)) !== leading;
  const single = clock.phases.length === 1;
  const finishAt = new Date(run.since + clock.end - run.offset);
  const dismiss = () => (active ? ask(undefined) : screen.leave());
  const short = phase && phase.kind === "exam" && left <= 60000;
  return (
    <dialog
      ref={node}
      className="exam-screen"
      data-ink={data.examStyle?.ink ?? "white"}
      data-paused={paused}
      data-kind={phase?.kind}
      aria-label={t("시험 시계")}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === " " && e.target === e.currentTarget && !active) {
          e.preventDefault();
          switchPause();
        }
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <ExamBackdrop />
      <div className="exam-screen-shell" inert={!!active}>
        <div className="exam-screen-top">
          <div className="exam-title">
            <b>{paper.title}</b>
            {run.label && <span>{run.label}</span>}
          </div>
          <div className="exam-screen-time">
            {csat && (
              <>
                <span>{t("시험장 시각")}</span>
                <b>{hhmm(offset + position / minute)}</b>
              </>
            )}
            <button
              type="button"
              className="icon-button"
              title={t("전체 화면 종료")}
              aria-label={t("전체 화면 종료")}
              onClick={screen.leave}
            >
              <Minimize2 size={22} />
            </button>
          </div>
        </div>
        <div
          className="exam-screen-dial"
          onClick={(e) => {
            if (e.target instanceof HTMLElement) node.current?.focus();
          }}
        >
          <div className="exam-screen-label">
            {paused ? (
              <span>
                <Pause size={18} />
                {t("일시정지")}
              </span>
            ) : gap ? (
              <Coffee />
            ) : showNumber ? (
              <span>{leading}</span>
            ) : null}
            {phase ? (
              <b>
                <Caption phase={phase} />
              </b>
            ) : (
              <b>{t("시험 종료")}</b>
            )}
          </div>
          <time
            role="timer"
            className="exam-clock-big"
            data-small={text.length}
            aria-label={t("남은 시간") + " " + text}
          >
            {text}
          </time>
          <div className="exam-screen-next">
            {next ? (
              <>
                {t("다음")}
                <ChevronRight size={17} />
                <b>
                  <Caption phase={next} />
                </b>
                <span>{t("{0}분", [(next.end - next.start) / minute])}</span>
              </>
            ) : single ? null : (
              <>{t("마지막 교시")}</>
            )}
          </div>
        </div>
        <div className="exam-screen-tools">
          <Volume timer={timer} small />
          <div className="exam-screen-buttons">
            <button
              type="button"
              disabled={busy || !phase}
              ref={refocus}
              className="exam-toggle"
              onClick={switchPause}
            >
              {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
              {t(paused ? "계속" : "일시정지")}
            </button>
            {next && (
              <button type="button" disabled={busy} onClick={skip}>
                <SkipForward size={18} />
                {t(first ? "입실 건너뛰기" : gap ? "건너뛰기" : "다음 구간")}
              </button>
            )}
            <button
              type="button"
              disabled={busy && index >= 0}
              onClick={() => ask({ action: "finish", at: index })}
            >
              <Square size={16} />
              {t("시험 종료")}
            </button>
          </div>
          <div className="exam-total">
            {single ? (
              <>
                <span>{t("종료 예정")}</span>
                <b>
                  {paused
                    ? "–:–"
                    : csat
                      ? hhmm(offset + clock.end / minute)
                      : hhmm(finishAt.getHours() * 60 + finishAt.getMinutes())}
                </b>
              </>
            ) : (
              <>
                <span>{t("전체 남은 시간")}</span>
                <b>{clockText(clock.end - position)}</b>
              </>
            )}
          </div>
        </div>
        {(timer.error || timer.notice) && (
          <div role="alert" className="exam-screen-error">
            {t(timer.error || timer.notice)}
            <button type="button" className="icon-button" aria-label={t("닫기")} onClick={timer.clear}>
              <X size={16} />
            </button>
          </div>
        )}
        <div className="exam-strip" aria-hidden>
          {clock.phases.map((part, i) => (
            <span
              key={part.start}
              data-active={index === i}
              data-last={short && index === i}
              data-exam={part.kind === "exam"}
              style={
                {
                  flex: part.end - part.start,
                  "--done":
                    Math.max(0, Math.min(100, ((position - part.start) / (part.end - part.start)) * 100)) +
                    "%",
                } as CSSProperties
              }
            >
              <i />
            </span>
          ))}
        </div>
      </div>
      {active && (
        <div
          className="exam-confirm-back"
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              const focus = e.currentTarget.querySelectorAll("button");
              e.preventDefault();
              (document.activeElement === focus[0] ? focus[1] : focus[0])?.focus();
            }
          }}
        >
          <div role="alertdialog" aria-modal="true" aria-labelledby="exam-intent" className="exam-confirm">
            <b id="exam-intent">
              {t(active.action === "next" ? "이번 교시를 마칠까요?" : "시험을 끝낼까요?")}
            </b>
            <span>
              {t(
                active.action === "next"
                  ? "남은 시간을 건너뛰고 다음 구간으로 이동합니다."
                  : "지금까지의 풀이 시간만 기록합니다.",
              )}
            </span>
            <div className="exam-group">
              <button type="button" ref={cancel} onClick={() => ask(undefined)}>
                {t("취소")}
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => {
                  ask(undefined);
                  void control(active.action, index);
                }}
              >
                {t(active.action === "next" ? "다음 구간" : "종료하고 기록")}
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function ExamTimer({ timer, visible }: { timer: ExamController; visible: boolean }) {
  const { run, screen, phase, position } = timer;
  if (!run) return null;
  if (screen.expanded) return createPortal(<RunningClock timer={timer} />, document.body);
  const expand = () => {
    if (run.since) timer.adjust(timer.sound);
    screen.enter();
  };
  const text = clockText(phase ? phase.end - position : 0);
  if (!visible)
    return createPortal(
      <button
        className="exam-dock"
        type="button"
        title={run.paper.title}
        aria-label={t("시험 시계 열기")}
        onClick={expand}
      >
        {run.since ? <AlarmClock size={17} /> : <Pause size={17} />}
        {text}
        <Maximize2 size={14} />
      </button>,
      document.body,
    );
  return (
    <div className="exam-current glass">
      <div>
        <small>{run.paper.title}</small>
        <strong>{phase ? <Caption phase={phase} /> : t("시험 종료")}</strong>
      </div>
      <time>{text}</time>
      <button
        type="button"
        disabled={timer.busy}
        onClick={() => void timer.control(run.since ? "pause" : "resume")}
      >
        {run.since ? <Pause size={16} /> : <Play size={16} />}
        {t(run.since ? "일시정지" : "계속")}
      </button>
      <button type="button" className="primary" onClick={expand}>
        <Maximize2 size={15} />
        {t("시험 시계 열기")}
      </button>
    </div>
  );
}
