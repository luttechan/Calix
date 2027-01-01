import { TypedLine, type Typing } from "../companion/TypedLine";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, RefreshCw, Undo2, X } from "lucide-react";
import type { Drama, Playhead } from "./script";
import "./review.css";

type Script = NonNullable<Drama["review"]>;
type Props = { typing: Typing; story: Script; head: Playhead; update: (value: Playhead) => void;
  action: (name: "again" | "restore") => void;
  finish: () => void; auto: boolean; paused: boolean; onPause: () => void; };
type Tool = "fields" | "more" | "keys" | null;

// A single, scripted card. No Anki collection, sync, clipboard or scheduler calls.
export function ReviewScene({ typing, story, head, update, finish, auto, paused, action, onPause }: Props) {
  const [overlay, setOverlay] = useState<Tool>(null);
  const [choice, setChoice] = useState<number>();
  const [waiting, setWaiting] = useState(false);
  const [last, setLast] = useState<Playhead>();
  const root = useRef<HTMLDivElement>(null);
  const epilogue = head.round === story.rounds - 1;
  const speaking = epilogue && head.coda < story.coda.length;
  const text = speaking ? story.coda[head.coda] : "";
  const advance = () => {
    if (waiting || paused) return;
    if (overlay) { setOverlay(null); return; }
    if (choice !== undefined) { setChoice(undefined); return; }
    if (speaking && typing.writing.current?.finish()) return;
    if (speaking) update({...head, coda: head.coda + 1});
    else if (!head.face) update({...head, face: 1});
    else rate(2);
  };
  const rate = (index: number) => {
    if (paused || waiting || choice !== undefined || !head.face || speaking || overlay) return;
    if (index !== 0) { setChoice(index); return; }
    if (epilogue) { finish(); return; }
    action("again");
    setLast(head);
    setWaiting(true);
  };
  const undo = () => {
    setOverlay(null);
    if (choice !== undefined) { setChoice(undefined); return; }
    if (last || head.face || head.round > 0) action("restore");
    if (last) { setWaiting(false); update(last); setLast(undefined); }
    else if (head.face) update({...head, face: 0});
    else if (head.round > 0) update({...head, round: head.round - 1, coda: 0, face: 1});
  };
  const actions = useRef({advance, rate, undo, onPause, update});
  actions.current = {advance, rate, undo, onPause, update};
  useEffect(() => {
    root.current?.focus({preventScroll:true});
  }, [head.face, head.round, waiting, choice, overlay]);
  useEffect(() => {
    if (paused || overlay || choice !== undefined || (!waiting && !auto)) return;
    const ms = waiting ? 1550 : speaking ? Math.max(2100, Array.from(text).length * 200) :
      head.face ? head.round === 0 ? 8500 : 3800 : head.round === 0 ? 6200 : 2900;
    const timer = window.setTimeout(() => {
      if (waiting) {
        setWaiting(false);
        actions.current.update({...head, round:head.round + 1, face:0});
      } else if (speaking || !head.face) {
        if (speaking) typing.writing.current?.finish();
        actions.current.advance();
      }
      else actions.current.rate(0);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [waiting, head, paused, auto, speaking, text, overlay, choice, typing.writing]);
  useEffect(() => {
    if (paused) return;
    const press = (event: KeyboardEvent) => {
      if (event.altKey || event.isComposing || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key !== "z") return;
      const command = (event.ctrlKey || event.metaKey) && key === "z";
      const native = event.target instanceof Element && event.target.closest("button");
      if (native && (key === " " || key === "enter")) return;
      if (!command && ![" ", "enter", "escape", "e", "m", "1", "2", "3", "4", "arrowright"].includes(key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (command) actions.current.undo();
      else if (overlay) setOverlay(null);
      else if (choice !== undefined) setChoice(undefined);
      else if (key === "escape") actions.current.onPause();
      else if (key === "e") setOverlay("fields");
      else if (key === "m") setOverlay("more");
      else if (key.length === 1 && /[1-4]/.test(key)) actions.current.rate(Number(key) - 1);
      else actions.current.advance();
    };
    window.addEventListener("keydown",press,true);
    return () => window.removeEventListener("keydown",press,true);
  }, [paused, overlay, choice]);

  const show = Boolean(head.face && !speaking);
  const canUndo = Boolean(head.round || head.face || last);
  return <div className="gana-review" dir="ltr" lang="ko" tabIndex={-1} ref={root}
    onClick={e=>e.stopPropagation()} data-round={head.round + 1} data-face={show?"back":"front"}>
    <div className="gr-tools" aria-hidden="true">
      <span>덱</span><span>추가</span><span>탐색</span><span>통계</span>
      <span>동기화<RefreshCw size={14}/></span>
    </div>
    <section className="gr-note" aria-live="polite" onClick={() => {
      if (overlay) setOverlay(null);
      else if (!show || choice !== undefined) advance();
    }}>
      {choice !== undefined ? <div className="gr-other">
        <span>남은 카드가 없습니다.</span>
        <button type="button" onClick={undo}><Undo2 size={15}/>{story.grades[choice]} 취소</button>
      </div> : <>
        <div className="gr-question">{story.front}</div>
        {show && <><hr/>{story.back.map(line=><p key={line}>{line}</p>)}</>}
        {speaking && <button className="gr-voice" key={head.coda} type="button">
          <TypedLine {...typing} paused={typing.paused || !!overlay} text={text} speaker="player"/>
        </button>}
      </>}
    </section>
    <div className="gr-rack">
      <button type="button" className="gr-side" title="편집 (E)" onClick={()=>setOverlay("fields")}>편집</button>
      {choice !== undefined ? <button type="button" onClick={undo}>실행 취소</button>
      : show ? <div className="gr-grades">
        {story.grades.map((label, i)=><div key={label}>
          <span>{story.intervals[i]}</span>
          <button type="button" aria-keyshortcuts={String(i+1)} disabled={waiting}
            title={label + " (" + (i+1) + ")"} onClick={()=>rate(i)}>{label}</button>
        </div>)}
      </div> : <div className="gr-reveal">
        <div className="gr-counts">
          <span data-current={!head.round}>{head.round?0:1}</span> + <span data-current={Boolean(head.round)}>{head.round?1:0}</span> + <span>0</span>
        </div>
        <button type="button" aria-keyshortcuts="Space Enter" title="Space" onClick={advance}>{speaking?"계속":"답 보기"}</button>
      </div>}
      <button type="button" className="gr-side" aria-expanded={overlay==="more"}
        onClick={()=>setOverlay(overlay === "more" ? null : "more")} title="더보기 (M)">더보기 <ChevronDown size={12}/></button>
    </div>
    {overlay && <div className="gr-cover" onClick={()=>setOverlay(null)}>
      {overlay === "more" ? <div className="gr-list" onClick={e=>e.stopPropagation()}>
        <button type="button" disabled={!canUndo} onClick={undo}>실행 취소 <kbd>Ctrl+Z</kbd></button>
        <button type="button" onClick={()=>setOverlay("keys")}>단축키</button>
        <button type="button" onClick={()=>{setOverlay(null);onPause()}}>일시정지 <kbd>Esc</kbd></button>
      </div> :
      <section role="dialog" aria-label={overlay==="fields"?"카드":"단축키"} onClick={e=>e.stopPropagation()}>
        <header><b>{overlay==="fields"?"카드 (읽기 전용)":"단축키"}</b>
          <button type="button" onClick={()=>setOverlay(null)} aria-label="닫기"><X size={16}/></button></header>
        {overlay==="fields"?<><small>앞면</small><p>{story.front}</p>
          {show && <><small>뒷면</small><p>{story.back.join("\n")}</p></>}</> :
          <><p><kbd>Space</kbd>　답 보기 / 알맞음</p><p>{story.grades.map((label,i)=>i+1+" "+label).join("　")}</p><p>Ctrl+Z　실행 취소</p></>}
      </section>}
    </div>}
    {waiting && <div className="gr-wait" role="status">1분 후.</div>}
  </div>;
}
