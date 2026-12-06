import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, GraduationCap, Pause, Play, SkipForward, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { Modal, useCalix } from "./App";
import { locale, semesterName, t, useLanguage } from "./i18n";
import { motionReduced } from "./motion";
import { assistantArtwork, unlockAssistantAsset } from "./OrchardAssistant";
import type { AssistantSkin } from "./OrchardAssistant";
import { rpc } from "./bridge";
import campus from "./assets/orchard-launch-campus.png";
import skyline from "./assets/orchard-starlight.png";
import cloneGraduation from "./assets/graduation-clone.png";
import ganaGraduation from "./assets/graduation-yelin.bin?url";
import "./graduation.css";

const durations = [6500, 11500, 18000, 7500, 9800, 4900, 9000];
const titles = ["우리가 처음 만난 날", "우리가 함께한 시간", "개발자의 편지", "Ad Astra", "Congratulations", "THE END", "Finis et Initium"];
const credits = titles.length - 1;
const melody = [[60, 67, 72], [62, 69, 74], [60, 65, 72], [65, 72, 77, 81], [64, 67, 76], [60, 67, 72], []];

function CongratulationsSignature() {
  const ink = useId();
  return (
    <svg aria-hidden="true" focusable="false" viewBox="16 22 646 155"
      fill="none" stroke={`url(#${ink}) #effaf9`} strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={ink} x1="0" x2="652" y1="85" y2="135" gradientUnits="userSpaceOnUse">
          <stop stopColor="#effaf9" />
          <stop offset=".54" stopColor="#c4ffec" />
          <stop offset="1" stopColor="#ddd0ff" />
        </linearGradient>
      </defs>
      <path pathLength="1" d="M139 55C122 29 83 32 61 58C36 88 34 128 53 143C75 162 112 143 131 120" />
      <path pathLength="1" d="M131 120C141 110 145 98 157 96C167 94 173 101 168 112C163 126 151 134 143 129C132 123 139 108 149 102C153 99 157 101 161 107C165 114 176 112 186 100C182 106 173 121 171 129C178 118 191 99 201 98C211 98 199 116 198 123C197 132 209 126 220 114" />
      <path pathLength="1" d="M244 102C239 92 227 96 219 107C211 118 211 130 219 130C232 130 239 115 244 103C240 117 233 144 220 161C212 171 202 173 199 167C194 159 207 148 221 139C237 129 249 119 261 104C255 115 253 123 252 130C260 114 269 97 276 97C280 96 282 102 277 107C281 113 291 107 299 104C312 94 325 94 324 103C314 97 303 102 297 111C287 126 293 133 303 128C313 124 319 110 324 102C321 111 315 125 320 129C327 132 340 120 348 110" />
      <path pathLength="1" d="M348 110C358 100 370 79 373 66C375 56 370 61 363 74C356 88 346 110 346 122C346 134 359 130 373 114C376 110 380 104 383 99C378 109 371 128 380 130C391 132 404 111 409 100C404 112 398 128 406 129C414 129 424 116 430 108C447 86 462 51 454 47C445 43 429 82 425 104C421 127 427 138 444 124C451 117 457 103 467 99C477 94 485 98 483 104C475 97 464 101 457 112C450 124 454 132 464 129C473 126 480 111 484 102C480 113 474 128 480 130C488 132 501 118 508 109" />
      <path pathLength="1" d="M508 109C521 93 530 74 532 66C534 59 530 60 524 69C516 82 506 108 506 121C506 134 517 132 535 110C531 118 527 128 534 130C543 131 553 118 558 110C564 102 574 94 582 97C591 100 587 112 580 122C572 132 562 132 557 126C552 119 558 108 566 103C572 100 575 106 580 110C586 115 598 108 606 100C601 109 595 122 593 130C600 117 613 98 623 98C632 98 621 116 620 123C618 132 628 127 641 114C636 120 631 131 640 131C649 131 651 121 646 115C643 111 638 105 644 99C647 96 651 95 654 97" />
      <path pathLength="1" d="M343 97C352 94 361 92 370 93M503 96C513 92 522 91 531 92M542 92L544 89" />
    </svg>
  );
}

