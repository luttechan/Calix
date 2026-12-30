import cloneMark from "./assets/orchard-genesis-clone-a.png";
import lisetteMark from "./assets/orchard-companion-lisette-facesalpha.webp";
import ganaMark from "./assets/orchard-genesis-gana-a.png";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { mountLocalized, prepareLanguage, setLanguage, t } from "./i18n";
import { activityIcons, activityLabel, type ActivityKind } from "./focusActivity";
import { timerText } from "./focusState";
import { paintStudyPet } from "./transcendencePreview";
import { restoreMotionPreference } from "./motion";
import "./focus-sprite.css";
import "./focus-widget.css";
import { followWindowAppearance } from "./glassWindows";
import "./glass-accessories.css";
restoreMotionPreference();
followWindowAppearance();

type Snapshot = {
  seconds: number;
  nextTickAt: number | null;
  running: boolean;
  phase: "focus" | "break";
  language: string;
  actor?:"fruit"|"off"|"clone"|"gana"|"lisette";
  source?:ActivityKind;
  activity?:string;
  tier: number;
  grape: boolean;
  notice: boolean;
  alertOnly: boolean;
  countUp: boolean;
  speech?: string;
  studyLabel?: "pomodoro" | "personal" | "task" | "anki";
  napping?: boolean;
  napSeconds?: number;
  napTickAt?: number | null;
};

const frames = Array.from(document.querySelectorAll<HTMLCanvasElement>(".focus-study-sprite canvas"));
const card = document.querySelector<HTMLElement>("main")!;
const speech = document.querySelector<HTMLElement>("#speech")!;
const speechText = speech.querySelector<HTMLElement>("span")!;
const phase = document.querySelector<HTMLElement>("#phase")!;
const nap = document.querySelector<HTMLElement>("#nap")!;
const clock = document.querySelector<HTMLElement>("#clock")!;
const toggle = document.querySelector<HTMLButtonElement>("#toggle")!;
const rest = document.querySelector<HTMLButtonElement>("#rest")!;
const stop = document.querySelector<HTMLButtonElement>("#stop")!;
const badge = document.querySelector<HTMLElement>("#activity")!;
const dismiss = document.querySelector<HTMLButtonElement>("#dismiss")!;
const icon = (path: string) => '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
const moonIcon = icon("M20.8 15.1A9 9 0 0 1 8.9 3.2 9 9 0 1 0 20.8 15.1Z");
const closeIcon = icon("m18 6-12 12M6 6l12 12");
const pauseIcon = icon("M9 5v14m6-14v14");
const playIcon = icon("m8 5 11 7-11 7V5z");

let snapshot: Snapshot | null = null;
let napNextTick: number | null = null;
let nextTick: number | null = null;
let tick: ReturnType<typeof setTimeout> | undefined;

function paintClock() {
  clearTimeout(tick);
  const current = snapshot;
  if (!current) return;
  const untilTick = nextTick === null ? null : nextTick - performance.now();
  const elapsed = untilTick !== null && untilTick <= 0 ? 1 + Math.floor(-untilTick / 1000) : 0;
  const seconds = current.countUp ? current.seconds + elapsed : Math.max(0, current.seconds - elapsed);
  clock.textContent = timerText(seconds, true);
  if (!nap.hidden) {
    const left = napNextTick === null ? null : napNextTick - performance.now();
    const extra = left !== null && left <= 0 ? 1 + Math.floor(-left / 1000) : 0;
    nap.textContent = t("수면 시간") + " " + timerText((current.napSeconds ?? 0) + extra, true);
    if (left !== null) {
      tick = setTimeout(paintClock, left > 0 ? left : 1000 + left % 1000);
      return;
    }
  }
  if (untilTick === null || (!current.countUp && seconds <= 0)) return;
  tick = setTimeout(paintClock, untilTick > 0 ? untilTick : 1000 + untilTick % 1000);
}

