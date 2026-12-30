import {
  createContext, useContext, useRef, useState, useLayoutEffect, useCallback,
  type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { X, GripVertical } from "lucide-react";
import { t, useLanguage } from "./i18n";
import { motionReduced } from "./motion";
import { nextWidth, readWidth, rowTarget, smallestDrawer, splitLayout, splitKey, type Visit } from "./scheduleRules";

export type Guard = { visit: (go: Visit) => void; close: Visit };
type Origin = { item: string; anchor: HTMLElement | null; order: string[]; scope: string };
const rowSelector = "button[data-event-row]";
const entrySelector = ".calendar-event[data-event-key]";
function visible(list: HTMLElement, selector: string) {
  return [...list.querySelectorAll<HTMLElement>(selector)].filter(el=>el.getClientRects().length);
}

function reveal(list: HTMLElement, el: HTMLElement) {
  const rect = el.getBoundingClientRect(), viewport = list.getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(list).scrollPaddingTop) || 0;
  if (rect.top < viewport.top + inset + 2 || rect.bottom > viewport.bottom - 3)
    el.scrollIntoView({block:"nearest", inline:"nearest",behavior:"instant"});
}

function focusBack(main: HTMLElement | null, origin: Origin) {
  if (!main?.isConnected || document.querySelector("dialog:modal")) return;
  const candidates = visible(main, origin.scope);
  const key = rowTarget(origin.order, origin.item, new Set(candidates.map(el=>el.dataset.eventKey!)));
  const button = origin.anchor?.isConnected && origin.anchor.dataset.eventKey === origin.item &&
    origin.anchor.getClientRects().length ? origin.anchor : candidates.find(el=>el.dataset.eventKey===key);
  const target = button ?? main.querySelector<HTMLElement>(".page-heading h1, h1");
  if (!target) return;
  if (!button) target.tabIndex = -1;
  target.focus({preventScroll:true});
  reveal(main,target);
}

export function useScheduleSelection(main: RefObject<HTMLElement|null>, selected: string | null,
  setSelected: (id: string | null)=>void, beta: boolean) {
  const [fromList, setFromList] = useState(false);
  const guard = useRef<Guard | null>(null);
  const origin = useRef<Origin | null>(null);
  const returning = useRef<{main: HTMLElement; page?: string; to: Origin} | null>(null);
  const activeKey = useRef(selected);
  activeKey.current = selected;
  const [outside, setOutside] = useState(false);
  const active = !!selected && fromList && beta;
  const visit = useCallback((go: Visit)=>{
    if (guard.current) guard.current.visit(go);
    else go();
  },[]);
  const select = useCallback((id: string, button?: HTMLElement | null, open?: Visit)=>{
    const list=main.current;
    const anchor = button ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const scope = anchor?.matches(entrySelector) ? entrySelector : rowSelector;
    if (active && id === selected) {
      document.querySelector<HTMLElement>(".event-drawer .event-desk-body")?.focus({preventScroll:true});
      return;
    }
    visit(()=>{
      returning.current = null;
      origin.current = beta && list ? {item:id, anchor, scope,
        order:visible(list,scope).map(el=>el.dataset.eventKey!)} : null;
      setFromList(beta);
      setOutside(false);
      open?.();
      setSelected(id);
    });
  },[active,selected,visit,beta,main,setSelected]);
  const modal = useCallback((id:string)=>{
    visit(()=>{
      setFromList(false);
      returning.current = null;
      origin.current = null;
      setOutside(false);
      setSelected(id);
    });
  },[setSelected, visit]);
  const close=useCallback((key?: string)=>{
    if (key && activeKey.current !== key) return;
    const list = main.current, to = origin.current;
    returning.current = list && to ? {main:list, page:list.dataset.page, to} : null;
    origin.current=null;
    setFromList(false);
    setSelected(null);
    setOutside(false);
  },[setSelected,main]);
  // A leave animation can resolve before React commits the update. Wait for
  // the form's layout cleanup (and for its resize observer to disconnect).
  useLayoutEffect(()=>{
    if (selected !== null) return;
    setFromList(false);
    setOutside(false);
    origin.current = null;
    const back=returning.current;
    returning.current=null;
    if(back && back.main === main.current && back.page===back.main.dataset.page)
      focusBack(back.main,back.to);
  },[selected,main]);
  return {active, outside, guard, close, modal, visit,
    scope:{selected:active ? selected : null, select, setOutside, visit, close}};
}

type ListScope = ReturnType<typeof useScheduleSelection>["scope"];
export const ScheduleScope=createContext<ListScope | null>(null);
export function useVisibleSelection(ids: readonly {key:string}[]) {
  const scope=useContext(ScheduleScope);
  const hidden = !!scope?.selected && !ids.some(e=>e.key===scope.selected);
  const set=scope?.setOutside;
  useLayoutEffect(()=>{set?.(hidden);},[set,hidden]);
  return scope;
}