function renderDate(date: string) {
  return new Intl.DateTimeFormat(locale(), { dateStyle: "long", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
}

function duration(seconds: number) {
  return [
    ["hour", Math.trunc(seconds / 3600)],
    ["minute", Math.trunc(seconds / 60) % 60],
    ["second", seconds % 60],
  ].map(([unit, count]) => count ? new Intl.NumberFormat(locale(), { style: "unit", unit: String(unit) }).format(Number(count)) : "")
    .filter(Boolean).join(" ");
}

function localDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

export function GraduationExperience() {
  useLanguage();
  const { data, mutate } = useCalix();
  const ending = data.graduation!;
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [scene, setScene] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [graduationDate, setGraduationDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [portrait, setPortrait] = useState<{ name: string; src: string; width: number; height: number }>();
  const audio = useRef<AudioContext | null>(null);
  const curtain = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const show = () => setOpen(true);
    if (ending.state !== "completed") {
      if (document.getElementById("calix-startup")) document.addEventListener("calix:startup-ready", show, { once: true });
      else show();
    }
    document.addEventListener("calix:graduation-open", show);
    return () => {
      document.removeEventListener("calix:startup-ready", show);
      document.removeEventListener("calix:graduation-open", show);
    };
  // Only prompt once when this account's experience mounts.
  }, []);

  useEffect(() => {
    if (playing) curtain.current?.showModal();
  }, [playing]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    let privateUrl: string | undefined;
    setPortrait(undefined);
    void (async () => {
      try {
        if (localStorage.getItem("calix-orchard-assistant") !== "clone") {
          const skin = await rpc<AssistantSkin | null>("focus.assistant");
          if (!active) return;
          if (skin?.atlasBytes) {
            const art = await assistantArtwork(skin.atlasBytes, "orchard", () => active);
            if (art) {
              const image = await unlockAssistantAsset(art, ganaGraduation);
              if (!active) return;
              privateUrl = URL.createObjectURL(image);
              const ready = new Image();
              ready.src = privateUrl;
              await ready.decode();
              if (active) setPortrait({ name: skin.name, src: privateUrl, width: ready.naturalWidth, height: ready.naturalHeight });
              return;
            }
          }
        }
      } catch {
        // The built-in assistant is available even if an extension cannot be read.
      }
      if (active) {
        const ready = new Image();
        ready.src = cloneGraduation;
        await ready.decode();
        if (active) setPortrait({ name: "클로네", src: cloneGraduation, width: ready.naturalWidth, height: ready.naturalHeight });
      }
    })().catch(() => {});
    return () => {
      active = false;
      if (privateUrl) URL.revokeObjectURL(privateUrl);
    };
  }, [open]);
  useEffect(() => {
    if (playing) heading.current?.focus();
  }, [playing, scene]);
  useEffect(() => () => { void audio.current?.close().catch(() => {}); }, []);
  useEffect(() => {
    const context = audio.current;
    if (!context || !playing || !sound || paused) return;
    const notes = melody[scene].map((pitch, i) => {
      const keys = context.createOscillator();
      const volume = context.createGain();
      const start = context.currentTime + i * 0.38;
      keys.type = "sine";
      keys.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(.038, start + .035);
      volume.gain.exponentialRampToValueAtTime(.0001, start + 1.8);
      keys.connect(volume).connect(context.destination);
      keys.start(start);
      keys.stop(start + 1.9);
      return keys;
    });
    return () => notes.forEach(note => { note.disconnect(); });
  }, [playing, sound, paused, scene]);

  const request = async (action: string, params: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    try {
      await mutate("graduation." + action, params, { quiet: true, inlineError: true });
      return true;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "";
      setError(t(message || "저장하지 못했습니다."));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const move = async (next: number) => {
    if (busy) return;
    const last = next >= titles.length;
    if (ending.state !== "completed" && !await request("progress", { scene: last ? scene : next, complete: last })) return;
    if (last) { setPlaying(false); setOpen(false); }
    else setScene(next);
  };
  const advance = useRef(move);
  advance.current = move;
  useEffect(() => {
    if (!playing || paused || busy || error || scene === credits) return;
    const timer = window.setTimeout(() => { void advance.current(scene + 1); }, durations[scene]);
    return () => window.clearTimeout(timer);
  }, [playing, paused, busy, error, scene]);

  if (!open) return null;
  if (ending.state === "available") return (
    <Modal title={t("졸업 여부 확인")} onClose={() => setOpen(false)} className="graduation-prompt">
      <form onSubmit={async event => {
        event.preventDefault();
        if (busy || !confirmed) return;
        if (await request("confirm", { date: graduationDate, confirmed })) {
          setPaused(motionReduced());
          setScene(0);
          setPlaying(true);
        }
      }}>
        <p>{t("졸업하셨다면 실제 졸업일을 입력해 주세요.")}</p>
        <label>{t("졸업일")}<input type="date" required min="1900-01-01" max={localDate()}
          value={graduationDate} onChange={event => setGraduationDate(event.target.value)} /></label>
        <label className="graduation-confirm"><input type="checkbox" required checked={confirmed}
          onChange={event => setConfirmed(event.target.checked)} />{t("졸업했습니다.")}</label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={() => setOpen(false)}>{t("나중에")}</button>
          <button className="primary" disabled={busy || !confirmed || !graduationDate}>{t("졸업 기록 보기")}</button>
        </footer>
      </form>
    </Modal>
  );
  if (!playing) return (
    <Modal title={t("Finis et Initium")} onClose={() => setOpen(false)} className="graduation-prompt">
      <p>{t("졸업을 축하합니다.")}</p>
      <footer><button className="primary" onClick={() => {
        setScene(ending.state === "completed" ? 0 : ending.scene);
        setPaused(motionReduced());
        setError("");
        setPlaying(true);
      }}><Play size={16} />{t(ending.state === "completed" ? "다시 보기" : ending.scene ? "이어 보기" : "감상하기")}</button></footer>
    </Modal>
  );

  const record = ending.snapshot;
  const finale = scene === 4 || scene === 5;
  const { width: artWidth, height: artHeight } = portrait ?? { width: 1671, height: 941 };
  const title = t(scene === 0 && !record.first_use ? record.first_record ? "가장 오래된 기록" : "졸업일" : titles[scene]);
  const statistics = [
    record.focus_seconds > 0 && ["누적 집중", duration(record.focus_seconds)],
    Number(record.rest_seconds) > 0 && ["기록된 휴식", duration(record.rest_seconds!)],
    record.completed_assignments > 0 && ["완료한 과제", t("{0}개", [record.completed_assignments])],
    record.review_sessions > 0 && ["복습", t("{0}회", [record.review_sessions])],
    record.best_day && ["가장 오래 공부한 날", `${renderDate(record.best_day.day)} · ${duration(record.best_day.seconds)}`],
    record.first_timetable && ["가장 오래된 시간표", semesterName(record.first_timetable)],
    record.first_assignment && ["처음 기록된 과제", record.first_assignment],
  ];
  return (
    <dialog ref={curtain} className="graduation-film" aria-label="Finis et Initium"
      data-paused={paused} onCancel={event => { event.preventDefault(); setPlaying(false); setOpen(false); }}>
      <div className={`graduation-scene graduation-scene-${scene}`} key={scene}>
        {(scene === 0 || scene === 3) && (
          <img className="graduation-backdrop" src={scene === 3 ? skyline : campus} alt="" />
        )}
        {finale && (
          <div className="graduation-artboard">
            <div className="graduation-art-frame" style={{
              width: `min(100cqw, calc(100cqh * ${artWidth} / ${artHeight}))`,
              aspectRatio: `${artWidth} / ${artHeight}`,
            }}>
              <img className="graduation-portrait" src={portrait?.src ?? cloneGraduation} width={artWidth} height={artHeight}
                alt={t("{0}의 졸업 일러스트", [t(portrait?.name ?? "클로네")])} />
              <main className="graduation-copy">
                <h1 ref={heading} tabIndex={-1} lang="en" aria-label={scene === 4 ? title : undefined}
                  className={scene === 4 ? "graduation-script" : "graduation-end-title"}>
                  {scene === 4 ? <CongratulationsSignature /> : title}
                </h1>
                {scene === 4 && <p>{t("{0}님, 졸업을 축하해요.", [record.nickname])}</p>}
              </main>
            </div>
          </div>
        )}
        {scene === 3 && <div className="graduation-constellation" aria-hidden="true">
          <i /><i /><i /><i /><i /><i />
        </div>}
        {!finale && <main className="graduation-copy">
          {scene === 0 && <img className="graduation-logo" src="/assets/icons/calix.svg" alt="Calix" />}
          {scene === 3 && <div className="graduation-medal"><Sparkles size={18} /><GraduationCap size={54} /></div>}
          <h1 ref={heading} tabIndex={-1}>{title}</h1>
          {scene === 0 && (record.first_use || record.first_record) &&
            <time>{renderDate((record.first_use || record.first_record)!)}</time>}
          {scene === 0 && !record.first_use && !record.first_record && <time>{renderDate(record.graduated_on)}</time>}
          {scene === 1 && <dl className="graduation-records">{statistics.map(row => row && (
            <div key={row[0]}><dt>{t(row[0])}</dt><dd>{row[1]}</dd></div>
          ))}{!statistics.some(Boolean) && <div><dt>{t("졸업일")}</dt><dd>{renderDate(record.graduated_on)}</dd></div>}</dl>}
          {scene === 2 && <div className="graduation-letter">
            <p>{t("그동안 Calix를 써 주셔서 고맙습니다.")}</p>
            <p>{t("시간표를 정리하고 마감을 챙기는 일이 조금이라도 수월해졌다면, 만든 사람으로서 기쁩니다.")}</p>
            <p>{t("졸업을 진심으로 축하드립니다.")}</p>
            <footer>— Lutté Laurent · Calix Project</footer>
          </div>}
          {scene === 3 && <p>{t("별을 향하여")}</p>}
          {scene === credits && <><p lang="en">Thank you for letting us be a part of your youth.</p><p>Calix Project</p></>}
        </main>}
      </div>
      <nav className="graduation-controls" aria-label={t("재생 제어")}>
        <div className="graduation-control-group">
          <button onClick={() => setPaused(!paused)} aria-label={t(paused ? "재생" : "일시정지")}
            title={t(paused ? "재생" : "일시정지")}>{paused ? <Play /> : <Pause />}</button>
          <button aria-pressed={sound} aria-label={t(sound ? "음소거" : "소리 켜기")} title={t(sound ? "음소거" : "소리 켜기")}
            onClick={() => {
              if (!sound) {
                try {
                  audio.current ??= new AudioContext();
                  void audio.current.resume().catch(() => {});
                } catch { return; }
              }
              setSound(!sound);
            }}>{sound ? <Volume2 /> : <VolumeX />}</button>
          <button aria-label={t("크레딧으로 건너뛰기")} title={t("크레딧으로 건너뛰기")} disabled={busy || scene === credits}
            onClick={() => void move(credits)}><SkipForward /></button>
          {scene < credits && <button aria-label={t("나중에")} title={t("나중에")} disabled={busy}
            onClick={() => { setPlaying(false); setOpen(false); }}><X /></button>}
        </div>
        <div className="graduation-control-group">
          <button aria-label={t("이전")} title={t("이전")} disabled={busy || scene === 0}
            onClick={() => void move(scene - 1)}><ArrowLeft /></button>
          <span aria-live="polite">{scene + 1} / {titles.length}</span>
          <button disabled={busy} onClick={() => void move(scene + 1)}>
            {scene === credits ? <X /> : <ArrowRight />}{t(scene === credits ? "닫기" : "다음")}
          </button>
        </div>
      </nav>
      {error && <p className="graduation-error" role="alert">{error}</p>}
    </dialog>
  );
}
