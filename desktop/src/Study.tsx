import { stageProgress } from "./stageProgress";
import { FocusScenery, canEquipScene, focusScenes, hyperRewards, inventoryScenes, oathScenes, readFocusInventory, saveFocusInventory, type FocusScene } from "./FocusScenery";
import { FocusInventory, growthFrames, oathTitles } from "./FocusInventory";
import soyosanTrain from "./assets/orchard-soyosan-train.png";
import { EndingLettering, GrowthStageScene, GrowthTitle } from "./GrowthStageScene";
import { calixCredit } from "./calixCredit";
import { createPortal } from "react-dom";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { locale, t, useLanguage } from "./i18n";
import { NumberField } from "./NumberField";
import { AnkiReview } from "./AnkiReview";
import { AnvStatus } from "./AnvStatus";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Backpack, BookOpen, CalendarDays, Check, ClipboardList, ChevronLeft, ChevronRight, Coffee, Droplet, Frame, Heart, Maximize2, Moon, Pin, Pause, Play, Plus, RotateCcw, Settings, SkipForward, Star, Target, Timer, Trophy, X } from "lucide-react";
import { rpc, subscribe } from "./bridge";
import { Modal, useCalix } from "./App";
import { dateKey } from "./dates";
import { OrchardAssistant, cloneAssistant, preloadClone, preloadPack, type AssistantFrames, type AssistantSkin, type CareAction, type CareReaction } from "./OrchardAssistant";
import { PixelFruit, StudyPixelSprite } from "./PixelFruit";
import { OathBackdrop } from "./OathBackdrop";
import { ChaliceLandscape } from "./ChaliceLandscape";
import "./focus-sprite.css";
import { FocusMascot } from "./FocusMascot";
import { syncCuePath } from "./syncCue";
import { ChangedNumber } from "./ChangedNumber";
import { PageHeading } from "./PageHeading";
import { invalidateMenuReads, peekMenuRead, readMenu } from "./menuReads";
import { DEFAULT_FOCUS_COMMENTS, crossedFocusAlarm, focusAlarmThresholds, focusSeconds, napSeconds, nextFocusTick, sameRunningFocus, timerText, type FocusComments, type FocusState } from "./focusState";
import type { EventItem } from "./types";

let current: FocusState | null = null,
  clockSample: FocusState | null = null,
  readAt = 0;
const watchers = new Set<() => void>();
const watch = (f: () => void) => {
  watchers.add(f);
  return () => {
    watchers.delete(f);
  };
};
const publish = (s: FocusState, resync = false) => {
  if (resync || !sameRunningFocus(clockSample, s)) {
    clockSample = s;
    readAt = performance.now();
  }
  current = s;
  for (const f of watchers) f();
};
let request = 0;
let notifiedSession = "";
async function read(resync = false) {
  const id = ++request;
  const s = await rpc<FocusState>("focus.state");
  if (id === request) publish(s, resync);
}
async function command(action: string, extra: Record<string, unknown> = {}) {
  ++request;
  const next = await rpc<FocusState>("focus.command", { action, ...extra });
  invalidateMenuReads("focus.totals");
  publish(next, true);
}
function useFocus() {
  return useSyncExternalStore(watch, () => current);
}
export function isFocusRunning() {
  return Boolean(current?.running || current?.napping);
}
function useFocusClock() {
  const [, render] = useState(0);
  const sample = clockSample;
  const anchor = readAt;
  useEffect(() => {
    if (!sample?.running && !sample?.napping) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const sinceSample = performance.now() - anchor;
      if (!sample.napping && sample.mode !== "free" && focusSeconds(sample, sinceSample) === 0) return;
      timeout = setTimeout(() => {
        render(tick => tick + 1);
        schedule();
      }, sample.napping ? Math.ceil(1000 - ((sample.nap_elapsed_ms ?? 0) + sinceSample) % 1000) : nextFocusTick(sample, sinceSample));
    };
    schedule();
    return () => clearTimeout(timeout);
  }, [sample, anchor]);
  return sample ? focusSeconds(sample, performance.now() - anchor) : 0;
}

const SOYO_TIER = 7;
const LOTUS_TIER = SOYO_TIER + 1;

async function assistantArtwork(size: number, asset: "orchard" | "arrival", active: () => boolean) {
  const bytes = new Uint8Array(size);
  const partSize = 256 * 1024;
  for (let offset = 0; offset < size && active(); offset += partSize) {
    const part = await rpc<string | null>("focus.assistant.art", { offset, asset });
    if (!part || !active()) return;
    const decoded = atob(part);
    if (decoded.length !== Math.min(partSize, size - offset)) return;
    for (let i = 0; i < decoded.length; i++) bytes[offset + i] = decoded.charCodeAt(i);
  }
  if (active()) return new Blob([bytes], { type: "image/png" });
}

function SoyosanArrival({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const art = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [story, setStory] = useState<HTMLImageElement | null>();
  const [shot, setShot] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    void (async () => {
      try {
        const pack = await rpc<AssistantSkin | null>("focus.assistant");
        if (!pack?.arrivalBytes || !active) return;
        const imageData = await assistantArtwork(pack.arrivalBytes, "arrival", () => active);
        if (!imageData) return;
        const image = new Image();
        url = URL.createObjectURL(imageData);
        image.src = url;
        await image.decode();
        if (active) setStory(image);
      } catch { /* Use the standard arrival if the expansion could not be read. */ }
      finally { if (active) setStory(current => current ?? null); }
    })();
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, []);
  useEffect(() => {
    if (!loaded || story === undefined) return;
    if (story) {
      const timers = [1750, 3500, 5150, 6900].map((time, index) => setTimeout(() => setShot(index + 1), time));
      timers.push(setTimeout(() => close.current(), 8750));
      return () => timers.forEach(clearTimeout);
    }
    const timer = setTimeout(() => close.current(), 6100);
    return () => clearTimeout(timer);
  }, [loaded, story]);
  useLayoutEffect(() => {
    const canvas = art.current;
    if (!story || !canvas || shot === 1) return;
    const tile = shot === 0 ? 0 : shot - 1;
    const width = Math.floor(story.naturalWidth / 2), height = Math.floor(story.naturalHeight / 2);
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(story, tile % 2 * width, Math.floor(tile / 2) * height,
      width, height, 0, 0, width, height);
  }, [story, shot]);
  const showTrain = !story || shot === 1;
  return <dialog ref={dialog} className="soyosan-arrival" aria-label="소요산역"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="soyosan-train" data-loaded={loaded && story !== undefined} data-private={Boolean(story)}>
      <img src={soyosanTrain} alt="" hidden={!showTrain} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
      {story && !showTrain && <canvas key={shot} ref={art} className="soyosan-private-frame" data-shot={shot} aria-hidden="true" />}
      {showTrain && <>
        <span className="soyosan-window soyosan-window-left" aria-hidden="true" />
        <span className="soyosan-window soyosan-window-right" aria-hidden="true" />
        <div key={shot} className="soyosan-display" role="status" lang="ko"><span>이번 역</span><strong>소요산역</strong></div>
      </>}
    </div>
    <button className="icon-button soyosan-close" type="button" aria-label={t("닫기")} onClick={onClose}><X size={19} /></button>
  </dialog>;
}

const produce = [
  "토마토", "바나나", "망고", "키위", "파인애플", "마라탕", "과일 탕후루", "소요산",
  "월하백련", "황금사과", "별의 열매", "암브로시아", "엘릭서", "이그드라실", "천상의 이슬", "퀸테센스", "아스트룸", "엠피레움", "아에테르니타스", "캘릭스",
] as const;
const lateStageDescriptions = [
  "달빛 아래 피어나는 백련",
  "그리스 신화의 황금 과실",
  "별빛을 응축한 과실",
  "신들의 음식",
  "연금술의 궁극적 영약",
  "세계수의 생명력",
  "백금빛으로 빛나는 액체",
  "만물을 구성하는 제5원소",
  "천체의 근원적 에너지",
  "가장 높은 천상의 영역",
  "영원성",
  "영원의 성배",
] as const;
const stageEmoji = ["🍅", "🍌", "🥭", "🥝", "🍍", "🍲", "🍡", "⛰️", "🪷", "🍏",
  "🌟", "🍯", "🧪", "🌳", "💧", "🔮", "🌌", "☀️", "∞", "🏆"] as const;
const CALIX_TIER = produce.length - 1;
const CALIX_REVEAL_MS = 8000;
const chaliceStars = [
  [6,9], [11,8], [20,8], [29,8], [34,9], [33,17], [27,21], [24,21],
  [24,24], [29,26], [29,29], [11,29], [11,26], [16,24], [16,21],
  [13,21], [7,17], [20,3], [17.5,15], [22.5,15], [33,5],
] as const;
const chaliceOutline = chaliceStars.slice(0, 17).map(point => point.join(",")).join(" ");

function CalixEnding({ onClose, oath = false }: { onClose: () => void; oath?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [showCredits, setShowCredits] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (showCredits) return;
    const reduced = document.documentElement.hasAttribute("data-reduce-motion")
      || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = oath ? (reduced ? 3500 : 15500) : CALIX_REVEAL_MS;
    const timeout = setTimeout(() => setShowCredits(true), duration);
    return () => clearTimeout(timeout);
  }, [oath, showCredits]);

  useEffect(() => {
    if (showCredits) closeButton.current?.focus();
  }, [showCredits]);

  return <dialog className="focus-ending" ref={dialog} aria-label="Calix"
    onCancel={event => {
      event.preventDefault();
      if (showCredits) onClose();
      else setShowCredits(true);
    }}>
    {showCredits ? <div className="focus-ending-credits" lang="en">
      <img src="/assets/icons/calix.svg" alt="" />
      <h2>Thank you for using Calix.</h2>
      <p>{calixCredit.developer} / {calixCredit.studio}</p>
      <section aria-labelledby="focus-ending-thanks">
        <h3 id="focus-ending-thanks">Special Thanks</h3>
        <dl>
          {calixCredit.thanks.map(({ role, name, lang }) => <div key={role}>
            <dt lang={lang}>{role}</dt>
            <dd>{name}</dd>
          </div>)}
        </dl>
      </section>
      <button type="button" ref={closeButton} onClick={onClose}>Close</button>
    </div> : <>
      {oath ? <OathFinale /> : <CalixFinale />}
      <button className="icon-button soyosan-close ending-skip" type="button" aria-label={t("건너뛰기")} onClick={() => setShowCredits(true)}><SkipForward size={19} /></button>
    </>}
  </dialog>;
}

