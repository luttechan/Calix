import { datePrinter } from "./dateEra";
import { useGuideSection } from "./MenuGuide";
import { useDayInk } from "./calendarInk";
import { Buddy, useBuddy, readNotice } from "./companion/Buddy";
import { useHost } from "./companion/host";
import { useTheatre } from "./companion/StageContext";
import { OrchardIcon } from "./OrchardIcon";
import "./orchard-garden.css";
import "./orchard-dashboard.css";
import { useOrchardBackdrop, type OrchardBackdrop } from "./OrchardSpaceBackground";
import { useRealmLabel } from "./OmniumRealm";
import { OrchardJournal } from "./OrchardJournal";
import { OrchardHelpButton, OrchardMemories } from "./OrchardButtons";
import { SpacePicture } from "./AssistantSpaceMap";
import { StoryButton } from "./StoryButton";
import { feedPreview, stageProgress } from "./stageProgress";
import { atlasStyle, transcendenceStages } from "./transcendencePreview";
import { PetWardrobe } from "./PetWardrobe";
import { equippedPet, produce, wardrobeSelection } from "./orchardPets";
import { FocusScenery, canEquipScene, focusScenes, hyperRewards, inventoryScenes, oathScenes, readFocusInventory, saveFocusInventory, type FocusScene } from "./FocusScenery";
import { Filigree, HonorTag, styleFor, useRegalia } from "./Regalia";
import { FocusInventory, oathTitles } from "./FocusInventory";
import soyosanTrain from "./assets/orchard-soyosan-train.png";

import { GenesisMotion } from "./GenesisMotion";
import { calixCredit } from "./calixCredit";
import { CreditNotices } from "./DeferredCredits";
import { createPortal } from "react-dom";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { locale, t, useLanguage } from "./i18n";
import { PagePicker } from "./PagePicker";
import { NumberField } from "./NumberField";
import { AnkiReview } from "./AnkiReview";
import { AnvStatus } from "./AnvStatus";
import { deferredPage } from "./deferredPage";
import { Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Backpack, BookOpen, CalendarDays, Check, ClipboardList, ChevronLeft, ChevronRight, Coffee, Frame, Heart, Maximize2, Palette, Map as MapIcon, Minus, Moon, Orbit, Pin, Pause, Play, Plus, Square, Search, Settings, SkipForward, Star, Target, Timer, Trophy, X } from "lucide-react";
import { rpc, subscribe } from "./bridge";
import { Modal, useCalix } from "./App";
import { weeklyMetrics } from "./dates";
import { createFocusTicker } from "./focusTicker";
import { useKoreanDay } from "./dayClock";
import { OmniumAchievement } from "./RouteReunion";
import postBangVoid from "./assets/space-scenes/final-nothingness.webp";
import postBangStars from "./assets/space-scenes/final-stars.webp";
import postBangGarden from "./assets/space-scenes/final-garden.webp";
import type { OrchardEquipment } from "./AssistantHome";
import { AssistantBond, useAssistantBond, type AssistantId } from "./AssistantBond";
import { performanceMode, usePerformanceMode } from "./performanceMode";
import { restingFruit } from "./restingFruit";
import { FocusScale } from "./DeskReadouts";
import { GlassTimer, TimerDigits } from "./GlassTimer";
import { chooseTimerFace, timerFaces, useTimerFace } from "./timerDigits";
import { usePresentationScreen } from "./usePresentationScreen";
import { OrchardAssistant, assistantArtwork, cloneAssistant, peekCast, preloadCast, releaseCast, type AssistantFrames, type AssistantSkin, type CareAction, type CareReaction } from "./OrchardAssistant";
import { FruitStamp, PixelFruit, StudyPixelSprite, type FruitGear } from "./PixelFruit";
import { OathBackdrop } from "./OathBackdrop";
import { ChaliceLandscape } from "./ChaliceLandscape";
import "./focus-sprite.css";
import "./orchard-loading.css";
import "./omnium-realm.css";
import { syncCuePath } from "./syncCue";
import { ChangedNumber } from "./ChangedNumber";
import { PageHeading } from "./PageHeading";
import { AuroraLine } from "./AuroraLine";
import { invalidateMenuReads, liveRead, peekMenuRead, readMenu, rememberMenuRead } from "./menuReads";
import { DEFAULT_FOCUS_COMMENTS, crossedFocusAlarm, focusOrigin, focusAlarmThresholds, focusSeconds, focusWidgetVisible, widgetOrigin, hasFocusSession, type FocusSource, type WidgetDismissal, napSeconds, nextFocusTick, sameRunningFocus, timerText, type FocusComments, type FocusState } from "./focusState";
import { plannedActivity } from "./focusState";
import { studyTitle, cleanActivity, activityKind, activityIcons, activityLabel, activeTitle as currentTitle, historyActivity, type ActivityKind } from "./focusActivity";
import { FocusSoundButton } from "./FocusSound";
import { OrchardProgress } from "./OrchardProgress";
import { tooltipVerticalBounds, useOrchardTooltip } from "./orchardTooltip";
import { OrchardParade } from "./OrchardParade";
export { weeklyMetrics };

const ticker = createFocusTicker();
let activeSince: number | undefined;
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
  const settled = (current?.running &&
    (!s.running || current.phase !== s.phase || current.round !== s.round || current.session_id !== s.session_id)) ||
    (current?.napping && !s.napping);
  if (settled) {
    invalidateMenuReads("focus.totals", "focus.achievements");
  }
  const anchor = focusOrigin(s, Date.now());
  if (!sameRunningFocus(current, s) || !activeSince || !anchor || Math.abs(activeSince - anchor) > 1) {
    activeSince = anchor;
  }
  const resample = resync || !sameRunningFocus(clockSample, s);
  if (resample) {
    clockSample = s;
    readAt = performance.now();
  }
  current = s;
  if (resample) ticker.synchronize(s, readAt);
  for (const f of watchers) f();
  if (settled) window.dispatchEvent(new Event("calix:focus-rewards-changed"));
};
let request = 0;
let commandPending = false;
let notifiedSession = "";
async function read(resync = false) {
  if (commandPending) return;
  const id = ++request;
  const s = await rpc<FocusState>("focus.state");
  if (id === request) publish(s, resync);
}
async function command(action: string, extra: Record<string, unknown> = {}) {
  if (commandPending) throw new Error(t("처리할 요청이 많습니다. 잠시 후 다시 시도하세요."));
  commandPending = true;
  ++request;
  try {
    const next = await rpc<FocusState>("focus.command", { action, ...extra });
    ++request;
    invalidateMenuReads("focus.totals");
    publish(next, true);
  } finally {
    commandPending = false;
  }
}
export function useFocusOrigin() {
  return useSyncExternalStore(watch, () => activeSince);
}
export function useFocus() {
  return useSyncExternalStore(watch, () => current);
}
export function usePendingFocus() {
  return hasFocusSession(useFocus());
}
export function isFocusRunning() {
  return Boolean(current?.running || current?.napping);
}
export function useFocusClock() {
  useSyncExternalStore(ticker.subscribe, ticker.snapshot);
  return clockSample ? focusSeconds(clockSample, performance.now() - readAt) : 0;
}

const SOYO_TIER = 7;
const LOTUS_TIER = SOYO_TIER + 1;
const OMNIUM_TIER = produce.length - 1;

function SoyosanArrival({ onClose }: { onClose: () => void }) {
  const theatre=useTheatre();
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
        if(!theatre)return;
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
  return <dialog ref={dialog} className="soyosan-arrival" aria-label={t("소요산역")}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="soyosan-train" data-loaded={loaded && story !== undefined} data-private={Boolean(story)}>
      <img src={soyosanTrain} alt="" hidden={!showTrain} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
      {story && !showTrain && <canvas key={shot} ref={art} className="soyosan-private-frame" data-shot={shot} aria-hidden="true" />}
      {showTrain && <>
        <span className="soyosan-window soyosan-window-left" aria-hidden="true" />
        <span className="soyosan-window soyosan-window-right" aria-hidden="true" />
        <div key={shot} className="soyosan-display" role="status"><span>{t("이번 역")}</span><strong>{t("소요산역")}</strong></div>
      </>}
    </div>
    <button className="icon-button soyosan-close" type="button" aria-label={t("닫기")} onClick={onClose}><X size={19} /></button>
  </dialog>;
}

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
const orchardFoods = [
  { icon: "berry", label: "딸기" },
  { icon: "chocolate", label: "초콜릿" },
  { icon: "carrot", label: "당근" },
  { icon: "apple", label: "사과" },
] as const;
const CALIX_TIER = 19;
const earlyStageDescriptions = [
  "별빛 과수원의 첫 열매",
  "초승달처럼 휜 노란 껍질",
  "달콤한 향이 나는 주황빛 과육",
  "초록빛 과육 속에 촘촘히 박힌 검은 씨",
  "뾰족한 잎과 새콤달콤한 노란 과육",
  "향신료가 듬뿍 든 얼얼한 국물",
  "바삭한 설탕옷을 입힌 과일 꼬치",
  "소요산 너머로 이어지는 길목",
] as const;


function GrowthStageRow({ tier, current, reached, onReplay }: {
  tier: number; current: boolean; reached: boolean; onReplay?: () => void;
}) {
  const descriptionId = useId();
  const { tooltip, trigger, close } = useOrchardTooltip("below");
  const name = t(produce[tier]);
  const description = t(earlyStageDescriptions[tier] ?? lateStageDescriptions[tier - earlyStageDescriptions.length]);

  return <li tabIndex={0} aria-current={current ? "step" : undefined} data-reached={reached}
    aria-describedby={descriptionId}
    {...trigger}>
    <FruitStamp tier={tier} />
    <span className="stage-number">{tier + 1}</span><span className="focus-stage-name">{name}</span>
    {onReplay && <button className="icon-button focus-stage-replay" type="button"
      aria-label={`${name} ${t("다시 보기")}`} onClick={() => { close(); onReplay(); }}>
      <Play size={14} aria-hidden="true" />
    </button>}
    <div ref={tooltip} className="focus-stage-tooltip" role="tooltip" popover="manual">
      <strong>{name} <span>Lv. {tier + 1}</span></strong>
      <p id={descriptionId}>{description}</p>
    </div>
  </li>;
}
const CALIX_REVEAL_MS = 8000;
const chaliceStars = [
  [6,9], [11,8], [20,8], [29,8], [34,9], [33,17], [27,21], [24,21],
  [24,24], [29,26], [29,29], [11,29], [11,26], [16,24], [16,21],
  [13,21], [7,17], [20,3], [17.5,15], [22.5,15], [33,5],
] as const;
const chaliceOutline = chaliceStars.slice(0, 17).map(point => point.join(",")).join(" ");

