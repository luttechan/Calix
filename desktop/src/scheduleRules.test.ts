import { afterEach, describe, expect, it, vi } from "vitest";
import { allowResultKey, commandText, dateChip, draftGate, listNotice, nextWidth, readWidth,
  rowTarget, scheduleResults, splitLayout } from "./scheduleRules";
import { enqueueNotice, noticeClock, whenSlow, type Notice } from "./scheduleFeedbackState";
import { syncNoticeState } from "./syncNoticeState";
import type { EventItem } from "./types";

describe("schedule split and list navigation",()=>{
  it("deducts a 640 px list from the real content box before pinning",()=>{
    expect(splitLayout(999.98,1600,512)).toMatchObject({pinned:false,width:420});
    expect(splitLayout(1000,1600,512)).toMatchObject({pinned:true,width:360});
    expect(splitLayout(1080,1600,512).width).toBe(440);
    expect(splitLayout(1280,1600,512).width).toBe(512);
    expect(splitLayout(260,320,512).width).toBe(320);
    expect(splitLayout(1600,1920).width).toBe(460);
    expect(splitLayout(1220,1300).width).toBe(416);
  });
  it("ignores invalid local settings and clamps keyboard changes",()=>{
    for(const bad of ["NaN","409.2","70","560px","9999","",null])expect(readWidth(bad)).toBeUndefined();
    expect(readWidth("498")).toBe(498);
    expect(nextWidth(492,"ArrowLeft",560)).toBe(508);
    expect(nextWidth(363,"ArrowRight",560)).toBe(360);
    expect(nextWidth(492,"ArrowLeft",500)).toBe(500);
    expect(nextWidth(430,"Escape",560)).toBeUndefined();
    expect(nextWidth(492,"ArrowLeft",560,true)).toBe(476);
    expect(nextWidth(492,"ArrowRight",500,true)).toBe(500);
    expect(nextWidth(492,"Home",560,true)).toBe(360);
  });
  it("returns to original, next, previous or heading, in that order",()=>{
    const order=["a","b","c","d"];
    expect(rowTarget(order,"b",new Set(["b","a"]))).toBe("b");
    expect(rowTarget(order,"b",new Set(["a","d"]))).toBe("d");
    expect(rowTarget(order,"c",new Set(["a","b"]))).toBe("b");
    expect(rowTarget(order,"c",new Set(["q"]))).toBeUndefined();
  });
  it("disallows switching during save, preserves the first decision and can cancel",()=>{
    const guard=draftGate(),visitA=vi.fn(),visitB=vi.fn();
    expect(guard.ask(visitA,true,false)).toBe("blocked");
    expect(guard.ask(visitA,false,true)).toBe("confirm");
    expect(guard.ask(visitB,false,true)).toBe("blocked");
    guard.resume();guard.discard();
    expect(visitA).not.toHaveBeenCalled();
    expect(visitB).not.toHaveBeenCalled();
    guard.ask(visitB,false,true);guard.discard();guard.discard();
    expect(visitB).toHaveBeenCalledOnce();
    expect(guard.ask(visitA,false,false)).toBe("done");
    expect(visitA).toHaveBeenCalledOnce();
  });
});

const task:EventItem={key:"one",title:"문장 분석",course_name:"통사론",course_id:34,due_at:"2026-12-04T13:45:00+09:00",
  kind:"assignment",completed:false,manual:false,completion_verified:false,url:"",week:"",
  source_title:"",type_id:null,type_color:"",type_name:"",note:""};
const work=[task,{...task,key:"two",course_id:57,course_name:"번역",completed:true}];

