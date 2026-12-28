import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { rpc } from "../bridge";
import { t } from "../i18n";
import { picture, characterSheet, type PlayerForm } from "./library";
import type { Passport } from "./Cards";
import "./cast.css";

export function Casting({data,previous,stage,onAccept,onBusy}:{
  data:Passport;
  previous?:PlayerForm;
  stage:number;
  onAccept:(choice:PlayerForm)=>void;
  onBusy:(working:boolean)=>void;
}){
  const [draft,pick]=useState<PlayerForm|undefined>(previous);
  const [failed,warn]=useState(false);
  const [waiting,set]=useState(false);
  const inFlight=useRef(false);
  const active=useRef(false);
  useEffect(()=>{active.current=true;return ()=>{active.current=false}},[]);
  async function accept(){
    if(!draft || inFlight.current) return;
    if(draft===previous) {onAccept(draft);return;}
    inFlight.current=true;
    onBusy(true);
    set(true);
    warn(false);
    try {
      const next=await rpc<PlayerForm>("focus.genesis.cast",{context:data.context,route:data.route,stage,form:draft});
      if(next!==draft) throw Error();
      if(active.current) onAccept(next);
    } catch {
      if(active.current) warn(true);
    } finally {
      if(active.current) {set(false);onBusy(false);}
      inFlight.current=false;
    }
  }
  return <section className="gn-cast">
    <img src={picture("winter")} alt="" draggable={false}/>
    <form onSubmit={e=>{e.preventDefault();void accept()}}>
      <header><span>CALIX</span><i/><span>GENESIS</span></header>
      <fieldset disabled={waiting}>
        <legend>{t("플레이어 성별")}</legend>
        <div>
          {(["male","female"] as const).map(form=><label key={form} data-picked={form===draft||undefined}>
            <input type="radio" name="traveller" value={form} checked={draft===form}
              data-primary={form===(draft??"male")?true:undefined}
              onChange={()=>{pick(form);warn(false)}}/>
            <span className="gn-traveller" data-model={form} aria-hidden style={{backgroundImage:"url("+characterSheet(form)+")"}}/>
            <strong>{t(form==="male"?"남성":"여성")}<Check aria-hidden size={16}/></strong>
          </label>)}
        </div>
      </fieldset>
      {failed&&<small role="alert">{t("기록을 저장하지 못했습니다.")}</small>}
      <button type="submit" disabled={!draft||waiting} data-start>
        {t(failed?"다시 시도":previous?"적용":"시작")}<ArrowRight aria-hidden/>
      </button>
    </form>
  </section>;
}