function CalixEnding({ onClose, oath = false, tier = CALIX_TIER }: { onClose: () => void; oath?: boolean; tier?: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [showCredits, setShowCredits] = useState(false);
  const [showRights, setShowRights] = useState(false);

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

  return <dialog className="focus-ending" ref={dialog} aria-label={tier === OMNIUM_TIER ? produce[tier] : "Calix"}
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
      <div className="focus-ending-actions">
        <button type="button" onClick={() => setShowRights(true)}>{t("저작권")}</button>
        <button type="button" ref={closeButton} onClick={onClose}>Close</button>
      </div>
    </div> : <>
      {oath ? <OathFinale /> : <CalixFinale tier={tier} />}
      <button className="icon-button soyosan-close ending-skip" type="button" aria-label={t("건너뛰기")} onClick={() => setShowCredits(true)}><SkipForward size={19} /></button>
    </>}
    {showRights && <Modal title={t("저작권")} onClose={() => setShowRights(false)}>
      <CreditNotices />
    </Modal>}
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

function CalixFinale({ tier }: { tier: number }) {
  const omnium = tier === OMNIUM_TIER;
  const memories = omnium ? [CALIX_TIER, 20, 22, 27] : [0, SOYO_TIER, LOTUS_TIER, CALIX_TIER - 1];
  return <div className="focus-finale" data-omnium={omnium || undefined}>
    <ChaliceLandscape omnium={omnium} />
    {omnium && <GenesisMotion tier={tier} />}

    <div className="focus-finale-memories" aria-hidden="true">
      {memories.map((memory, index) =>
        <div key={memory} className="focus-finale-memory" data-shot={index}
          style={{ "--shot-start": `${0.17 + index * 0.82}s` } as CSSProperties}>
          <PixelFruit tier={memory} grape={false} name="" fire={false} />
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
        <PixelFruit tier={tier} grape={false} name="" fire={false} />
      </div>
      {chaliceStars.filter((_, index) => index % 2 === 0).map(([x,y],index) => <i key={index} className="finale-ember" style={{
        left: `${x*2.5}%`, top: `${y*3.125}%`, "--scatter-x": `${(x-20)*4}px`,
        "--scatter-y": `${(y-16)*3}px`, "--scatter-delay": `${4.61 + index*.03}s`,
      } as CSSProperties} />)}
    </div>
    <div className="focus-finale-end">
      <div className="focus-finale-title" role="status">
        <span>{t(omnium ? "만물의 성배" : "영원의 성배")}</span>
        <GrowthTitle tier={tier} name={t(produce[tier])} />
      </div>
    </div>
  </div>;
}

type Rewards = { points: number; growth: number; balance: number; free: number; tier: number; earnedTier: number; appearanceTier?: number; appearance?: string | null; streak: number;
  roomGrowthPercent?: number; foodGrowth?: number; growthMax?: number; practice?: { earned: number; today: number; weekDays: number };
  tierCredit?: number; stageGrowth?: number; roomStarPercent?: number;
  fed: number; pets_left?: number; pets_limit?: number; grape: boolean; fire: boolean; current?: number; stress?: number; stress_limit?: number; growth_penalty?: number; watered_today?: boolean; next: number | null;
  spaceTitle?: { name: string; chapter: number } | null };
type History = { day: string; title: string; seconds: number };
type HyperTrial = { hours: number; weeks: number; days: number; longDays: number; qualifiedWeeks: number; unlocked: boolean };
type Oath = { seconds: number; hyper_days: number; rank: number; preview?: boolean;
  trials: (Pick<HyperTrial, "hours" | "days" | "unlocked"> & Partial<HyperTrial> & { weeklyHours?: number; qualifiedHyper?: boolean })[] };
type Achievements = { total_seconds: number; active_days: number; scenery_days: number; hyper_days: number;
  best_day_seconds: number; hyper_trials?: HyperTrial[]; oath?: Oath; route_omnium?: boolean; orchard_after_bang?: "archive" | "first-light" | "new-world" };

let rewardSnapshot: Rewards | null = null;
let careInFlight = false;
let refreshAfterCare = false;
async function refreshRewards(isLive: () => boolean) {
  if (careInFlight) {
    if (isLive()) refreshAfterCare = true;
    return;
  }
  await rewardRead.refresh(isLive);
}
function finishCare() {
  careInFlight = false;
  if (!refreshAfterCare) return;
  refreshAfterCare = false;
  void refreshRewards(() => watchers.size > 0).catch(() => {});
}
const publishRewards = (reward: Rewards) => {
  rewardSnapshot = reward;
  for (const f of watchers) f();
};
const rewardRead = liveRead(() => rpc<Rewards>("focus.rewards"), publishRewards);
export function useRewards() {
  return useSyncExternalStore(watch, () => rewardSnapshot);
}
const petName = (reward: Rewards | null) =>
  reward?.tier === 0 && reward.grape ? "포도" : (produce[reward?.tier ?? 0] ?? produce[0]);

export function OrchardShortcut({ onOpen }: { onOpen: () => void }) {
  useLanguage();
  const reward = useRewards();
  useEffect(() => {
    let live = true;
    // Queue the shortcut after the visible page has submitted its reads.
    const ticket = setTimeout(() => {
      void refreshRewards(() => live).catch(() => {});
      if (performanceMode() === "standard") {
        void readMenu<Achievements>("focus.achievements").catch(() => {});
      }
    }, 0);
    return () => { live = false; clearTimeout(ticket); };
  }, []);
  const pet = equippedPet(reward);
  const name = t(pet.name);
  const realmLabel = useRealmLabel();
  const label = realmLabel("별빛 과수원");
  return <button type="button" className="icon-button orchard-shortcut" title={`${label} / ${name}`}
    aria-label={label} onClick={onOpen}>
    <span ref={restingFruit} className="focus-pixel-idle" aria-hidden="true">
      <PixelFruit {...pet} name={name} fire={false} />
    </span>
  </button>;
}

export function ProfileOrchardFruit() {
  useLanguage();
  const reward = useRewards();
  const { ratio, remaining } = stageProgress(reward);
  const needed = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(remaining);
  const caption = reward?.next === null ? t("최종 단계")
    : remaining > 0 ? t("{0}점 남음", [needed]) : t("먹이를 주면 레벨업");
  return <div className="my-page-fruit" role="group" aria-label={t("성장 단계")}>
    <div className="my-page-fruit-art" aria-hidden="true">
      <span ref={restingFruit} className="focus-pixel-idle">
        <PixelFruit tier={reward?.tier ?? 0} grape={reward?.tier === 0 && !!reward.grape} name={t(petName(reward))} fire={false} perched />
      </span>
    </div>
    {reward && <div className="my-page-fruit-caption">
      <div><span>Lv. {reward.tier + 1}</span><strong>{t(petName(reward))}</strong></div>
      <small>{caption}</small>
      <progress max={1} value={ratio} aria-label={t("성장 단계")} />
    </div>}
  </div>;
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

const EndingLettering = deferredPage(() => import("./GrowthStageScene").then(m => m.EndingLettering));
const GrowthStageScene = deferredPage(() => import("./GrowthStageScene").then(m => m.GrowthStageScene));
const GrowthTitle = deferredPage(() => import("./GrowthStageScene").then(m => m.GrowthTitle));

const AssistantHome = deferredPage(() => import("./AssistantHome").then(module => module.AssistantHome));
export const prepareAssistantHome = AssistantHome.prepare;

function OrchardLoading() {
  return <div className="orchard-loading">
    <div className="orchard-loading-scene" role="status">
      <OrchardParade />
      <span>{t("불러오는 중")}</span>
    </div>
  </div>;
}

const lisetteAssistant:AssistantSkin={name:"리제트",style:"sidepony",hair:"#ffdfac",shade:"#b87d55",highlight:"#fff4df",eyes:"#008862",jacket:"#ffd46e",accent:"#65daac"};
const ganaAssistant:AssistantSkin={name:"가나",style:"longhair",hair:"#322934",shade:"#201b2d",highlight:"#824557",eyes:"#c74154",jacket:"#2b2334",accent:"#cb3045"};
function useInstalledAssistant() {
  const {prefs,ganaUnlocked,actor,link,hidden,vacant}=useHost();
  const theatre=useTheatre();
  if(hidden||link!=="verified"||vacant)return null;
  const who=theatre?prefs.resident:actor;
  if(who==="off"||who==="fruit")return null;
  if(who==="lisette")return lisetteAssistant;
  return ganaUnlocked && who==="gana" ? ganaAssistant : cloneAssistant;
}

function useOrchardCast(assistant: AssistantSkin | null) {
  const mode = usePerformanceMode();
  const assistantId: AssistantId = assistant===lisetteAssistant?"lisette":assistant === ganaAssistant ? "gana" : "clone";
  const active = assistant !== null;
  const [result, setResult] = useState<{ id: AssistantId; mode: typeof mode; frames?: AssistantFrames | null }>(
    () => ({ id:assistantId, mode, frames: active ? peekCast(assistantId) : undefined }),
  );
  const frames = active && result.id === assistantId && mode === result.mode ? result.frames : undefined;
  useEffect(() => {
    if (!active) {
      setResult(previous => previous.id === assistantId && previous.mode === mode && previous.frames === undefined
        ? previous : {id:assistantId,mode});
      return;
    }
    let alive = true;
    const show = (frames: AssistantFrames | null) => { if (alive) setResult({id:assistantId,mode,frames}); };
    void preloadCast(assistantId).then(show).catch(() => show(null));
    return () => { alive = false; releaseCast(); };
  }, [active,assistantId,mode]);
  return { chosenAssistant: assistant??cloneAssistant, assistantId,
    assistantLoading: active && frames === undefined, frames };
}

function FeedQuantity({ reward, food, onClose, onConfirm }: {
  reward: Rewards; food: typeof orchardFoods[number]; onClose: () => void; onConfirm: (quantity: number) => void;
}) {
  const max = reward.balance;
  const [value, setValue] = useState(String(Math.min(10, max)));
  const quantity = Number(value);
  const valid = Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= max;
  const format = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format;
  const preview = feedPreview(reward, valid ? quantity : 0);
  const choices = [5, 10, 50, 100].filter(n => n < max && n !== preview.toNext);
  const step = (delta: number) => setValue(String(Math.max(1, Math.min(max, quantity + delta))));
  return <Modal title={t("한 번에 주기")} className="feed-quantity" onClose={onClose}>
    <form onSubmit={event => { event.preventDefault(); if (valid) onConfirm(quantity); }}>
      <div className="meal-heading">
        <strong><OrchardIcon name={food.icon} size={30} />{t(food.label)}</strong>
        <span>{t("최대 {0}개", [format(max)])}</span>
      </div>
      <div className="meal-stepper">
        <button type="button" aria-label={t("수량 줄이기")} disabled={quantity <= 1} onClick={() => step(-1)}>
          <Minus size={18} aria-hidden />
        </button>
        <input type="text" inputMode="numeric" aria-label={t("먹이 수량")} aria-invalid={!valid}
          autoComplete="off" maxLength={16} value={value} onFocus={event => event.currentTarget.select()}
          onChange={event => {
            const raw = event.target.value.normalize("NFKC");
            if (/^\d*$/.test(raw)) setValue(raw);
          }}
          onKeyDown={event => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              step(event.key === "ArrowUp" ? 1 : -1);
            }
          }} />
        <button type="button" aria-label={t("수량 늘리기")} disabled={quantity >= max} onClick={() => step(1)}>
          <Plus size={18} aria-hidden />
        </button>
      </div>
      <div className="meal-amounts">
        {choices.map(n => <button type="button" key={n} aria-pressed={quantity === n}
          onClick={() => setValue(String(n))}>{t("{0}개", [n])}</button>)}
        {preview.toNext > 0 && preview.toNext < max && <button className="meal-level" type="button" aria-pressed={quantity === preview.toNext}
          onClick={() => setValue(String(preview.toNext))}>{t("다음 레벨까지 {0}개", [format(preview.toNext)])}</button>}
        <button type="button" aria-pressed={quantity === max} onClick={() => setValue(String(max))}>{t("전체")}</button>
      </div>
      <dl className="meal-summary" aria-live="polite">
        <div><dt>{t("성장 점수")}</dt><dd>{valid ? "+" + format(preview.gain) : "—"}</dd></div>
        {reward.free > 0 && <div><dt>{t("무료 먹이")}</dt><dd>{t("{0}개", [preview.free])}</dd></div>}
        <div><dt>{t("사용 포인트")}</dt><dd>{valid ? t("{0} P", [format(preview.cost)]) : "—"}</dd></div>
        <div><dt>{t("잔여 포인트")}</dt><dd>{valid ? t("{0} P", [format(preview.left)]) : "—"}</dd></div>
      </dl>
      <div className="meal-footer">
        <button data-co-cue="cancel" type="button" onClick={onClose}>{t("취소")}</button>
        <button data-co-cue="feed" type="submit" className="primary" disabled={!valid}>{valid ? t("{0}개 주기", [format(quantity)]) : t("수량을 확인하세요")}</button>
      </div>
    </form>
  </Modal>;
}

function FocusPet({ onOpenMap, stars, claimed, onSeal, reward, assistant, hyper, sceneryDays, hyperDays, highestHyper, oathRank, card, onCard, orchard, scene, backdrop, onOrchard, onFeed, onPet, onWater, onStretch, onAppearance }: {
  onOpenMap: () => void;
  reward: Rewards | null; assistant: AssistantSkin | null; hyper: number; sceneryDays: number; hyperDays: number; highestHyper: number; card: string; onCard: (value: string) => void; onFeed: (count: number) => Promise<boolean>; onPet: () => Promise<boolean>; onWater: () => Promise<boolean>; onStretch: () => Promise<boolean>;
  stars: number; oathRank?: number;
  claimed: readonly number[]; onSeal: (rank: number) => void;
  orchard: string; scene?: FocusScene; backdrop: OrchardBackdrop; onOrchard: (value: string) => void;
  onAppearance: (choice: string | null) => Promise<void>;
}) {
  const realmLabel = useRealmLabel();
  const theatre=useTheatre();
  const host=useHost();
  const [choosingQuantity, setChoosingQuantity] = useState(false);
  const [food, setFood] = useState<typeof orchardFoods[number]>(orchardFoods[0]);
  const [busy, setBusy] = useState(false);
  const carePending = useRef(false);
  const [section, setSection] = useState<"care" | "bond" | "levels">("care");
  const growthPanel = useRef<HTMLElement>(null);
  const [reveal, setReveal] = useState<number | null>(null);
  const previousTier = useRef<number | undefined>(undefined);
  const tier = reward?.tier;
  useEffect(() => {
    if (tier === undefined) return;
    if (!host.hidden && previousTier.current !== undefined && tier >= SOYO_TIER && tier > previousTier.current) setReveal(tier);
    previousTier.current = tier;
  }, [tier]);
  const stretching = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [gear, setGear] = useState<FruitGear>();
  useEffect(() => {
    let current = true;
    void rpc<OrchardEquipment>("focus.home.equipment").then(async ({ fruit }) => {
      if (!current || !(fruit?.weapon || fruit?.trinket)) return;
      const { fruitGear } = await import("./AssistantHome");
      if (current) setGear(fruitGear(fruit));
    }).catch(() => {});
    return () => { current = false; };
  }, []);
  const [inventory, setInventory] = useState(false);
  const [journal, setJournal] = useState(false);
  const spaceBackground = backdrop.data?.active;
  const [play, setPlay] = useState<"walk" | "greet">();
  const { notify } = useCalix();
  const focus = useFocus();
  const [moving, setMoving] = useState(false);
  const playback = useCallback((started: boolean) => {
    setMoving(started);
    if (!started) setPlay(undefined);
  }, []);
  const { chosenAssistant, assistantId, assistantLoading, frames } = useOrchardCast(assistant);
  const [care, setCare] = useState<CareReaction>();
  const [contact, setContact] = useState<CareReaction>();
  const revision = useRef(0);
  const illustrated = !!frames;
  const effect = care?.action === "cheek" || care === contact ? care : undefined;
  function resetCast() {
    playback(false);
    setCare(undefined);
    setContact(undefined);
  }
  function careEffect(action: CareAction, variant?: number) {
    if (action !== "walk" && action !== "greet") setPlay(undefined);
    setCare({ action, variant, revision: ++revision.current });
  }
  const studyMinute = focus?.phase === "focus" ? Math.floor(focus.elapsed / 60) : -1;
  const bond = useAssistantBond(assistantId, studyMinute, notify,theatre && !!assistant);
  useEffect(()=>{if(host.hidden)setReveal(null)},[host.hidden]);
  function playTogether(action: "walk" | "greet") {
    setPlay(action);
    careEffect(action);
    if (!bond.pending && !bond.state?.used.includes(action)) void bond.act(action);
  }
  const name = petName(reward);
  const pet = equippedPet(reward);
  const foodBalance = reward?.balance ?? 0;
  const canFeed = foodBalance >= 1;
  const canFeedAll = foodBalance >= 2;
  const petsLeft = reward?.pets_left ?? 0;
  const petsLimit = reward?.pets_limit ?? 3;
  const summitReached = reward != null && reward.tier >= LOTUS_TIER;
  const nextName = reward && (reward.tier === SOYO_TIER ? "???" : produce[reward.tier + 1]);
  const { earned, required, remaining, ratio: levelProgress } = stageProgress(reward);
  const level = reward ? reward.tier + 1 : 1;
  const wardrobe = useRegalia(inventory, level, !!reward?.spaceTitle);
  const frame = wardrobe.selected.frame;
  const stress = reward?.stress ?? 0;
  const stressLimit = reward?.stress_limit ?? 6;
  const penalty = reward?.growth_penalty ?? 0;
  const stretchCheek = () => {
    if (!reward || busy || stretching.current || carePending.current) return;
    if (reward.tier > 0 || reward.grape || stress >= stressLimit) return;
    stretching.current = true;
    void onStretch().then(success => {
      if (success) careEffect("cheek");
    }).finally(() => { stretching.current = false; });
  };
  const figure = () => <div className="focus-pet-figure" key={pet.name}>
    <div ref={restingFruit} className="focus-pixel-idle">
      <PixelFruit {...pet} name={t(pet.name)} fire={reward?.fire ?? false}
        perched reaction={contact?.revision} onStretch={reward?.earnedTier === 0 && pet.tier === 0 && !pet.grape && !reward.grape ? stretchCheek : undefined}
        gear={gear} />
    </div>
    {effect && <span key={effect.revision} className="focus-caretaking-effect" data-care={effect.action} aria-hidden="true" />}
    {effect?.action === "pet" && <Heart key={"heart-" + effect.revision} className="focus-pet-heart" size={26} fill="currentColor" aria-hidden="true" />}
    {effect?.action === "feed" && !illustrated && <span key={"bite-" + effect.revision} className="focus-pet-bite" aria-hidden="true">
      <OrchardIcon name={orchardFoods[effect.variant ?? 0].icon} size={36} />
    </span>}
  </div>;

  const growthFormat = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });
  const growthPercent = new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 1 });
  const progress = reward && <div className="focus-level">
    <div className="focus-level-readout">
      <strong>{nextName ? t("다음 단계 {0}", [t(nextName)]) : t("최종 단계")}</strong>
      {nextName && <span aria-live="polite">{remaining === 0 ? t("먹이를 주면 레벨업") : t("{0}점 남음", [growthFormat.format(remaining)])}</span>}
    </div>
    <OrchardProgress label={t("성장 단계")} value={levelProgress}
      rows={[[t("현재 단계 성장률"), growthPercent.format(levelProgress)],
        [t("누적 성장률"), reward.growthMax ? growthPercent.format(Math.min(1, (reward.growth + (reward.tierCredit ?? 0)) / reward.growthMax)) : "—"],
        [t("누적 성장 점수"), growthFormat.format(reward.growth)],
        ...(reward.tierCredit ? [[t("기존 등급 보정"), "+" + growthFormat.format(reward.tierCredit)] as [string, string]] : []),
        ...(reward.roomStarPercent ? [[t("별빛 강화"), "+" + growthFormat.format(reward.roomStarPercent) + "%p"] as [string, string]] : [])]} />
    <div className="focus-level-readout growth-numbers">
      {nextName && <strong>{growthPercent.format(levelProgress)}</strong>}
      <span>{required === null ? t("성장 점수") + " " + growthFormat.format(reward.growth) : t("성장 점수 {0} / {1}", [growthFormat.format(earned), growthFormat.format(required)])}</span>
    </div>
    {Boolean(reward.roomGrowthPercent || reward.practice?.today) && <div className="focus-level-readout growth-bonus">
      {Boolean(reward.roomGrowthPercent) && <small>{realmLabel("소꿉집 보너스 +{0}%", [reward.roomGrowthPercent ?? 0])}</small>}
      {Boolean(reward.practice?.today) && <small>{t("오늘 학습 보너스 +{0}", [reward.practice?.today ?? 0])}</small>}
    </div>}
  </div>;

  const stageList = <>
    <ol>{produce.slice(0, SOYO_TIER + 1).map((stage, tier) => <GrowthStageRow key={stage} tier={tier}
      current={tier === level - 1} reached={tier < level}
      onReplay={tier === SOYO_TIER && tier < level ? () => setReveal(tier) : undefined} />)}</ol>
    {summitReached ? <details className="focus-late-levels">
      <summary>{t("소요산 너머")}</summary>
      <ol start={SOYO_TIER + 2}>{produce.slice(SOYO_TIER + 1, CALIX_TIER + 1).map((stage, index) => {
        const tier = index + SOYO_TIER + 1;
        return <GrowthStageRow key={stage} tier={tier} current={tier === level - 1}
          reached={tier < level} onReplay={tier < level ? () => setReveal(tier) : undefined} />;
      })}</ol>
      {level >= 20 && <details className="focus-late-levels focus-genesis-levels">
        <summary>{t("창세의 장")}</summary>
        <ol start={21}>{transcendenceStages.map(stage =>
          <li key={stage.level} className="focus-transcendence-row" aria-current={stage.level === level ? "step" : undefined}
            data-reached={stage.level <= level} data-current={stage.level === level || undefined}>
            {stage.level <= level ? <FruitStamp tier={stage.level - 1} /> : <OrchardIcon name="lock" size={22} />}
            <span className="stage-number">{stage.level}</span>
            <strong className="focus-stage-name">{stage.level <= level ? t(stage.name) : "???"}</strong>
            {stage.level <= level && <button type="button" className="icon-button focus-stage-replay" aria-label={t(stage.name) + " " + t("다시 보기")}
              onClick={() => setReveal(stage.level - 1)}><Play size={14} aria-hidden="true" /></button>}
          </li>)}</ol>
      </details>}
    </details> : <div className="focus-locked-levels">{t("???")}</div>}
  </>;

  const interact = (kind: CareAction, action: () => Promise<boolean>) => {
    if (carePending.current || stretching.current) return;
    carePending.current = true;
    setBusy(true);
    void action().then(success => {
      if (!success) return;
      careEffect(kind, kind === "feed" ? orchardFoods.indexOf(food) : undefined);
    }).finally(() => { carePending.current = false; setBusy(false); });
  };

  const actions = reward && <div className="focus-pet-care" data-food={canFeed ? food.icon : "empty"}>
    <div className="focus-pet-wallet">
      <span><OrchardIcon name="coin" size={24} />{t("{0} P", [growthFormat.format(reward.balance - reward.free)])}</span>
      {reward.free > 0 && <span>{t("오늘 무료 먹이 {0}P", [reward.free])}</span>}
    </div>
    <div className="orchard-food-picker" role="group" aria-label={t("먹이")}>
      <div className="orchard-food-caption"><span>{t("먹이")}</span>{canFeed && <strong>{t(food.label)}</strong>}</div>
      {canFeed ? <div className="orchard-food-options">
        {orchardFoods.map(option => <button type="button" key={option.label} title={t(option.label)} aria-label={t(option.label)}
          aria-pressed={food === option} disabled={busy} onClick={() => setFood(option)}>
          <OrchardIcon name={option.icon} size={32} />
        </button>)}
      </div> : <p className="orchard-food-empty" role="status">{t("먹이 구매 포인트 부족")}</p>}
    </div>
    <div className="orchard-care-grid">
      <div className="orchard-care-tile" data-action="feed" data-empty={!canFeed}>
        <button data-co-cue="feed" type="button" disabled={busy || !canFeed}
          onClick={() => interact("feed", () => onFeed(1))}>
          <OrchardIcon name="feed" size={32} /><span>{t("먹이 주기")}</span>
        </button>
        {canFeed && <small>{reward.free > 0 ? t("무료 먹이") : t("{0} P", [1])}</small>}
      </div>
      <div className="orchard-care-tile" data-action="batch" data-empty={!canFeedAll}>
        <button type="button" disabled={busy || !canFeedAll}
          aria-haspopup="dialog" onClick={() => setChoosingQuantity(true)}>
          <OrchardIcon name="batch" size={32} /><span>{t("한 번에 주기")}</span>
        </button>
        {canFeedAll && <small>{t("최대 {0}개", [growthFormat.format(foodBalance)])}</small>}
      </div>
      <div className="orchard-care-tile" data-action="pet" data-empty={petsLeft === 0}>
        <button data-co-cue="pet" type="button" disabled={busy || petsLeft < 1}
          onClick={() => interact("pet", onPet)}>
          <OrchardIcon name="pet" size={32} /><span>{t("쓰다듬기")}</span>
        </button>
        <small>{t("오늘 {0}회 남음", [petsLeft])}</small>
        <progress max={petsLimit} value={petsLeft} aria-label={t("오늘 {0}회 남음", [petsLeft])} />
      </div>
      <div className="orchard-care-tile" data-action="water" data-complete={Boolean(reward.watered_today)}>
        <button data-co-cue="water" type="button" disabled={busy || reward.watered_today}
          onClick={() => interact("water", onWater)}>
          <OrchardIcon name="water" size={32} /><span>{t("물 주기")}</span>
        </button>
        <small>{reward.watered_today ? t("완료") : t("오늘 {0}회 남음", [1])}</small>
        <progress max={1} value={reward.watered_today ? 0 : 1} aria-label={t("오늘 {0}회 남음", [reward.watered_today ? 0 : 1])} />
      </div>
    </div>
    {reward.tier === 0 && !reward.grape && <div className="focus-pet-stress" data-high={stress >= stressLimit}>
      <div>
        <span>{t("스트레스")}</span>
        <meter min={0} max={stressLimit} value={stress} high={stressLimit - 1} optimum={0} aria-label={t("스트레스")} />
        <span>{stress} / {stressLimit}</span>
      </div>
      {penalty > 0 && <small role="status">{t("오늘 성장 점수 −{0}", [new Intl.NumberFormat(locale()).format(penalty)])}</small>}
    </div>}
  </div>;

  const spaceTitle = reward?.spaceTitle;
  const activeTitle = wardrobe.title ?? (spaceTitle ? wardrobe.automatic : undefined);
  const badges = <div className="focus-card-badges">
    {stars > 0 && <small className="focus-oath-title" lang="la">{oathTitles[stars - 1]}</small>}
    <small className="focus-hyper-badge">{hyper > 0 ? hyperRewards[hyper - 1].name : "Hyper Challenger"}</small>
    {activeTitle ? <div className="focus-space-title"><HonorTag item={activeTitle}/></div> : spaceTitle && <div className="focus-space-title">
      <small data-chapter={spaceTitle.chapter} lang="ko"><Orbit size={12} aria-hidden="true" />{spaceTitle.name}</small>
    </div>}
  </div>;
  const landscape = level < 9 ? "grove" : level < 20 ? "summit" : level < 30 ? "celestial" : "horizon";
  const game = <div className="focus-game-grid" data-landscape={landscape}>
    <div className="focus-game-field" onWheel={expanded ? event => {
      const panel = growthPanel.current;
      if (!panel || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
          (event.target as Element).closest("dialog") !== event.currentTarget.closest("dialog") ||
          getComputedStyle(panel).overflowY !== "auto") return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? panel.clientHeight : 1;
      panel.scrollBy({ top: event.deltaY * unit, behavior: "instant" });
    } : undefined}>
      {spaceBackground ? <div className="orchard-space-background" data-background={spaceBackground.id} aria-hidden="true">
        <SpacePicture item={spaceBackground} />
      </div> : !scene && transcendenceStages[level - 21] ? <div className="focus-transcendence-world" aria-hidden="true">
        <span style={atlasStyle(transcendenceStages[level - 21].background)} />
      </div> : <FocusScenery scene={scene} />}
      <div className="orchard-field-toolbar" role="group" aria-label={realmLabel("별빛 과수원")}>
        {host.vacant?null:theatre?<OrchardMemories key={assistantId} cast={{id:assistantId,atlasBytes:assistant?.atlasBytes}}
          minute={studyMinute} points={bond.state?.points} care={foodBalance+":"+petsLeft}/>:<button type="button" className="icon-button focus-tooltip" data-tooltip={t("추억 서랍")} aria-label={t("추억 서랍")} onClick={()=>host.open("archive")}><OrchardIcon name="drawer" size={26}/></button>}
        <button data-co-cue="notebook" className="icon-button focus-tooltip" type="button" aria-label={t("과수원 일지")}
          data-tooltip={t("과수원 일지")} onClick={() => setJournal(true)}><OrchardIcon name="log" size={26} /></button>
        <button data-co-cue="bag" className="icon-button focus-tooltip" type="button" aria-label={t("인벤토리")}
          data-tooltip={t("인벤토리")} onClick={() => setInventory(true)}><OrchardIcon name="bag" size={26} /></button>
        <button data-co-cue="map" className="icon-button focus-tooltip" type="button" aria-label={t("지도")}
          data-tooltip={t("지도")} onClick={onOpenMap}><OrchardIcon name="map" size={26} /></button>
        {reward && <StoryButton card={{
          kind: "orchard", tier: reward.tier, grape: reward.tier === 0 && !!reward.grape,
          hyper: highestHyper, scene, sceneryDays, oathRank: oathRank ?? 0,
          space: spaceBackground ? { id: spaceBackground.id, label: locale().startsWith("ko") ? spaceBackground.name : spaceBackground.title } : undefined,
        }} />}
        <OrchardHelpButton earnedTier={reward?.earnedTier} />
        {!expanded && <button data-co-cue="expand" className="icon-button focus-tooltip" type="button" aria-label={realmLabel("별빛 과수원 최대화")}
          data-tooltip={realmLabel("별빛 과수원 최대화")} onClick={() => { resetCast(); setExpanded(true); }}><OrchardIcon name="expand" size={26} /></button>}
      </div>
      {assistantLoading ? <OrchardLoading /> : <>
        <div className="focus-orchard-cast" data-solo={!assistant||undefined} {...styleFor(wardrobe.plate)} data-play={moving ? play : undefined} data-illustrated-motion={illustrated || undefined}>
          {assistant&&<div className="home-orchard-actor">
            <OrchardAssistant key={assistantId} skin={chosenAssistant}
              artwork={frames ?? undefined} reaction={care} onContact={setContact} onPlayback={playback} />
          </div>}
          <div className="focus-orchard-fruit">
            {figure()}
            <div className="focus-pet-title"><span>{pet.tier === level - 1 ? "Lv. " + level : t("펫 외형")}</span><strong>{t(pet.name)}</strong></div>
          </div>
        </div>
        {theatre&&assistant&&<div className="orchard-play-controls" role="group" aria-label={t("함께 놀기")}>
          <button data-co-cue="walk" type="button" className="icon-button focus-tooltip" disabled={Boolean(play)} aria-label={t("산책하기")}
            data-tooltip={t("산책하기") + (bond.state?.next && !bond.state.used.includes("walk") ? " / " + t("호감도 +{0}", [3]) : "")}
            onClick={() => playTogether("walk")}><OrchardIcon name="walk" size={26} /></button>
          <button data-co-cue="hello" type="button" className="icon-button focus-tooltip" disabled={Boolean(play)} aria-label={t("인사하기")}
            data-tooltip={t("인사하기") + (bond.state?.next && !bond.state.used.includes("greet") ? " / " + t("호감도 +{0}", [2]) : "")}
            onClick={() => playTogether("greet")}><OrchardIcon name="greet" size={26} /></button>
          {play && <span className="orchard-play-notice" role="status">{t(play === "walk" ? "산책 중" : "안녕!")}</span>}
        </div>}
      </>}
    </div>
    <section ref={growthPanel} data-hud={host.vacant && section==="bond"?"care":section} className="focus-game-hud" aria-label={t("성장 단계")}
      tabIndex={0}>
      <div className="orchard-profile-card">
        <div className="focus-pet-card orchard-growth-summary" {...styleFor(wardrobe.border)} data-growth-frame={frame || undefined} data-hyper={hyper || undefined}>
          <span className="growth-landscape" aria-hidden="true" />
          {wardrobe.border ? <Filigree item={wardrobe.border}/> : frame && <FrameCorners />}
          {stars > 0 && <StarSeal rank={stars} />}
          <div className="growth-banner">
            <div className="focus-pet-title"><span>Lv. {level}</span><strong>{t(name)}</strong></div>
            {badges}
          </div>
          {progress}
        </div>
        <span className="orchard-profile-perch" aria-hidden="true">
          <span className="orchard-profile-legs" />
          <PixelFruit tier={tier ?? 0} grape={tier === 0 && !!reward?.grape} name={t(name)} fire={false} perched />
        </span>
      </div>
      <div className="hud-switch" role="group" aria-label={realmLabel("별빛 과수원")}>
        {([["care","돌보기"],["bond","호감도"],["levels","성장 단계"]] as const).map(([key,title])=>
          key==="bond" && host.vacant ? null : <button key={key} data-hud={key} type="button" aria-pressed={key===section}
            onClick={() => {
              if(key==="bond"&&!theatre){host.open("bond");return}
              setSection(key);
              growthPanel.current?.scrollTo({ top: 0, behavior: "instant" });
            }}><OrchardIcon name={key} size={21} /><span>{t(title)}</span></button>)}
      </div>
      {theatre&&assistant&&<AssistantBond key={assistantId} assistant={assistantId} name={t(chosenAssistant.name)} bond={bond}
        onGift={variant => careEffect("gift", variant)} />}
      {actions}
      <details open className="focus-levels focus-game-levels">
        <summary><Frame size={15} aria-hidden="true" />{t("성장 단계")}</summary>
        {reward && <PetWardrobe reward={reward} disabled={busy} choose={choice => {
          setBusy(true);
          void onAppearance(choice).finally(() => setBusy(false));
        }} />}
        {stageList}
      </details>
    </section>
  </div>;
  return <div className="focus-pet">
    <Suspense fallback={<OrchardLoading />}>
      {(reveal === CALIX_TIER || reveal === OMNIUM_TIER) &&
        createPortal(<CalixEnding key={reveal} tier={reveal} onClose={() => setReveal(null)} />, document.body)}
      {reveal === SOYO_TIER && createPortal(<SoyosanArrival onClose={() => setReveal(null)} />, document.body)}
      {reveal !== null && reveal >= LOTUS_TIER && reveal !== CALIX_TIER && reveal !== OMNIUM_TIER && createPortal(
        <GrowthStageScene key={reveal} tier={reveal} name={t(produce[reveal])} onClose={() => setReveal(null)} />, document.body)}
    </Suspense>
    {expanded ? <Modal title={realmLabel("별빛 과수원")} onClose={() => { setInventory(false); setExpanded(false); resetCast(); }}
      className="focus-game" windowDrag>
      {game}
    </Modal> : game}
    {choosingQuantity && reward && <FeedQuantity food={food} reward={reward}
      onClose={() => setChoosingQuantity(false)} onConfirm={count => {
        setChoosingQuantity(false);
        interact("feed", () => onFeed(count));
      }} />}
    {journal && <OrchardJournal onClose={() => setJournal(false)} />}
    {inventory && <FocusInventory sceneryDays={sceneryDays} hyperDays={hyperDays} hyperRank={highestHyper} oathRank={oathRank}
      orchard={orchard} backdrop={backdrop} onOrchard={onOrchard} card={card} onCard={onCard} wardrobe={wardrobe}
      seal={stars} claimed={claimed} onSeal={onSeal} onClose={() => setInventory(false)} />}
  </div>;
}
export function Controls({ state, compact = false }: { state: FocusState; compact?: boolean }) {
  useLanguage();
  const { notify } = useCalix();
  const run = (a: string) => void command(a).catch((e) => notify(String(e), true));
  if (state.napping) return <div className="focus-controls"><NapButton state={state} /></div>;
  return (
    <div className="focus-controls">
      <button
        className="icon-button"
        title={t("학습 종료")}
        aria-label={t("학습 종료")}
        onClick={() => run("reset")}
      >
        <Square size={15} fill="currentColor" aria-hidden="true" />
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
            : state.session_id || state.elapsed
              ? t("계속")
              : t("시작")}
      </button>
      {state.mode === "pomodoro" && !state.finished && (
        <button
          className="icon-button"
          title={t("다음 세션")}
          aria-label={t("다음 세션")}
          onClick={() => run("next")}
        >
          <SkipForward size={18} />
        </button>
      )}
      {compact && <NapButton state={state} iconOnly />}
    </div>
  );
}
function NapButton({ state, iconOnly = false }: { state: FocusState; iconOnly?: boolean }) {
  const { notify } = useCalix();
  const label = t(state.napping ? "휴식 끝내기" : "잠시 휴식");
  return <button type="button" className={state.napping ? "primary" : iconOnly ? "icon-button focus-tooltip" : undefined}
    aria-label={label} aria-pressed={Boolean(state.napping)}
    data-tooltip={iconOnly ? label : undefined} data-tooltip-above={iconOnly || undefined}
    onClick={() => void command(state.napping ? "nap_end" : "nap_start").catch(error => notify(String(error), true))}>
    <Moon size={16} aria-hidden="true" />{!iconOnly && label}
  </button>;
}