function OathFinale() {
  return <div className="oath-cinema">
    {oathScenes.map(({ id, rank, name }) => <section className="oath-shot" data-act={rank} key={id}>
      <OathBackdrop act={rank} />
      <div className="oath-shot-halo" aria-hidden="true"><i /><i /><i /></div>
      <div className="oath-shot-title">
        <small lang="la">{oathTitles[rank - 1]}</small>
        <EndingLettering index={11 + rank} name={t(name)} />
        {document.documentElement.lang !== "ko" && <span>{t(name)}</span>}
      </div>
    </section>)}
    <div className="oath-last">
      <div className="oath-emblem" aria-hidden="true"><StarSeal rank={3} /></div>
      <EndingLettering index={15} name={t("성배의 두 번째 서약")} />
    </div>
  </div>;
}

function CalixFinale() {
  return <div className="focus-finale">
    <ChaliceLandscape />

    <div className="focus-finale-memories" aria-hidden="true">
      {[0, SOYO_TIER, LOTUS_TIER, CALIX_TIER - 1].map((tier, index) =>
        <div key={tier} className="focus-finale-memory" data-shot={index}
          style={{ "--shot-start": `${0.17 + index * 0.82}s` } as CSSProperties}>
          <PixelFruit tier={tier} grape={false} name={t(produce[tier])} fire={false} />
        </div>
      )}
    </div>
    <div className="focus-finale-letterbox" aria-hidden="true" />
    <div className="finale-formation" aria-hidden="true">
      <svg className="focus-finale-trail" viewBox="0 0 40 32">
        <polygon pathLength={1} points={chaliceOutline} />
        {chaliceStars.map(([x, y], index) => <path key={index} className="focus-finale-star"
          transform={`translate(${x} ${y})`} d="M 0 -.62 L .16 -.16 .62 0 .16 .16 0 .62 -.16 .16 -.62 0 -.16 -.16 Z"
          style={{ "--arrival": `${0.5 + index * 0.14}s` } as CSSProperties} />)}
      </svg>
      <div className="finale-pulse" />
      <div className="finale-incarnation">
        <PixelFruit tier={CALIX_TIER} grape={false} name="" fire={false} />
      </div>
      {chaliceStars.filter((_, index) => index % 2 === 0).map(([x,y],index) => <i key={index} className="finale-ember" style={{
        left: `${x*2.5}%`, top: `${y*3.125}%`, "--scatter-x": `${(x-20)*4}px`,
        "--scatter-y": `${(y-16)*3}px`, "--scatter-delay": `${4.61 + index*.03}s`,
      } as CSSProperties} />)}
    </div>
    <div className="focus-finale-end">
      <div className="focus-finale-title" role="status">
        <span>{t("영원의 성배")}</span>
        <GrowthTitle tier={CALIX_TIER} name={t(produce[CALIX_TIER])} />
      </div>
    </div>
  </div>;
}

type Rewards = { points: number; growth: number; balance: number; free: number; tier: number; streak: number;
  fed: number; pets_left?: number; grape: boolean; fire: boolean; current?: number; stress?: number; stress_limit?: number; growth_penalty?: number; watered_today?: boolean; next: number | null };
type History = { day: string; title: string; seconds: number };
type Oath = { seconds: number; hyper_days: number; rank: number; preview?: boolean; trials: { hours: number; days: number; unlocked: boolean }[] };
type Achievements = { total_seconds: number; active_days: number; scenery_days: number; hyper_days: number; best_day_seconds: number; oath?: Oath };

let rewardSnapshot: Rewards | null = null;
const publishRewards = (reward: Rewards) => {
  rewardSnapshot = reward;
  for (const f of watchers) f();
};
function useRewards() {
  return useSyncExternalStore(watch, () => rewardSnapshot);
}
const petName = (reward: Rewards | null) =>
  reward?.tier === 0 && reward.grape ? "포도" : (produce[reward?.tier ?? 0] ?? produce[0]);

function FocusAvatar({ reward, interactive, onStretch }: { reward: Rewards | null; interactive?: boolean; onStretch?: () => void }) {
  const name = petName(reward);
  const grapes = name === "포도";
  const tier = reward && produce[reward.tier] ? reward.tier : 0;
  return <>{tier >= 8 ? <PixelFruit tier={tier} grape={false} name={t(name)} fire={false} /> : grapes ? <svg role="img" aria-label={t("포도")} className="tomato" viewBox="0 0 120 112">
        <path d="M59 30Q57 15 76 9M62 28Q40 11 34 25Q42 36 62 28" fill="#76bd89" stroke="#51966a" strokeWidth="4" strokeLinecap="round" />
        {[[37, 42], [60, 39], [83, 42], [45, 63], [75, 63], [60, 82]].map(([x,y]) =>
          <g key={x + ":" + y}><circle cx={x} cy={y} r="17" fill="#a07be3" stroke="#7959b9" strokeWidth="2" />
            <ellipse cx={x-4} cy={y-5} rx="5" ry="3" fill="#d4baff" /></g>)}
        <circle cx="46" cy="62" r="3" fill="#33234c" /><circle cx="74" cy="62" r="3" fill="#33234c" />
        <path d="M55 71q5 5 10 0" fill="none" stroke="#33234c" strokeWidth="2.5" strokeLinecap="round" />
      </svg> : <FocusMascot tier={tier} name={t(name)} interactive={interactive} onStretch={onStretch} />}
    {reward?.fire && <span className="focus-review-fire" role="img" aria-label={t("복습 누적")}>🔥</span>}
  </>;
}

function StarSeal({ rank }: { rank: number }) {
  const stars = [[7,26],[25,10],[44,29],[65,8],[83,24],[58,47],[30,46],[44,60]].slice(0,[0,4,6,8][rank]);
  return <svg className="star-seal" viewBox="0 0 90 68" aria-hidden="true" style={{color:oathScenes[rank-1].tint}}>
    <polyline fill="none" stroke="currentColor" strokeWidth="1.4" points={stars.map(p=>p.join(",")).join(" ")} />
    {rank===3 && <path fill="none" stroke="currentColor" d="M7 26L30 46L44 29L58 47L44 60"/>}
    {stars.map(([x,y],i)=><path key={x} transform={`translate(${x} ${y})`} style={{animationDelay:i*0.31+"s"}} fill="currentColor" d="M0 -6L2 -1L5 0L2 1L0 6L-2 1L-5 0L-2 -1Z"/>)}
  </svg>;
}

function FrameCorners() {
  return <span className="growth-frame-corners" aria-hidden="true"><i /><i /><i /><i /></span>;
}

