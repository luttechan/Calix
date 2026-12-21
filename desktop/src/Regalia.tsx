import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Check, ChevronRight, Frame, Lock, Search, Sparkles, Tag, Trophy } from "lucide-react";
import { rpc } from "./bridge";
import { readFocusInventory, saveFocusInventory } from "./FocusScenery";
import { locale, t, useLanguage } from "./i18n";
import { earnedTitles, groups, type Group, type Ledger } from "./orchardTitles";
import {
  available, fraction, growthFrames, label, outfits, requirement, resolveSlot, slots, wardrobeName,
  type Outfit, type Slot,
} from "./regaliaCatalog";
import "./regalia.css";

function readGear() {
  return { title:readFocusInventory("title"), frame:readFocusInventory("frame"), nameplate:readFocusInventory("nameplate") };
}
export function useRegalia(open = false, displayLevel?: number, auto = false, active = true) {
  const language = useLanguage();
  const [gear,setGear] = useState(readGear);
  useEffect(()=>{
    const reload=()=>setGear(readGear());
    window.addEventListener("calix:mobile-wardrobe",reload);
    return ()=>window.removeEventListener("calix:mobile-wardrobe",reload);
  },[]);
  const [ledger,setLedger] = useState<Ledger>();
  const [failed,setFailed] = useState(false);
  const [revision,refresh] = useState(0);
  const needed = active && (open || auto || !!(gear.title || gear.frame || gear.nameplate));
  useEffect(() => {
    if (!needed) return;
    let latest = 0;
    const load = () => {
      const id = ++latest;
      setFailed(false);
      void rpc<Ledger>("focus.regalia").then(next => {
        if (id === latest) setLedger(next);
      }).catch(() => { if (id === latest) setFailed(true); });
    };
    if (open || !ledger || revision || ledger.level !== displayLevel) load();
    window.addEventListener("calix:focus-rewards-changed",load);
    return () => { latest++; window.removeEventListener("calix:focus-rewards-changed",load); };
  }, [needed,open,displayLevel,revision]);
  const titles = useMemo(() => ledger ? earnedTitles(ledger) : [], [ledger,language]);
  function valid(slot: Slot, key: string) {
    const honor = titles.find(row => row.outfit.id === key);
    if (ledger && honor && (slot==="title" || honor.outfit.storySet))
      return available(honor.outfit,ledger) ? key : "";
    if (slot === "frame" && growthFrames.some(item => item.id === key))
      return resolveSlot(slot,key,{level:displayLevel ?? ledger?.level});
    return ledger ? resolveSlot(slot,key,ledger) : "";
  }
  function equip(slot: Slot, key: string) {
    if (key !== valid(slot,key)) return;
    setGear(prev => ({...prev,[slot]:key}));
    saveFocusInventory(slot,key);
  }
  const selected = {title:valid("title",gear.title), frame:valid("frame",gear.frame), nameplate:valid("nameplate",gear.nameplate)};
  const find = (id: string) => outfits.find(item => item.id === id) ?? titles.find(row=>row.outfit.id===id)?.outfit;
  const space = ledger?.destinations.at(-1);
  const letter = titles.filter(row=>["story/stamp","story/negative","story/frame"].includes(row.outfit.id)).at(-1);
  const defaultTitle = letter ? letter.outfit.id : ledger?.route ? "story/" + ledger.route : space ? "space/" + space.id : "";
  return {
    automatic:titles.find(row => row.outfit.id === defaultTitle)?.outfit,
    equip, ledger, titles, selected, failed, retry:() => refresh(n => n+1),
    title:find(selected.title),
    plate:find(selected.nameplate), border:find(selected.frame),
  };
}
export type Wardrobe = ReturnType<typeof useRegalia>;

export function styleFor(item?: Outfit) {
  if (!item) return {};
  const [light,base,edge] = item.colors;
  return { "data-cut":item.cut, "data-regalia":item.id, "data-pinnacle":item.pinnacle,
    style:{"--rg-light":light,"--rg-base":base,"--rg-edge":edge} as CSSProperties };
}

export function HonorTag({item}: {item:Outfit}) {
  const Icon = item.icon;
  return <small className="rg-title" {...styleFor(item)}><Icon size={14} aria-hidden="true"/>{label(item.name)}</small>;
}