function NapReadout({ compact = false }: { compact?: boolean }) {
  const {actor}=useHost();
  useFocusClock();
  const sample = clockSample;
  if (!sample?.napping && !sample?.nap_elapsed_ms) return null;
  const seconds = napSeconds(sample, performance.now() - readAt);
  const label = t(compact ? "휴식 시간" : "수면 시간");
  return <div className="focus-nap-readout" role="timer" aria-label={label}>
    {!compact && sample.napping && actor!=="off" ? <Buddy sleeping/> : <Moon size={compact ? 13 : 15} aria-hidden="true" />}
    <span>{label}</span><strong>{timerText(seconds, true)}</strong>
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
  return seconds >= 60 && seconds % 60 === 0 ? t("{0}분", [seconds / 60]) : t("{0}초", [seconds]);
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
    setAlarm(undefined);
    clearTimeout(clearAlarm.current);
    player.current?.pause();
  }, [state?.session_id, state?.running, state?.phase]);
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
    setAlarm(alarm);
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

function focusComment(key: keyof FocusComments, custom?: string) {
  const fallback = DEFAULT_FOCUS_COMMENTS[key];
  return custom === undefined || custom === fallback ? t(fallback) : custom;
}

function FocusCommentSettings({ comments, restMinutes, countSleep, onClose }: {
  comments: FocusComments; restMinutes: number; countSleep: boolean; onClose: () => void;
}) {
  useLanguage();
  const { notify } = useCalix();
  const [draft, setDraft] = useState({ ...DEFAULT_FOCUS_COMMENTS, ...comments });
  const [alarms, setAlarms] = useState(focusAlarms);
  const [restEnabled, setRestEnabled] = useState(restMinutes > 0);
  const [minutes, setMinutes] = useState(restMinutes || 10);
  const [includeSleep, setIncludeSleep] = useState(countSleep);
  const [pending, setPending] = useState(false);
  return <Modal title={t("집중 설정")} onClose={onClose}>
    <form className="focus-comment-form" onSubmit={event => {
      event.preventDefault();
      if (pending) return;
      setPending(true);
      void command("comments", { comments: draft, rest_alert_minutes: restEnabled ? minutes : 0, count_sleep: includeSleep }).then(() => {
        focusAlarms = alarms;
        try { localStorage.setItem(alarmStorageKey, JSON.stringify(alarms)); } catch { /* Keep the current selection. */ }
        for (const watcher of watchers) watcher();
        notify("저장됨");
        onClose();
      })
        .catch(error => notify(String(error), true)).finally(() => setPending(false));
    }}>
      {([['heading', '집중 문구'], ['focus_end', '집중 완료'], ['break_end', '휴식 완료'], ['widget', '미니 타이머 말풍선']] as const).map(([key, title]) =>
        <label key={key}>{t(title)}<input value={focusComment(key, draft[key])} maxLength={key === 'heading' ? 80 : key === 'widget' ? 56 : 120}
          onChange={event => setDraft(previous => ({ ...previous, [key]: event.target.value }))} /></label>)}
      <fieldset className="focus-alarm-settings">
        <legend>{t("뽀모도로 남은 시간 알람")}</legend>
        {focusAlarmThresholds.map(seconds => <label key={seconds} className="focus-alarm-option">
          <input type="checkbox" checked={alarms.includes(seconds)}
            onChange={event => setAlarms(event.target.checked ? [...alarms, seconds] : alarms.filter(value => value !== seconds))} />
          <span>{alarmLabel(seconds)}</span>
        </label>)}
      </fieldset>
      <fieldset className="focus-alarm-settings focus-rest-settings">
        <legend>{t("휴식 알림")}</legend>
        <label className="focus-alarm-option">
          <input type="checkbox" checked={restEnabled} onChange={event => setRestEnabled(event.target.checked)} />
          <span>{t("휴식 알림 켜기")}</span>
        </label>
        <label className="focus-rest-minutes">
          <NumberField aria-label={t("휴식 알림 시간(분)")} value={minutes} onValueChange={setMinutes}
            min={1} max={180} step={1} required disabled={!restEnabled} />
          <span>{t("분")}</span>
        </label>
      </fieldset>
      <fieldset className="focus-alarm-settings">
        <legend>{t("집중 시간 기록")}</legend>
        <label className="focus-alarm-option">
          <input type="checkbox" checked={includeSleep} onChange={event => setIncludeSleep(event.target.checked)} />
          <span>{t("절전 중에도 집중 시간 기록")}</span>
        </label>
      </fieldset>
      <div className="dialog-actions">
        <button type="button" disabled={pending} onClick={() => {
          setDraft({ ...DEFAULT_FOCUS_COMMENTS });
          setAlarms([]);
          setRestEnabled(true);
          setMinutes(10);
          setIncludeSleep(false);
        }}>{t("기본값")}</button>
        <button type="button" onClick={onClose}>{t("취소")}</button>
        <button type="submit" className="primary" disabled={pending}>{t("저장")}</button>
      </div>
    </form>
  </Modal>;
}
export function FocusDock({ hidden = false, slot, onOpen }: {
  hidden?: boolean;
  slot?: HTMLElement | null;
  onOpen?: () => void;
}) {
  const language = useLanguage();
  const floating = useFloatTimer();
  const widgetRequested = useRef(false);
  const [minimized, setMinimized] = useState(false);
  const [changing, setChanging] = useState(false);
  const [dismissed, setDismissed] = useState<WidgetDismissal>(null);
  const [widgetFailure, setWidgetFailure] = useState<WidgetDismissal>(null);
  const state = useFocus(),
    [collapsed, setCollapsed] = useState(false);
  const { notify, data } = useCalix();
  const [restAlert, setRestAlert] = useState<string>();
  const clearRestAlert = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const restCue = useRef<HTMLAudioElement>(null);
  const reminderAudio = useRef(data.preferences.reminders);
  reminderAudio.current = data.preferences.reminders;
  const {tier:currentTier,grape:currentGrape,actor,label}=useBuddy();
  const {prefs,hidden:privateMode}=useHost();
  useEffect(()=>{
    const el=document.documentElement;
    el.dataset.sender=actor!=="off"&&!prefs.plain?label:"";
    return ()=>{delete el.dataset.sender};
  },[actor,label,prefs.plain]);
  const session = state?.session_id;
  const rewardInterval = Math.floor((state?.elapsed ?? 0) / 60);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    void refreshRewards(() => alive).catch(() => {});
    return () => { alive = false; };
  }, [session, rewardInterval]);
  useEffect(() => {
    let alive = true;
    void read(true).catch(() => {});
    const refresh = () => { void refreshRewards(() => alive).catch(() => {}); };
    window.addEventListener("calix:focus-rewards-changed", refresh);
    const refreshClock = () => {
      if (document.visibilityState === "visible" && (current?.running || current?.napping)) void read(true).catch(() => {});
    };
    document.addEventListener("visibilitychange", refreshClock);
    const off = subscribe((e) => {
      if (e.event === "data-changed") void read().catch(() => {});
      if ((e.event === "focus-paused" || e.event === "focus-resumed") && e.state) {
        ++request;
        publish(e.state as FocusState, true);
      }
      if (e.event === "study-materials" && typeof e.place === "string" && Array.isArray(e.items)) {
        window.dispatchEvent(new Event("calix:focus-rewards-changed"));
        const results = e.items.flatMap(row => row && typeof row.name === "string" && Number.isInteger(row.count) && row.count > 0
          ? [t(row.name) + " +" + row.count] : []);
        if (results.length) notify(t("{0} 수집", [t(e.place)]) + "  " + results.join(", "));
      }
      if (e.event === "anki-chests" && typeof e.decks === "number" && typeof e.boxes === "number") {
        invalidateMenuReads("anki.read", "anki.forecast");
        window.dispatchEvent(new Event("calix:anki-chests"));
        window.dispatchEvent(new Event("calix:focus-rewards-changed"));
        notify(t("Anki 덱 {0}개 완료, 달빛 상자 +{1}개", [e.decks, e.boxes]));
      }
      if (e.event === "focus-rest-alert" && typeof e.minutes === "number") {
        const message = t("휴식 {0}분 경과", [e.minutes]);
        if (isTauri()) {
          setRestAlert(message);
          clearTimeout(clearRestAlert.current);
          clearRestAlert.current = setTimeout(() => setRestAlert(undefined), 6000);
        } else notify(message);
        const settings = reminderAudio.current;
        if (settings.sound && settings.volume > 0) {
          restCue.current?.pause();
          const cue = new Audio(syncCuePath(settings.sync_track));
          restCue.current = cue;
          cue.volume = settings.volume;
          void cue.play().catch(() => {});
        }
      }
    });
    const pollClock = setInterval(() => {
      if (alive && (current?.running || current?.napping)) void read(true).catch(() => {});
    }, 10000);
    return () => {
      alive = false;
      window.removeEventListener("calix:focus-rewards-changed", refresh);
      document.removeEventListener("visibilitychange", refreshClock);
      off();
      clearInterval(pollClock);
      clearTimeout(clearRestAlert.current);
      restCue.current?.pause();
    };
  }, [notify, data.mainTerm]);
  const seconds = useFocusClock();
  const sample = clockSample;
  const sampledAt = readAt;
  const inSession = hasFocusSession(state);
  const resting = state?.napping || (state?.phase === "break" && state.running);
  useEffect(() => {
    if (resting) return;
    clearTimeout(clearRestAlert.current);
    restCue.current?.pause();
    setRestAlert(undefined);
  }, [resting, state?.session_id]);
  useEffect(() => {
    if (!isTauri() || !inSession) return;
    const window = getCurrentWindow();
    let active = true;
    // Multiple resize, focus and visibility events can arrive together. Keep
    // at most one IPC in flight and recheck once if the state changed.
    let checking = false, queued = false;
    const refresh = () => {
      if (!active) return;
      if (checking) { queued = true; return; }
      checking = true;
      void window.isMinimized().then(value => {
        if (active && !queued) setMinimized(value);
      }).catch(() => {}).finally(() => {
        checking = false;
        if (queued) { queued = false; refresh(); }
      });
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
  // Keep a dismissed Anki widget closed across subdecks, but reopen for a new linked task.
  const origin = widgetOrigin(state);
  useEffect(() => {
    if (!inSession || floating || dismissed !== origin || (origin === "minimized" && !minimized)) {
      setDismissed(null);
      setWidgetFailure(null);
    }
  }, [inSession, floating, dismissed, origin, minimized]);
  const widgetVisible = focusWidgetVisible(state, floating, minimized, dismissed);
  const alarm = useFocusAlarms(state, seconds);
  const showAlarm = alarm !== undefined && state?.running && state.mode === "pomodoro" && state.phase === "focus" && !state.finished;
  const alertNotice = showAlarm && !isTauri() ? <aside className="focus-countdown-notice"
    aria-live="polite" aria-label={t("집중 종료까지 {0} 남음", [alarmLabel(alarm)])}>
    <Buddy still/>
    <output>{timerText(seconds, true)}</output>
  </aside> : null;
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const show=()=>{setWidgetFailure(null);setDismissed(null)};
    window.addEventListener("calix:show-study-widget",show);
    const controls = listen<string>("focus-widget:action", event => {
      if (disposed) return;
      const action = event.payload;
      if (action === "hide") {
        setRestAlert(undefined);
        setFloatTimer(false);
        setWidgetFailure(null);
        setDismissed(widgetOrigin(current));
      } else if (action === "stop" && current?.source && !current.napping) {
        void command("reset").catch(error => notify(String(error), true));
      } else if ((action === "nap_end" && current?.napping)
        || (action === "nap_start" && current && !current.napping && !current.finished)) {
        void command(action).catch(error => notify(String(error), true));
      } else if (current && !current.finished
        && ((action === "pause" && current.running) || (action === "start" && !current.running && hasFocusSession(current)))) {
        void command(action).catch(error => notify(String(error), true));
      }
    });
    return () => {
      disposed = true;
      window.removeEventListener("calix:show-study-widget",show);
      void controls.then(stop => stop()).catch(() => {});
    };
  }, [notify]);
  useEffect(() => {
    if (!isTauri()) return;
    const since = performance.now() - sampledAt;
    const snapshot = (widgetVisible || showAlarm || restAlert) && sample ? {
      seconds: focusSeconds(sample, since),
      nextTickAt: sample.running ? Date.now() + nextFocusTick(sample, since) : null,
      running: sample.running,
      phase: sample.phase,
      language,
      tier: currentTier,
      grape: currentGrape,
      actor: activityKind(sample) && actor !== "off" ? "fruit" : actor,
      source: activityKind(sample),
      activity: privateMode || !widgetVisible || !activityKind(sample) ? undefined : [...currentTitle(sample).replace(/\p{Cc}/gu," ")].slice(0,160).join(""),
      notice: showAlarm,
      alertOnly: !widgetVisible,
      countUp: sample.mode === "free",
      studyLabel: sample.anki ? "anki" : sample.preset === "task" ? "task" : sample.mode === "free" ? "personal" : "pomodoro",
      napping: Boolean(sample.napping),
      napSeconds: napSeconds(sample, since),
      napTickAt: sample.napping ? Date.now() + Math.ceil(1000 - ((sample.nap_elapsed_ms ?? 0) + since) % 1000) : null,
      speech: restAlert ?? (actor!=="off"&&!prefs.plain&&widgetVisible&&state?.comments?.widget!==DEFAULT_FOCUS_COMMENTS.widget ? focusComment("widget", state?.comments?.widget) : ""),
    } : null;
    if (!snapshot && !widgetRequested.current) return;
    widgetRequested.current = Boolean(snapshot);
    void invoke("focus_widget_update", { snapshot }).catch(error => {
      if (!snapshot || clockSample !== sample) return;
      setWidgetFailure(widgetOrigin(sample));
      setDismissed(widgetOrigin(sample));
      setFloatTimer(false);
      notify(String(error), true);
    });
  }, [widgetVisible, showAlarm, restAlert, sample, sampledAt, language, currentTier, currentGrape,actor,privateMode,prefs.plain, state?.comments?.widget]);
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
    if (!message || !reminderAudio.current.enabled) return;
    const text=actor==="off"||prefs.plain?t(state.phase==="focus"?"집중 종료":"휴식 종료"):message;
    notify(label&&!prefs.plain?label+"  "+text:text);
    if (actor!=="off" && prefs.voice && reminderAudio.current.sound && reminderAudio.current.volume>0)readNotice(text,reminderAudio.current.volume);
  }, [state?.finished, state?.session_id, state?.phase, state?.round, state?.comments, actor,label,prefs.voice,prefs.plain]);
  // The header is another placement of this same view. It neither schedules
  // ticks nor handles completion. Native linked widgets keep their own policy.
  if (slot && onOpen && !hidden && state && inSession) {
    const label = t(state.napping ? "휴식 끝내기" : state.running ? "일시정지" : "계속");
    const change = () => {
      if (changing || commandPending || state.session_id !== current?.session_id) return;
      setChanging(true);
      void command(state.napping ? "nap_end" : state.running ? "pause" : "start")
        .catch(error=>notify(String(error),true)).finally(()=>setChanging(false));
    };
    const text=timerText(seconds,true);
    return <>{alertNotice}{createPortal(
      <div className="header-timer" role="group" data-resting={resting||undefined}
        data-paused={!state.running && !state.napping || undefined} aria-label={t("집중 타이머")}>
        <span className="workspace-action-hint" data-label={t("집중 타이머 열기")}>
          <button type="button" aria-label={t("집중 타이머 열기")+" "+text} onClick={onOpen}>
            {resting?<Moon size={14} aria-hidden/>:<Timer size={14} aria-hidden/>}
            <strong role="timer">{text}</strong>
          </button>
        </span>
        <span className="workspace-action-hint" data-label={label}>
          <button type="button" aria-label={label} disabled={changing} onClick={change}>
            {state.running && !state.napping ? <Pause size={14} aria-hidden/> : <Play size={14} aria-hidden/>}
          </button>
        </span>
      </div>,slot)}</>;
  }
  // Closing a linked window must not spawn a second timer on the same screen.
  const closedByUser = origin !== "minimized" && dismissed === origin && widgetFailure !== origin;
  if (hidden || !state || (isTauri() && (widgetVisible || closedByUser)) || (!state.running && !state.napping && !state.session_id && !state.elapsed && !state.round)) return alertNotice;
  return (<>{alertNotice}
    <aside
      className={`focus-dock glass ${collapsed ? "collapsed" : ""}`}
      aria-label={t("집중 타이머")} data-resting={state.napping || undefined}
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
            {activityKind(state) && <ActivityBadge kind={activityKind(state)!}/>}
            <span className="dock-activity" title={currentTitle(state, privateMode)}>
              {currentTitle(state, privateMode)}
            </span>
          </div>
          <div className="dock-clock">
            {actor!=="off"&&<span className="dock-avatar"><Buddy sleeping={Boolean(state.napping || state.phase === "break")}/></span>}
            <strong role="timer" data-hours={seconds >= 3600 || undefined}>
              {timerText(seconds, true)}
            </strong>
          </div>
          <NapReadout compact />
          <Controls state={state} compact />
        </>
      )}
    </aside>
  </>);
}
function FacePicker({onClose}:{onClose:()=>void}) {
  const face=useTimerFace();
  return <Modal title={t("타이머 숫자 테마")} className="timer-faces" onClose={onClose}>
    <div className="timer-face-grid">
      {timerFaces.map(item=><button type="button" key={item.id}
        aria-label={t(item.label)} aria-pressed={face===item.id}
        onClick={()=>{chooseTimerFace(item.id);onClose()}}>
        <TimerDigits face={item.id} text="25:00"/>
        <span>{t(item.label)}{face===item.id&&<Check size={15} aria-hidden="true"/>}</span>
      </button>)}
    </div>
  </Modal>;
}

