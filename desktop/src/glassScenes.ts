import { deskMotion } from "./deskMotion";
import { sourcePose, type Bounds } from "./motionGeometry";

const still = ".gn,.memory-theatre,.graduation-film,.security-app-lock,.pin-keypad,.pin-dialog," +
  ".lr-stage,.lr-dialog,.lr-current,.practice-clock,.practice-running,.practice-countdown," +
  "[data-screen=world-end],[data-screen=genesis],[data-screen=return-route]";
const controls = "button,a[href],[role=button],[role=tab],[role=menuitem],[role=option],summary," +
  "[role=switch],[role=checkbox],input:is([type=checkbox],[type=radio],[type=submit]),[aria-haspopup]";
const tabs = "[role=tab],.settings-categories button,.section-tabs button,.study-view-switch button," +
  ".hud-switch button,.co-bar button,.plan-tabs button,.exam-tabs button,.planner-tabs button," +
  ".studio-tabs button,.lab-tabs button,.home-room-tabs button,#desk-tabs button";
const blocked = "[data-reduce-motion],[data-no-motion],[data-performance=low],[data-public]";
const noMotion = "(prefers-reduced-motion: reduce), (forced-colors: active), print";
const enabled = () => !document.hidden && document.documentElement.hasAttribute("data-glass-look") &&
  !document.documentElement.matches(blocked) && !matchMedia(noMotion).matches;
const balanced = () => document.documentElement.matches("[data-performance=balanced],[data-conserve]");
const surfaces=new WeakMap<HTMLElement,()=>void>();
const clips=new Set<Animation>();
function track(a:Animation){
  clips.add(a);
  const done=()=>clips.delete(a);
  void a.finished.then(done,done);
  return a;
}
function cancelAll(){
  clips.forEach(a=>a.cancel());
  clips.clear();
}
function topSurface() {
  return Array.from(document.querySelectorAll<HTMLElement>("dialog[open]")).at(-1) ||
    document.querySelector<HTMLElement>(".co-viewport, .scholar-frame[open]") ||
    document.querySelector<HTMLElement>(".workspace > main") || document.body;
}
function viewport(el:HTMLElement){
  return el === document.body ? new DOMRect(0,0,innerWidth,innerHeight):el.getBoundingClientRect();
}

// One pass, tied to a navigation, not to a clock tick or editor update.
// The old page stays available until React actually commits the destination.
export function entrance(pane:HTMLElement|null,key:string,back=false,inside?:HTMLElement){
  if(!pane || !enabled() || pane.closest(still))return;
  surfaces.get(pane)?.();
  const work = new AbortController();
  let observer:MutationObserver|undefined, expiry:number|undefined;
  let beforePaint:ResizeObserver|undefined;
  const animations:Animation[]=[];
  const off=()=>{
    work.abort();
    observer?.disconnect();
    beforePaint?.disconnect();
    window.clearTimeout(expiry);
    for(const a of animations)a.cancel();
    if(surfaces.get(pane)===off)surfaces.delete(pane);
  };
  surfaces.set(pane,off);
  const show=()=>{
    if (work.signal.aborted || !pane.isConnected || !enabled())return off();
    if (pane.closest("#root[inert]") && document.getElementById("calix-startup")) {
      document.addEventListener("calix:startup-interactive",show,{once:true,signal:work.signal});
      return;
    }
    if(pane.closest("[inert],[hidden],"+still)||pane.querySelector(".security-app-lock,.practice-running,.practice-countdown"))return off();
    // Match the blocking placeholders in page-loading.css without forcing a
    // style/layout pass on each mutation. A background refresh is not a route.
    const waiting=(pane.matches(".workspace > main") && !pane.querySelector("dialog[open]") &&
      pane.querySelector(":scope > .home-page .home-start .plan-placeholder,:scope > .lab-shell > .page-loading,"+
        ":scope > .grades-page > [data-page-loading=true],.attendance-summary[data-page-loading=true]:not([hidden] *),"+
        ":scope > .practice-page[data-page-loading=true]:not([hidden]),"+
        ":scope > .planner-page > .planner-content > :is(.plan-placeholder,[data-page-loading=true]),"+
        ":scope > .planner-page .memo-grid[data-first-load]")) ||
      pane.querySelector(":scope > .page-loading,:scope > .co-busy,:scope > .home-page-loading,"+
        ":scope > .orchard-home-page > .home-page-loading,:scope > .orchard-home-page > .home-layout > .orchard-loading,"+
        ":scope > .orchard-page .orchard-loading,:scope > .orchard-page .focus-game-field:has(.skeleton)");
    if(waiting){
      if(!observer){
        observer=new MutationObserver(show);
        observer.observe(pane,{subtree:true,childList:true,attributes:true,
          attributeFilter:["data-page-loading","data-first-load","open","data-navigating","hidden"]});
        expiry=window.setTimeout(off,2300);
      }
      return;
    }
    observer?.disconnect();window.clearTimeout(expiry);
    // The initial ResizeObserver delivery is after layout, before paint. Let
    // the navigation commit finish before reading dozens of card rectangles.
    if (!inside && key!=="restore" && pane.matches(".workspace > main") && typeof ResizeObserver!=="undefined") {
      beforePaint=new ResizeObserver(()=>{
        beforePaint?.disconnect();
        if (work.signal.aborted || !pane.isConnected || !enabled() ||
            pane.closest("[inert],[hidden]") || pane.dataset.page!==key) return off();
        animate();
      });
      beforePaint.observe(pane);
      return;
    }
    animate();
  };
  const animate=()=>{
    const b=viewport(pane);
    if(!b.width||!b.height)return off();
    animations.push(...deskMotion(pane,key,b,back||pane.dataset.pageFlow==="backward",balanced(),inside).map(track));
    if(!animations.length && key==="restore" && pane!==document.body && !pane.matches("dialog")){
      const a=pane.animate([{opacity:.4,scale:".945",translate:"0 22px"},{opacity:1,scale:"1",translate:"0 0"}],
        {duration:265,easing:"cubic-bezier(.2,.87,.24,1)"});
      a.id="calix:restore";animations.push(track(a));
    }
    if(!animations.length)return off();
    const opts={signal:work.signal,capture:true,passive:true};
    pane.addEventListener("pointerdown",off,opts);
    pane.addEventListener("keydown",off,opts);
    pane.addEventListener("wheel",off,opts);
    pane.addEventListener("touchstart",off,opts);
    void Promise.allSettled(animations.map(a=>a.finished)).then(off);
  };
  // Layout effects / MutationObserver callbacks both run before paint. A
  // deferred frame here would show the full-size page for one frame first.
  show();
  return off;
}