const tracery = {
  shift:"M2 26V16L16 2H31M7 27L7 18L18 7H27M2 9L9 2M13 16L16 13",
  horizon:"M2 28V17Q2 2 17 2H31M7 25Q12 4 25 7M6 10L10 6L14 10L10 14Z",
  void:"M3 29V20A17 17 0 0 1 20 3H30M3 21Q14 7 27 5M5 9A5 5 0 1 0 15 9A5 5 0 1 0 5 9M2 17L20 1",
  nova:"M3 31V20L8 13L2 9L8 7L10 1L13 8L20 3H31M13 13L20 20M14 11L26 10M11 14L10 26",
  bloom:"M2 30Q3 14 10 10Q15 3 30 2M9 10Q-3 3 6 2Q12 1 9 10Q16 3 16 10Q14 15 9 10Q12 17 6 15Q2 13 9 10M8 24L12 17L8 19Z",
  signal:"M2 30V18H7L11 10L13 17L16 6L18 2H30M4 10Q4 4 10 4M2 7Q2 2 7 2",
  film:"M3 29V8L8 3H29M8 29V10L10 8H29M3 13H8M3 20H8M3 27H8M13 3V8M20 3V8M27 3V8",
  infinity:"M2 30V22L5 19M19 5L22 2H30M3 10C3 0 11 2 10 10S18 20 18 12S7 10 3 10ZM10 10L24 24M5 17L17 5",

  laurel:"M2 29Q0 0 29 2M4 13Q2 3 13 4Q13 12 4 13ZM14 7Q19 1 25 6Q19 11 14 7ZM7 14Q1 19 6 25Q11 19 7 14Z",
  wing:"M1 30L3 3L30 1L18 5L6 6L5 18ZM9 9L22 8L11 12L8 22Z",
  tide:"M2 31V13Q2 2 13 2H31M7 25Q0 14 10 9Q17 6 16 12Q14 16 11 12M15 6Q19 3 26 7",
  spire:"M2 30V13L13 2H30M4 4L13 3L3 13ZM8 14L14 8L13 13ZM18 6H26M6 18V26",
  orbit:"M2 29Q-1 0 29 2M6 23Q0 5 23 6M5 5L7 1L9 5L13 7L9 9L7 13L5 9L1 7Z",
  eclipse:"M2 31L2 19A17 17 0 0 1 19 2H31M6 29L6 20A14 14 0 0 1 20 6H29M12 3A7 7 0 1 0 3 12A6 6 0 0 0 12 3ZM12 14L20 20L14 12Z",
  crown:"M2 30V16L16 2H30M2 12L2 2L12 2L8 7L7 8ZM6 25L7 16L16 7L25 6M10 15L15 10L16 16ZM18 4L22 1L26 4M4 18L1 22L4 26",
};
export function Filigree({item}:{item:Outfit}) {
  return <span className="rg-corners" aria-hidden="true">
    {[0,1,2,3].map(i => <svg key={i} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d={tracery[item.cut]}/></svg>)}
  </span>;
}