function FocusReadout({ state, editing, mode, work }: {
  state: FocusState | null;
  editing: boolean;
  mode: string;
  work: number;
}) {
  const elapsed = useFocusClock();
  const seconds = !editing && state ? elapsed : mode === "free" ? 0 : work * 60;
  return <div className="focus-clock" role="timer" data-hours={seconds >= 3600 || undefined}>
    <GlassTimer text={timerText(seconds, true)} />
    <FocusScale seconds={seconds} total={!editing && state ? (state.mode==="free"?0:state.duration) : mode==="free"?0:work*60}/>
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

function HistoryError({ retry }: { retry: () => void }) {
  return <div role="alert">
    <p>{t("학습 기록을 불러오지 못했습니다.")}</p>
    <button type="button" onClick={retry}>{t("다시 시도")}</button>
  </div>;
}

export function ActivityBadge({kind}:{kind:ActivityKind}) {
  return <span className="anki-record-badge activity-badge" data-kind={kind}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={activityIcons[kind].path} />
    </svg>{activityLabel(kind)}
  </span>;
}

function HistoryTitle({ title }: { title: string }) {
  const linked = historyActivity(title);
  if (!linked) return <span>{title || t("집중")}</span>;
  return <span className="anki-record-title">
    <ActivityBadge kind={linked.kind}/>
    <bdi dir="auto">{linked.title}</bdi>
  </span>;
}

type HistoryWeek = { start: string; seconds: number };
type HistoryPage = {
  pages: number; page: number; count: number; totalSeconds: number; rows: History[];
  currentWeek?: HistoryWeek;
};

export function FocusHistoryList({ hideTitle = false, onWeek }: {
  hideTitle?: boolean;
  onWeek?: (week?: HistoryWeek) => void;
}) {
  useLanguage();
  const state = useFocus();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<HistoryPage & { query: string }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const header = useRef<HTMLElement>(null);
  const visible = result?.page === page && result.query === query ? result : undefined;
  const formatDate = datePrinter({ timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
  useEffect(() => {
    const term = filter.trim();
    if (query === term) return;
    const timer = setTimeout(() => { setPage(1); setQuery(term); }, term ? 180 : 0);
    return () => clearTimeout(timer);
  }, [filter, query]);
  useEffect(() => {
    let sequence = 0;
    const load = () => {
      const id = ++sequence;
      setFailed(false);
      void rpc<HistoryPage>("focus.history.page", { page, query, includeWeek: !!onWeek })
        .then(value => {
          if (sequence !== id) return;
          setResult({ ...value, query });
          onWeek?.(value.currentWeek);
          if (page !== value.page) setPage(value.page);
        }).catch(() => {
          if (sequence !== id) return;
          setFailed(true);
          onWeek?.();
        });
    };
    load();
    const interval = state?.running ? setInterval(() => { if (!document.hidden) load(); }, 30_000) : undefined;
    window.addEventListener("calix:focus-rewards-changed", load);
    window.addEventListener("focus", load);
    return () => {
      ++sequence;
      clearInterval(interval);
      window.removeEventListener("calix:focus-rewards-changed", load);
      window.removeEventListener("focus", load);
    };
  }, [page, query, retry, state?.running, state?.phase, state?.round, state?.session_id, onWeek]);
  const pages = result?.pages ?? 1;
  const clear = () => { setFilter(""); field.current?.focus(); };
  const pager = <PagePicker label={t("학습 기록 페이지")} page={page} pages={pages}
    disabled={!visible || filter.trim() !== query} onChange={setPage} />;
  return <>
    <header ref={header} className="focus-history-pager">
      {!hideTitle && <h2>{t("학습 기록")}</h2>}
      <div className="record-filter">
        <Search size={15} aria-hidden="true" />
        <input ref={field} type="search" aria-label={t("학습 기록 검색")} placeholder={t("과목, 과제, 덱 이름, 날짜 검색")}
          maxLength={160} value={filter} onChange={event => setFilter(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Escape" && filter && !event.nativeEvent.isComposing) {
              event.preventDefault(); event.stopPropagation(); clear();
            }
          }} />
        {filter && <button type="button" className="icon-button" aria-label={t("검색어 지우기")}
          onClick={clear}><X size={14} aria-hidden="true" /></button>}
      </div>
      {pager}
    </header>
    {visible && !failed && visible.count > 0 && <div role="status" className="record-filter-total">
      <span>{t("총 {0}건", [visible.count.toLocaleString(locale())])}</span>
      <strong>{goalTime(visible.totalSeconds)}</strong>
    </div>}
    {failed ? <HistoryError retry={() => setRetry(n => n + 1)} />
      : !visible ? <p className="muted">{t("불러오는 중")}</p>
      : visible.rows.length === 0 ? <p className="muted" role="status">{t(query ? "검색 결과 없음" : "학습 기록 없음")}</p>
      : <ol className="focus-record-page">
        {visible.rows.map(row => <li key={row.day + ":" + row.title}>
          <time dateTime={row.day}>{formatDate.format(new Date(row.day + "T00:00:00Z"))}</time>
          <HistoryTitle title={row.title} /><strong>{goalTime(row.seconds)}</strong>
        </li>)}
      </ol>}
    {visible && !failed && pages > 1 && visible.rows.length > 8 && <div className="record-footer">
      <PagePicker page={page} pages={pages} label={t("학습 기록 페이지")} disabled={filter.trim() !== query} onChange={next => {
        setPage(next);
        header.current?.scrollIntoView({ block: "start" });
        header.current?.querySelector<HTMLInputElement>(".calix-pager input")?.focus({ preventScroll: true });
      }} />
    </div>}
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

function HyperProgress({ label, days, longDays, hours, weeks, qualifiedWeeks }: {
  label: string; days: number; longDays: number; hours?: number; weeks?: number; qualifiedWeeks?: number;
}) {
  return <div className="hyper-progress">
    <StudyProgress label={label} value={longDays} target={days}
      remaining={t("4시간 집중 {0} / {1}일", [Math.min(days, longDays), days])} />
    {hours !== undefined && weeks !== undefined && qualifiedWeeks !== undefined &&
      <StudyProgress label={t("또는 주 {0}시간 집중", [hours])} value={qualifiedWeeks} target={weeks}
        remaining={t("{0} / {1}주", [Math.min(qualifiedWeeks, weeks), weeks])} />}
  </div>;
}

function omniumRealm(reward: Rewards | null | undefined) {
  return (reward?.tier ?? -1) >= OMNIUM_TIER;
}

export function useOmniumTier() {
  return useSyncExternalStore(watch, () => omniumRealm(rewardSnapshot));
}

function RealmHeading({ title, reward, help = false }: { title: string; reward: Rewards | null | undefined; help?: boolean }) {
  const action = help && <OrchardHelpButton earnedTier={reward?.earnedTier} />;
  if (!omniumRealm(reward)) return <header className="page-heading garden-heading">
    <svg className="garden-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#ffcf79" d="M39 1q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7ZM5 12q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4Z"/>
      {help ? <>
        <path fill="#ffdaa0" d="M8 23 24 9l16 14v14q0 5-5 5H13q-5 0-5-5Z"/>
        <path fill="#da6678" d="M5 21 21 7q3-3 6 0l16 14c3 3-1 7-4 5L24 13 9 26c-4 2-7-2-4-5Z"/>
        <path fill="#865170" d="M18 42V32a6 6 0 0 1 12 0v10Z"/>
        <circle cx="27" cy="35" r="1.4" fill="#ffdd8c"/>
        <path fill="#67c19a" d="M4 43q0-10 6-8 5-9 9 8ZM29 43q3-8 7-5 6-10 9 5Z"/>
      </> : <>
        <path fill="#dc5474" d="M25 16C8 8-2 32 14 41c4 2 8 2 11 1 9 5 20-6 18-16-2-10-10-14-18-10Z"/>
        <path fill="#ff8991" d="M25 16C11 9 2 25 10 35c13 6 28-1 30-14q-4-9-15-5Z"/>
        <path stroke="#ffe9cc" strokeWidth="3" strokeLinecap="round" d="M13 25q1-3 4-4"/>
        <path fill="#76d5ac" d="M24 16Q12 15 12 5q11-1 12 11Zm0 0Q23 3 34 3q0 11-10 13Z"/>
        <g fill="#6b3556"><circle cx="20" cy="29" r="1.8"/><circle cx="32" cy="29" r="1.8"/></g>
        <path d="M24 32q2 3 4 0" fill="none" stroke="#6b3556" strokeWidth="1.7" strokeLinecap="round"/>
      </>}
    </svg>
    <h1>{title}</h1>
    <i aria-hidden="true"><AuroraLine /></i>
    {action && <div className="page-heading-actions">{action}</div>}
  </header>;
  return <header className="realm-heading">
    <svg className="realm-crest" viewBox="0 0 80 80" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="40" cy="40" r="31" opacity=".45" />
      <path d="M40 2 69 40 40 78 11 40Z M2 40h16m44 0h16" opacity=".55" />
      <g className="realm-orbit">
        <circle cx="40" cy="40" r="35" strokeDasharray="17 4 1 2 1 30" />
        <path fill="currentColor" d="m5 37 3 3-3 3-3-3zm70 0 3 3-3 3-3-3z" />
      </g>
      <path d="M26 31Q28 47 40 48Q52 47 54 31ZM40 48v7l-9 5h18l-9-5M26 34h-5q0 9 11 10m22-10h5q0 9-11 10" />
      <path d="M40 15Q41 22 47 23Q41 24 40 30Q39 24 33 23Q39 22 40 15M31 35h18q-2 7-9 10q-7-3-9-10" fill="currentColor" />
    </svg>
    <div><span>LV. {OMNIUM_TIER + 1} &nbsp; CALIX OMNIUM</span><h1>{title}</h1></div>
    <i aria-hidden="true" />{action}
  </header>;
}

export function OrchardHomePage({ initialView, onOpenOrchard }: { initialView: "room" | "map" | "box" | "fusion" | "book"; onOpenOrchard: () => void }) {
  const realmLabel = useRealmLabel();
  useLanguage();
  const { notify } = useCalix();
  const focus = useFocus();
  const reward = useRewards();
  const {plate} = useRegalia();
  const {vacant} = useHost();
  const assistant = useInstalledAssistant();
  const { assistantId, assistantLoading, frames,chosenAssistant } = useOrchardCast(assistant);

  useEffect(() => {
    let active = true;
    void refreshRewards(() => active).catch(error => { if (active) notify(String(error), true); });
    return () => { active = false; };
  }, [notify]);

  const pet = equippedPet(reward);
  const studyMinute = focus?.phase === "focus" ? Math.floor(focus.elapsed / 60) : -1;
  const loading = <div className="home-page-loading"><OrchardLoading /></div>;
  return <section className="learning-page orchard-home-page" {...styleFor(plate)} data-omnium={omniumRealm(reward) || undefined}>
    <RealmHeading title={realmLabel("소꿉집")} reward={reward} help />
    {assistantLoading ? loading
      : <Suspense fallback={loading}><AssistantHome key={vacant?"vacant":assistantId} room={vacant?"gana":assistantId} initialView={initialView} onOpenOrchard={onOpenOrchard} loading={<OrchardLoading />}
        studyMinute={studyMinute} atlasBytes={assistant?.atlasBytes}
        renderAssistant={() => assistant?<OrchardAssistant key={assistantId} skin={chosenAssistant}
          artwork={frames ?? undefined} />:null}
        fruit={(gear, crying) => <PixelFruit {...pet} name={t(pet.name)} fire={false} perched gear={gear} crying={crying} />} /></Suspense>}
  </section>;
}

export function OrchardPage({ onOpenMap }: { onOpenMap: () => void }) {
  const realmLabel = useRealmLabel();
  useLanguage();
  const { notify } = useCalix();
  const state = useFocus();
  const rewards = useRewards();
  const orchardDay = useKoreanDay();
  const [rewardUnavailable, setRewardUnavailable] = useState(false);
  const [achievements, setAchievements] = useState<Achievements | null | undefined>(() => peekMenuRead("focus.achievements"));
  const assistant = useInstalledAssistant();
  const [oathEnding, setOathEnding] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [orchard, setOrchard] = useState(() => readFocusInventory("orchard"));
  const [card, setCard] = useState(() => readFocusInventory("card", "auto"));
  const sceneryDays = achievements?.scenery_days ?? 0;
  const hyperDays = achievements?.hyper_days ?? 0;
  const oath = achievements?.oath;
  const [seal, setSeal] = useState(() => Number(readFocusInventory("stars")) || 0);
  const [claimed, setClaimed] = useState(() => readFocusInventory("claimed-seals", String(seal)).split(",").map(Number)
    .filter(rank => Number.isInteger(rank) && rank >= 1 && rank <= 3));
  const stars = claimed.includes(seal) && seal <= (oath?.rank ?? 0) ? seal : 0;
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
  const hyperTrials = achievements?.hyper_trials;
  const highestHyper = hyperTrials?.filter(trial => trial.unlocked).length
    ?? hyperRewards.filter(item => hyperDays >= item.days).length;
  const nextHyper = hyperRewards[highestHyper];
  const nextHyperTrial = hyperTrials?.[highestHyper];
  const hyper = card === "auto" ? highestHyper
    : hyperRewards.find(item => card === String(item.id) && item.id <= highestHyper)?.id ?? 0;

  useEffect(() => {
    let active = true;
    let request = 0;
    const refresh = () => {
      const generation = ++request;
      void refreshRewards(() => active).catch(error => {
        if (active && !rewardSnapshot) {
          setRewardUnavailable(true);
          notify(String(error), true);
        }
      });
      void readMenu<Achievements>("focus.achievements")
        .then(result => { if (active && generation === request) setAchievements(result); })
        .catch(() => { if (active && generation === request) setAchievements(previous => previous ?? null); });
    };
    const refreshProgress = () => {
      invalidateMenuReads("focus.achievements");
      refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("calix:focus-rewards-changed", refreshProgress);
    const interval = state?.running ? setInterval(() => { if (!document.hidden) refreshProgress(); }, 30_000) : undefined;
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("calix:focus-rewards-changed", refreshProgress);
    };
  }, [state?.running, state?.round, state?.phase, state?.session_id, notify, orchardDay]);



  async function care(action: "water" | "feed" | "pet" | "stretch_cheek", count?: number) {
    if (careInFlight) return false;
    careInFlight = true;
    rewardRead.invalidate();
    try {
      const updated = await rpc<Rewards>("focus.command", { action, count });
      publishRewards(updated);
      if (action === "feed" && count) {
        const gain = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(count * (updated.foodGrowth ?? 2));
        notify(t("성장 점수") + " +" + gain);
      }
      if (updated.tier !== rewards?.tier || updated.grape !== rewards?.grape) {
        window.dispatchEvent(new Event("calix:focus-rewards-changed"));
      }
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), true);
      return false;
    } finally {
      finishCare();
    }
  }

  const loading = (!rewards && !rewardUnavailable) || achievements === undefined;
  async function chooseAppearance(appearance: string | null) {
    if (careInFlight) return;
    if (!rewardSnapshot || wardrobeSelection(rewardSnapshot, appearance) !== appearance) {
      void refreshRewards(() => watchers.size > 0).catch(() => {});
      return;
    }
    careInFlight = true;
    rewardRead.invalidate();
    try {
      publishRewards(await rpc<Rewards>("focus.appearance", { appearance }));
    } catch (error) {
      refreshAfterCare = true;
      notify(error instanceof Error ? error.message : String(error), true);
    } finally {
      finishCare();
    }
  }
  const orchardChapter = achievements?.orchard_after_bang;
  const backdrop = useOrchardBackdrop(rewards?.tier, rewards?.growth, orchardChapter);
  const chooseScenery = (value: string) => { setOrchard(value); saveFocusInventory("orchard", value); };
  const chooseCard = (value: string) => { setCard(value); saveFocusInventory("card", value); };
  const stage=useRef<HTMLElement>(null);
  // Measure the actual scrollport. A taller menu, lock banner or status strip must
  // never stretch the scene or move the cast below the visible part of the page.
  useLayoutEffect(()=>{
    const el=stage.current;
    const main=el?.closest("main");
    if(!el||!main)return;
    let last = -1;
    const fit=()=>{
      const inset=el.getBoundingClientRect().top-main.getBoundingClientRect().top+main.scrollTop;
      const pixels=Math.max(290, Math.floor(main.clientHeight-inset-14));
      if (last === pixels) return;
      last = pixels;
      el.style.setProperty("--scene-available",pixels+"px");
    };
    // The first resize notification precedes paint and already includes the
    // header, unlike an immediate read while React is attaching the scene.
    const observer=new ResizeObserver(fit);
    observer.observe(main);
    const title=el.closest(".orchard-page")?.firstElementChild;
    if(title)observer.observe(title);
    return ()=>observer.disconnect();
  },[orchardChapter,archiveOpen]);
  const [showArchiveStyle,setArchiveStyle] = useState(false);
  const archiveStyle = useRegalia(showArchiveStyle, undefined, false, Boolean(orchardChapter && !archiveOpen));
  const rebuilding = orchardChapter && {
    archive: {art:postBangVoid, title:"세계가 사라진 자리"},
    "first-light": {art:postBangStars, title:"첫 별이 켜진 뒤"},
    "new-world": {art:postBangGarden, title:"새 정원의 첫날"},
  }[orchardChapter];
  return <section className="learning-page orchard-page" data-omnium={omniumRealm(rewards) || undefined}>
    <RealmHeading title={realmLabel("별빛 과수원")} reward={rewards} />
    {showArchiveStyle && rebuilding && <FocusInventory sceneryDays={sceneryDays} hyperDays={hyperDays}
      hyperRank={highestHyper} oathRank={oath?.rank} orchard={orchard} backdrop={backdrop} onOrchard={chooseScenery}
      card={card} onCard={chooseCard} wardrobe={archiveStyle} seal={stars} claimed={claimed} onSeal={equipSeal}
      onClose={() => setArchiveStyle(false)} />}
    {rebuilding && !archiveOpen ? <section className="orchard-rebuilding"
      style={{backgroundImage:`url("${rebuilding.art}")`}}>
      <div className="archive-backdrop" aria-hidden="true" data-background={backdrop.data?.active?.id ?? scenery?.id}>
        {backdrop.data?.active ? <SpacePicture item={backdrop.data.active}/> : scenery && <FocusScenery scene={scenery.id}/>}
      </div>
      <div>
        <h2>{t(rebuilding.title)}</h2>
        <dl><div><dt>{t("누적 집중")}</dt><dd>{goalTime(achievements?.total_seconds ?? 0)}</dd></div>
          <div><dt>{t("공부한 날")}</dt><dd>{t("{0}일", [sceneryDays])}</dd></div></dl>
        <nav aria-label={realmLabel("별빛 과수원")}>
          <button data-co-cue="orchard" type="button" data-archive="open" onClick={()=>setArchiveOpen(true)}><BookOpen size={16} aria-hidden/>{t("기록 속 과수원 열기")}</button>
          <button data-co-cue="map" type="button" data-archive="map" onClick={onOpenMap}><MapIcon size={16} aria-hidden/>{t("지도")}</button>
          <button data-co-cue="bag" type="button" onClick={()=>setArchiveStyle(true)}><Backpack size={16} aria-hidden/>{t("인벤토리")}</button>
        </nav>
      </div>
    </section> : <div className="orchard-overview">
      {rebuilding && <button data-co-cue="close" type="button" className="orchard-close-archive" onClick={()=>setArchiveOpen(false)}>{t("기록 속 과수원 닫기")}</button>}
      <section ref={stage} className="glass focus-pet-panel orchard-stage">
        {loading ? <div className="focus-pet"><div className="focus-game-grid">
          <div className="focus-game-field"><OrchardLoading /></div>
        </div></div> : <FocusPet onOpenMap={onOpenMap} stars={stars} claimed={claimed} onSeal={equipSeal}
          reward={rewards} assistant={assistant ?? null} hyper={hyper} sceneryDays={sceneryDays} hyperDays={hyperDays} highestHyper={highestHyper} oathRank={oath?.rank}
          orchard={orchard} scene={scenery?.id} backdrop={backdrop} onOrchard={chooseScenery}
          card={card} onCard={chooseCard}
          onWater={() => care("water")} onFeed={count => care("feed", count)} onPet={() => care("pet")}
          onStretch={() => care("stretch_cheek")} onAppearance={chooseAppearance} />}
      </section>
    </div>}
    {(achievements||oath)&&<details className="orchard-milestones"><summary><Trophy size={17}/>{t("해금 진행")}<ChevronRight size={16}/></summary>
    {achievements && <section className="glass focus-achievements orchard-rewards">
        <h2><Trophy size={17} aria-hidden="true" />{t("해금 진행")}</h2>
        <div className="study-progress-stack">
          <StudyProgress label={t("과수원 배경")} value={sceneryDays} target={nextScene?.days ?? 365}
            remaining={nextScene ? t("{0}까지 {1}일 남음", [t(nextScene.name), nextScene.days - sceneryDays]) : t("모두 해금")} />
          {nextHyper ? <HyperProgress label={nextHyper.name} days={nextHyper.days} longDays={hyperDays}
            hours={nextHyperTrial?.hours} weeks={nextHyperTrial?.weeks} qualifiedWeeks={nextHyperTrial?.qualifiedWeeks} />
            : <StudyProgress label={t("성장 카드")} value={1} target={1} remaining={t("모두 해금")} />}
        </div>
      {achievements.route_omnium && <OmniumAchievement/>}
    </section>}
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
          {trial.qualifiedHyper ? <StudyProgress label={hyperRewards[index].name} value={1} target={1} remaining={t("달성")} />
            : <HyperProgress label={hyperRewards[index].name} days={trial.days} longDays={trial.longDays ?? oath.hyper_days}
              hours={trial.weeklyHours} weeks={trial.weeks} qualifiedWeeks={trial.qualifiedWeeks} />}
        </li>)}
      </ol>
    </section>}
    </details>}
    {oathEnding && createPortal(<CalixEnding oath onClose={() => setOathEnding(false)} />, document.body)}
  </section>;
}

