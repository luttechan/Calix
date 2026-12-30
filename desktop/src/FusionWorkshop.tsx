import {useState, useRef, type CSSProperties, type ComponentType} from "react";
import {ArrowRight, ChevronLeft, ChevronRight, Check, LockKeyhole, Sparkles, Gift, Undo2, Layers, Search, X} from "lucide-react";
import type {HomeItem} from "./AssistantHome";
import {catalogName,t,useLanguage} from "./i18n";
import {sets, fillPatterns, consumed} from "./fusionText";
import "./fusion.css";

const levels=["common","rare","legendary","transcendent"] as const;
const names=["새싹","꽃봉오리","달열매","별사탕"];
const slots={wall:"벽 장식",desk:"책상 위",floor:"바닥 가구",rug:"러그"};
type Slot=keyof typeof slots;
type Outcome={kind:"success"|"stay"|"downgrade"|"break";spent:number;item?:string;patternOnly?:boolean};
export type Recipe={ids:string[];theme:string;revision:number};
export type Fusion={
  stock:Record<string,number>; revision:number; result?:Outcome;
  odds:{success:number;stay:number;downgrade:number;breakage:number;misses:number;cap:number}[];
  sets:{theme:string;tier:number;remaining:Slot[]}[];
};
type Props={
  data:Fusion;items:HomeItem[];pending:boolean;
  onFuse:(recipe:Recipe,done:(result:Outcome)=>void)=>Promise<boolean>;
  onSeries:(theme:string)=>void;onView:(item:HomeItem)=>void;onBox:()=>void;
  Art:ComponentType<{item:HomeItem}>;
};
export function FusionWorkshop({data,items,pending,onFuse,onView,onBox,onSeries,Art}:Props){
  const language=useLanguage();
  const [tier,setTier]=useState(0);
  const firstOpen=(index:number)=>Math.max(0,data.sets.filter(s=>s.tier===index).findIndex(s=>s.remaining.length>0));
  const [side,setSide]=useState(()=>firstOpen(0));
  const [keys,setKeys]=useState<string[]>([]);
  const [search,setSearch]=useState("");
  const [cursor,setCursor]=useState(0);
  const [confirm,setConfirm]=useState<number>();
  const [result,setResult]=useState<Outcome>();
  const [working,setWorking]=useState(false);
  function centerStage(){
    requestAnimationFrame(()=>heading.current?.scrollIntoView({block:"nearest",behavior:"instant"}));
  }
  const lock=useRef(false);
  const heading=useRef<HTMLDivElement>(null);
  const byId=new Map(items.map(i=>[i.id,i]));
  const name=(item:HomeItem)=>item.condition==="craft"||item.id.startsWith("gear-")?t(item.name):catalogName(language,item.name,item.en);
  const totals=levels.map(l=>items.reduce((n,i)=>n+(i.rarity===l?(data.stock[i.id]??0):0),0));
  const choices=items.filter(i=>i.rarity===levels[tier]&&data.stock[i.id]>0);
  const term=search.normalize("NFKC").trim().toLocaleLowerCase();
  const visible=choices.filter(i=>!term||[name(i),i.name,i.en].some(s=>s.normalize("NFKC").toLocaleLowerCase().includes(term)));
  const pages=Math.max(1,Math.ceil(visible.length/8)),page=Math.min(cursor,pages-1);
  const picks=keys.map(k=>byId.get(k)).filter((i):i is HomeItem=>!!i);
  const batch=data.sets.filter(s=>s.tier===tier);
  const family=batch[side],rule=data.odds[tier];
  const copy=family.remaining.length===0;
  const complete=copy&&tier===2;
  const slot=picks[0]?.slot as Slot;
  const target=Object.hasOwn(slots,slot)&&(family.remaining.includes(slot)||copy)?t(slots[slot]):t("무작위");
  const ready=!pending&&!working&&!complete&&keys.length===3&&picks.length===3&&keys.every(k=>consumed(keys,k)<=data.stock[k]);
  const prize=result?.item?byId.get(result.item):undefined;
  const odds=[rule.success,rule.stay,rule.downgrade,rule.breakage];
  const costs=rule.success===100?t("도안 3장 소모"):t(tier===0
    ?"등급 유지 시 첫 도안 1장, 파괴 시 3장 모두 소모"
    :"등급 유지 시 첫 도안 1장 소모. 강등 시 3장을 하위 등급 도안 1장으로 교환. 파괴 시 3장 모두 소모");
  const canFill=visible.some(i=>data.stock[i.id]>consumed(keys,i.id));
  const busy=working||pending;
  function reset(){
    setKeys([]);setConfirm(undefined);setResult(undefined);setCursor(0);setSearch("");
  }
  function chooseTier(i:number){
    reset();setTier(i);setSide(firstOpen(i));
  }
  async function submit(){
    if(lock.current||!ready||confirm!==data.revision)return;
    lock.current=true;setWorking(true);centerStage();
    try{
      const ok=await onFuse({ids:keys,theme:family.theme,revision:confirm},setResult);
      if(!ok)setKeys([]);
    }finally{
      lock.current=false;setWorking(false);setConfirm(undefined);
      requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}));
    }
  }
  return <section className="fusion" data-tier={tier} aria-label={t("합성 공방")}>
    <div className="fusion-tiers" role="group" aria-label={t("재료 등급")}>
      {totals.slice(0,3).map((total,i)=><button key={levels[i]} type="button" aria-pressed={tier===i}
        disabled={busy} onClick={()=>chooseTier(i)}><i/>{t(names[i])}<small>{total.toLocaleString()}</small></button>)}
    </div>
    <div className="fusion-sets">
      {batch.map(({theme,remaining},i)=>{
        const [label,Icon]=sets[theme];
        return <button key={theme} type="button" aria-pressed={i===side} disabled={busy}
          onClick={()=>{setSide(i);setConfirm(undefined);if(result)reset()}}>
          <Icon size={18}/><strong>{t(label)}</strong><small>{4-remaining.length}/4</small>
        </button>
      })}
    </div>
    <div className="fusion-series">
      {(Object.keys(slots) as Slot[]).map(key=>{
        const piece=byId.get("craft-"+family.theme+"-"+key);
        return piece?<button data-co-cue="open" type="button" key={key} disabled={busy||confirm!==undefined} onClick={()=>onView(piece)} title={name(piece)}
          aria-label={name(piece)}><Art item={piece}/></button>:
          <span key={key} data-match={slot===key||undefined}>{t(slots[key])}</span>
      })}
      {copy&&<button type="button" disabled={busy||confirm!==undefined} onClick={()=>onSeries(family.theme)}>{t("세트 미리보기")}</button>}
    </div>
    <div className="fusion-stage" data-phase={working?"working":result?.kind??"idle"} ref={heading} tabIndex={-1}>
      <div className="fusion-orbit" aria-hidden="true"><i/><i/><i/><i/></div>
      {!result?<><div className="fusion-cards">
        {[0,1,2].map(i=>{
          const p=picks[i];
          return <button data-co-cue="cancel" type="button" key={i} disabled={busy||!p||confirm!==undefined}
            aria-label={p?t("{0} 빼기",[name(p)]):t("도안 {0}",[i+1])}
            title={p?name(p):undefined} onClick={()=>setKeys(keys.filter((_,k)=>i!==k))}>
            {p?<><Art item={p}/><X size={12}/></>:<span>+</span>}
          </button>
        })}
      </div>
      <strong>{working?t("합성 중"):complete?t("세트 완성"):keys.length?
        copy?t("{0} 도안 획득",[target]):target===t("무작위")?t("무작위 제작"):t("{0} 우선 제작",[target]):t("같은 등급의 도안 3장 선택")}</strong></>:
      <div className="fusion-reveal" role="status">
        <div className="fusion-burst" aria-hidden="true">{Array.from({length:16},(_,i)=><i key={i} style={{"--a":i*22.5+"deg","--r":i%2?54:78} as CSSProperties}/>)}</div>
        {prize?<span><Art item={prize}/></span>:result.kind==="break"?<div className="fusion-cracks"><i/><i/><i/></div>:<Undo2 size={40}/>}
        <b>{prize?name(prize):t(result.kind==="break"?"도안 파괴":"등급 유지")}</b>
        <small>{result.kind==="downgrade"?t("강등 / {0} 도안 +1",[t(names[tier-1])])
          :result.kind==="success"?t(result.patternOnly?"{0} 도안 +1":"{0} 승급 성공",[t(names[tier+1])])
          :t(result.kind==="break"?"도안 3장 소멸":"첫 도안 소모 / 나머지 2장 유지")}</small>
      </div>}
    </div>
    {!complete&&<><div className="fusion-progress">
      <strong>{result&&<small>{t("다음 승급 확률")}</small>}{t(names[tier])}<ArrowRight size={14}/>{t(names[tier+1])}</strong>
      <small>{rule.success===100?t("이번 합성은 확정 승급"):t("{0}회 안에 확정 승급",[rule.cap-rule.misses])}</small>
    </div>
    <div className="fusion-meter" aria-hidden="true">{odds.map((n,i)=><i key={i} style={{width:n+"%"}}/>)}</div>
    <div className="fusion-chances">{["승급","유지","강등","파괴"].map((s,i)=><small key={s}><i/>{t(s)} <b>{odds[i]}%</b></small>)}</div></>}
    {result?<div className="fusion-actions">
      {prize&&<button type="button" onClick={()=>onView(prize)}>{t("도감에서 보기")}</button>}
      {ready&&<button type="button" onClick={()=>{setResult(undefined);centerStage()}}>{t("같은 조합")}</button>}
      <button type="button" className="primary" onClick={()=>reset()}>{t("계속")}</button>
    </div>:confirm!==undefined?<div className="fusion-review">
      <strong>{t(complete?"세트 완성":copy?"세트 완성 후 상위 등급 도안만 획득":"도안 3장을 합성할까요?")}</strong>
      <p>{costs}</p>
      <small><LockKeyhole size={13}/>{t("소장품과 가구 배치 유지")}</small>
      {confirm!==data.revision&&!working&&<p role="alert">{t("도안 수량이 바뀌었습니다. 다시 선택하세요.")}</p>}
      <div className="fusion-actions">
        <button data-co-cue="cancel" type="button" onClick={()=>setConfirm(undefined)} disabled={busy}>{t("취소")}</button>
        <button data-co-cue="combine" type="button" className="primary" onClick={()=>void submit()} disabled={!ready||confirm!==data.revision}>
          <Sparkles size={16}/>{t(working?"합성 중":"합성하기")}</button>
      </div>
    </div>:<>
      <div className="fusion-pick">
      {totals[tier]>0&&!complete&&<>
      <div className="fusion-search">
        <label><Search size={14}/><input type="search" aria-label={t("도안 검색")} placeholder={t("도안 검색")}
          value={search} onChange={e=>{setCursor(0);setSearch(e.target.value)}}/></label>
        {keys.length>0&&<button data-co-cue="off" type="button" title={t("선택 해제")} aria-label={t("선택 해제")} disabled={busy} onClick={()=>setKeys([])}><X size={15}/></button>}
        <button data-co-cue="on" type="button" disabled={busy||keys.length===3||totals[tier]<3||!canFill}
          onClick={()=>setKeys(fillPatterns(visible,data.stock,keys))}><Layers size={14}/>{t("자동 선택")}</button>
      </div>
      <div className="fusion-stock">
        {visible.slice(page*8,page*8+8).map(item=>{
          const used=consumed(keys,item.id),count=data.stock[item.id]-used;
          return <button data-co-cue="place" type="button" key={item.id} disabled={busy||count<1||keys.length===3}
            data-used={used>0||undefined} title={name(item)} onClick={()=>setKeys([...keys,item.id])}>
            <Art item={item}/><small>×{count.toLocaleString()}</small><span>{name(item)}</span>
            {!!used&&<Check size={13}/>}
          </button>
        })}
      </div>
      {!visible.length&&<p>{t("검색 결과 없음")}</p>}
      {pages>1&&<div className="fusion-pages"><button data-co-cue="previous" type="button" aria-label={t("이전 페이지")} disabled={page===0} onClick={()=>setCursor(page-1)}><ChevronLeft size={16}/></button>
        <small>{page+1} / {pages}</small>
        <button data-co-cue="forward" type="button" aria-label={t("다음 페이지")} disabled={page+1>=pages} onClick={()=>setCursor(page+1)}><ChevronRight size={16}/></button></div>}
      </>}
      <div className="fusion-actions">
        {complete?<strong>{t("세트 완성")}</strong>:totals[tier]<3?<button data-co-cue="chest" type="button" onClick={onBox}><Gift size={16}/>{t("달빛 상자")}</button>:
         <button data-co-cue="forge" type="button" className="primary" disabled={!ready} onClick={()=>{setConfirm(data.revision);centerStage()}}><Sparkles size={16}/>{t("합성 준비")} {keys.length}/3</button>}
      </div>
    </div></>}
    <details className="fusion-help" open={totals[tier]<3&&!result||undefined}>
      <summary>{t("도안과 합성 규칙")}</summary>
      <p>{t("달빛 상자에서 도안 획득. 기존 소장품은 달열매 등급까지 도안 1장씩 지급")}</p>
      <p>{t("첫 도안과 같은 위치에 놓는 미보유 가구를 우선 제작합니다. 없으면 같은 세트에서 무작위로 고릅니다.")}</p>
      <p>{t("승급 시 3장 소모, 유지 시 첫 도안만 소모")}</p>
      <p>{t("강등 시 하위 도안 1장 획득, 파괴 시 3장 소멸")}</p>
      <p>{t("소장품과 가구 배치 유지")} {t("확정 승급까지 재료 등급별로 횟수 집계")}</p>
      <p>{t("세트 완성 후 상위 등급 도안만 획득")} {t("별사탕 세트 완성 시 해당 세트 합성 종료")}</p>
    </details>
  </section>
}