export function arrowRow(event: KeyboardEvent<HTMLElement>, row: HTMLButtonElement, turnPage: (step:number)=>boolean) {
  if (event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.altKey ||
    event.shiftKey || event.metaKey || !["ArrowUp","ArrowDown"].includes(event.key)) return;
  const main=row.closest("main");
  if (!main || !row.matches(rowSelector)) return;
  event.preventDefault();
  const step=event.key==="ArrowUp"?-1:1;
  const table = row.closest<HTMLElement>(".event-table")!;
  const rows = visible(table,rowSelector);
  const neighbor = rows[rows.indexOf(row)+step];
  if (!neighbor && turnPage(step)) return;
  const group = visible(main,rowSelector);
  const target=neighbor ?? group[group.indexOf(row)+step];
  if (target) {target.focus({preventScroll:true});reveal(main,target);}
}

export function useStickyFilters() {
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const bar=ref.current, list=bar?.closest("main");
    if (!bar || !list) return;
    let tick = 0;
    const update=()=>{
      tick=0;
      bar.toggleAttribute("data-stuck",bar.getBoundingClientRect().top<=list.getBoundingClientRect().top+1);
    };
    // Keep the pre-resize scroll offset when it still fits. If the toolbar
    // wraps, slide only as far as needed. Never undo a user's list scroll.
    let view: { row: HTMLElement; top: number } | undefined;
    const release=()=>{ view=undefined; };
    // Read the final, untransformed dimensions in one pass. The filter can
    // still be animating at this point, so measuring its scaled rectangle as
    // its layout height used to leave the first row under the sticky header.
    const resize=()=>{
      const tools=bar.offsetHeight, inset=getComputedStyle(list).paddingTop;
      const area=list.getBoundingClientRect();
      const stuck=bar.getBoundingClientRect().top<=area.top+1;
      const row=list.querySelector<HTMLElement>("[data-event-row][aria-current=true]");
      let restore:number|undefined;
      if (!row) release();
      else if (document.querySelector('.event-drawer[data-dock="fixed"]:focus-within')) {
        const y=list.scrollTop, b=row.getBoundingClientRect();
        if (row!==view?.row) view={row,top:y};
        const bottom=y+b.bottom-area.bottom+3, top=y+b.top-area.top-tools-7;
        const next=Math.max(0,Math.min(top,Math.max(bottom,view.top)));
        if (Math.abs(next-y)>.5) restore=next;
      }
      // These lengths affect one element each, not every row in the list.
      list.style.scrollPaddingTop=(tools+7)+"px";
      bar.style.top="-"+inset;
      bar.toggleAttribute("data-stuck",stuck);
      if (restore!==undefined) list.scrollTop=restore;
    };
    const changes=["wheel","pointerdown","keydown","touchstart"];
    for(const type of changes) list.addEventListener(type,release,{passive:true});
    const track=()=>{if(!tick)tick=requestAnimationFrame(update);};
    const observer=new ResizeObserver(resize);
    observer.observe(bar);
    observer.observe(list);
    list.addEventListener("scroll",track,{passive:true});
    return ()=>{
      observer.disconnect();
      for(const type of changes) list.removeEventListener(type,release);
      list.removeEventListener("scroll",track);
      cancelAnimationFrame(tick);
      list.style.removeProperty("scroll-padding-top");
      bar.style.removeProperty("top");
    };
  },[]);
  return ref;
}

function storedWidth() {
  try {return readWidth(localStorage.getItem(splitKey));} catch {return undefined;}
}

function measure(main: HTMLElement, requested?: number) {
  const cs = getComputedStyle(main);
  const room=main.parentElement!.clientWidth - (main.offsetWidth-main.clientWidth) -
    parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const b = main.getBoundingClientRect();
  return { ...splitLayout(room,innerWidth,requested), top:b.top, height:b.height };
}