function FocusPet({ stars, claimed, onSeal, frame, onFrame, reward, hyper, sceneryDays, hyperDays, oathRank, card, onCard, orchard, scene, onOrchard, onFeed, onPet, onWater, onStretch }: {
  reward: Rewards | null; hyper: number; sceneryDays: number; hyperDays: number; card: string; onCard: (value: string) => void; onFeed: (count: number) => Promise<boolean>; onPet: () => Promise<boolean>; onWater: () => Promise<boolean>; onStretch: () => Promise<Rewards>;
  stars: number; oathRank?: number;
  claimed: readonly number[]; onSeal: (rank: number) => void;
  frame: string; onFrame: (id: string) => void;
  orchard: string; scene?: FocusScene; onOrchard: (value: string) => void;
}) {
  const [food, setFood] = useState("🍓");
  const [busy, setBusy] = useState(false);
  const [bite, setBite] = useState<number>();
  const [petCount, setPetCount] = useState(0);
  const [reaction, setReaction] = useState(0);
  const [reveal, setReveal] = useState<number | null>(null);
  const previousTier = useRef<number | undefined>(undefined);
  const tier = reward?.tier;
  useEffect(() => {
    if (tier === undefined) return;
    if (previousTier.current !== undefined && tier >= SOYO_TIER && tier > previousTier.current) setReveal(tier);
    previousTier.current = tier;
  }, [tier]);
  const stretching = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [inventory, setInventory] = useState(false);
  const [assistant, setAssistant] = useState<AssistantSkin | null>(null);
  const [customArtwork, setCustomArtwork] = useState<AssistantFrames>();
  const [cloneFrames, setCloneFrames] = useState<AssistantFrames>();
  const [care, setCare] = useState<CareReaction>();
  const [selectedAssistant, setSelectedAssistant] = useState(() => {
    try { return localStorage.getItem("calix-orchard-assistant") === "clone" ? "clone" : "custom"; }
    catch { return "custom"; }
  });
  useEffect(() => {
    let active = true;
    void preloadClone().then(frames => { if (active) setCloneFrames(frames); }).catch(() => {});
    void (async () => {
      const pack = await rpc<AssistantSkin | null>("focus.assistant");
      if (!active || !pack) return;
      if (pack.atlasBytes) {
        const blob = await assistantArtwork(pack.atlasBytes, "orchard", () => active);
        if (!active || !blob) return;
        const frames = await preloadPack(blob);
        if (!active) return;
        setCustomArtwork(frames);
      }
      setAssistant(pack);
    })().catch(() => {});
    return () => { active = false; };
  }, []);
  const careEffect = (action: CareAction) => setCare(previous => ({ action, revision: (previous?.revision ?? 0) + 1 }));
  const chosenAssistant = selectedAssistant === "custom" && assistant ? assistant : cloneAssistant;
  const name = petName(reward);
  const petsLeft = reward?.pets_left ?? 0;
  const summitReached = reward != null && reward.tier >= LOTUS_TIER;
  const nextName = reward && (reward.tier === SOYO_TIER ? "???" : produce[reward.tier + 1]);
  const { earned, required, remaining, ratio: levelProgress } = stageProgress(reward);
  const level = reward ? reward.tier + 1 : 1;
  const stress = reward?.stress ?? 0;
  const stressLimit = reward?.stress_limit ?? 6;
  const penalty = reward?.growth_penalty ?? 0;
  const stretchCheek = () => {
    if (!reward || stretching.current || busy) return;
    if (reward.tier > 0 || reward.grape || stress >= stressLimit) return;
    stretching.current = true;
    void onStretch().then(publishRewards).catch(() => {}).finally(() => { stretching.current = false; });
  };
  const figure = (pixel: boolean) => <div className="focus-pet-figure" key={name}>
    {pixel ? <div className="focus-pixel-idle">
      <PixelFruit tier={level - 1} grape={name === "포도"} name={t(name)} fire={reward?.fire ?? false}
        reaction={reaction} onStretch={stretchCheek} />
    </div> : <PixelFruit tier={level - 1} grape={name === "포도"} name={t(name)} fire={reward?.fire ?? false} onStretch={stretchCheek} />}
    {pixel && care && <span key={care.revision} className="focus-caretaking-effect" data-care={care.action} aria-hidden="true" />}
    {petCount > 0 && <Heart key={petCount} className="focus-pet-heart" size={26} fill="currentColor" aria-hidden="true" />}
    {bite !== undefined && bite === reward?.fed && <span key={bite} className="focus-pet-bite" aria-hidden="true">{food}</span>}
  </div>;

  const growthFormat = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });
  const progress = reward && <div className="focus-level">
    <div className="focus-level-readout">
      <strong>{nextName ? t("다음 레벨, {0}", [t(nextName)]) : t("최종 단계")}</strong>
      {nextName && <span aria-live="polite">{remaining === 0 ? t("먹이를 주면 레벨업") : t("성장 {0} 남음", [growthFormat.format(remaining)])}</span>}
    </div>
    <progress key={level} aria-label={t("성장 단계")} max={1} value={levelProgress} />
    <div className="focus-level-readout">
      <span>{required === null ? t("성장 점수") + " " + growthFormat.format(reward.growth) : t("단계 성장 {0} / {1}", [growthFormat.format(earned), growthFormat.format(required)])}</span>
    </div>
  </div>;

  const stageList = <>
    <ol>{produce.slice(0, SOYO_TIER + 1).map((stage, index) => <li key={stage}
      aria-current={index === level - 1 ? "step" : undefined} data-reached={index < level}>
      <span className="focus-stage-emoji" aria-hidden="true">{stageEmoji[index]}</span><span>{index + 1}</span>{t(stage)}
      {index === SOYO_TIER && index < level && <button type="button" className="icon-button focus-stage-replay"
        title={t("다시 보기")} aria-label={t(stage)+" "+t("다시 보기")} onClick={() => setReveal(index)}><Play size={14}/></button>}
    </li>)}</ol>
    {summitReached ? <details className="focus-late-levels">
      <summary>{t("소요산 너머")}</summary>
      <ol start={SOYO_TIER + 2}>{produce.slice(SOYO_TIER + 1).map((stage, index) => {
        const stageLevel = index + SOYO_TIER + 2;
        return <li key={stage} aria-current={stageLevel === level ? "step" : undefined} data-reached={stageLevel <= level}>
          <span className="focus-stage-emoji" aria-hidden="true">{stageEmoji[stageLevel - 1]}</span><span>{stageLevel}</span><div><span>{t(stage)}</span><small>{t(lateStageDescriptions[index])}</small></div>
          {stageLevel <= level && <button className="icon-button focus-stage-replay" type="button"
            title={t("다시 보기")} aria-label={`${t(stage)} ${t("다시 보기")}`} onClick={() => setReveal(stageLevel - 1)}>
            <Play size={14} aria-hidden="true" />
          </button>}
        </li>;
      })}</ol>
    </details> : <div className="focus-locked-levels">{t("???")}</div>}
  </>;

  const interact = (kind: CareAction, action: () => Promise<boolean>, updated?: () => void) => {
    setBusy(true);
    void action().then(success => {
      if (!success) return;
      updated?.();
      if (expanded) careEffect(kind);
      setReaction(value => value + 1);
    }).finally(() => setBusy(false));
  };

  const actions = reward && <div className="focus-pet-care">
    <div className="focus-pet-wallet">
      <span><span aria-hidden="true">🪙 </span>{t("{0} P", [reward.balance - reward.free])}</span>
      {reward.free > 0 && <span>{t("오늘 무료 {0} P", [reward.free])}</span>}
    </div>
    <div className="focus-feed">
      <select aria-label={t("먹이")} value={food} onChange={event => setFood(event.target.value)}>
        <option value="🍫">🍫 {t("초콜릿")}</option><option value="🍓">🍓 {t("딸기")}</option><option value="🥕">🥕 {t("당근")}</option><option value="🍎">🍎 {t("사과")}</option>
      </select>
      <button type="button" disabled={busy || reward.balance < 1} onClick={() => interact("feed", () => onFeed(1), () => setBite(reward.fed + 1))}>
        {t("먹이 주기")}
      </button>
      <button type="button" disabled={busy || reward.balance < 2}
        onClick={() => interact("feed", () => onFeed(reward.balance), () => setBite(reward.fed + reward.balance))}>
        {t("한 번에 주기")} <span className="focus-feed-count">{growthFormat.format(reward.balance)}</span>
      </button>
    </div>
    <button className="focus-pet-stroke" type="button" disabled={busy || petsLeft < 1}
      onClick={() => interact("pet", onPet, () => setPetCount(count => count + 1))}>
      <Heart size={16} aria-hidden="true" />{t("쓰다듬기")}
      <small>{t("오늘 {0}회 남음", [petsLeft])}</small>
    </button>
    {<button className="focus-pet-water" type="button" disabled={busy || reward.watered_today}
      onClick={() => interact("water", onWater)}>
      <Droplet size={16} aria-hidden="true" />{reward.watered_today ? t("오늘 물 주기 완료") : t("물 주기")}
    </button>}
    {reward.tier === 0 && !reward.grape && <div className="focus-pet-stress" data-high={stress >= stressLimit}>
      <div>
        <span>{t("스트레스")}</span>
        <meter min={0} max={stressLimit} value={stress} high={stressLimit - 1} optimum={0} aria-label={t("스트레스")} />
        <span>{stress} / {stressLimit}</span>
      </div>
      {penalty > 0 && <small role="status">{t("오늘 성장 점수 −{0}", [new Intl.NumberFormat(locale()).format(penalty)])}</small>}
    </div>}
  </div>;

  const badges = <div className="focus-card-badges">
    {stars > 0 && <small className="focus-oath-title" lang="la">{oathTitles[stars - 1]}</small>}
    <small className="focus-hyper-badge">{hyper > 0 ? hyperRewards[hyper - 1].name : "Hyper Challenger"}</small>
  </div>;
  return <div className="focus-pet">
    {reveal === CALIX_TIER && createPortal(<CalixEnding onClose={() => setReveal(null)} />, document.body)}
    {reveal === SOYO_TIER && createPortal(<SoyosanArrival onClose={() => setReveal(null)} />, document.body)}
    {reveal !== null && reveal >= LOTUS_TIER && reveal < CALIX_TIER && createPortal(
      <GrowthStageScene key={reveal} tier={reveal} name={t(produce[reveal])} onClose={() => setReveal(null)} />, document.body)}
    <header className="focus-pet-header">
      <h2><Frame size={16} aria-hidden="true" />{t("성장 단계")}</h2>
      <button className="icon-button focus-tooltip focus-compact-inventory" type="button" aria-label={t("인벤토리")}
        data-tooltip={t("인벤토리")} onClick={() => setInventory(true)}><Backpack size={16} aria-hidden="true" /></button>
      <button className="icon-button focus-tooltip" type="button" data-tooltip={t("별빛 과수원 최대화")}
        aria-label={t("별빛 과수원 최대화")} onClick={() => setExpanded(true)}>
        <Maximize2 size={16} aria-hidden="true" />
      </button>
    </header>
    <div className="focus-pet-card" data-hyper={hyper || undefined} data-growth-frame={frame || undefined}>
      {frame && <FrameCorners />}
      {stars > 0 && <StarSeal rank={stars} />}
      {figure(false)}
      <div className="focus-pet-title">
        <span>Lv. {level}</span><strong>{t(name)}</strong>
        {badges}
      </div>
      {progress}
    </div>
    {actions}
    {expanded && <Modal title={t("별빛 과수원")} onClose={() => { setInventory(false); setExpanded(false); setCare(undefined); }} className="focus-game" windowDrag headerActions={
      <button type="button" className="icon-button focus-inventory-trigger focus-tooltip" data-tooltip={t("인벤토리")} aria-label={t("인벤토리")}
        onClick={() => setInventory(true)}>
        <Backpack size={18} aria-hidden="true" />
      </button>
    }>
      <div className="focus-game-grid">
        <div className="focus-game-field">
          <FocusScenery scene={scene} />
          <div className="focus-orchard-cast">
            <OrchardAssistant key={chosenAssistant === cloneAssistant ? "clone" : "custom"}
              skin={chosenAssistant} artwork={chosenAssistant === cloneAssistant ? cloneFrames : customArtwork}
              reaction={care} />
            <div className="focus-orchard-fruit">
              {figure(true)}
              <div className="focus-pet-title"><span>Lv. {level}</span><strong>{t(name)}</strong></div>
            </div>
          </div>
        </div>
        <section className="focus-game-hud" aria-label={t("성장 단계")}>
          {(stars > 0 || frame) && <div className="focus-expanded-card" data-growth-frame={frame || undefined}>{frame && <FrameCorners />}{badges}</div>}
          {assistant && <label className="focus-assistant-picker">
            <span>{t("학습 어시스턴트")}</span>
            <select value={selectedAssistant} onChange={event => {
              const choice = event.target.value;
              setCare(undefined);
              setSelectedAssistant(choice);
              try { localStorage.setItem("calix-orchard-assistant", choice); } catch { /* Keep the current selection. */ }
            }}>
              <option value="clone">{cloneAssistant.name}</option><option value="custom">{assistant.name}</option>
            </select>
          </label>}
          {progress}
          {actions}
          <div className="focus-levels focus-game-levels">
            <h3>{t("성장 단계")}</h3>{stageList}
          </div>
        </section>
      </div>
    </Modal>}
      {inventory && <FocusInventory sceneryDays={sceneryDays} hyperDays={hyperDays} oathRank={oathRank}
        orchard={orchard} onOrchard={onOrchard} card={card} onCard={onCard} level={level} frame={frame} onFrame={onFrame}
        seal={stars} claimed={claimed} onSeal={onSeal} onClose={() => setInventory(false)} />}
  </div>;
}
function Controls({ state }: { state: FocusState }) {
  useLanguage();
  const { notify } = useCalix();
  const run = (a: string) => void command(a).catch((e) => notify(String(e), true));
  if (state.napping) return <div className="focus-controls"><NapButton state={state} /></div>;
  return (
    <div className="focus-controls">
      <button
        className="icon-button"
        title={t("세션 초기화")}
        aria-label={t("세션 초기화")}
        onClick={() => run("reset")}
      >
        <RotateCcw size={17} />
      </button>
      <button
        className="primary"
        onClick={() =>
          run(state.running ? "pause" : state.finished ? "next" : "start")
        }
      >
        {state.running ? (
          <Pause size={18} />
        ) : state.finished ? (
          <SkipForward size={18} />
        ) : (
          <Play size={18} />
        )}{" "}
        {state.running
          ? t("일시정지")
          : state.finished
            ? t("다음 세션")
            : state.elapsed
              ? t("계속")
              : t("시작")}
      </button>
      {state.mode === "pomodoro" && (
        <button
          className="icon-button"
          title={t("다음 세션")}
          aria-label={t("다음 세션")}
          onClick={() => run("next")}
        >
          <SkipForward size={18} />
        </button>
      )}
    </div>
  );
}
function NapButton({ state }: { state: FocusState }) {
  const { notify } = useCalix();
  return <button type="button" className={state.napping ? "primary" : undefined}
    aria-pressed={Boolean(state.napping)}
    onClick={() => void command(state.napping ? "nap_end" : "nap_start").catch(error => notify(String(error), true))}>
    <Moon size={16} aria-hidden="true" />{t(state.napping ? "휴식 끝내기" : "잠시 휴식")}
  </button>;
}

