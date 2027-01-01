import { landing, staggerAt, type Arrival } from "./motionGeometry";
import type { Page } from "./types";

// Animate independent surfaces, never the page or a second copy of a form.
// Each selector group is a layer in the reading order. The first match owns
// its subtree. Opting a table into row motion excludes its container.
type Part = readonly [selector:string, kind:Arrival, limit?:number];
const schedule:Part[] = [
  [".event-view-toolbar,.event-status-filters", "tool"],
  [".event-row-box,.event-no-matches,.list-panel .empty,.course-event-group > summary","line",6],
];
const recipes:Record<Page,readonly Part[]> = {
  home: [
    [".home-lead,.home-start-stats", "sheet"],
    [".garden-panel,.garden-water,.plan-widgets,.home-collection-column,.upcoming-panel", "pane"],
  ],
  calendar: [
    [".calendar-toolbar", "tool"],
    [".weekday-row,.calendar-week,.day-detail,.week-agenda,.calendar-agenda", "line",7],
    [".calendar-panel", "pane"],
  ],
  deadlines: [
    [".deadline-filters", "tool"],
    [".af-load,.deadline-group,.deadline-empty,.deadline-list > .empty","pane",5],
  ],
  timetable: [
    [".week-headers,.timetable-tools", "tool"],
    [".week-column,.timetable-list > article,.timetable-tray", "line",7],
    [".timetable-panel", "pane"],
  ],
  checklist: [
    [".checklist-top,.check-groups,.checklist-tools","tool"],
    [".checklist-table tbody tr,.checklist-panel .empty", "line",5],
  ],
  assignments:schedule,
  videos:schedule,
  courses:[[".overview-tools","tool"],[".overview-card,.deadline-grid .empty,.af-empty","sheet"]],
  study:[
    [".focus-card,.focus-side > .glass","sheet"],
    [".study-history .glass,.study-record,.study-log,.study-page > .glass","pane"],
  ],
  planner:[
    [".agenda-list,.agenda-actual,.agenda-reflection,.agenda-links,.memo-board","sheet"],
    [".planner-content .plan-panel,.planner-content .glass,.plan-widget","pane"],
  ],
  practice:[[".exam-library,.exam-detail,.exam-workspace > section,.exam-card","sheet"]],
  research:[
    [".lab-tabs,.lab-bar","tool"],
    [".lab-shell .glass,.kn-files,.kn-workspace,.lab-card,.lab-empty","pane"],
  ],
  orchard:[
    [".focus-game-field","sheet"],
    [".focus-game-hud > :not([hidden]),.orchard-milestones","pane",5],
  ],
  "orchard-home":[
    [".home-room-tabs","tool"],
    [".home-gallery,.home-collection-column,.home-map,.home-grid > section","sheet"],
  ],
  grades:[
    [".grades-toolbar","tool"],[".grade-summary article","sheet",4],
    [".grades-form,.grade-savebar","pane"],
  ],
  attendance:[
    [".learning-toolbar","tool"],[".attendance-summary > *","sheet",5],[".attendance-report","pane"],
  ],
  diary:[[".journal-sidebar,.journal-paper,.journal-empty","sheet"]],
  ledger:[[".ledger-tabs","tool"],[".lg-board > section,.wp-summary,.wp-layout > section,.wp-intro","sheet",5]],
  settings:[[".settings-categories","tool"],[".settings-panel,.settings-group > section","pane"]],
  "my-page":[[".my-page-account,.my-page-fruit","sheet"],[".my-page-links > button,.my-page > section","pane"]],
};
const fallback:Part[]=[
  [".glass,.page-top,.home-grid,.co-landing,.co-title,.co-hello,.co-bar,.tools-grid > *,"+
   ".scholar-toolbar,.tabs,.grade-table,.planner-tabs,.lab-line,.lab-section,.lab-tabs,.study-section,"+
   ".agenda-row,.plan-widget,.timetable-layout,.home-gallery,.home-collection-column,.home-lead,.empty","pane"],
];
const still="dialog,[hidden],[inert],.security-app-lock,.practice-running,.practice-countdown,"+
  ".gn,.lr-stage,.graduation-film,.memory-theatre,[contenteditable=true],.toast,.focus-dock,"+
  ".workspace-wait,.skeleton,.page-loading,.orchard-loading";