// Keep the same dialog, form and DOM nodes across narrow and wide layouts.
// Only the native dialog's top-layer mode changes. Do not key this by width.
export function ScheduleDrawer({main, children, badge, onClose, beforeClose}:{
  main: HTMLElement; children: ReactNode; badge: ReactNode; onClose: Visit; beforeClose:()=>boolean;
}) {
  const rtl=useLanguage()==="ar";
  const panel=useRef<HTMLDialogElement>(null);
  const [startWidth] = useState(storedWidth);
  const previous=useRef(startWidth);
  const drag=useRef<{id:number; x:number; start:number; width:number} | null>(null);
  const [box,setBox]=useState(()=>measure(main,previous.current));
  const closed=useRef(false);
  const closing=useRef<Animation | null>(null);
  const latest=useRef(onClose);
  latest.current=onClose;
  const {pinned, width, max}=box;
  const refresh=useCallback((want: number|undefined)=>{
    const next=measure(main,want);
    setBox(b=>b.width===next.width && b.max===next.max && b.pinned===next.pinned &&
      b.top===next.top && b.height===next.height ? b:next);
    return next;
  },[main]);
  useLayoutEffect(()=>{
    const pick=()=>{
      const next=refresh(drag.current?.width ?? previous.current);
      if (!next.pinned) drag.current=null;
    };
    const ro=new ResizeObserver(pick);
    ro.observe(main.parentElement!);
    ro.observe(main);
    window.addEventListener("resize",pick);
    pick();
    return ()=>{ro.disconnect();window.removeEventListener("resize",pick);};
  },[main,refresh]);
  useLayoutEffect(()=>{
    if (!pinned) return;
    main.style.setProperty("--event-pane-width",width+"px");
    return ()=>{main.style.removeProperty("--event-pane-width");};
  },[main,pinned,width]);

  useLayoutEffect(()=>{
    const el=panel.current!;
    const ending=()=>{
      closed.current=true;
      closing.current?.cancel();
      if (el.open) el.close();
    };
    closed.current=false;
    return ending;
  },[]);
  useLayoutEffect(()=>{
    const el=panel.current!;
    if (el.open && el.matches(":modal")===!pinned) return;
    const active = document.activeElement;
    const restore=active instanceof HTMLElement && el.contains(active) ? active : null;
    const field=restore instanceof HTMLTextAreaElement || (restore instanceof HTMLInputElement && restore.type==="text") ? restore : null;
    const caret=field && {begin:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection};
    const body = el.querySelector<HTMLElement>(".event-desk-body");
    const scroll=body?.scrollTop ?? 0, left=main.scrollTop;
    const reopening=el.open;
    if (reopening) el.close();
    if (pinned) el.show(); else el.showModal();
    const target=restore ?? el.querySelector<HTMLElement>('[data-event-heading]') ?? el;
    target.focus({preventScroll:true});
    if (field && caret) field.setSelectionRange(caret.begin,caret.end,caret.direction || undefined);
    if (body) body.scrollTop=scroll;
    main.scrollTop=left;
    if (!reopening && !motionReduced()) el.animate([
      {opacity:.3,translate:rtl?"-24px 0":"24px 0"},{opacity:1,translate:"0 0"},
    ],{duration:185,easing:"cubic-bezier(.2,.82,.28,1)"});
  },[pinned,main,rtl]);
  const resize=(want:number|undefined)=>{
    const next=refresh(want);
    if (!next.pinned) return;
    previous.current=want===undefined ? undefined : next.width;
    try {
      if (want===undefined) localStorage.removeItem(splitKey);
      else localStorage.setItem(splitKey,String(next.width));
    } catch { /* Keep in memory for this view. */ }
  };
  const endDrag=(event: PointerEvent<HTMLElement>)=>{
    if (!drag.current || event.pointerId!==drag.current.id) return;
    const value=drag.current.width;
    drag.current=null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (event.type==="pointerup" && pinned) resize(value);
    else refresh(previous.current);
  };
  function requestClose() {
    const el=panel.current;
    if (!el || closing.current || !beforeClose()) return;
    if (motionReduced()) {onClose();return;}
    const animation=el.animate([{opacity:1,translate:"0 0"},{opacity:.08,translate:rtl?"-24px 0":"24px 0"}],
      {duration:165,easing:"ease-in",fill:"forwards"});
    closing.current=animation;
    el.dataset.motionClosing="";
    void animation.finished.then(()=>{if(!closed.current)latest.current();},()=>{});
  }
  return createPortal(<dialog ref={panel} aria-label={t("상세 일정")} aria-modal={!pinned}
    className="event-drawer" data-dock={pinned?"fixed":"modal"}
    style={{"--event-width":width+"px","--event-top":box.top+"px","--event-height":box.height+"px"} as CSSProperties}
    onCancel={e=>{ e.preventDefault();e.stopPropagation();requestClose(); }}
    onKeyDown={e=>{
      if(e.defaultPrevented||e.nativeEvent.isComposing||e.repeat||e.altKey||e.shiftKey)return;
      if((e.ctrlKey||e.metaKey)&&["s","enter"].includes(e.key.toLowerCase())){
        e.preventDefault();const b=panel.current?.querySelector<HTMLButtonElement>("button[type=submit]");
        if(b&&!b.disabled)b.click();
      }
    }}>
      {pinned && <div role="separator" aria-orientation="vertical" aria-label={t("상세 창 너비")} tabIndex={0}
        aria-valuemin={smallestDrawer} aria-valuemax={max} aria-valuenow={width} className="event-grip"
        onDoubleClick={()=>resize(undefined)}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          e.preventDefault();e.currentTarget.focus({preventScroll:true});
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={id:e.pointerId,x:e.clientX,start:width,width};
        }}
        onPointerMove={e=>{
          const d=drag.current;if(!d||e.pointerId!==d.id)return;
          d.width=refresh(d.start+(d.x-e.clientX)*(rtl?-1:1)).width;
        }}
        onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
        onKeyDown={e=>{
          const value=nextWidth(width,e.key,max,rtl);
          if(value!==undefined){e.preventDefault();resize(value);}
        }}><GripVertical size={16} aria-hidden/></div>}
      <header>
        <h2 data-event-heading tabIndex={-1}>{t("상세 일정")}</h2>
        {badge}
        <button type="button" className="icon-button" aria-label={t("닫기")} aria-keyshortcuts="Escape" title={t("닫기")+" (Esc)"} onClick={requestClose}><X size={19}/></button>
      </header>
      {children}
  </dialog>,document.body);
}
