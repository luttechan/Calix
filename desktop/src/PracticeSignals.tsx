import { useState, useRef, type CSSProperties } from "react";
import {
  AlarmClock,
  ArrowRight,
  Check,
  ChevronLeft,
  FileAudio,
  Headphones,
  Maximize2,
  Play,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Modal } from "./App";
import { t } from "./i18n";
import { duration } from "./plannerData";
import { type Paper, type Stage } from "./practiceModel";
import { schedule, isCsat, hhmm, referenceStart, minute, type Clip } from "./practiceTime";
import { type ExamController, errorText } from "./usePracticeTimer";
import { slotIds } from "./practiceAudio";

export function Volume({ timer, small = false }: { timer: ExamController; small?: boolean }) {
  const { sound, adjust } = timer;
  const off = sound.muted || !sound.volume;
  const label = off ? t("음소거 해제") : t("음소거");
  return (
    <div className="exam-level" data-small={small} data-muted={off}>
      <button
        type="button"
        className="icon-button"
        aria-pressed={off}
        aria-label={label}
        title={label}
        onClick={() => adjust({ muted: !off, volume: sound.volume || 35 })}
      >
        {off ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        aria-label={t("시험 음량")}
        value={off ? 0 : sound.volume}
        style={{ "--level": (off ? 0 : sound.volume) + "%" } as CSSProperties}
        onChange={(e) => adjust({ muted: false, volume: Number(e.target.value) })}
      />
      <output>{off ? t("무음") : sound.volume + "%"}</output>
    </div>
  );
}
function PreviewButton({ timer, clip, text }: { timer: ExamController; clip: Clip; text: string }) {
  const active = timer.playing === clip,
    label = active ? t("정지") : text;
  return (
    <button
      type="button"
      disabled={timer.sound.muted || !timer.sound.volume || !!timer.run}
      className="exam-listen"
      aria-label={active ? t("미리 듣기 정지") : text}
      title={label}
      aria-pressed={active}
      onClick={() => (active ? timer.stop() : timer.play(clip))}
    >
      {active ? <Square size={13} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      {label}
    </button>
  );
}
export function signalName(s: Stage, csat: boolean, files: Record<string, string>) {
  if (s.sound === "auto") return t(csat ? "시간표 방송" : "기본 종료음");
  if (s.sound === "silent") return t("무음");
  if (s.sound === "bell") return t("종소리");
  return files[s.sound] || t("음원 없음");
}
export function missingSignal(paper: Paper, timer: ExamController) {
  return paper.stages.find((s) => s.sound.startsWith("slot") && !timer.slots[s.sound]);
}
export function SoundWindow({
  timer,
  csat,
  close,
}: {
  timer: ExamController;
  csat: boolean;
  close: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const which = useRef("");
  const [working, wait] = useState(false);
  const [remove, ask] = useState("");
  const [error, setError] = useState("");
  const save = async (id: string, file?: File) => {
    timer.stop();
    wait(true);
    setError("");
    try {
      await timer.upload(id, file);
      ask("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      wait(false);
    }
  };
  const dismiss = () => {
    if (!working) {
      timer.stop();
      timer.clear();
      close();
    }
  };
  return (
    <Modal title={t("시험 소리")} className="exam-dialog exam-sounds" onClose={dismiss}>
      <div className="exam-body">
        <Volume timer={timer} />
        <div className="exam-preview-sound">
          {csat ? (
            <>
              <PreviewButton timer={timer} clip={5} text={t("수능 본령")} />
              <PreviewButton timer={timer} clip={7} text={t("수능 종료령")} />
            </>
          ) : (
            <>
              <PreviewButton timer={timer} clip="maiden" text={t("시작음")} />
              <PreviewButton timer={timer} clip="west" text={t("종료음")} />
            </>
          )}
          <PreviewButton timer={timer} clip="bell" text={t("종소리")} />
        </div>
        <input
          type="file"
          hidden
          ref={input}
          accept=".mp3,.m4a,.ogg,.wav,.aac"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void save(which.current, file);
          }}
        />
        <h3>{t("내 음원")}</h3>
        <p className="exam-hint">{t("교시마다 다른 종료음을 지정할 수 있습니다. CalixCloud 동기화 시 등록한 음원도 전송됩니다.")}</p>
        <p className="exam-hint">{t("수능 영어 듣기 파일은 영어 시험이 시작되면 자동 재생됩니다.")}</p>
        {(error || timer.notice) && (
          <p role="alert" className="exam-warning">
            {t(error || timer.notice)}
          </p>
        )}
        <div className="exam-files">
          {slotIds.map((id, i) => {
            const file = timer.slots[id],
              label = i ? t("종료음 {0}", [i]) : t("수능 영어 듣기");
            return (
              <div key={id}>
                <FileAudio size={16} />
                <div>
                  <b>{label}</b>
                  <small title={file}>{file || (i ? "24 MB" : "180 MB")}</small>
                </div>
                {remove === id ? (
                  <div className="exam-group">
                    <button type="button" disabled={working} onClick={() => ask("")}>
                      {t("취소")}
                    </button>
                    <button
                      type="button"
                      disabled={working}
                      className="exam-danger"
                      onClick={() => void save(id)}
                    >
                      {t("음원 삭제")}
                    </button>
                  </div>
                ) : (
                  <>
                    {file && <PreviewButton timer={timer} clip={id as Clip} text={t("미리 듣기")} />}
                    <button
                      type="button"
                      className="icon-button"
                      disabled={working}
                      aria-label={label + " " + t("파일 선택")}
                      title={t("파일 선택")}
                      onClick={() => {
                        which.current = id;
                        input.current?.click();
                      }}
                    >
                      <Upload size={16} />
                    </button>
                    {file && (
                      <button
                        type="button"
                        className="icon-button"
                        disabled={working}
                        aria-label={label + " " + t("삭제")}
                        title={t("삭제")}
                        onClick={() => ask(id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="exam-foot">
        <button type="button" disabled={working} className="primary" onClick={dismiss}>
          <Check size={16} />
          {t("완료")}
        </button>
      </div>
    </Modal>
  );
}
export function Readiness({
  timer,
  paper,
  label,
  close,
}: {
  timer: ExamController;
  paper: Paper;
  label: string;
  close: () => void;
}) {
  const [confirm, step] = useState(false);
  const csat = isCsat(paper);
  const audio = timer.sound.volume > 0 && !timer.sound.muted;
  const clock = schedule(paper);
  const missing = audio && missingSignal(paper, timer);
  const selected = clock.cues.find(
    (c) => c.label === "종료령" && (!String(c.clip).startsWith("slot") || timer.slots[String(c.clip)]),
  );
  const start = clock.cues.find((c) => c.at === 0);
  const first = start?.clip === "english" && !timer.slots.english ? null : start?.clip;
  const dismiss = () => {
    if (!timer.busy) {
      timer.stop();
      timer.clear();
      close();
    }
  };
  const title = confirm ? t("시험을 시작할까요?") : t("시험 음량 확인");
  return (
    <Modal
      title={title}
      className="exam-dialog exam-ready"
      onClose={dismiss}
      headerActions={<span className="exam-steps">{confirm ? 2 : 1} / 2</span>}
    >
      <div className="exam-body">
        {!confirm ? (
          <>
            <div className="exam-callout" aria-live="polite">
              {audio ? <Headphones size={22} /> : <VolumeX size={22} />}
              <div>
                <b>
                  {t(
                    !audio
                      ? "무음으로 진행합니다."
                      : csat
                        ? "수능 시간표에 맞춰 안내 방송과 종소리가 재생됩니다."
                        : selected
                          ? "시험 시작과 종료 때 알림음이 울립니다."
                          : "시험 시작 때 알림음이 울립니다.",
                  )}
                </b>
                <span>
                  {t(
                    !audio
                      ? "시험 중에도 화면 하단에서 소리를 켤 수 있습니다."
                      : "기기 음량을 낮추고 ‘미리 듣기’로 확인하세요.",
                  )}
                </span>
              </div>
            </div>
            <Volume timer={timer} />
            <div className="exam-preview-sound">
              {first && <PreviewButton timer={timer} clip={first} text={t("시작음 미리 듣기")} />}
              {selected && <PreviewButton timer={timer} clip={selected.clip} text={t("종료음 미리 듣기")} />}
            </div>
            {missing && (
              <p className="exam-warning" role="alert">
                <b>{t(missing.name)}</b> — {t("종료음이 없습니다. 다시 선택하거나 무음으로 시작하세요.")}
              </p>
            )}
            {audio && csat && paper.stages.some((s) => s.call === "english") && !timer.slots.english && (
              <p className="exam-hint">{t("영어 듣기 파일이 없어 해당 구간은 무음입니다.")}</p>
            )}
            <button
              type="button"
              className="exam-mute"
              aria-pressed={!audio}
              onClick={() => timer.adjust({ muted: audio, volume: timer.sound.volume || 35 })}
            >
              <VolumeX size={16} />
              {t("시험 내내 음소거")}
              {!audio && <Check size={16} />}
            </button>
          </>
        ) : (
          <>
            <div className="exam-brief">
              <b>{paper.title}</b>
              {label && <small>{label}</small>}
              <div>
                <AlarmClock size={15} />
                {duration(clock.end / 1000)}
                {audio ? <Volume2 size={15} /> : <VolumeX size={15} />}
                {audio ? timer.sound.volume + "%" : t("무음")}
              </div>
            </div>
            <ol className="exam-review">
              {clock.phases
                .filter((p) => p.kind === "exam" || p.kind === "intro")
                .map((p) => (
                  <li key={p.start}>
                    <span>
                      {csat
                        ? hhmm(referenceStart(paper) + p.start / minute)
                        : String(p.stage + 1).padStart(2, "0")}
                    </span>
                    <b>{p.kind === "intro" ? t("입실 및 준비") : t(p.name)}</b>
                    <small>{t("{0}분", [(p.end - p.start) / minute])}</small>
                  </li>
                ))}
            </ol>
            <p className="exam-hint">
              {t("문제지와 필기구를 준비하세요. 시작하면 전체 화면에 남은 시간이 표시됩니다.")}
            </p>
          </>
        )}
        {(timer.error || timer.notice) && (
          <p className="exam-warning" role="alert">
            {t(timer.error || timer.notice)}
          </p>
        )}
      </div>
      <div className="exam-foot">
        {confirm ? (
          <>
            <button type="button" disabled={timer.busy} onClick={() => step(false)}>
              <ChevronLeft size={15} />
              {t("이전")}
            </button>
            <button
              type="button"
              className="primary"
              disabled={timer.busy || !!missing}
              onClick={() =>
                void timer.start(paper, label).then((ok) => {
                  if (ok) close();
                })
              }
            >
              <Maximize2 size={16} />
              {t("준비 완료, 시험 시작")}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={dismiss}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="primary"
              disabled={!!missing}
              onClick={() => {
                timer.stop();
                step(true);
              }}
            >
              {audio ? t("음량 확인 완료") : t("무음으로 계속")}
              <ArrowRight size={15} />
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