export function deskMotion(pane:HTMLElement,key:string,area:DOMRect,backward:boolean,slim=false,inside?:HTMLElement){
  const active=pane.dataset.page;
  if (active && active!==key && key!=="restore") return [];
  if (pane.matches("dialog") || pane.querySelector(".gn,.lr-stage,.graduation-film,.memory-theatre,.practice-running,.practice-countdown")) return [];
  const type=active || key;
  const recipe=Object.hasOwn(recipes,type)?recipes[type as Page]:undefined;
  const found:{el:HTMLElement;kind:Arrival;rect:DOMRect;start:number}[]=[];
  const cap=slim?3:inside?5:8;
  function gather(parts:readonly Part[]){
    for(const [selector,kind,limit=cap] of parts){
      if (found.length>=cap) return;
      let accepted=0;
      for(const el of pane.querySelectorAll<HTMLElement>(selector)){
        if (found.length>=cap) return;
        if (accepted>=limit) break;
        if (el.closest(still)||el.contains(inside??null)||el.contains(document.activeElement)||
          found.some(f=>f.el.contains(el)||el.contains(f.el)))continue;
        const r=el.getBoundingClientRect();
        // Schedule rows are in document order. Reading the rest forces
        // layout for the content-visibility skipped part of long lists.
        if (parts === schedule && kind==="line" && r.top>=area.bottom && r.height>0) break;
        if (!r.width || !r.height || r.width<50 || r.height<24 ||
            r.top>=area.bottom-6 || r.bottom<=area.top+6 || r.right<=area.left || r.left>=area.right) continue;
        if (r.height>area.height*1.6)continue;
        const style=getComputedStyle(el);
        if (style.visibility==="hidden")continue;
        // Finish reading styles before starting any animations.
        found.push({el,kind,rect:r,start:Number(style.opacity)});accepted++;
      }
    }
  }
  const hudTab = inside?.closest(".hud-switch");
  if (hudTab) {
    // Only the panel below the tabs changed. Keep the field and the profile still.
    gather([[".focus-game-hud > :not(.orchard-profile-card,.hud-switch,[hidden])","pane"]]);
  } else {
    if (recipe) gather(recipe);
    if (found.length<2) gather(fallback);
  }
  if (!found.length && !active) gather([[":scope > :is(section,header,aside,nav,article,.co-content,.toolbar,.panel)","pane"]]);
  // Neighbours on the same shelf arrive left to right. This also accounts
  // for a card reflowing below a sibling on a compact window.
  found.sort((a,b)=>Math.abs(a.rect.top-b.rect.top)<16 ? a.rect.left-b.rect.left : a.rect.top-b.rect.top);
  return found.map(({el,rect,kind,start},i)=>{
    // Pointerdown cancels the entrance. Moving a newly selected panel at
    // that instant can put a different control under the matching pointerup.
    // The lounge artwork is anchored to the viewport. Moving its controls
    // during entry shifts the hit targets relative to the character.
    if (inside || el.closest(".focus-game-hud,.co-lounge")) {
      const fade = el.animate([{opacity:start*(slim ? .72:.36)}, {opacity:start}], {
        duration:slim?100:165, easing:"ease-out",
      });
      fade.id="calix:"+type+":"+kind+":"+i;
      return fade;
    }
    const pos=landing(kind,backward?-1:1,rect,slim);
    const offset=rect.height>area.height*.9?10:pos.y;
    const scale=pos.scale;
    const a=el.animate([
      {opacity:start*(slim ? .66:.03),scale:String(scale),translate:`${pos.x}px ${offset}px`,easing:"cubic-bezier(.18,.7,.24,1)"},
      {opacity:start,scale:String(pos.settle),translate:"0 0",offset:.73,easing:"cubic-bezier(.25,.02,.35,1)"},
      {opacity:start,scale:"1",translate:"0 0"},
    ],{
      delay:staggerAt(i,found.length,slim),
      duration:pos.duration,fill:"backwards",
    });
    a.id="calix:"+type+":"+kind+":"+i;
    return a;
  });
}
