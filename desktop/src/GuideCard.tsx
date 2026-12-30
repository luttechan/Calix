import { ArrowLeft, ArrowRight, ArrowUp, Check, Compass, EyeOff } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t, useLanguage } from "./i18n";
import { markSeen, setGuideEnabled } from "./guideProgress";
import { clipRect, placeGuide, type Rect } from "./guidePlacement";
import { archiveSteps, menuSteps, phrase, type GuideId, type GuideStep } from "./guideSteps";

type Props = {id: GuideId; scope: string; manual: boolean; exit:()=>void; examples:()=>void};
type Target = { node: HTMLElement; host: HTMLElement; step: GuideStep; title: string };
// Resolve fallbacks in written order. A single grouped query would pick the
// first DOM match (e.g. day 1) before a preferred match (the selected day).
function find(root: ParentNode, selector: string) {
  for (const option of selector.split(", ")) {
    for (const el of root.querySelectorAll<HTMLElement>(option)) {
      if (!el.isConnected || el.closest("[inert],[hidden],[aria-hidden=true]") || !el.getClientRects().length) continue;
      const css = getComputedStyle(el);
      if (css.visibility === "visible" && css.display !== "none" && css.opacity !== "0") return el;
    }
  }
}
const activeDialog = () => document.querySelectorAll<HTMLDialogElement>("dialog:modal");
const searchTip: GuideStep = {
  selector: ".workspace-add", event: "click",
  text: ["약속이나 과제를 적을 때는 ‘일정 추가’를 누르세요.", "Add a meeting or assignment here.", "予定や課題をここから追加します。", "在这里添加约会或作业。", "在這裡新增約會或作業。"],
};

// Resolve only live controls after the active section has loaded. Do not point
// through a lock screen, confirmation dialog or another workspace.
type Followed = "search" | "archive" | undefined;
function locate(id: GuideId, index: number, step: GuideStep, followed: Followed): Target | undefined {
  if (document.getElementById("calix-startup") || document.hidden) return;
  const dialogs = activeDialog();
  const modal = dialogs[dialogs.length-1];
  let root: ParentNode | null = document.querySelector("main[data-page]");
  if (id === "cloud") {
    if (!modal?.matches(".cloud-dialog")) return;
    root = modal;
  } else if (id === "scholar") {
    if (!modal?.matches(".scholar-frame")) return;
    root = modal.querySelector(".scholar-slot")?.shadowRoot ?? null;
    if (root?.querySelector("dialog[open]")) return;
  } else if (id === "home" && index === 1 && followed === "search") {
    if (!modal?.matches(".workspace-search-dialog")) return;
    root = modal;
  } else {
    if (modal || document.querySelector(".co-frame, .security-app-lock")) return;
    if (id === "home") {
      root = document;
      if (index === 1) step = searchTip;
    } else if (id === "orchard") {
      if (root?.querySelector(".orchard-rebuilding")) step = archiveSteps[index];
      else if (followed === "archive") step = menuSteps.orchard[0];
    }
  }
  if (!root) return;
  const node = find(root, step.selector);
  if (!node) return;
  const label = id === "scholar" ? "Calix Scholar" : id === "cloud" ? "CalixCloud" :
    (id === "home" ? t("홈") :
      find(root,".plan-tabs [aria-pressed=true], .lab-tabs [aria-current=page], .exam-tabs [aria-pressed=true], .study-view-switch [aria-pressed=true]")?.innerText ||
      (id.startsWith("room-") ? find(root,".studio-tabs [aria-pressed=true]")?.title : "") ||
      find(root,".page-heading h1,.page-heading h2, h1")?.innerText ||
      document.querySelector(".sidebar [aria-current=page]")?.getAttribute("aria-label"));
  return {node, host: modal || document.body, step, title: label?.trim() || t("메뉴 안내")};
}