const sprite=document.querySelector<HTMLElement>(".focus-study-sprite")!;
const portrait=document.createElement("img");
portrait.alt="";
portrait.className="mini-face";
portrait.hidden=true;
sprite.append(portrait);
let serial=0;
function render(value: Snapshot) {
  const who=value.actor||"fruit";
  sprite.dataset.owner=who;
  if(who!==snapshot?.actor||snapshot?.tier!==value.tier){
    const shot=++serial;
    portrait.hidden=true;
    if(who==="clone"||who==="gana"||who==="lisette"){
      const mark=who==="clone"?cloneMark:who==="lisette"?lisetteMark:ganaMark;
      const loader=new Image();
      loader.src=mark;
      void loader.decode().then(()=>{
        if(shot===serial && sprite.dataset.owner===who){portrait.src=mark;portrait.hidden=false}
      }).catch(()=>{});
    }else portrait.removeAttribute("src");
  }
  if (!snapshot || value.tier !== snapshot.tier || value.grape !== snapshot.grape || value.napping !== snapshot.napping) {
    frames.forEach((frame, index) => {
      const context = frame.getContext("2d");
      if (context) paintStudyPet(context, value.tier ?? 0, Boolean(value.grape), index === 0 ? 0 : 1, Boolean(value.napping));
    });
  }
  snapshot = value;
  napNextTick = value.napTickAt == null ? null : performance.now() + value.napTickAt - Date.now();
  nap.hidden = !value.napping && !value.napSeconds;
  card.toggleAttribute("data-napping", Boolean(value.napping));
  nextTick = value.nextTickAt === null ? null : performance.now() + value.nextTickAt - Date.now();
  const message = value.speech?.trim() ?? "";
  speechText.textContent = message;
  speech.title = message;
  speech.hidden = !message;
  card.toggleAttribute("data-alert", value.notice);
  toggle.hidden = value.alertOnly;
  rest.hidden = value.alertOnly;
  rest.setAttribute("aria-pressed", String(Boolean(value.napping)));
  setLanguage(value.language);
  rest.title = t(value.napping ? "휴식 끝내기" : "잠시 휴식");
  rest.setAttribute("aria-label", rest.title);
  rest.innerHTML = moonIcon;
  phase.textContent = value.studyLabel === "anki" ? "Anki" : t(value.phase === "break" ? "휴식"
    : value.studyLabel === "task" ? "과제" : value.countUp ? "개인 학습" : "뽀모도로");
  const kind = !value.alertOnly ? value.source : undefined;
  card.toggleAttribute("data-linked", !!kind);
  badge.hidden = !kind;
  if (kind) {
    badge.querySelector("path")!.setAttribute("d", activityIcons[kind].path);
    const label=activityLabel(kind);
    const title=value.activity && value.activity!==label ? value.activity : "";
    badge.querySelector("b")!.textContent=label;
    badge.querySelector("span")!.textContent=title;
    badge.title=title ? label+" / "+title : label;
  } else {
    badge.title="";
    badge.querySelector("span")!.textContent="";
  }
  stop.hidden = !value.countUp || !kind || kind==="anki";
  stop.disabled = !!value.napping;
  stop.title = t("종료");
  stop.setAttribute("aria-label",stop.title);
  stop.innerHTML = icon("M6 6h12v12H6z");
  const action = value.running ? t("일시정지") : t("계속");
  toggle.title = action;
  toggle.setAttribute("aria-label", action);
  toggle.innerHTML = value.running ? pauseIcon : playIcon;
  toggle.disabled = Boolean(value.napping);
  dismiss.title = t("닫기");
  dismiss.setAttribute("aria-label", dismiss.title);
  dismiss.innerHTML = closeIcon;
  paintClock();
}
toggle.onclick = () => {
  if (!snapshot || snapshot.napping) return;
  toggle.disabled = true;
  void invoke("focus_widget_action", { action: snapshot.running ? "pause" : "start" })
    .finally(() => { toggle.disabled = Boolean(snapshot?.napping); }).catch(() => {});
};
rest.onclick = () => {
  if (!snapshot || rest.disabled) return;
  rest.disabled = true;
  void invoke("focus_widget_action", { action: snapshot.napping ? "nap_end" : "nap_start" })
    .finally(() => { rest.disabled = false; }).catch(() => {});
};
stop.onclick = () => {
  if (!snapshot?.source || snapshot.source === "anki" || stop.disabled || stop.hidden) return;
  stop.disabled = true;
  void invoke("focus_widget_action", {action:"stop"})
    .finally(()=>{stop.disabled=Boolean(snapshot?.napping)}).catch(()=>{});
};
const close = () => void invoke("focus_widget_action", { action: "hide" }).catch(() => {});
dismiss.onclick = close;
window.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
mountLocalized(() => {
  let revision = 0;
  let pending: Promise<void> | undefined;
  const receive = (value: Snapshot) => {
    const ticket = ++revision;
    const ready = prepareLanguage(value.language);
    const apply = () => { if (ticket === revision) render(value); };
    if (!ready) { pending = undefined; apply(); }
    else pending = ready.then(apply, apply);
  };
  void listen<Snapshot>("focus-widget:update", event => receive(event.payload)).then(async () => {
    const initial = await invoke<Snapshot | null>("focus_widget_payload");
    if (initial && !revision) receive(initial);
    while (pending) {
      const latest = pending;
      await latest;
      if (latest === pending) break;
    }
    if (snapshot) await invoke("focus_widget_ready");
  }).catch(() => {});
});
