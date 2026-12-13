import {RoomConstruction} from "./RoomConstruction";
import type {Building} from "./roomBlueprint";
import {isNewFrame, RoomFrame} from "./RoomFrames";
import {material} from "./RoomMaterials";
import { useState, useId, useLayoutEffect, useRef, type ReactNode } from "react";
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
            {current==="structure" && (key==="structure"?<House size={23}/>:isNewFrame(key)?<RoomFrame mini kind={key}/>:<svg viewBox="0 0 64 40" aria-hidden="true" width="62" height="39">
              <path d="M5 35H59M9 34V14L32 4L55 14V34" stroke="#ffddb2" strokeWidth="2" fill="#2a1f39a0"/>
              <path fill="#a0c5e5" d="M25 27V17a7 7 0 0 1 14 0v10z"/>
              <path d="M32 10V27M25 19H39" stroke="#473348" strokeWidth="2"/>
              {key==="loft"&&<path d="M12 35L16 13M19 35L23 13M13 30H20M14 25H21M15 20H22M42 16H52M42 17L47 21L52 17" stroke="#ffdc9e" strokeWidth="2"/>}
              {key==="study"&&[11,42].map(x=><g key={x} transform={"translate("+x+" 15)"}><path d="M0 0H10V18H0Z" fill="#572941"/><path d="M2 1V6M6 2V6M2 10V15M7 9V15" stroke="#e5a672" strokeWidth="3"/><path d="M0 7H10" stroke="#fff0ba"/></g>)}
              {key==="lodge"&&<path d="M14 15H21V23H14ZM43 15H50V23H43Z" stroke="#ffa746" fill="#ffed9f"/>}
              {key==="glass"&&<path d="M11 15L23 10V30H11ZM41 10L53 15V30H41Z" fill="#83beae" stroke="#c7f5ec"/>}
            </svg>)}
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
      <i data-piece={key} style={material(key)}/>{t(finishNames[key])}</button>)}</div>}
    {data.owned.length===total?<small>{t("모두 해금")}</small>:<>
      <progress value={data.owned.length} max={total} aria-label={t("실내 장식")}/>
      <small>{t("추가 획득 {0}%",[data.until===1?100:data.chance])}　{t("달빛 상자 {0}개 이내에 새 장식 획득",[data.until])}</small>
    </>}
  </section>
}