export default function GuideCard(props: Props) {
  const {scope, id, manual} = props;
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState<Target>();
  const [followed, setFollowed] = useState<Followed>();
  const language = useLanguage();
  const hint = useId();
  const panel = useRef<HTMLDivElement>(null);
  const mask = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(manual);
  const latest = useRef(props);
  latest.current = props;
  const steps = menuSteps[id];
  const last = index === steps.length - 1;

  // Wait for lazy screens without polling on every animation frame. Keep this
  // effect independent of the app's clock and progress updates.
  useLayoutEffect(() => {
    setActive(undefined);
    let done = false;
    let retry = 0;
    let queued = false;
    let timeout = 0;
    const clear = () => {
      done = true;
      clearTimeout(retry); clearTimeout(timeout);
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
    };
    const attempt = () => {
      queued = false;
      if (done) return;
      // Do not spend the timeout while a user is reading a first-run
      // consent dialog, or while the window is in the background.
      // During cloud.status the disabled sign-in button is only a placeholder.
      // It is replaced by the form or the sync controls once the account loads.
      // Wait for that change before recording a first visit, even after F1.
      const loadingAccount = id === "cloud" &&
        document.querySelector("dialog.cloud-dialog[open] .cloud-panel[aria-busy=true]");
      if (loadingAccount || (!manual && !index && (document.hidden ||
          (id !== "cloud" && id !== "scholar" && activeDialog().length)))) {
        clearTimeout(timeout);
        timeout = 0;
        return;
      }
      if (!timeout) timeout = window.setTimeout(() => {
        clear();
        if (manual && index === 0 && !activeDialog().length) latest.current.examples();
        latest.current.exit();
      }, manual || index ? 3500 : 16000);
      const target = locate(id, index, steps[index], followed);
      if (target) {
        clear();
        setActive(target);
        return;
      }
      retry = window.setTimeout(attempt, 300);
    };
    function schedule() {
      // A busy progress feed must not push the next lookup back indefinitely.
      if (done || queued) return;
      queued = true;
      clearTimeout(retry);
      retry = window.setTimeout(attempt, 60);
    }
    const observer = new MutationObserver(schedule);
    const start = () => {
      const attributes = id === "cloud" ? ["open", "hidden", "aria-busy"] : ["open", "hidden"];
      observer.observe(document.body, { childList:true, subtree:true, attributes:true, attributeFilter:attributes });
      document.addEventListener("visibilitychange", schedule);
      attempt();
    };
    retry = window.setTimeout(start, index ? 90 : manual ? 20 : 440);
    return clear;
  }, [id,index,manual,language,followed,steps]);

  const advance = (clicked: boolean) => {
    if (last) { latest.current.exit(); return; }
    moveFocus.current = !clicked;
    setActive(undefined);
    if (clicked) {
      if (id === "home") setFollowed("search");
      if (active?.step === archiveSteps[0]) setFollowed("archive");
    }
    setIndex(index + 1);
  };
  useLayoutEffect(() => {
    if (!active || !panel.current || !mask.current) return;
    const {node, host, step} = active;
    const box = panel.current;
    const layer = mask.current;
    const stop = () => latest.current.exit();
    const scopeRoot = node.getRootNode();
    const modal = host !== document.body;
    const rail = modal ? null : document.querySelector(".sidebar");
    if (modal && layer.showPopover) layer.showPopover();
    const controller = new AbortController();
    const options = { capture:true, signal: controller.signal };
    const containers: {el:Element; x:boolean; y:boolean}[] = [];
    for (let el = node.parentElement; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      const x = style.overflowX !== "visible", y = style.overflowY !== "visible";
      if (x || y) containers.push({el,x,y});
    }
    let shown = false, frame = 0;
    const position = () => {
      frame = 0;
      if (!node.isConnected || !node.getClientRects().length || node.closest("[hidden],[inert]")) return stop();
      const view = { left:0, top:0, width:document.documentElement.clientWidth, height:document.documentElement.clientHeight };
      let rect: Rect | null = clipRect(node.getBoundingClientRect(), view);
      for (const {el,x,y} of containers) {
        if (!rect) break;
        rect = clipRect(rect, el.getBoundingClientRect(), x, y);
      }
      if (!rect) return stop();
      const layout = placeGuide(rect, {width:box.offsetWidth,height:box.offsetHeight}, view, id === "cloud",
        rail?.getBoundingClientRect().right ?? 0);
      box.style.left = layout.left+"px";
      box.style.top = layout.top+"px";
      box.dataset.side = layout.side;
      box.style.setProperty("--guide-arrow", layout.arrow+"px");
      const ring = layer.firstElementChild as HTMLElement;
      Object.assign(ring.style, {
        left:rect.left - 4+"px",top:rect.top - 4+"px",width:rect.width + 8+"px",height:rect.height + 8+"px",
      });
      if (!shown) {
        shown = true;
        layer.dataset.ready = "";
        markSeen(scope,id);
        if (moveFocus.current && !followed && !node.contains(document.activeElement)) {
          box.querySelector<HTMLButtonElement>(".coach-advance")?.focus({preventScroll:true});
        }
      }
    };
    const sync = () => { if (!frame) frame = requestAnimationFrame(position); };
    const modalChange = () => {
      const dialogs = activeDialog();
      if ((dialogs[dialogs.length-1] || document.body) !== host || !node.isConnected || host.hasAttribute("data-motion-closing")) stop();
      else sync();
    };
    const inTarget = (e: Event) => e.composedPath().includes(node);
    const interact = (e: Event) => {
      if (!inTarget(e) || e instanceof InputEvent && e.isComposing) return;
      advance(true);
    };
    const outside = (e: Event) => {
      if (!inTarget(e) && !e.composedPath().includes(box)) stop();
    };
    window.addEventListener("keydown", e => {
      if (e.key !== "Escape" || e.isComposing || e.repeat) return;
      e.preventDefault();
      e.stopPropagation();
      stop();
    }, options);
    window.addEventListener("pointerdown", outside, options);
    window.addEventListener(step.event, interact, options);
    if (step.event === "input") window.addEventListener("compositionend",interact,options);
    window.addEventListener("resize", sync, options);
    window.addEventListener("scroll", sync, options);
    if (scopeRoot instanceof ShadowRoot) scopeRoot.addEventListener("scroll",sync,options);
    const observer = new ResizeObserver(sync);
    observer.observe(node); observer.observe(box);
    for (const {el} of containers) observer.observe(el);
    const dialogs = new MutationObserver(modalChange);
    dialogs.observe(document.body, {subtree:true,attributes:true,attributeFilter:["open","data-motion-closing"]});
    const aria = node.getAttribute("aria-describedby");
    if (scopeRoot === document) node.setAttribute("aria-describedby", [aria,hint].filter(Boolean).join(" "));
    // Small windows may put the first control below a nested scroll area.
    // Reveal it once, then respect the user's own scrolling.
    node.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    position();
    // Some controls are still translating as their surrounding surface opens.
    const timers = [120, 310, 560].map(delay => window.setTimeout(sync,delay));
    return () => {
      controller.abort();
      observer.disconnect(); dialogs.disconnect();
      timers.forEach(clearTimeout);
      if (frame) cancelAnimationFrame(frame);
      if (scopeRoot === document && node.getAttribute("aria-describedby")?.includes(hint)) {
        if (aria) node.setAttribute("aria-describedby",aria);
        else node.removeAttribute("aria-describedby");
      }
      if (modal && layer.matches(":popover-open")) layer.hidePopover();
    };
  }, [active, id, scope, hint, index, manual, followed]);
  if (!active) return null;
  const previous = index > 0 && !followed;
  return createPortal(<div key={index} ref={mask} className="menu-coach"
    popover={active.host === document.body ? undefined : "manual"} data-guide-id={id} data-step={index+1}>
    <div className="coach-ring" aria-hidden="true"/>
    <div ref={panel} className="coach-box" role="region" aria-label={t("메뉴 안내")}>
      <ArrowUp className="coach-arrow" aria-hidden="true" strokeWidth={2.6} size={22}/>
      <div className="coach-heading">
        <Compass size={16} aria-hidden="true"/>
        <strong>{active.title}</strong>
        {steps.length > 1 && <span>{index + 1} / {steps.length}</span>}
        <button className="coach-close" type="button" title={t("건너뛰기") + " (Esc)"} onClick={props.exit}>
          {t("건너뛰기")}
        </button>
      </div>
      <p id={hint} role="status" aria-live="polite" aria-atomic="true">{phrase(active.step.text,language)}</p>
      {!manual && id === "home" && !index && (
        <div className="coach-replay"><kbd>F1</kbd>{t("어느 메뉴에서든 안내 다시 보기")}</div>
      )}
      <div className="coach-foot">
        {manual
          ? <button type="button" className="coach-secondary" onClick={() => { props.exit(); props.examples(); }}>{t("예제로 익히기")}</button>
          : <button type="button" className="coach-secondary" onClick={()=>setGuideEnabled(scope,false)}>
              <EyeOff size={13} aria-hidden="true"/>{t("모든 안내 끄기")}
            </button>}
        {previous && <button type="button" className="coach-back" aria-label={t("이전")} onClick={()=>{ moveFocus.current = true; setActive(undefined); setIndex(index-1); }}>
          <ArrowLeft size={16} aria-hidden="true"/>
        </button>}
        <button type="button" className="coach-advance" onClick={()=>advance(false)}>
          {last ? <>{t("마치기")}<Check size={15} aria-hidden="true"/></> : <>{t("다음")}<ArrowRight size={15} aria-hidden="true"/></>}
        </button>
      </div>
    </div>
  </div>,active.host);
}