type Origin={control:WeakRef<HTMLElement>;box:Bounds;at:number};
let lastSource:Origin|undefined;
const origins=new WeakMap<HTMLElement,Origin>();
const openers=new WeakMap<HTMLElement,Animation>();
const exempt=still+",.onboarding,.academic-setup,.cloud-setup-dialog,.focus-theater,.focus-game,"+
  ".graduation-experience,.scholar-frame,.practice-full,.privacy-password,.security-modal,.event-drawer";
function freshOrigin(target:HTMLElement){
  if (!lastSource || performance.now()-lastSource.at>920)return;
  const el=lastSource.control.deref();
  if(el&&!target.contains(el))return lastSource;
}
function anchor(el:HTMLElement,opening:boolean){
  const origin=origins.get(el);
  const control=origin?.control.deref();
  if(!origin||!control)return;
  if(opening)return origin.box;
  if(!control.isConnected)return;
  const b=control.getBoundingClientRect();
  if(b.width && b.height && b.bottom>0 && b.top<innerHeight && b.left<innerWidth && b.right>0) return b;
}

// The source stores geometry only. Closing can reverse an unfinished arrival
// without taking a screenshot or duplicating the contents of a dialog.
export function presentSurface(el:HTMLElement,compact=false) {
  if(!enabled() || el.closest(exempt) || openers.has(el) || !el.isConnected)return;
  const rect=el.getBoundingClientRect();
  if(rect.width<30||rect.height<20)return;
  const origin=freshOrigin(el);
  if(origin) origins.set(el,origin);
  else origins.delete(el);
  const pose=sourcePose(rect,anchor(el,true),compact);
  const slim=balanced();
  const a=el.animate([
    {opacity:.045,scale:slim?".978":String(pose.scale),translate:slim?"0 5px":`${pose.x}px ${pose.y}px`,easing:"cubic-bezier(.17,.8,.25,1)"},
    {opacity:1,scale:compact||slim?"1":"1.009",translate:"0 0",offset:.76,easing:"ease-out"},
    {opacity:1,scale:"1",translate:"0 0"},
  ],{duration:compact?135:slim?170:326});
  a.id=compact?"calix:popup":"calix:open";
  openers.set(el,track(a));
  const release=()=>{if(openers.get(el)===a)openers.delete(el)};
  void a.finished.then(release,release);
}

export function exitSurface(el:HTMLElement) {
  if(!enabled()||el.closest(exempt))return;
  const style=getComputedStyle(el);
  const from={opacity:style.opacity,scale:style.scale,translate:style.translate};
  openers.get(el)?.cancel();
  const pose=sourcePose(el.getBoundingClientRect(),anchor(el,false));
  const slim=balanced();
  // The owner commits the close. Don't cancel this on resize/visibility
  // changes, which could otherwise leave a closing dialog inert.
  const a=el.animate([from,{
    opacity:0,scale:slim?".99":String(pose.scale),
    translate:slim?"0 4px":`${pose.x}px ${pose.y}px`,
  }],{duration:slim?124:183,easing:"cubic-bezier(.37,.02,.75,.42)",fill:"forwards"});
  a.id="calix:close";
  return a;
}