function NapReadout() {
  const reward = useRewards();
  useFocusClock();
  const sample = clockSample;
  if (!sample?.napping && !sample?.nap_elapsed_ms) return null;
  const seconds = napSeconds(sample, performance.now() - readAt);
  return <div className="focus-nap-readout" role="timer" aria-label={t("수면 시간")}>
    {sample.napping ? <StudyPixelSprite tier={reward?.tier ?? 0} grape={Boolean(reward?.grape)} sleeping /> : <Moon size={15} aria-hidden="true" />}
    <span>{t("수면 시간")}</span><strong>{timerText(seconds, true)}</strong>
  </div>;
}

let floatTimer = false;
const setFloatTimer = (value: boolean) => {
  if (floatTimer === value) return;
  floatTimer = value;
  for (const watcher of watchers) watcher();
};
const useFloatTimer = () => useSyncExternalStore(watch, () => floatTimer);
const alarmStorageKey = "calix-focus-alarms";

function readFocusAlarms(): number[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(alarmStorageKey) ?? "[]");
    return Array.isArray(saved) ? focusAlarmThresholds.filter(seconds => saved.includes(seconds)) : [];
  } catch { return []; }
}

let focusAlarms = readFocusAlarms();
const alarmState = { key: "", previous: Infinity, fired: new Set<number>() };

function alarmLabel(seconds: number) {
  return seconds >= 60 ? t("{0}분", [seconds / 60]) : t("{0}초", [seconds]);
}

function useFocusAlarms(state: FocusState | null, remaining: number) {
  const selected = useSyncExternalStore(watch, () => focusAlarms);
  const { data } = useCalix();
  const [alarm, setAlarm] = useState<number>();
  const clearAlarm = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const player = useRef<HTMLAudioElement | null>(null);
  const settings = data.preferences.reminders;
  useEffect(() => () => {
    clearTimeout(clearAlarm.current);
    player.current?.pause();
  }, []);
  useEffect(() => {
    if (!state?.session_id || state.mode !== "pomodoro" || state.phase !== "focus" || state.finished) return;
    const key = state.session_id + ":" + state.round;
    if (alarmState.key !== key) {
      alarmState.key = key;
      alarmState.previous = remaining;
      alarmState.fired.clear();
    }
    if (!state.running) return;
    const alarm = crossedFocusAlarm(alarmState.previous, remaining, selected, alarmState.fired);
    alarmState.previous = remaining;
    if (alarm === undefined) return;
    alarmState.fired.add(alarm);
    setAlarm(remaining);
    clearTimeout(clearAlarm.current);
    clearAlarm.current = setTimeout(() => setAlarm(undefined), 4500);
    if (!settings.sound || settings.volume <= 0) return;
    player.current?.pause();
    const cue = new Audio(syncCuePath(settings.sync_track));
    player.current = cue;
    cue.volume = settings.volume;
    void cue.play().catch(() => {});
  }, [state, remaining, selected, settings]);
  return alarm;
}