type Choice = { id:string; name:string; hint:string; icon:typeof Frame; locked:boolean; item?:Outfit; group?:Group; tint?:string };
export function RegaliaPanel({wardrobe:w}:{wardrobe:Wardrobe}) {
  const [slot,setSlot] = useState<Slot>("title");
  const [group,setGroup] = useState<Group|"">("");
  const [search,setSearch] = useState("");
  const [peek,setPeek] = useState<string>();
  const d = w.ledger;
  if (w.failed) return <div className="orchard-journal-retry"><button type="button" onClick={w.retry}>{t("다시 시도")}</button></div>;
  if (!d) return <p role="status">{t("불러오는 중")}</p>;
  const selected = w.selected[slot];
  const standard:Choice = {id:"",name:t("기본"),hint:slot==="title" && w.automatic ? label(w.automatic.name) : slots[slot](),icon:Sparkles,locked:false};
  const choices:Choice[] = outfits.map(item => ({
    id:item.id, name:label(item.name), icon:item.icon, item, group:"feat",
    hint:item.pinnacle ? label(["극한","Apex","極限","极限","極限"]) : requirement(item.targets[0]),
    locked:!available(item,d),
  }));
  if (slot === "frame") choices.unshift(...growthFrames.map(item => ({
    id:item.id,name:t(item.name),icon:Frame,tint:item.tint,hint:"Lv. "+item.level,locked:d.level < item.level,
  })));
  choices.push(...w.titles.filter(row=>slot==="title" || row.outfit.storySet).map(({outfit:item,source,group})=>({
    id:item.id,name:label(item.name),icon:item.icon,item,hint:source,group,locked:!available(item,d),
  })));
  const active = choices.find(c => c.id === (peek ?? selected)) ?? standard;
  const visible = [standard,...choices].filter(c => (!group || c.group === group || (group==="story" && c.item?.storySet))
    && (c.name+" "+c.hint).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const sample = active.item;
  const hasStory = choices.some(c=>c.item?.storySet);
  const isEquipped = active.id === selected;
  const Icon = active.icon;
  const controls = {title:Trophy,frame:Frame,nameplate:Tag};
  return <div className="rg-panel">
    <div className="rg-slots" role="group" aria-label={wardrobeName()}>
      {(Object.keys(slots) as Slot[]).map(key=>{
        const Mark = controls[key];
        return <button type="button" key={key} aria-pressed={key===slot}
          onClick={()=>{setSlot(key);setGroup(group==="story" ? group : "");setSearch("");setPeek(undefined);}}>
          <Mark size={15}/>{slots[key]()}
        </button>;
      })}
      <small>{t("해금됨")} {choices.filter(c=>!c.locked).length}</small>
    </div>
    <div className="rg-showcase" {...styleFor(sample)} style={sample ? styleFor(sample).style : {"--rg-light":active.tint} as CSSProperties}>
      {sample && (slot==="frame" || sample.pinnacle) && <Filigree item={sample}/>}
      <div aria-live="polite">
        <strong className={slot==="nameplate" && sample ? "rg-sample-plate" : undefined}>
          <Icon size={17}/>{active.name}
        </strong>
        {!sample?.targets.length && <small>{active.hint}</small>}
      </div>
      <button type="button" className="rg-equip" disabled={active.locked || isEquipped} onClick={()=>w.equip(slot,active.id)}>
        {active.locked ? <><Lock size={14}/>{t("잠김")}</> : isEquipped ? <><Check size={15}/>{t("장착 중")}</> :
          label(["장착","Equip","装着","装备","裝備"])}
      </button>
      {!!sample?.targets.length && <div className="rg-targets">{sample.targets.map(target=>{
        const ratio=fraction(target,d);
        return <div key={target[0]}><span>{requirement(target)}</span>
          <b>{Math.floor(ratio*target[1]+1e-9).toLocaleString(locale())} / {target[1].toLocaleString(locale())}</b>
          <i><span style={{width:ratio*100+"%"}}/></i></div>;
      })}</div>}
    </div>
    {(slot==="title" || hasStory) && <div className="rg-filters">
      <select value={group} aria-label={slots[slot]()} onChange={e=>{setGroup(e.target.value as Group|"");setPeek(undefined);}}>
        <option value="">{t("전체")}</option>
        {(Object.keys(groups) as Group[]).filter(key=>key==="story" ? hasStory : choices.some(c=>c.group===key)).map(key=>
          <option key={key} value={key}>{groups[key]()}</option>)}
      </select>
      <label><Search size={15}/><input type="search" aria-label={t("검색")} placeholder={t("검색")}
        value={search} onChange={e=>setSearch(e.target.value)}/></label>
    </div>}
    <div key={slot+group+search} className="rg-grid" role="group" aria-label={slots[slot]()}>
      {visible.map(c=><button type="button" key={c.id} {...styleFor(c.item)} data-choice={c.id} aria-pressed={active.id===c.id}
        onClick={()=>setPeek(c.id)}>
        <i style={{color:c.tint}}><c.icon size={18}/></i>
        <span>{c.name}<small>{c.hint}</small></span>
        {c.locked ? <Lock size={13} aria-label={t("잠김")}/> : c.id===selected ?
          <Check size={16} aria-label={t("장착 중")}/> : <ChevronRight size={14}/>}
      </button>)}
      {!visible.length && <small role="status">{label(["검색 결과 없음","No results","該当なし","无结果","沒有結果"])}</small>}
    </div>
  </div>;
}