const seq=(count:number)=>Array.from({length:count},(_,i)=>i);
function Porch({room,kind}:{room:string;kind:string}){
  const glass=kind==="glass", study=kind==="study", loft=kind==="loft";
  const dark=glass?"#203d41":room==="gana"?"#3e1c16":"#492635";
  const wood=glass?"#426765":room==="gana"?"#74361c":"#8c4c51";
  const light=glass?"#afceab":"#efa76c";
  const id=useId();
  const step=loft?20:glass?12:study?31:16;
  return <svg className="home-porch" viewBox="0 0 400 300" aria-hidden="true">
    <defs>
      <linearGradient id={id} x2="1" y2="0"><stop stopColor={dark}/><stop offset=".28" stopColor={wood}/><stop offset=".4" stopColor={light} stopOpacity=".66"/><stop offset=".5" stopColor={wood}/><stop offset="1" stopColor={dark}/></linearGradient>
    </defs>
    {[-1,1].map(dir=><g key={dir} transform={dir===1?"":"translate(400 0) scale(-1 1)"}>
      <path fill={dark} opacity=".38" d="M0 0H78V209L0 244Z"/>
      {study?<g stroke={dark} strokeWidth="2">
        <path fill={wood} d="M0 13H72V207L0 231Z"/>
        {[0,1,2,3].map(j=><g key={j} transform={"translate(0 "+(j*44+26)+")"}>
          <rect width="63" height="44" fill={dark}/>
          {seq(8).map(i=>{const h=17+(i*31+j*47)%20;return <g key={i} transform={"translate("+(i*8)+" "+(40-h)+")"}>
            <rect width="7" height={h} fill={["#a66944","#537776","#ae6d6c","#806080","#d2a066"][(i+j*j+(dir+1))%5]} strokeWidth="1"/>
            <path d={"M1 5H6M1 "+(h-4)+"H6"} stroke="#ffd38d" strokeWidth=".8"/>
          </g>})}
          <rect y="40" width="66" height="5" fill={wood}/><path d="M0 40H65" stroke={light} strokeWidth="1"/>
        </g>)}
      </g>:<g>
        <path d={glass?"M0 73Q12 12 95 0":loft?"M0 117L138 -8":"M0 55L202 -5"} fill="none" stroke={dark} strokeWidth={step+6}/>
        <path d={glass?"M0 73Q12 12 95 0":loft?"M0 117L138 -8":"M0 55L202 -5"} fill="none" stroke={wood} strokeWidth={step}/>
        <path d={glass?"M0 73Q12 12 95 0":loft?"M0 117L138 -8":"M0 55L202 -5"} fill="none" stroke={light} strokeOpacity=".65" strokeWidth="1.5"/>
      </g>}
      <rect x="62" width="14" height="211" fill={"url(#"+id+")"} stroke={dark} strokeWidth="2"/>
      {[10,31,188,203].map(y=><rect key={y} x="59" y={y} width="20" height="6" stroke={dark} fill={wood}/>)}
      <path d="M59 31H79M59 188H79" stroke={light}/>
      {glass&&<g stroke="#305458" strokeWidth="1.8" fill="#66a596" fillOpacity=".28">
        <path d="M2 75Q10 28 59 21V190H2ZM2 75H59M2 129H59M30 36V190"/>
        <path d="M9 71L37 39M5 116L40 78M13 151L28 135" stroke="#f7ffed" opacity=".38" strokeWidth="3"/>
      </g>}
      {glass&&<g fill="#698555" stroke="#284536">{seq(14).map(i=><ellipse key={i} cx={68+Math.sin(i)*6} cy={25+i*7} rx={6} ry={3} transform={"rotate("+((i%2?1:-1)*35)+" 68 "+(25+i*7)+")"}/>)}</g>}
      {loft&&dir===1&&<g stroke={dark} strokeWidth="2" fill={wood} transform="translate(10 99) skewX(-9)">
        <rect x="6" y="-10" width="5" height="150"/><rect x="45" y="-10" width="5" height="150"/>
        {seq(8).map(i=><rect key={i} x="6" width="44" y={i*18} height="5"/>)}
      </g>}
    </g>)}
    <path d="M0 0H400V12H0ZM64 11L100 11L78 44H64ZM336 11H300L322 44H336Z" fill={wood} stroke={dark} strokeWidth="3"/>
    <path d="M0 9H400" stroke={light} strokeOpacity=".5"/>
    {kind==="lodge"&&<g stroke={dark}>
      {seq(2).map(j=><g key={j} transform={"translate("+(j===0?96:304)+" 0)"}>
        <path d="M0 38V82" strokeWidth="1.5"/>
        <circle cy="92" r="23" fill="#ffd489" stroke="none" opacity=".1"/>
        <circle cy="92" r="16" fill="#ffe194" stroke="none" opacity=".2"/>
        <rect x="-7" y="84" width="14" height="17" rx="3" fill="#ffcf76" strokeWidth="2"/>
        <path d="M-10 85L-3 78H3L10 85ZM-8 101H8L5 105H-5Z" fill={wood}/>
        <path d="M0 86V100" stroke="#fff8bf" strokeWidth="4"/>
      </g>)}
      <path d="M122 24Q200 92 278 24" strokeWidth="2" fill="none"/>
      {seq(7).map(i=><path key={i} transform={"translate("+(140+i*20)+" "+(57-(i-3)**2*2)+")"} d="M0 -4Q14 6 0 13Q-14 6 0 -4Z" fill={["#c17e3b","#c04e3f","#eda85b"][i%3]}/>)}
    </g>}
    {loft&&<g fill="#ffd27a" stroke="#79472d">
      {[0,1,2].map(i=><g key={i} transform={"translate("+(285+i*15)+" 0)"}>
        <path d={"M0 24V"+(60+i*10)}/><path transform={"translate(0 "+(59+i*10)+")"} d="M0 -8L2 -2L7 0L2 2L0 8L-2 2L-7 0L-2 -2Z"/>
      </g>)}
    </g>}
  </svg>
}

export function RoomFinish({data,room,view,place,wallpaper}:{data?:Interior;room:string;view:ReactNode;place?:string;wallpaper?:string}){
  const {structure,paper,surface}=data?.selected??{};
  const layout=data?.building?.selected;
  if(layout)return <>
    <RoomConstruction plan={layout} wallpaper={wallpaper} paper={paper} surface={surface} place={place} view={view}/>
    {layout.frame&&(isNewFrame(layout.frame)?<RoomFrame kind={layout.frame}/>:<Porch kind={layout.frame} room={room}/>)}
  </>;
  return <>
    {paper&&<div aria-hidden="true" className="home-wallpaper custom-paper" data-piece={paper} style={material(paper)}/>}
    {surface&&<div aria-hidden="true" className="home-floor-skin"><div data-piece={surface} style={material(surface)}/></div>}
    {structure==="glass" && <div className="greenhouse-view" aria-hidden="true">{view}</div>}
    <div className="home-window-view" data-place={place} aria-hidden="true">{view}</div>
    <div className="home-window-light" aria-hidden="true"/>
    {structure&&(isNewFrame(structure)?<RoomFrame kind={structure}/>:<Porch kind={structure} room={room}/>)}
  </>
}