function FocusCommentSettings({ comments, onClose }: { comments: FocusComments; onClose: () => void }) {
  useLanguage();
  const { notify } = useCalix();
  const [draft, setDraft] = useState({ ...DEFAULT_FOCUS_COMMENTS, ...comments });
  const [alarms, setAlarms] = useState(focusAlarms);
  const [pending, setPending] = useState(false);
  return <Modal title={t("집중 설정")} onClose={onClose}>
    <form className="focus-comment-form" onSubmit={event => {
      event.preventDefault();
      if (pending) return;
      setPending(true);
      void command("comments", { comments: draft }).then(() => {
        focusAlarms = alarms;
        try { localStorage.setItem(alarmStorageKey, JSON.stringify(alarms)); } catch { /* Keep the current selection. */ }
        for (const watcher of watchers) watcher();
        notify("저장됨");
        onClose();
      })
        .catch(error => notify(String(error), true)).finally(() => setPending(false));
    }}>
      {([['heading', '집중 문구'], ['focus_end', '집중 완료'], ['break_end', '휴식 완료'], ['widget', '미니 타이머 말풍선']] as const).map(([key, title]) =>
        <label key={key}>{t(title)}<input value={draft[key]} maxLength={key === 'heading' ? 80 : key === 'widget' ? 56 : 120} onChange={event => setDraft(previous => ({ ...previous, [key]: event.target.value }))} /></label>)}
      <fieldset className="focus-alarm-settings">
        <legend>{t("뽀모도로 남은 시간 알람")}</legend>
        {focusAlarmThresholds.map(seconds => <label key={seconds} className="focus-alarm-option">
          <input type="checkbox" checked={alarms.includes(seconds)}
            onChange={event => setAlarms(event.target.checked ? [...alarms, seconds] : alarms.filter(value => value !== seconds))} />
          <span>{alarmLabel(seconds)}</span>
        </label>)}
      </fieldset>
      <div className="dialog-actions">
        <button type="button" disabled={pending} onClick={() => { setDraft({ ...DEFAULT_FOCUS_COMMENTS }); setAlarms([]); }}>{t("기본값")}</button>
        <button type="button" onClick={onClose}>{t("취소")}</button>
        <button type="submit" className="primary" disabled={pending}>{t("저장")}</button>
      </div>
    </form>
  </Modal>;
}
export function FocusDock({ hidden = false }: { hidden?: boolean }) {
  const language = useLanguage();
  const floating = useFloatTimer();
  const widgetRequested = useRef(false);
  const [minimized, setMinimized] = useState(false);
  const [dismissedWhileMinimized, setDismissedWhileMinimized] = useState(false);
  const state = useFocus(),
    [collapsed, setCollapsed] = useState(false);
  const { notify } = useCalix();
  const reward = useRewards();
  const session = state?.session_id;
  const rewardInterval = Math.floor((state?.elapsed ?? 0) / 60);
  useEffect(() => {
    let active = true;
    let connected = false;
    let timer: ReturnType<typeof setTimeout>;
    const stop = () => { connected = false; clearTimeout(timer); };
    const poll = async () => {
      try {
        const result = await rpc<{ enabled: boolean; changed: boolean }>("focus.admin.poll");
        if (!active || !connected) return;
        if (result.changed) window.dispatchEvent(new Event("calix:focus-rewards-changed"));
        if (result.enabled) {
          timer = setTimeout(poll, 500);
          return;
        }
      } catch {
        if (!active || !connected) return;
      }
      window.dispatchEvent(new Event("calix:tester-disconnected"));
    };
    const start = () => {
      if (connected) return;
      connected = true;
      void poll();
    };
    window.addEventListener("calix:tester-connected", start);
    window.addEventListener("calix:tester-disconnected", stop);
    return () => {
      active = false;
      stop();
      window.removeEventListener("calix:tester-connected", start);
      window.removeEventListener("calix:tester-disconnected", stop);
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    void rpc<Rewards>("focus.rewards").then(value => { if (alive) publishRewards(value); }).catch(() => {});
    return () => { alive = false; };
  }, [session, rewardInterval]);
  useEffect(() => {
    let alive = true;
    void read(true).catch(() => {});
    const refreshRewards = () => {
      void rpc<Rewards>("focus.rewards").then(value => { if (alive) publishRewards(value); }).catch(() => {});
    };
    window.addEventListener("calix:focus-rewards-changed", refreshRewards);
    const refreshClock = () => {
      if (document.visibilityState === "visible" && (current?.running || current?.napping)) void read(true).catch(() => {});
    };
    document.addEventListener("visibilitychange", refreshClock);
    const off = subscribe((e) => {
      if (e.event === "data-changed") void read().catch(() => {});
      if (e.event === "focus-paused" && e.state) publish(e.state as FocusState, true);
    });
    const t = setInterval(() => {
      if (alive && (current?.running || current?.napping)) void read(true).catch(() => {});
    }, 10000);
    return () => {
      alive = false;
      window.removeEventListener("calix:focus-rewards-changed", refreshRewards);
      document.removeEventListener("visibilitychange", refreshClock);
      off();
      clearInterval(t);
    };
  }, []);
  const seconds = useFocusClock();
  const sample = clockSample;
  const sampledAt = readAt;
  const inSession = Boolean(state && (state.napping || !state.finished && (state.running || (state.elapsed_ms ?? state.elapsed * 1000) > 0)));
  useEffect(() => {
    if (!isTauri() || !inSession) return;
    const window = getCurrentWindow();
    let active = true;
    let generation = 0;
    const refresh = () => {
      const token = ++generation;
      void window.isMinimized().then(value => {
        if (!active || token !== generation) return;
        setMinimized(value);
        if (!value) setDismissedWhileMinimized(false);
      }).catch(() => {});
    };
    const resized = window.onResized(refresh).catch(() => undefined);
    const focused = window.onFocusChanged(refresh).catch(() => undefined);
    globalThis.addEventListener("calix:window-minimized", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    const fallback = setInterval(refresh, 1500);
    return () => {
      active = false;
      clearInterval(fallback);
      globalThis.removeEventListener("calix:window-minimized", refresh);
      document.removeEventListener("visibilitychange", refresh);
      void resized.then(stop => stop?.());
      void focused.then(stop => stop?.());
    };
  }, [inSession]);
  const widgetVisible = inSession && (floating || (minimized && !dismissedWhileMinimized));
  const alarm = useFocusAlarms(state, seconds);
  const showAlarm = alarm !== undefined && state?.running && state.mode === "pomodoro" && state.phase === "focus" && !state.finished;
  const currentTier = reward?.tier ?? 0;
  const currentGrape = currentTier === 0 && Boolean(reward?.grape);
  const alertNotice = showAlarm && !isTauri() ? <aside className="focus-countdown-notice"
    aria-live="polite" aria-label={t("집중 종료까지 {0} 남았습니다.", [alarmLabel(seconds)])}>
    <StudyPixelSprite tier={currentTier} grape={currentGrape} />
    <output>{timerText(seconds, true)}</output>
  </aside> : null;
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const controls = listen<string>("focus-widget:action", event => {
      if (disposed) return;
      const action = event.payload;
      if (action === "hide") {
        setFloatTimer(false);
        setDismissedWhileMinimized(true);
      } else if ((action === "nap_end" && current?.napping)
        || (action === "nap_start" && current && !current.napping && !current.finished)) {
        void command(action).catch(error => notify(String(error), true));
      } else if (current && !current.finished
        && ((action === "pause" && current.running) || (action === "start" && !current.running && (current.elapsed_ms ?? current.elapsed * 1000) > 0))) {
        void command(action).catch(error => notify(String(error), true));
      }
    });
    return () => {
      disposed = true;
      void controls.then(stop => stop()).catch(() => {});
    };
  }, [notify]);
  useEffect(() => {
    if (!isTauri()) return;
    const since = performance.now() - sampledAt;
    const snapshot = (widgetVisible || showAlarm) && sample ? {
      seconds: focusSeconds(sample, since),
      nextTickAt: sample.running ? Date.now() + nextFocusTick(sample, since) : null,
      running: sample.running,
      phase: sample.phase,
      language,
      tier: currentTier,
      grape: currentGrape,
      notice: showAlarm,
      alertOnly: !widgetVisible,
      countUp: sample.mode === "free",
      studyLabel: sample.preset === "task" ? "task" : sample.mode === "free" ? "personal" : "pomodoro",
      napping: Boolean(sample.napping),
      napSeconds: napSeconds(sample, since),
      napTickAt: sample.napping ? Date.now() + Math.ceil(1000 - ((sample.nap_elapsed_ms ?? 0) + since) % 1000) : null,
      speech: state?.comments?.widget ?? DEFAULT_FOCUS_COMMENTS.widget,
    } : null;
    if (!snapshot && !widgetRequested.current) return;
    widgetRequested.current = Boolean(snapshot);
    void invoke("focus_widget_update", { snapshot }).catch(error => {
      if (!snapshot) return;
      setFloatTimer(false);
      notify(String(error), true);
    });
  }, [widgetVisible, showAlarm, sample, sampledAt, language, currentTier, currentGrape, state?.comments?.widget]);
  useEffect(() => {
    if (state?.running && state.mode !== "free" && seconds === 0) {
      void read()
        .catch(() => {});
    }
  }, [seconds, state?.running]);
  useEffect(() => {
    if (!state?.finished || state.mode === "free") return;
    const session = `${state.session_id ?? ''}:${state.phase}:${state.round}`;
    if (notifiedSession === session) return;
    notifiedSession = session;
    const comments = state.comments ?? DEFAULT_FOCUS_COMMENTS;
    const message = state.phase === "focus" ? comments.focus_end : comments.break_end;
    if (message) notify(message);
  }, [state?.finished, state?.session_id, state?.phase, state?.round, state?.comments]);
  if (hidden || !state || (!state.running && !state.napping && !state.elapsed && !state.round)) return alertNotice;
  return (<>{alertNotice}
    <aside
      className={`focus-dock glass ${collapsed ? "collapsed" : ""}`}
      aria-label={t("집중 타이머")}
    >
      <button
        className="icon-button focus-collapse"
        aria-label={collapsed ? t("타이머 펼치기") : t("타이머 접기")}
        onClick={() => setCollapsed(!collapsed)}
      >
        {collapsed ? <Timer size={18} /> : <X size={15} />}
      </button>
      {!collapsed && (
        <>
          <div className="focus-brand">
            <img src="/assets/icons/calix.svg" alt="Calix" />
            <span>
              {state.phase === "break"
                ? t("휴식")
                : state.mode === "free"
                  ? t(state.preset === "task" ? "과제" : "개인 학습")
                  : t("뽀모도로")}
            </span>
          </div>
          <div className="dock-clock">
            <span className="dock-avatar"><FocusAvatar reward={reward} /></span>
            <strong data-hours={state.mode === "free" && seconds >= 3600 || undefined}>
              {timerText(seconds, state.mode === "free")}
            </strong>
          </div>
          <Controls state={state} />{!state.napping && <NapButton state={state} />}<NapReadout />
        </>
      )}
    </aside>
  </>);
}
export function weeklyMetrics(events: EventItem[], start: string, end: string) {
  const rows = events.filter(
    (e) =>
      !e.manual &&
      e.due_at &&
      dateKey(e.due_at) >= start &&
      dateKey(e.due_at) <= end,
  );
  const ratio = (kind: string) => {
    const all = rows.filter((e) => e.kind === kind),
      done = all.filter((e) => e.completed && e.completion_verified).length;
    return {
      total: all.length,
      done,
      percent: all.length ? Math.round((done / all.length) * 100) : null,
    };
  };
  return {
    videos: ratio("movie"),
    assignments: ratio("assignment"),
    pending: rows.filter((e) => !e.completed || !e.completion_verified).length,
  };
}
function FocusReadout({ state, editing, mode, work }: {
  state: FocusState | null;
  editing: boolean;
  mode: string;
  work: number;
}) {
  const elapsed = useFocusClock();
  const seconds = !editing && state ? elapsed : mode === "free" ? 0 : work * 60;
  const free = editing ? mode === "free" : state?.mode === "free";
  return <div className="focus-clock" role="timer" data-hours={free && seconds >= 3600 || undefined}>
    {timerText(seconds, free)}
  </div>;
}
const goalFactors = { seconds: 1, minutes: 60, hours: 3600 } as const;
type GoalUnit = keyof typeof goalFactors;
type DailyGoal = { amount: number; unit: GoalUnit };
type GoalState = { goal: DailyGoal | null; day: string; free: number; fee: number };
const goalUnits = ["seconds", "minutes", "hours"] as const;
const goalStorageKey = "calix:daily-focus-goal";

function readDailyGoal(): DailyGoal {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(goalStorageKey) ?? "null");
    if (typeof saved === "number" && Number.isFinite(saved) && saved >= 1 && saved <= 1440)
      return { amount: saved, unit: "minutes" };
    if (saved && typeof saved === "object" && "unit" in saved && "amount" in saved) {
      const unit = goalUnits.find(choice => choice === saved.unit);
      if (unit && typeof saved.amount === "number" && Number.isFinite(saved.amount) &&
          saved.amount * goalFactors[unit] >= 1 && saved.amount * goalFactors[unit] <= 86400)
        return { amount: saved.amount, unit };
    }
  } catch { /* The default applies if the saved preference is unreadable. */ }
  return { amount: 10, unit: "minutes" };
}

function goalTime(seconds: number) {
  const parts = [[Math.floor(seconds / 3600), "hours"], [Math.floor(seconds / 60) % 60, "minutes"], [seconds % 60, "seconds"]] as const;
  return parts.filter(([amount]) => amount > 0).map(([amount, unit]) => goalUnitFormat(unit).format(amount)).join(" ") ||
    goalUnitFormat("seconds").format(0);
}

function goalUnitFormat(unit: GoalUnit, unitDisplay: "short" | "long" = "short") {
  return new Intl.NumberFormat(locale(), { style: "unit", unit: unit.slice(0, -1), unitDisplay });
}