describe("independent search text, chips and errors",()=>{
  it("removes only an unambiguous full date and preserves the words",()=>{
    expect(dateChip("문장 2026.12.04 분석")).toEqual({label:"2026.12.04",rest:"문장 분석"});
    expect(dateChip("2024-2-29 통사론")?.rest).toBe("통사론");
    for(const q of ["a-1 2026.9","2026-02-29","2026.1/2","A2026-11-1","2026-7-8 2026-7-9"])
      expect(dateChip(q)).toBeUndefined();
  });
  it("distinguishes source, search and filter misses in display order",()=>{
    const list=(course:string,query:string,kind="assignment")=>scheduleResults(work,kind,course,query,
      "pending",value=>value.slice(0,10),0);
    expect(list("all","문장","movie").reason).toBe("empty");
    expect(list("57","언어학").reason).toBe("query");
    expect(list("57","문장").reason).toBe("filter");
    expect(list("all","문장").filtered).toEqual([task]);
    expect(list("34","2026-12-04").filtered).toEqual([task]);
  });
  it("distinguishes first fetch failure, retry and stale data",()=>{
    expect(listNotice(true,false,false)).toBe("failed");
    expect(listNotice(true,false,true)).toBe("loading");
    expect(listNotice(true,true,false)).toBe("stale");
    expect(listNotice(false,true,true)).toBe("ready");
  });
  it("never turns an ordinary query or settings-only query into a command",()=>{
    expect(commandText("  > query")).toBeNull();
    expect(commandText("> 설정",true)).toBeNull();
    expect(commandText("> 설정")).toBe("설정");
    expect(commandText(">")).toBe("");
    expect(allowResultKey({repeat:false,isComposing:false})).toBe(true);
    expect(allowResultKey({repeat:true,isComposing:false})).toBe(false);
    expect(allowResultKey({repeat:false,isComposing:true})).toBe(false);
    expect(allowResultKey({repeat:false,isComposing:false,keyCode:229})).toBe(false);
  });
});

describe("deferred loading and reversible notifications",()=>{
  afterEach(()=>vi.useRealTimers());
  it("waits 180ms and cancels pending publication on completion or unmount",()=>{
    vi.useFakeTimers();
    const show=vi.fn();
    const cancel=whenSlow(show);
    vi.advanceTimersByTime(179);expect(show).not.toHaveBeenCalled();
    cancel();vi.advanceTimersByTime(1);expect(show).not.toHaveBeenCalled();
    const stop=whenSlow(show);
    vi.advanceTimersByTime(180);expect(show).toHaveBeenCalledOnce();stop();
    expect(vi.getTimerCount()).toBe(0);
  });
  it("counts precisely eight visible seconds across overlapping hover and focus",()=>{
    vi.useFakeTimers();
    const expire=vi.fn(), clock=noticeClock(8000,expire);
    vi.advanceTimersByTime(5300);clock.hold("hover",true);clock.hold("focus",true);
    vi.advanceTimersByTime(14200);clock.hold("hover",false);vi.advanceTimersByTime(26000);
    expect(expire).not.toHaveBeenCalled();
    clock.hold("focus",false);vi.advanceTimersByTime(2699);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);expect(expire).toHaveBeenCalledOnce();
    clock.hold("tab",false);vi.advanceTimersByTime(9000);expect(expire).toHaveBeenCalledOnce();
  });
  it("coalesces hidden keys, keeps QA and prevents a success message replacing undo",()=>{
    const undo:Notice={id:1,hiddenKey:"a",message:"일정 숨김",error:false};
    const qa={id:2,message:"QA",qa:true,error:false};
    const queue=enqueueNotice([qa],undo);
    expect(enqueueNotice(queue,{...undo,id:3})).toBe(queue);
    expect(enqueueNotice(queue,{...undo,id:4,hiddenKey:"b"}).map(x=>x.id)).toEqual([1,4,2]);
    expect(enqueueNotice(queue,{id:5,message:"저장됨",error:false})[0]).toBe(undo);
  });
  it("drops stale totals when a later sync phase provides no percentage",()=>{
    const progress=syncNoticeState(null,{event:"sync-progress",current:3,total:5,remainingSeconds:2});
    const next=syncNoticeState(progress,{event:"sync-progress",message:"저장 중"});
    expect(next).toMatchObject({current:0,total:0,remainingSeconds:null});
    expect(syncNoticeState(next,{event:"data-changed"})).toBe(next);
  });
});
