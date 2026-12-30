import {RoomConstruction} from "./RoomConstruction";
import type {Building} from "./roomBlueprint";
import {RoomFrame} from "./RoomFrames";
import {material} from "./RoomMaterials";
import { useState, useLayoutEffect, useRef, type ReactNode } from "react";
import { Check, House, Layers, PanelsTopLeft, Sparkles } from "lucide-react";
import { t } from "./i18n";
import "./interiors.css";

const slots = {
  structure: ["집 구조", House], paper: ["벽지", PanelsTopLeft], surface: ["바닥재", Layers]
} as const;
type Slot = keyof typeof slots;
type Selected = Partial<Record<Slot,string>>;
export type Interior = {building?:Building; parts:Record<Slot,string[]>;won:string[]; owned:string[];chance:number; until:number;
  selected:Selected;presets:Record<string,Selected>};
export const finishNames:Record<string,string>={
  arcade:"장미 회랑", floret:"들장미 덩굴", parquet:"헤링본 마루",
  marine:"바닷속 터널", ripple:"물방울", lagoon:"유리 조약돌",
  tea:"동백 다실", camellia:"동백 한 송이", tatami:"왕골 돗자리",
  orrery:"천문대 돔", eclipse:"달의 위상", mosaic:"황동 모자이크",
  theatre:"벨벳 무대", damask:"금실 장식", velvet:"와인 카펫",
  cloudport:"구름 비행선", swallow:"제비와 구름", deck:"갑판 마루",
  patisserie:"딸기 과자점", berries:"산딸기", mint:"민트 초코 타일",
  snowhall:"눈꽃 궁전", crystal:"서리 결정", ice:"빙하 대리석",
  atelier:"종이 공방", letter:"편지와 우표", cork:"코르크 모음",
  bamboo:"대숲 정자", leaf:"바람에 잎새", slate:"청석 디딤돌",

 loft:"별 다락", glass:"유리 온실", study:"두 칸 서재", lodge:"숲속 오두막",
 fern:"고사리 정원", peony:"장밋빛 들꽃", tide:"물결무늬", linen:"린넨 줄무늬", orbit:"한밤의 별", citrus:"레몬 꽃", snow:"눈꽃 자수",
 honey:"꿀빛 마루", walnut:"호두나무", birch:"자작나무", jade:"비취 타일", dusk:"남빛 석재", chess:"체스판", petal:"벚꽃 타일",
};
export function sameFinish(a?:Selected,b?:Selected){
  return (Object.keys(slots) as Slot[]).every(k=>a?.[k]===b?.[k]);
}
export function FinishPicker({data,busy,choose,children,start}:{
  data:Interior; busy:boolean; choose:(key:string)=>void; children:ReactNode; start?:string;
}){
  const plan=data.building?.selected;
  const [current,setCurrent]=useState<Slot>(()=>start?(Object.keys(slots) as Slot[]).find(k=>data.parts[k].includes(start))??"paper":"paper");
  const shelf=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const list=shelf.current;
    if(!list) return;
    const picked=list.querySelector<HTMLButtonElement>('button[data-new],button[aria-pressed=true]');
    list.scrollTop=picked?Math.max(0,picked.offsetTop-8):0;
  },[current,start]);
  const pieces=data.parts[current].filter(key=>data.owned.includes(key));
  return <section className="finish-picker">
    <div role="group" aria-label={t("실내 장식")} className="finish-kinds">
      {(Object.keys(slots) as Slot[]).map(k=>{const [label,Icon]=slots[k];
        return <button type="button" key={k} aria-pressed={current===k} onClick={()=>setCurrent(k)}>
          <Icon size={15}/>{t(k==="structure"&&plan?"덧틀":label)}<small>{data.parts[k].filter(key=>data.owned.includes(key)).length}/{data.parts[k].length}</small>
        </button>})}
    </div>
    {current==="paper"&&children}
    <div className="finish-options" ref={shelf}>
      {(current==="paper"?pieces:[current,...pieces]).map(key=>{
        const selected=((current==="structure"&&plan?plan.frame:data.selected[current])??current)===key;
        return <button type="button" key={key} disabled={busy} aria-pressed={selected} data-new={key===start&&!selected||undefined} onClick={()=>choose(key)}>
          <span className="finish-sample" data-piece={key} style={material(key)}>
            {current==="structure" && (key==="structure"?<House size={23}/>:<RoomFrame mini kind={key}/>)}
            {selected&&<Check size={14}/>}
          </span>
          {t(finishNames[key]??"기본")}
        </button>})}
    </div>
    {pieces.length<data.parts[current].length && <small className="finish-hint"><Sparkles size={13}/>{t("달빛 상자 {0}개 이내에 새 장식 획득",[data.until])}</small>}
  </section>
}
export function FinishLoot({data,won,open}:{data:Interior;won:string[];open:(piece:string)=>void}){
  const total=Object.values(data.parts).flat().length;
  return <section className="finish-loot">
    <header><strong>{t("실내 장식")}</strong><span>{data.owned.length} / {total}</span></header>
    {won.length>0&&<div role="status">{won.map(key=><button type="button" key={key} onClick={()=>open(key)}>
      <i data-piece={key} style={material(key)}>{data.parts.structure.includes(key) && <RoomFrame mini kind={key}/>}</i>{t(finishNames[key])}</button>)}</div>}
    {data.owned.length===total?<small>{t("모두 해금")}</small>:<>
      <progress value={data.owned.length} max={total} aria-label={t("실내 장식")}/>
      <small>{t("추가 획득 {0}%",[data.until===1?100:data.chance])}　{t("달빛 상자 {0}개 이내에 새 장식 획득",[data.until])}</small>
    </>}
  </section>
}

export function RoomFinish({data,view,place,wallpaper}:{data?:Pick<Interior, "selected"> & {building?: Pick<Building,"selected">};room:string;view:ReactNode;place?:string;wallpaper?:string}){
  const {structure,paper,surface}=data?.selected??{};
  const layout=data?.building?.selected;
  if(layout)return <>
    <RoomConstruction plan={layout} wallpaper={wallpaper} paper={paper} surface={surface} place={place} view={view}/>
    {layout.frame && <RoomFrame kind={layout.frame}/>}
  </>;
  return <>
    {paper&&<div aria-hidden="true" className="home-wallpaper custom-paper" data-piece={paper} style={material(paper)}/>}
    {surface&&<div aria-hidden="true" className="home-floor-skin"><div data-piece={surface} style={material(surface)}/></div>}
    {structure==="glass" && <div className="greenhouse-view" aria-hidden="true">{view}</div>}
    <div className="home-window-view" data-place={place} aria-hidden="true">{view}</div>
    <div className="home-window-light" aria-hidden="true"/>
    {structure && <RoomFrame kind={structure}/>}
  </>
}