const studyPresets = [
  { id: "pomodoro", label: "뽀모도로", icon: Timer },
  { id: "personal", label: "개인 학습", icon: BookOpen },
  { id: "task", label: "과제", icon: ClipboardList },
] as const;
type StudyPreset = typeof studyPresets[number]["id"];
export type StudyDraft = {
  preset: StudyPreset; work: number; short: number; long: number;
  subject: string; category: string; activity: string; target: string;
  prepared?: Exclude<StudyEntry, {history:true}>;
};
export type StudyEntry = { assignment: string } | { history: true } | { block: import("./plannerData").StudyLink; source?:"research"|"planner" };

function editableSession(state: FocusState | null) {
  return !state?.running && !state?.napping && !state?.session_id && !state?.elapsed && !state?.round;
}

export function canChooseFocusActivity() {
  return !!current && !commandPending && editableSession(current);
}

export type QuickStudy = {subject?:string;category?:string;courseId?:number};
function studyFields(subject?: string, category?: string, source?: FocusSource) {
  // Use only a dedicated course field. Never infer it from an activity, book or assignment title.
  const kind = category === "review" || category === "exam" ? category
    : source === "library" || category === "reading" ? "reading"
    : source === "research" ? "research" : source === "timetable" ? "lecture"
    : source === "assignment" || category === "assignment" ? "assignment" : "";
  return {study_subject:cleanActivity(subject || ""), study_kind:kind};
}
export async function beginActivity(title:string, source: FocusSource, id:string, details:QuickStudy={}) {
  if (!current || !canChooseFocusActivity()) throw new Error(t("진행 중인 세션이 있습니다."));
  const activity = cleanActivity(studyTitle(title,title===details.subject ? undefined : details.subject,details.category)) || t("개인 학습");
  const {work,short,long}=current;
  await command("begin", { mode:"free", preset:source==="assignment"?"task":"personal", work, short, long, activity,
    ...studyFields(details.subject,details.category,source),
    course_id:details.courseId??0, review:details.category==="review",
    source,source_id:[...id].slice(0,512).join("") });
}