export function FocusHistoryList({ hideTitle = false }: { hideTitle?: boolean }) {
  useLanguage();
  const state = useFocus();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ request: number; pages: number; page: number; rows: History[] }>();
  const [failed, setFailed] = useState(false);
  const visible = result?.request === page ? result : undefined;
  const formatDate = new Intl.DateTimeFormat(locale(), { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
  useEffect(() => {
    let active = true;
    const load = () => {
      void rpc<{ pages: number; page: number; rows: History[] }>("focus.history.page", { page })
        .then(value => {
          if (active) {
            setResult({ ...value, request: page });
            setFailed(false);
          }
        }).catch(() => { if (active) setFailed(true); });
    };
    load();
    const interval = state?.running && page === 1 ? setInterval(load, 30_000) : undefined;
    window.addEventListener("calix:focus-rewards-changed", load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("calix:focus-rewards-changed", load);
    };
  }, [page, state?.running, state?.phase, state?.round]);
  const activePage = visible?.page ?? page;
  const pages = visible?.pages ?? result?.pages ?? 1;
  return <>
    <header className="focus-history-pager">
      {!hideTitle && <h2>{t("학습 기록")}</h2>}
      <div aria-label={t("학습 기록 페이지")}>
        <button type="button" className="icon-button focus-tooltip" aria-label={t("이전 페이지")} data-tooltip={t("이전 페이지")}
          disabled={activePage <= 1 || !visible} onClick={() => setPage(activePage - 1)}><ChevronLeft size={16} aria-hidden="true" /></button>
        <span aria-live="polite">{activePage} / {pages}</span>
        <button type="button" className="icon-button focus-tooltip" aria-label={t("다음 페이지")} data-tooltip={t("다음 페이지")}
          disabled={activePage >= pages || !visible} onClick={() => setPage(activePage + 1)}><ChevronRight size={16} aria-hidden="true" /></button>
      </div>
    </header>
    {failed ? <p role="status">{t("학습 기록을 불러오지 못했습니다.")}</p>
      : !visible ? <p className="muted">{t("불러오는 중")}</p>
      : visible.rows.length === 0 ? <p className="muted">{t("학습 기록 없음")}</p>
      : <ol className="focus-record-page">
        {visible.rows.map(row => <li key={row.day + ":" + row.title}>
          <time dateTime={row.day}>{formatDate.format(new Date(row.day + "T00:00:00Z"))}</time>
          <span>{row.title || t("집중")}</span><strong>{goalTime(row.seconds)}</strong>
        </li>)}
      </ol>}
  </>;
}

export function FocusGrowthRecords() {
  useLanguage();
  const [data, setData] = useState<{ rewards: Rewards; achievements: Achievements }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void rpc<Rewards>("focus.rewards").then(async rewards => {
      const achievements = await rpc<Achievements>("focus.achievements");
      if (alive) setData({ rewards, achievements });
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  if (!data) return <p role="status">{t(failed ? "학습 기록을 불러오지 못했습니다." : "불러오는 중")}</p>;
  const format = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });
  return <dl className="focus-growth-records">
    <div><dt>{t("성장 단계")}</dt><dd>Lv. {data.rewards.tier + 1} {t(petName(data.rewards))}</dd></div>
    <div><dt>{t("성장 점수")}</dt><dd>{format.format(data.rewards.growth)}</dd></div>
    <div><dt>{t("먹이 준 횟수")}</dt><dd>{format.format(data.rewards.fed)}</dd></div>
    <div><dt>{t("공부한 날")}</dt><dd>{t("{0}일", [data.achievements.scenery_days])}</dd></div>
  </dl>;
}
function StudyProgress({ value, target, label, remaining }: {
  value: number; target: number; label: string; remaining?: string;
}) {
  return <div className="study-progress">
    {remaining && <div className="study-progress-label"><span>{label}</span><small>{remaining}</small></div>}
    <progress value={Math.min(value, target)} max={target} aria-label={label} />
  </div>;
}

export function OrchardPage() {
  useLanguage();
  const { notify } = useCalix();
  const state = useFocus();
  const rewards = useRewards();
  const [achievements, setAchievements] = useState<Achievements>();
  const [oathEnding, setOathEnding] = useState(false);
  const [orchard, setOrchard] = useState(() => readFocusInventory("orchard"));
  const [card, setCard] = useState(() => readFocusInventory("card", "auto"));
  const sceneryDays = achievements?.scenery_days ?? 0;
  const hyperDays = achievements?.hyper_days ?? 0;
  const oath = achievements?.oath;
  const [seal, setSeal] = useState(() => Number(readFocusInventory("stars")) || 0);
  const [claimed, setClaimed] = useState(() => readFocusInventory("claimed-seals", String(seal)).split(",").map(Number)
    .filter(rank => Number.isInteger(rank) && rank >= 1 && rank <= 3));
  const [savedFrame, setFrame] = useState(() => readFocusInventory("frame"));
  const stars = claimed.includes(seal) && seal <= (oath?.rank ?? 0) ? seal : 0;
  const frame = growthFrames.find(item => item.id === savedFrame && item.level <= (rewards?.tier ?? 0) + 1)?.id ?? "";
  function equipSeal(rank: number) {
    if (rank < 0 || rank > (oath?.rank ?? 0)) return;
    if (rank && !claimed.includes(rank)) {
      const owned = [...claimed, rank];
      setClaimed(owned);
      saveFocusInventory("claimed-seals", owned.join(","));
    }
    setSeal(rank);
    saveFocusInventory("stars", String(rank));
  }
  const scenery = inventoryScenes.find(item => item.id === orchard && canEquipScene(item, sceneryDays, oath?.rank ?? 0));
  const nextScene = focusScenes.find(item => sceneryDays < item.days);
  const highestHyper = hyperRewards.filter(item => hyperDays >= item.days).length;
  const nextHyper = hyperRewards[highestHyper];
  const hyper = card === "auto" ? highestHyper
    : hyperRewards.find(item => card === String(item.id) && hyperDays >= item.days)?.id ?? 0;

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void rpc<Rewards>("focus.rewards").then(result => { if (active) publishRewards(result); }).catch(() => {});
      void rpc<Achievements>("focus.achievements").then(result => { if (active) setAchievements(result); }).catch(() => {});
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("calix:focus-rewards-changed", refresh);
    let rollover: ReturnType<typeof setTimeout>;
    const scheduleRollover = () => {
      const day = 86400000;
      rollover = setTimeout(() => { if (active) { refresh(); scheduleRollover(); } }, day - (Date.now()+9*3600000)%day + 100);
    };
    scheduleRollover();
    const interval = state?.running ? setInterval(refresh, 30_000) : undefined;
    return () => {
      active = false;
      clearInterval(interval);
      clearTimeout(rollover);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("calix:focus-rewards-changed", refresh);
    };
  }, [state?.running, state?.round, state?.phase]);

  async function care(action: "water" | "feed" | "pet", count?: number) {
    try {
      const updated = await rpc<Rewards>("focus.command", { action, count });
      publishRewards(updated);
      if (action === "feed" && count) notify(t("성장 점수") + " +" + (count * 2).toLocaleString());
      if (updated.tier === CALIX_TIER) window.dispatchEvent(new Event("calix:focus-rewards-changed"));
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), true);
      return false;
    }
  }

  return <section className="learning-page orchard-page">
    <PageHeading title={t("별빛 과수원")} />
    <div className="orchard-overview">
      <section className="glass focus-pet-panel">
        <FocusPet stars={stars} claimed={claimed} onSeal={equipSeal} frame={frame}
          onFrame={value => { setFrame(value); saveFocusInventory("frame", value); }} reward={rewards} hyper={hyper} sceneryDays={sceneryDays} hyperDays={hyperDays} oathRank={oath?.rank}
          orchard={orchard} scene={scenery?.id}
          onOrchard={value => { setOrchard(value); saveFocusInventory("orchard", value); }}
          card={card} onCard={value => { setCard(value); saveFocusInventory("card", value); }}
          onWater={() => care("water")} onFeed={count => care("feed", count)} onPet={() => care("pet")}
          onStretch={() => rpc<Rewards>("focus.command", { action: "stretch_cheek" })} />
      </section>
      {achievements && <section className="glass focus-achievements orchard-rewards">
        <h2><Trophy size={17} aria-hidden="true" />{t("해금 진행")}</h2>
        <div className="study-progress-stack">
          <StudyProgress label={t("과수원 배경")} value={sceneryDays} target={nextScene?.days ?? 365}
            remaining={nextScene ? t("{0}까지 {1}일 남음", [t(nextScene.name), nextScene.days - sceneryDays]) : t("모두 해금")} />
          <StudyProgress label={t("성장 카드")} value={hyperDays} target={nextHyper?.days ?? 300}
            remaining={nextHyper ? t("{0}까지 {1}일 남음", [nextHyper.name, nextHyper.days - hyperDays]) : t("모두 해금")} />
        </div>
      </section>}
    </div>
    {oath && <section className="glass focus-achievements orchard-oath">
      <header className="orchard-oath-header">
        <h2><Trophy size={17} aria-hidden="true" />{t("성배의 두 번째 서약")}</h2>
        {oath.rank === 3 && <button type="button" onClick={() => setOathEnding(true)}>{t("서약 엔딩 보기")}</button>}
      </header>
      <ol>
        {oath.trials.map((trial, index) => <li key={trial.hours} data-unlocked={trial.unlocked}>
          <header><strong><Star size={15} aria-hidden="true" />{t(oathScenes[index].name)}</strong>
            {trial.unlocked && <Check size={16} aria-label={t("해금됨")} />}</header>
          <StudyProgress label={t("누적 집중")} value={oath.seconds} target={trial.hours * 3600}
            remaining={oath.seconds >= trial.hours * 3600 ? t("달성") : t("달성까지 {0} 남음", [goalTime(trial.hours * 3600 - oath.seconds)])} />
          <StudyProgress label={hyperRewards[index].name} value={oath.hyper_days} target={trial.days}
            remaining={oath.hyper_days >= trial.days ? t("달성") : t("{0}까지 {1}일 남음", [hyperRewards[index].name, trial.days - oath.hyper_days])} />
        </li>)}
      </ol>
    </section>}
    {oathEnding && createPortal(<CalixEnding oath onClose={() => setOathEnding(false)} />, document.body)}
  </section>;
}

const studyPresets = [
  { id: "pomodoro", label: "뽀모도로", icon: Timer },
  { id: "personal", label: "개인 학습", icon: BookOpen },
  { id: "task", label: "과제", icon: ClipboardList },
] as const;
type StudyPreset = typeof studyPresets[number]["id"];