function control(event:Event){
  const el=event.composedPath().find((v):v is HTMLElement=>v instanceof HTMLElement && v.matches(controls));
  if (el && !el.matches(":disabled,[aria-disabled=true]") &&
      !el.closest(still+",[inert],[hidden],[contenteditable=true],.window-controls,.winctl,.win,#pages,.textLayer")) return el;
}
function trigger(e:MouseEvent){
  if(!enabled()||e.button!==0)return;
  const el=control(e);
  if(!el){lastSource=undefined;return}
  const box=el.getBoundingClientRect();
  if(!box.width||!box.height)return;
  lastSource={control:new WeakRef(el),box,at:performance.now()};
  if (!el.matches(tabs) || el.matches(".selected,.active,[aria-selected=true],[aria-pressed=true]"))return;
  const pane=el.closest<HTMLElement>("main[data-page]");
  if(!pane)return;
  const id=pane.dataset.page;
  const buttons=Array.from(el.parentElement?.querySelectorAll("button")??[]);
  const current=buttons.findIndex(t=>t.matches(".selected,.active,[aria-selected=true],[aria-pressed=true]"));
  const back=buttons.findIndex(t=>t===el)<current;
  requestAnimationFrame(()=>{
    if(!el.isConnected||id!==pane.dataset.page||!id||!enabled()||
      !el.matches(".selected,.active,[aria-selected=true],[aria-pressed=true],[aria-current=true]"))return;
    entrance(pane,id,back,el);
  });
}

function dialogEffect(e:Event){
  const el=e.composedPath()[0];
  if (!(el instanceof HTMLElement)||!enabled()||el.closest(exempt))return;
  if ((e as ToggleEvent).newState!=="open"){
    openers.get(el)?.cancel();openers.delete(el);return;
  }
  if(el.matches("details[open]")){
    // Starting the first animation invalidates layout for later siblings.
    const children=Array.from(el.querySelectorAll<HTMLElement>(":scope > :not(summary)")).slice(0,5);
    const visible=children.map(c=>!c.matches("script,style,dialog,[hidden]") && c.offsetHeight>0);
    for (const [i,c] of children.entries()) {
      if(!visible[i])continue;
      const a=c.animate([{opacity:.24,translate:"0 -8px"},{opacity:1,translate:"0 0"}],
        {duration:172,delay:i*26,fill:"backwards",easing:"cubic-bezier(.2,.78,.22,1)"});
      a.id="calix:expand";track(a);
    }
  }else if(el.matches("[popover]:popover-open"))presentSurface(el,true);
  else if(el.matches("dialog[open]:not(.modal)"))presentSurface(el);
}

// Kept as a public entry point for the standalone reader's appearance bridge.
export function listenForLight(accessory=false){
  const all=new AbortController();
  const capture={capture:true,signal:all.signal};
  let lastWake=-1000;
  let off:(()=>void)|undefined;
  function wake(){
    const now=performance.now();
    if (!enabled()||now-lastWake<360)return;
    lastWake=now;off?.();off=entrance(topSurface(),"restore");
  }
  function shut(){
    off?.();
    lastSource=undefined;
    cancelAll();
  }
  const pref=matchMedia(noMotion);
  pref.addEventListener("change",()=>{if(pref.matches)shut()},capture);
  document.addEventListener("click",trigger,capture);
  document.addEventListener("toggle",dialogEffect,capture);
  document.addEventListener("visibilitychange",()=>document.hidden?shut():wake(),capture);
  window.addEventListener("pagehide",shut,capture);
  window.addEventListener("beforeprint",shut,capture);
  window.addEventListener("calix:revealed",wake,capture);
  window.addEventListener("calix:concealed",shut,capture);
  window.addEventListener("resize",cancelAll,capture);
  if(accessory)wake();
  return ()=>{all.abort();shut()};
}

// Only in-app controls wait for departure. OS shortcuts always act at once.
let leaving=false;
export async function leaveWindow(action:()=>Promise<void>){
  if(leaving)return;
  if(!enabled()||balanced()||document.querySelector(".security-app-lock,dialog[open]"))return action();
  const pane=topSurface();
  if(!pane.animate)return action();
  leaving=true;
  let anim:Animation|undefined;
  try{
    surfaces.get(pane)?.();
    anim=pane.animate([
      {opacity:1,scale:"1",translate:"0 0"},
      {opacity:.16,scale:".87",translate:"0 42px"},
    ],{duration:132,fill:"forwards",easing:"cubic-bezier(.36,0,.74,.31)"});
    anim.id="calix:minimize";
    await Promise.race([anim.finished.catch(()=>{}),new Promise(resolve=>window.setTimeout(resolve,154))]);
    await action();
  }finally{anim?.cancel();leaving=false}
}