const studyTooltipSelector = "button.focus-tooltip[data-tooltip]:not(:disabled)";

function fitStudyTooltip(button: HTMLElement) {
  const anchor = button.getBoundingClientRect();
  const tooltip = getComputedStyle(button, "::after");
  const height = parseFloat(tooltip.height) + (tooltip.boxSizing === "border-box" ? 0 :
    parseFloat(tooltip.paddingTop) + parseFloat(tooltip.paddingBottom) +
    parseFloat(tooltip.borderTopWidth) + parseFloat(tooltip.borderBottomWidth));
  const { top, bottom } = tooltipVerticalBounds(button);
  const roomBelow = bottom - anchor.bottom;
  const roomAbove = anchor.top - top;
  button.toggleAttribute("data-tooltip-above", roomBelow < height + 5 && roomAbove > roomBelow);
}

export function StudyPage({ view, entry, onInsights }: {
  view: { current: StudyDraft | null }; entry?: StudyEntry; onInsights?: () => void;
}) {
  const studyPage = useRef<HTMLElement>(null);
  const reward = useRewards();
  useEffect(() => {
    const page = studyPage.current;
    if (!page) return;
    const events = new AbortController();
    const { signal } = events;
    const fitTarget = (event: Event) => {
      const button = (event.target as Element | null)?.closest<HTMLElement>(studyTooltipSelector);
      if (button) fitStudyTooltip(button);
    };
    const refit = () => page.querySelectorAll<HTMLElement>(studyTooltipSelector + ":is(:hover,:focus-visible)").forEach(fitStudyTooltip);
    page.addEventListener("pointerover", fitTarget, { signal });
    page.addEventListener("focusin", fitTarget, { signal });
    window.addEventListener("scroll", refit, { capture: true, passive: true, signal });
    window.addEventListener("resize", refit, { signal });
    return () => events.abort();
  }, []);
  const language = useLanguage();
  const today = useKoreanDay();
  const { data, notify } = useCalix(),
    state = useFocus();
  const floating = useFloatTimer();
  const [draft] = useState(() => view.current);
  const [prepared, setPrepared] = useState(draft?.prepared);
  const [preset, setPreset] = useState<StudyPreset>(draft?.preset ?? "pomodoro");
  const mode = preset === "pomodoro" ? "pomodoro" : "free";
  const [work, setWork] = useState(draft?.work ?? 25),
    [short, setShort] = useState(draft?.short ?? 5),
    [long, setLong] = useState(draft?.long ?? 15),
    [totals, setTotals] = useState<{ day: string; seconds: number }[]>(() => peekMenuRead("focus.totals") ?? []),
    [offset, setOffset] = useState(0);
  const [commentSettings, setCommentSettings] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  useGuideSection("study", recordsOpen ? "records" : undefined);
  const [starting, setStarting] = useState(false);
  const [activity, setActivity] = useState(draft?.activity ?? "");
  const [category, setCategory] = useState(draft?.category ?? "subject");
  const [subject, setSubject] = useState(draft?.subject ?? "");
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [customTasks, setCustomTasks] = useState<string[]>([]);
  const [addDialog, setAddDialog] = useState<"tasks" | "subjects" | null>(null);
  const [customName, setCustomName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [target, setTarget] = useState(draft?.target ?? "");
  const totalsRequest = useRef(0);
  const [weekRetry, setWeekRetry] = useState(0);
  const [recordWeek, setRecordWeek] = useState<HistoryWeek>();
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
    if (!goalStatus || goalStatus.day === today) return;
    let alive = true;
    let retry: ReturnType<typeof setTimeout>;
    const previous = goalStatus;
    const refresh = () => {
      void rpc<GoalState>("focus.goal.read").then(value => {
        if (!alive) return;
        if (value.day === today) setGoalStatus(current => current === previous ? value : current);
        else retry = setTimeout(refresh, 30000);
      }).catch(() => { if (alive) retry = setTimeout(refresh, 30000); });
    };
    refresh();
    return () => { alive = false; clearTimeout(retry); };
  }, [goalStatus, today]);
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
  const todaySeconds = totals.find(row => row.day === today)?.seconds ?? 0;
  const goalSeconds = Math.round(goal.amount * goalFactors[goal.unit]);
  const untilGoal = goalSeconds - todaySeconds;
  const goalReached = untilGoal <= 0;
  const comments = state?.comments ?? DEFAULT_FOCUS_COMMENTS;
  const editingActivity = editableSession(state);
  // Retain a prepared activity across menu changes, without starting a session or writing to disk.
  useLayoutEffect(() => {
    if (editingActivity && state) view.current = { preset, work, short, long, subject, category, activity, target, prepared };
  }, [view, editingActivity, !!state, preset, work, short, long, subject, category, activity, target, prepared]);
  useLayoutEffect(() => {
    if (state && !state.anki && !state.source && (!editingActivity || !draft)) {
      setPreset(state.preset ?? (state.mode === "pomodoro" ? "pomodoro" : "personal"));
      setWork(state.work);
      setShort(state.short);
      setLong(state.long);
    }
  }, [state?.mode, state?.preset, state?.work, state?.short, state?.long, editingActivity, draft, state?.anki, state?.source]);
  const openedEntry = useRef<StudyEntry | undefined>(undefined);
  useLayoutEffect(() => {
    if (!entry || openedEntry.current === entry) return;
    setRecordsOpen("history" in entry);
    if (!state) return;
    openedEntry.current = entry;
    if ("assignment" in entry && canChooseFocusActivity()) {
      setPrepared(entry);
      setPreset("task");
      setTarget("event:" + entry.assignment);
    }
    if ("block" in entry) {
      if (!canChooseFocusActivity()) {
        notify(t("학습 종료 후 계획을 선택하세요."));
        return;
      }
      const item = entry.block;
      setPrepared(entry);
      setPreset("personal");
      setSubject("plan:" + (item.subject || t("플래너")));
      setCategory(item.category === "review" || item.category === "exam" ? item.category : "custom");
      setActivity(item.title);
    }
  }, [entry, !!state]);
  useEffect(() => {
    let alive = true;
    let recordsRequest = 0;
    const load = () => {
      const id = ++totalsRequest.current;
      void readMenu<{ day: string; seconds: number }[]>("focus.totals")
        .then(v => { if (alive && id === totalsRequest.current) setTotals(v); })
        .catch(() => {});
    };
    const readRecords = () => {
      const id = ++recordsRequest;
      void rpc<Achievements>("focus.achievements").then(value => {
        if (alive && id === recordsRequest) {
          rememberMenuRead("focus.achievements", {}, value);
          setAchievements(value);
        }
      }).catch(() => {});
    };
    load();
    readRecords();
    const refresh = () => { invalidateMenuReads("focus.totals"); load(); readRecords(); };
    const interval = state?.running ? setInterval(() => { if (!document.hidden) refresh(); }, 30000) : undefined;
    window.addEventListener("calix:focus-rewards-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      clearInterval(interval);
      window.removeEventListener("calix:focus-rewards-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [state?.running, state?.phase, state?.round, state?.session_id, today]);
  useEffect(() => {
    if (!state?.running || state.phase !== "focus" || untilGoal <= 0 || untilGoal > 30) return;
    let alive = true;
    const timer = setTimeout(() => {
      invalidateMenuReads("focus.totals");
      const id = ++totalsRequest.current;
      void readMenu<{ day: string; seconds: number }[]>("focus.totals")
        .then(value => { if (alive && id === totalsRequest.current) setTotals(value); }).catch(() => {});
    }, untilGoal * 1000 + 150);
    return () => { alive = false; clearTimeout(timer); };
  }, [state?.running, state?.phase, untilGoal]);
  useEffect(() => {
    let alive = true;
    void rpc<string[]>("focus.subjects").then(value => {
      if (!alive) return;
      setCustomSubjects(value);
      setSubject(current => current.startsWith("custom:") && !value.includes(current.slice(7)) ? "" : current);
    }).catch(() => setSubject(current => current.startsWith("custom:") ? "" : current));
    void rpc<string[]>("focus.tasks").then(value => { if (alive) setCustomTasks(value); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // Use KST date arithmetic rather than the host time zone.
  const days = useMemo(() => {
    const kst = new Date(today + "T00:00:00Z");
    kst.setUTCDate(kst.getUTCDate() - ((kst.getUTCDay() + 6) % 7) + offset * 7);
    return Array.from({ length: 7 }, (_, i) =>
      new Date(kst.getTime() + i * 86400000).toISOString().slice(0, 10));
  }, [today, offset]);
  const weekStart = days[0];
  const dateInk=useDayInk(days[3]);
  const weekEnd = days[6];
  useEffect(() => {
    if (offset === 0) return;
    let alive = true;
    setHistory(undefined);
    void rpc<History[]>("focus.history", { start: weekStart, end: weekEnd }).then(rows => {
      if (alive) setHistory({ week: weekStart, rows });
    }).catch(() => { if (alive) setHistory({ week: weekStart, rows: [], failed: true }); });
    return () => { alive = false; };
  }, [offset, weekStart, weekEnd, weekRetry]);
  const weekRecord = offset !== 0 && history?.week === weekStart ? history : undefined;
  const weekStatus = weekRecord?.failed ? <HistoryError retry={() => setWeekRetry(n => n + 1)} />
    : offset !== 0 && !weekRecord ? <p role="status">{t("불러오는 중")}</p> : null;
  const weekDays = useMemo(() => {
    const byDay = new Map<string, number>();
    if (weekRecord && !weekRecord.failed) {
      for (const row of weekRecord.rows)
        byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.seconds);
    } else {
      for (const row of totals) if (!byDay.has(row.day)) byDay.set(row.day, row.seconds);
    }
    return days.map(day => ({day, seconds: byDay.get(day) ?? 0}));
  }, [weekRecord, totals, days]);
  const metrics = useMemo(() => weeklyMetrics(data.events, weekStart, weekEnd), [data.events, weekStart, weekEnd]);
  const studyDays = weekDays.filter(row => row.seconds >= 600).length;
  const weekSeconds = offset === 0 && recordWeek?.start === weekStart
    ? recordWeek.seconds
    : weekDays.reduce((sum, row) => sum + row.seconds, 0);
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(locale(), {
    timeZone:"UTC", month:"short", day:"numeric", weekday:"short",
  }), [language]);
  const formatDay = (day: string) => dateFormatter.format(new Date(day + "T00:00:00Z"));
  const weekdayFormatter = useMemo(() => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", weekday: "short" }), [language]);

  const canvasCourse = data.courses.find(course => subject === `course:${course.id}`);
  const customSubject = customSubjects.find(name => subject === `custom:${name}`);
  const planSubject = subject.startsWith("plan:") ? subject.slice(5) : "";
  const subjectName = canvasCourse?.name ?? customSubject ?? planSubject;
  const assignments = data.events.filter(event => !event.completed && event.kind === "assignment");
  const canvasTask = assignments.find(event => `event:${event.key}` === target);
  const customTask = customTasks.find(name => `custom:${name}` === target);
  const taskTitle = customTask ?? studyTitle(canvasTask?.title??"",canvasTask?.course_name);
  const activityName = activity.trim();
  const activeTitle = preset === "task" ? taskTitle
    : category === "subject" ? subjectName || t("개인 학습")
    : studyTitle(activityName, subjectName, category);
  useEffect(() => {
    if ((subject.startsWith("course:") && !canvasCourse) || (!subject && category !== "subject")) selectSubject("");
    if (target.startsWith("event:") && !canvasTask) setTarget("");
  }, [subject, target, category, canvasCourse, canvasTask]);
  const canStart = preset === "task" ? Boolean(taskTitle)
    : (!subject || Boolean(subjectName)) && (category === "subject" || Boolean(activityName));
  async function startFocus() {
    if (!state || !editingActivity || !canStart || starting) return;
    setStarting(true);
    try {
      const link: Partial<ReturnType<typeof plannedActivity>> = mode!=="free" || !prepared ? {} :
        "assignment" in prepared && preset==="task" && target==="event:"+prepared.assignment
          ? {source:"assignment", source_id:prepared.assignment.slice(0,512)}
          : "block" in prepared && preset==="personal" && category!=="subject"
              && activityName===prepared.block.title.trim() && subject==="plan:"+(prepared.block.subject||t("플래너"))
            ? plannedActivity(prepared.block, prepared.source) : {};
      const title = "source" in link && prepared && "block" in prepared
        ? studyTitle(activityName,prepared.block.subject,category) : activeTitle;
      const study = preset === "task" ? studyFields(canvasTask?.course_name,"assignment")
        : studyFields(subject.startsWith("plan:") ? prepared && "block" in prepared ? prepared.block.subject : "" : subjectName,
          category, link.source);
      await command("begin", { ...link, ...study, mode, preset, work, short, long, activity: cleanActivity(title),
        course_id: (preset === "task" ? canvasTask?.course_id : canvasCourse?.id) ?? 0,
        review: preset !== "task" && category === "review" });
    } catch (error) {
      notify(String(error), true);
    } finally {
      setStarting(false);
    }
  }
  const selectSubject = (value: string) => {
    setSubject(value);
    setCategory("subject");
    setActivity("");
  };
  const openAddDialog = (kind: "tasks" | "subjects") => {
    setCustomName("");
    setAddError("");
    setAddDialog(kind);
  };
  const addTitle = t(addDialog === "tasks" ? "과제 추가" : "과목 추가");
  const screen=usePresentationScreen();
  const buddy=useBuddy();
  const [facePicker,setFacePicker]=useState(false);
  const {hidden:privateStudy}=useHost();
  useEffect(()=>{
    if(recordsOpen){screen.leave();setFacePicker(false)}
  },[recordsOpen,screen.leave]);
  const subjectCaption=privateStudy ? "" : !editingActivity && state ? currentTitle(state) : activeTitle;
  const sessionLabel=state?.napping?t("휴식 중"):
    state?.finished?t("완료"):!editingActivity&&state&&!state.running?t("일시정지"):
    state?.phase==="break"&&!editingActivity?t(state.round%4===0?"긴 휴식":"짧은 휴식"):
    t((editingActivity?mode:state?.mode)==="pomodoro"?"뽀모도로":"집중");
  const digitsButton=<button type="button" className="icon-button focus-tooltip" aria-label={t("타이머 숫자 테마")}
    aria-haspopup="dialog" data-tooltip={t("타이머 숫자 테마")} onClick={()=>setFacePicker(true)}>
    <Palette size={17} aria-hidden="true"/>
  </button>;
  const sessionButtons=(
    <div className="study-timer-buttons">
      {editingActivity && <button type="button" className="primary" disabled={!state || !canStart || starting}
        onClick={() => void startFocus()}>
        <Play size={18} aria-hidden="true" />{t(starting ? "불러오는 중" : "집중 시작")}
      </button>}
      {state && !editingActivity && <Controls state={state} />}
      {state && !state.napping && <NapButton state={state} />}
    </div>
  );
  const timerPanel=<div className="focus-readouts">
    <FocusReadout state={state} editing={editingActivity} mode={mode} work={work}/>
    <NapReadout compact={screen.expanded}/>
  </div>;
  const weekNavigation = <div className="study-week-actions">
    <button className="icon-button focus-tooltip" type="button" onClick={() => setOffset(value => value - 1)}
      aria-label={t("이전 주")} data-tooltip={t("이전 주")}>
      <ChevronLeft size={17} aria-hidden="true" />
    </button>
    <span className="week-range">
      <span>{formatDay(weekStart)}</span> ~ <span>{formatDay(weekEnd)}</span>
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
  </div>;
  return (
    <section ref={studyPage} className="learning-page study-page">
      <PageHeading title={t("나의 학습")}>
        <div className="segmented study-view-switch" role="group" aria-label={t("나의 학습")}>
          <button type="button" aria-pressed={!recordsOpen} className={!recordsOpen ? "selected" : undefined}
            onClick={() => setRecordsOpen(false)}><Timer size={15} aria-hidden="true" />{t("집중")}</button>
          <button type="button" aria-pressed={recordsOpen} className={recordsOpen ? "selected" : undefined}
            onClick={() => setRecordsOpen(true)}><BookOpen size={15} aria-hidden="true" />{t("학습 기록")}</button>
        </div>
        <OrchardHelpButton earnedTier={reward?.earnedTier} />
      </PageHeading>
      {screen.expanded&&<Modal title={t("집중 타이머")} className="focus-theater"
        closeLabel="전체 화면 종료" onClose={screen.leave} headerActions={digitsButton}>
        <div className="theater-board">
          <header>
            <span data-running={state?.running||undefined}>{sessionLabel}</span>
            {subjectCaption && subjectCaption!==sessionLabel && <bdi title={subjectCaption}>{subjectCaption}</bdi>}
          </header>
          {timerPanel}
          <footer>
            {sessionButtons}
            {editingActivity && !canStart && <p>{t(preset==="task"?"과제 선택":"학습 항목 이름")}</p>}
          </footer>
        </div>
        {!privateStudy && buddy.actor!=="off" && <div className="theater-friend" aria-hidden="true">
          <StudyPixelSprite tier={buddy.tier} grape={buddy.grape} sleeping={!!state?.napping||(!editingActivity&&state?.phase==="break")} />
        </div>}
      </Modal>}
      {facePicker && <FacePicker onClose={()=>setFacePicker(false)}/>}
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
          <div className="goal-quick" role="group" aria-label={t("목표 시간")}>
            {([["minutes", 30], ["hours", 1], ["hours", 2], ["hours", 4]] as const).map(([unit, amount]) =>
              <button key={unit + amount} type="button" disabled={savingGoal}
                aria-pressed={draftSeconds === goalFactors[unit] * amount}
                onClick={() => { setGoalUnit(unit); setGoalDraft(String(amount)); }}>
                {goalUnitFormat(unit).format(amount)}
              </button>)}
          </div>
          <div className="focus-goal-footer">
            {goalStatus?.goal && <small>{t("오늘 무료 변경 {0}회 남음", [goalStatus.free])}</small>}
            <button type="submit" className="primary" disabled={!goalStatus || !validGoal || savingGoal || (goalStatus.goal !== null && draftAmount === goal.amount && goalUnit === goal.unit)}>
              {paidGoalChange ? t("저장 ({0} P 차감)", [goalStatus?.fee ?? 2]) : t("저장")}
            </button>
          </div>
        </form>
      </Modal>}
      <div className="study-columns" hidden={recordsOpen}>
        <section className="glass focus-card">
          <header className="focus-timer-heading">
            <h2><Buddy sleeping={!!state?.napping||state?.phase==="break"} still/>{focusComment("heading", comments.heading) || t("집중 타이머")}</h2>
            <div className="focus-timer-actions">
              {digitsButton}
              <button className="icon-button focus-tooltip" type="button" aria-label={t("타이머 전체 화면")}
                data-tooltip={t("타이머 전체 화면")} aria-haspopup="dialog" onClick={screen.enter}>
                <Maximize2 size={17} aria-hidden="true"/>
              </button>
              <FocusSoundButton />
              {isTauri() && <button className="icon-button focus-tooltip" type="button" data-tooltip={t("타이머 항상 위에 표시")}
                aria-label={t("타이머 항상 위에 표시")} aria-pressed={floating}
                onClick={() => setFloatTimer(!floating)}><Pin size={17} aria-hidden="true" /></button>}
              <button className="icon-button focus-settings focus-tooltip" type="button" data-tooltip={t("집중 설정")} aria-label={t("집중 설정")} disabled={!state}
                onClick={() => setCommentSettings(true)}><Settings size={18} /></button>
            </div>
          </header>
          <fieldset className="study-session-fields" disabled={starting}>
            {state && activityKind(state) ? <div className="anki-study-label" title={currentTitle(state)}>
              <ActivityBadge kind={activityKind(state)!}/><bdi>{currentTitle(state)}</bdi>
            </div> : <div className="segmented focus-mode study-presets" role="group" aria-label={t("학습 모드")}>
              {studyPresets.map(({ id, label, icon: Icon }) => <button type="button" key={id}
                aria-pressed={preset === id} className={preset === id ? "selected" : undefined}
                disabled={!editingActivity && preset !== id} onClick={() => setPreset(id)}>
                <Icon size={15} aria-hidden="true" />{t(label)}
              </button>)}
            </div>}
            {screen.expanded ? <div className="focus-readouts" aria-hidden/> : timerPanel}
            {state?.mode === "pomodoro" && !state.napping && !editingActivity && (
              <p className="study-phase">{t(state.phase === "focus" ? "집중" : state.round % 4 === 0 ? "긴 휴식" : "짧은 휴식")}
                <span>{((state.phase === "break" ? state.round - 1 : state.round) % 4) + 1}{" "}{t("/ 4 세션")}</span>
              </p>
            )}
            {editingActivity && preset === "task" && <div className="focus-subject">
              <label>{t("과제")}
                <select value={taskTitle ? target : ""} onChange={event => setTarget(event.target.value)} aria-label={t("과제 선택")}>
                  <option value="">{t(assignments.length || customTasks.length ? "과제 선택" : "미완료 과제 없음")}</option>
                  {assignments.length > 0 && <optgroup label="Canvas">
                    {assignments.map(event => <option key={event.key} value={`event:${event.key}`}>{[event.course_name, event.title].filter(Boolean).join(" / ")}</option>)}
                  </optgroup>}
                  {customTasks.length > 0 && <optgroup label={t("직접 추가한 과제")}>
                    {customTasks.map(name => <option key={name} value={`custom:${name}`}>{name}</option>)}
                  </optgroup>}
                </select>
              </label>
              <button type="button" onClick={() => openAddDialog("tasks")}><Plus size={15} />{t("과제 추가")}</button>
            </div>}
            {editingActivity && preset !== "task" && <div className="focus-activity">
              <div className="focus-subject">
                <label>{t("과목")}
                  <select aria-label={t("과목 선택")} value={subjectName ? subject : ""} onChange={event => selectSubject(event.target.value)}>
                    <option value="">{t("과목 선택")}</option>
                    {planSubject && <option value={subject}>{planSubject}</option>}
                    {data.courses.length > 0 && <optgroup label="Canvas">
                      {data.courses.map(course => <option value={`course:${course.id}`} key={course.id}>{course.name}</option>)}
                    </optgroup>}
                    {customSubjects.length > 0 && <optgroup label={t("직접 추가한 과목")}>
                      {customSubjects.map(name => <option key={name} value={`custom:${name}`}>{name}</option>)}
                    </optgroup>}
                  </select>
                </label>
                <button type="button" onClick={() => openAddDialog("subjects")}><Plus size={15} />{t("과목 추가")}</button>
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
            {!editingActivity && !activityKind(state) && state?.activity && <p className="focus-current-activity">{state.activity}</p>}
            {!screen.expanded && sessionButtons}
            {mode === "pomodoro" && editingActivity && <details className="focus-cycle-settings">
              <summary><Timer size={15} aria-hidden="true" />{t("뽀모도로 순서")}<span>{work} / {short} / {long} {t("분")}</span></summary>
              <div className="focus-cycle">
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
              </div>
            </details>}
          </fieldset>
        </section>
        <aside className="focus-side">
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
          <section className="glass focus-achievements focus-weekly">
            <div className="focus-weekly-heading">
              <h2><Target size={17} aria-hidden="true" />{t("주간 목표")}</h2>
              {!weekStatus && <strong>{t("{0}일", [studyDays])} / 7</strong>}
            </div>
            {weekNavigation}
            {weekStatus ?? <>
            <StudyProgress label={t("하루 10분 집중 기준")} value={studyDays} target={7}
              remaining={studyDays >= 7 ? t("달성") : offset < 0 ? goalTime(weekSeconds)
                : todaySeconds >= 600 ? t("오늘 달성") : t("오늘 {0} 남음", [goalTime(600 - todaySeconds)])} />
            <ol className="focus-weekly-days">
              {weekDays.map(({ day, seconds }) => <li key={day} data-today={day === today} data-recorded={seconds > 0 || undefined} data-complete={seconds >= 600}>
                <time dateTime={day} data-calendar-ink={dateInk(day)} title={formatDay(day)}>{weekdayFormatter.format(new Date(day + "T00:00:00Z"))}</time>
                <span title={seconds > 0 ? goalTime(seconds) : undefined} aria-label={seconds > 0 ? goalTime(seconds) : undefined}>
                  {seconds > 0 ? timerText(seconds, true) : "—"}
                </span>
                {seconds >= 600 && <Check size={15} aria-label={t("달성")} />}
              </li>)}
            </ol>
            </>}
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
      {recordsOpen && <div className="study-records">
        <section className="glass focus-history focus-week-history"><FocusHistoryList onWeek={setRecordWeek} /></section>

        <section className="study-metrics-section">
          <header className="study-metrics-heading">{weekNavigation}
            {onInsights && <button type="button" onClick={onInsights}><CalendarDays size={16}/>{t("학습 통계")}</button>}
          </header>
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
            <small>{offset === 0 ? t("이번 주 마감 기준") : formatDay(weekStart) + " – " + formatDay(weekEnd)}</small>
          </article>
          <article className="glass">
            <span>{t("주간 집중 시간")}</span>
            {weekStatus ?? <strong><ChangedNumber value={goalTime(weekSeconds)} /></strong>}
          </article>
        </div>
        </section>
        {data.preferences.anki_sync && <AnkiReview />}
        <AnvStatus />
      </div>}
      {addDialog && <Modal title={addTitle} onClose={() => { if (!adding) setAddDialog(null); }}>
        <form onSubmit={event => {
          event.preventDefault();
          if (adding || !customName.trim()) return;
          setAdding(true);
          setAddError("");
          void rpc<Record<"subjects" | "tasks", string[]> & { selected: string }>(`focus.${addDialog}.add`, { name: customName }).then(result => {
            if (addDialog === "tasks") {
              setCustomTasks(result.tasks);
              setTarget(`custom:${result.selected}`);
            } else {
              setCustomSubjects(result.subjects);
              selectSubject(`custom:${result.selected}`);
            }
            setAddDialog(null);
          }).catch(error => setAddError(error instanceof Error ? t(error.message) : String(error))).finally(() => setAdding(false));
        }}>
          <label>{t(addDialog === "tasks" ? "과제 이름" : "과목 이름")}
            <input autoFocus maxLength={80} required disabled={adding} value={customName} onChange={event => setCustomName(event.target.value)} />
          </label>
          {addError && <p role="alert">{addError}</p>}
          <div className="dialog-actions">
            <button type="button" disabled={adding} onClick={() => setAddDialog(null)}>{t("취소")}</button>
            <button type="submit" className="primary" disabled={adding || !customName.trim()}>{t("추가")}</button>
          </div>
        </form>
      </Modal>}
      {commentSettings && <FocusCommentSettings comments={comments} restMinutes={state?.rest_alert_minutes ?? 10}
        countSleep={state?.count_sleep ?? false} onClose={() => setCommentSettings(false)} />}
    </section>
  );
}