export function StudyPage() {
  useLanguage();
  const { data, notify } = useCalix(),
    state = useFocus();
  const floating = useFloatTimer();
  const [preset, setPreset] = useState<StudyPreset>("pomodoro");
  const mode = preset === "pomodoro" ? "pomodoro" : "free";
  const [work, setWork] = useState(25),
    [short, setShort] = useState(5),
    [long, setLong] = useState(15),
    [totals, setTotals] = useState<{ day: string; seconds: number }[]>(() => peekMenuRead("focus.totals") ?? []),
    [offset, setOffset] = useState(0);
  const [commentSettings, setCommentSettings] = useState(false);
  const [activity, setActivity] = useState("");
  const [category, setCategory] = useState("subject");
  const [subject, setSubject] = useState("");
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [subjectDialog, setSubjectDialog] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [addingSubject, setAddingSubject] = useState(false);
  const [target, setTarget] = useState("");
  const [history, setHistory] = useState<{ week: string; rows: History[]; failed?: boolean }>();
  const [achievements, setAchievements] = useState<Achievements>();

  const [goal, setGoal] = useState(readDailyGoal);
  const [goalDraft, setGoalDraft] = useState(String(goal.amount));
  const [goalUnit, setGoalUnit] = useState<GoalUnit>(goal.unit);
  const [goalStatus, setGoalStatus] = useState<GoalState>();
  const goalSaving = useRef(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  useEffect(() => {
    let live = true;
    let initial: DailyGoal | undefined;
    try {
      if (localStorage.getItem(goalStorageKey) !== null) initial = readDailyGoal();
    } catch { /* Leave the database unchanged. */ }
    void rpc<GoalState>("focus.goal.read", { initial }).then(value => {
      if (!live) return;
      setGoalStatus(value);
      if (value.goal) {
        setGoal(value.goal);
        setGoalDraft(String(value.goal.amount));
        setGoalUnit(value.goal.unit);
      }
      if (initial) try { localStorage.removeItem(goalStorageKey); } catch { /* Already migrated. */ }
    }).catch(error => { if (live) notify(String(error), true); });
    return () => { live = false; };
  }, [notify]);
  useEffect(() => {
    if (!goalStatus) return;
    const timer = setInterval(() => {
      if (dateKey() !== goalStatus.day) void rpc<GoalState>("focus.goal.read").then(setGoalStatus).catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [goalStatus]);
  const draftAmount = Number(goalDraft);
  const draftSeconds = draftAmount * goalFactors[goalUnit];
  const validGoal = draftSeconds >= 1 && draftSeconds <= 86400;
  const changedTime = Math.round(draftSeconds) !== Math.round(goal.amount * goalFactors[goal.unit]);
  const paidGoalChange = Boolean(goalStatus?.goal && !goalStatus.free && changedTime);
  async function saveGoal() {
    if (!goalStatus || !validGoal || goalSaving.current) return;
    goalSaving.current = true;
    setSavingGoal(true);
    try {
      const result = await rpc<GoalState>("focus.goal.save", {
        goal: { amount: draftAmount, unit: goalUnit }, allow_charge: paidGoalChange,
      });
      setGoalStatus(result);
      if (result.goal) {
        setGoal(result.goal);
        setGoalDraft(String(result.goal.amount));
        setGoalUnit(result.goal.unit);
      }
      window.dispatchEvent(new Event("calix:focus-rewards-changed"));
      setEditingGoal(false);
    } catch (error) {
      notify(String(error), true);
      void rpc<GoalState>("focus.goal.read").then(setGoalStatus).catch(() => {});
    } finally {
      goalSaving.current = false;
      setSavingGoal(false);
    }
  }
  const todaySeconds = totals.find(row => row.day === dateKey())?.seconds ?? 0;
  const goalSeconds = Math.round(goal.amount * goalFactors[goal.unit]);
  const untilGoal = goalSeconds - todaySeconds;
  const goalReached = untilGoal <= 0;
  const comments = state?.comments ?? DEFAULT_FOCUS_COMMENTS;
  useEffect(() => {
    if (state) {
      setPreset(state.preset ?? (state.mode === "pomodoro" ? "pomodoro" : "personal"));
      setWork(state.work);
      setShort(state.short);
      setLong(state.long);
    }
  }, [state?.mode, state?.preset, state?.work, state?.short, state?.long]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void readMenu<{ day: string; seconds: number }[]>("focus.totals")
        .then((v) => {
          if (alive) setTotals(v);
        })
        .catch(() => {});
    const readRecords = () => {
      void rpc<Achievements>("focus.achievements").then(value => { if (alive) setAchievements(value); }).catch(() => {});
    };
    load();
    readRecords();
    const interval = state?.running ? setInterval(() => { load(); readRecords(); }, 30000) : undefined;
    let midnight: ReturnType<typeof setTimeout>;
    const scheduleRefresh = () => {
      const nextDay = Date.parse(dateKey() + "T00:00:00+09:00") + 86400000;
      midnight = setTimeout(() => { load(); readRecords(); scheduleRefresh(); }, Math.max(1000, nextDay - Date.now() + 100));
    };
    scheduleRefresh();
    window.addEventListener("focus", readRecords);
    return () => {
      alive = false;
      clearInterval(interval);
      clearTimeout(midnight);
      window.removeEventListener("focus", readRecords);
    };
  }, [state?.running, state?.phase, state?.round]);
  useEffect(() => {
    if (!state?.running || state.phase !== "focus" || untilGoal <= 0 || untilGoal > 30) return;
    let alive = true;
    const timer = setTimeout(() => {
      invalidateMenuReads("focus.totals");
      void readMenu<{ day: string; seconds: number }[]>("focus.totals")
        .then(value => { if (alive) setTotals(value); }).catch(() => {});
    }, untilGoal * 1000 + 150);
    return () => { alive = false; clearTimeout(timer); };
  }, [state?.running, state?.phase, untilGoal]);
  useEffect(() => {
    let alive = true;
    void rpc<string[]>("focus.subjects").then(value => { if (alive) setCustomSubjects(value); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // Use KST date arithmetic rather than the host time zone.
  const kst = new Date(new Date(`${dateKey()}T00:00:00Z`).getTime());
  kst.setUTCDate(kst.getUTCDate() - ((kst.getUTCDay() + 6) % 7) + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(kst.getTime() + i * 86400000).toISOString().slice(0, 10),
  );
  const weekStart = days[0];
  const weekEnd = days[6];
  useEffect(() => {
    let alive = true;
    void rpc<History[]>("focus.history", { start: weekStart, end: weekEnd }).then(rows => {
      if (alive) setHistory({ week: weekStart, rows });
    }).catch(() => { if (alive) setHistory({ week: weekStart, rows: [], failed: true }); });
    return () => { alive = false; };
  }, [weekStart, weekEnd, totals]);
  const weekRecord = history?.week === weekStart ? history : undefined;
  const weekDays = days.map(day => {
    const activities = weekRecord?.rows.filter(row => row.day === day) ?? [];
    const seconds = weekRecord && !weekRecord.failed
      ? activities.reduce((sum, row) => sum + row.seconds, 0)
      : totals.find(row => row.day === day)?.seconds ?? 0;
    return { day, seconds };
  });
  const metrics = weeklyMetrics(data.events, weekStart, weekEnd);
  const studyDays = weekDays.filter(row => row.seconds >= 600).length;
  const weekSeconds = weekDays.reduce((sum, row) => sum + row.seconds, 0);
  const dateFormatter = new Intl.DateTimeFormat(locale(), { timeZone: "UTC", month: "short", day: "numeric", weekday: "short" });
  const formatDay = (day: string) => dateFormatter.format(new Date(day + "T00:00:00Z"));

  const editingActivity = !state?.running && !state?.napping && !state?.elapsed && !state?.round;
  const canvasCourse = data.courses.find(course => subject === `course:${course.id}`);
  const customSubject = customSubjects.find(name => subject === `custom:${name}`);
  const subjectName = canvasCourse?.name ?? customSubject ?? "";
  const assignments = data.events.filter(event => !event.completed && event.kind === "assignment");
  const chosenTask = assignments.find(event => event.key === target);
  const activityName = activity.trim();
  const activeTitle = preset === "task" ? [chosenTask?.course_name, chosenTask?.title].filter(Boolean).join(", ")
    : category === "subject" ? subjectName || t("개인 학습")
    : [subjectName, category === "review" ? t("복습") : category === "exam" ? t("시험") : "", activityName].filter(Boolean).join(", ");
  const canStart = preset === "task" ? Boolean(chosenTask) : category === "subject" ? true : Boolean(activityName);
  const selectSubject = (value: string) => {
    setSubject(value);
    setTarget("");
    setCategory("subject");
    setActivity("");
  };
  return (
    <section className="learning-page study-page">
      <PageHeading title={t("나의 학습")}>
        <div className="study-week-actions">
          <button className="icon-button focus-tooltip" type="button" onClick={() => setOffset(value => value - 1)}
            aria-label={t("이전 주")} data-tooltip={t("이전 주")}>
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <span className="week-range">
            {formatDay(weekStart)} ~ {formatDay(weekEnd)}
          </span>
          <button className="icon-button focus-tooltip" type="button"
            onClick={() => setOffset(value => Math.min(0, value + 1))}
            disabled={offset >= 0}
            aria-label={t("다음 주")} data-tooltip={t("다음 주")}
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
          {offset < 0 && <button className="icon-button focus-tooltip" type="button" onClick={() => setOffset(0)}
            aria-label={t("이번 주")} data-tooltip={t("이번 주")}><CalendarDays size={17} aria-hidden="true" /></button>}
        </div>
      </PageHeading>
      <section className="glass focus-goal" data-complete={goalReached}>
        <header className="focus-goal-header">
          <h2>{goalReached ? <Check size={18} /> : <Target size={18} />}{t(goalReached ? "오늘 목표 달성" : "오늘의 집중 목표")}</h2>
          <button type="button" className="icon-button focus-tooltip" data-tooltip={t("목표 변경")} aria-label={t("목표 변경")}
            disabled={!goalStatus} onClick={() => { setGoalDraft(String(goal.amount)); setGoalUnit(goal.unit); setEditingGoal(true); }}>
            <Settings size={17} aria-hidden="true" />
          </button>
        </header>
        <StudyProgress label={goalTime(Math.min(todaySeconds, goalSeconds)) + " / " + goalTime(goalSeconds)}
          remaining={goalReached ? t("달성") : t("달성까지 {0} 남음", [goalTime(untilGoal)])} value={todaySeconds} target={goalSeconds} />
      </section>
      {editingGoal && <Modal title={t("목표 변경")} onClose={() => { if (!savingGoal) setEditingGoal(false); }}>
        <form className="focus-goal-actions" onSubmit={event => { event.preventDefault(); void saveGoal(); }}>
          <label htmlFor="focus-goal-amount">{t("목표 시간")}</label>
          <div className="focus-goal-fields">
            <input id="focus-goal-amount" type="number" inputMode="decimal" step="any"
              min={1 / goalFactors[goalUnit]} max={86400 / goalFactors[goalUnit]} value={goalDraft} disabled={savingGoal}
              onChange={event => setGoalDraft(event.target.value)} />
            <select aria-label={t("시간 단위")} value={goalUnit} disabled={savingGoal} onChange={event => {
              const unit = goalUnits.find(choice => choice === event.target.value);
              if (unit) setGoalUnit(unit);
            }}>
              {goalUnits.map(unit => <option key={unit} value={unit}>
                {goalUnitFormat(unit, "long").formatToParts(2).find(part => part.type === "unit")?.value}
              </option>)}
            </select>
          </div>
          <div className="focus-goal-footer">
            {goalStatus?.goal && <small>{t("오늘 무료 변경 {0}회 남음", [goalStatus.free])}</small>}
            <button type="submit" className="primary" disabled={!goalStatus || !validGoal || savingGoal || (draftAmount === goal.amount && goalUnit === goal.unit)}>
              {paidGoalChange ? t("저장 · {0}P 차감", [goalStatus?.fee ?? 2]) : t("저장")}
            </button>
          </div>
        </form>
      </Modal>}
      <div className="study-columns">
        <section className="glass focus-card">
          <header className="focus-timer-heading">
            <h2>{comments.heading || t("집중 타이머")}</h2>
            <div className="focus-timer-actions">
              {isTauri() && <button className="icon-button focus-tooltip" type="button" data-tooltip={t("타이머 항상 위에 표시")}
                aria-label={t("타이머 항상 위에 표시")} aria-pressed={floating}
                onClick={() => setFloatTimer(!floating)}><Pin size={17} aria-hidden="true" /></button>}
              <button className="icon-button focus-settings focus-tooltip" type="button" data-tooltip={t("집중 설정")} aria-label={t("집중 설정")} disabled={!state}
                onClick={() => setCommentSettings(true)}><Settings size={18} /></button>
            </div>
          </header>
          <div className="segmented focus-mode study-presets" role="group" aria-label={t("학습 모드")}>
            {studyPresets.map(({ id, label, icon: Icon }) => <button type="button" key={id}
              aria-pressed={preset === id} className={preset === id ? "selected" : undefined}
              disabled={!editingActivity && preset !== id} onClick={() => setPreset(id)}>
              <Icon size={15} aria-hidden="true" />{t(label)}
            </button>)}
          </div>
          <div className="focus-readouts"><FocusReadout state={state} editing={editingActivity} mode={mode} work={work} /><NapReadout /></div>
          {mode === "pomodoro" && editingActivity && <div className="focus-cycle" role="group" aria-label={t("뽀모도로 순서")}>
            {([
              [Timer, "집중", "공부할 때", work, setWork],
              [Coffee, "짧은 휴식", "집중 1회 뒤", short, setShort],
              [Moon, "긴 휴식", "집중 4회째", long, setLong],
            ] as const).map(([Icon, label, hint, value, set]) =>
              <label className="focus-cycle-step" key={label}>
                <Icon aria-hidden="true" size={18} />
                <strong>{t(label)}</strong>
                <small>{t(hint)}</small>
                <span className="focus-cycle-duration">
                  <NumberField aria-label={t("{0} 분", [t(label)])} min={1} max={180} value={value} onValueChange={set} />
                  <span aria-hidden="true">{t("분")}</span>
                </span>
              </label>,
            )}
          </div>}
          {mode === "pomodoro" && !!state?.round && (
            <p className="muted">
              {(state.round % 4) + 1}{" "}{t("/ 4 세션")}{" "}</p>
          )}
          {editingActivity && preset === "task" && <label className="study-task-label">{t("과제")}
            <select value={target} onChange={event => setTarget(event.target.value)} aria-label={t("과제 선택")}>
              <option value="">{t(assignments.length ? "과제 선택" : "미완료 과제 없음")}</option>
              {assignments.map(event => <option key={event.key} value={event.key}>{[event.course_name, event.title].filter(Boolean).join(" · ")}</option>)}
            </select>
          </label>}
          {editingActivity && preset !== "task" && <div className="focus-activity">
            <div className="focus-subject">
              <label>{t("과목")}
                <select aria-label={t("과목 선택")} value={subject} onChange={event => selectSubject(event.target.value)}>
                  <option value="">{t("과목 선택")}</option>
                  {data.courses.length > 0 && <optgroup label="Canvas">
                    {data.courses.map(course => <option value={`course:${course.id}`} key={course.id}>{course.name}</option>)}
                  </optgroup>}
                  {customSubjects.length > 0 && <optgroup label={t("직접 추가한 과목")}>
                    {customSubjects.map(name => <option key={name} value={`custom:${name}`}>{name}</option>)}
                  </optgroup>}
                </select>
              </label>
              <button type="button" onClick={() => { setNewSubject(""); setSubjectDialog(true); }}><Plus size={15} />{t("과목 추가")}</button>
            </div>
            {subjectName && <div className="focus-activity-choice">
              <select aria-label={t("학습 항목")} value={category} onChange={event => setCategory(event.target.value)}>
                <option value="subject">{t("과목만 기록")}</option>
                <option value="exam">{t("시험")}</option><option value="review">{t("복습")}</option>
                <option value="custom">{t("직접 입력")}</option>
              </select>
              {category !== "subject" && <input value={activity} maxLength={140}
                onChange={event => setActivity(event.target.value)} aria-label={t("학습 항목 이름")} placeholder={t("학습 항목 이름")} />}
            </div>}
          </div>}
          {!editingActivity && state?.activity && <p className="focus-current-activity">{state.activity}</p>}
          <div className="study-timer-buttons">
          {(!state || (!state.running && !state.napping && !state.elapsed && !state.round)) && (
            <button
              className="primary"
              disabled={!canStart || state?.running || !!state?.elapsed}
              onClick={() =>
                void command("configure", { mode, preset, work, short, long, activity: [...activeTitle].slice(0, 160).join(""), review: preset !== "task" && category === "review" })
                  .then(() => command("start"))
                  .catch((e) => notify(String(e), true))
              }
            >
              <Play size={18} />{t("집중 시작")}{" "}</button>
          )}
          {state && (state.napping || state.running || state.elapsed > 0 || state.round > 0) && (
            <Controls state={state} />
          )}
          {state && !state.napping && <NapButton state={state} />}
          </div>
        </section>
        <aside className="focus-side">
          <section className="glass focus-achievements focus-weekly">
            <div className="focus-weekly-heading">
              <h2><Target size={17} aria-hidden="true" />{t("주간 목표")}</h2>
              <strong>{t("{0}일", [studyDays])} / 7</strong>
            </div>
            <StudyProgress label={t("하루 10분 집중 기준")} value={studyDays} target={7}
              remaining={studyDays >= 7 ? t("달성") : t("{0}까지 {1}일 남음", [t("주간 목표"), 7 - studyDays])} />
            <ol className="focus-weekly-days">
              {weekDays.map(({ day, seconds }) => <li key={day} data-today={day === dateKey()} data-complete={seconds >= 600}>
                <time dateTime={day}>{formatDay(day)}</time>
                <span>{seconds > 0 ? goalTime(seconds) : "—"}</span>
                {seconds >= 600 && <Check size={15} aria-label={t("달성")} />}
              </li>)}
            </ol>
          </section>
          {achievements && <section className="glass focus-achievements">
            <h2><Trophy size={17} aria-hidden="true" />{t("나의 성취")}</h2>
            <dl>
              <div className="focus-achievements-total"><dt>{t("누적 집중")}</dt><dd>{goalTime(achievements.total_seconds)}</dd></div>
              <div><dt>{t("공부한 날")}</dt><dd>{t("{0}일", [achievements.active_days])}</dd></div>
              <div><dt>{t("하루 최고 기록")}</dt><dd>{goalTime(achievements.best_day_seconds)}</dd></div>
            </dl>
          </section>}
        </aside>
      </div>
      <section className="glass focus-history focus-week-history"><FocusHistoryList /></section>

      <div className="study-metrics">
        {[
          ["영상 수강", metrics.videos],
          ["과제 제출", metrics.assignments],
        ].map(([title, value]) => {
          const v = value as typeof metrics.videos;
          return (
            <article className="glass" key={String(title)}>
              <span>{t(String(title))}</span>
              <strong><ChangedNumber value={v.percent === null ? null : `${v.percent}%`} /></strong>
              <progress max={100} value={v.percent ?? 0} />
              <small>
                {v.done} / {v.total}{t("건")}{" "}</small>
            </article>
          );
        })}
        <article className="glass">
          <span>{t("미완료 항목")}</span>
          <strong>
            <ChangedNumber value={metrics.pending} />
            <small>{t("건")}</small>
          </strong>
          <small>{t("이번 주 마감 기준")}</small>
        </article>
        <article className="glass">
          <span>{t("주간 집중 시간")}</span>
          <strong><ChangedNumber value={goalTime(weekSeconds)} /></strong>
        </article>
      </div>
      {data.preferences.anki_sync && <AnkiReview />}
      <AnvStatus />
      {subjectDialog && <Modal title={t("과목 추가")} onClose={() => { if (!addingSubject) setSubjectDialog(false); }}>
        <form onSubmit={event => {
          event.preventDefault();
          if (addingSubject || !newSubject.trim()) return;
          setAddingSubject(true);
          void rpc<{ subjects: string[]; selected: string }>("focus.subjects.add", { name: newSubject }).then(result => {
            setCustomSubjects(result.subjects);
            selectSubject(`custom:${result.selected}`);
            setSubjectDialog(false);
          }).catch(error => notify(String(error), true)).finally(() => setAddingSubject(false));
        }}>
          <label>{t("과목 이름")}<input autoFocus maxLength={80} required value={newSubject} onChange={event => setNewSubject(event.target.value)} /></label>
          <div className="dialog-actions">
            <button type="button" disabled={addingSubject} onClick={() => setSubjectDialog(false)}>{t("취소")}</button>
            <button type="submit" className="primary" disabled={addingSubject || !newSubject.trim()}>{t("추가")}</button>
          </div>
        </form>
      </Modal>}
      {commentSettings && <FocusCommentSettings comments={comments} onClose={() => setCommentSettings(false)} />}
    </section>
  );
}
