import { Fragment, lazy, Suspense } from "react";
import { ChevronRight, CornerDownRight } from "lucide-react";
import { t } from "./i18n";
import { fragments, noteKey, type Card, type Network, type Reference } from "./noteNetwork";

const MathText=lazy(()=>import("./NoteMath"));

type PageProps = {
  card: Card; data:Network; jump?:(ref:Reference)=>void;
  tag?:(name:string)=>void; toggle?:(offset:number)=>void;
};
export function NotePage({card,data,jump,tag,toggle}:PageProps){
  const {row,info}=card;
  function rich(text:string, offset:number){
    return fragments(text,offset).map((part,i)=>{
      const value=part.text;
      switch(part.kind){
        case "link":{
          const ref=part.link;
          const targets=data.resolve(ref.name,row);
          const dest=targets.length===1&&data.rows.get(targets[0]);
          const caption=ref.label===ref.name &&ref.heading ? ref.name+" › "+ref.heading:ref.label;
          const label=targets.length===0?t("새 노트")+" / "+caption:targets.length>1?t("문서 선택")+" / "+caption:caption;
          return <Fragment key={i}>
            <button type="button" className="kn-follow" data-broken={!dest||undefined}
              disabled={!jump} title={label} onClick={()=>jump?.(ref)}>{caption}</button>
            {ref.embed && dest && dest.row.id!==row.id &&
              <span className="kn-embed">
                <CornerDownRight size={15}/><span>{excerpt(dest,ref.heading)}</span>
              </span>}
          </Fragment>;
        }
        case "tag":return <button key={i} type="button" className="kn-hash" disabled={!tag} onClick={()=>tag?.(value)}>#{value}</button>;
        case "strong":return <strong key={i}>{value}</strong>;
        case "em":return <em key={i}>{value}</em>;
        case "mark":return <mark key={i}>{value}</mark>;
        case "cut":return <s key={i}>{value}</s>;
        case "code":return <code key={i}>{value}</code>;
        case "math":return <Suspense fallback={value} key={i}><MathText text={value}/></Suspense>;
        default:return value;
      }
    });
  }
  return <div className="kn-md">
    {info.blocks.map((b,k)=>{
      const text=b.text;
      if(b.kind==="fence")return <pre key={k} data-lang={b.code||undefined}><code>{text}</code></pre>;
      if(b.kind==="meta")return <details key={k}><summary><ChevronRight size={14}/>{t("문서 속성")}</summary><pre>{text}</pre></details>;
      if(b.kind==="math")return <Suspense key={k} fallback={text}><MathText text={text} block/></Suspense>;
      if(b.kind==="rule")return <hr key={k}/>;
      const child=rich(text,b.offset);
      if(b.kind==="task")return <div key={k} className="kn-task" data-done={b.checked||undefined}>
        <input type="checkbox" checked={b.checked} aria-label={text||t("할 일")} disabled={!toggle}
          onChange={()=>{if(b.toggle!==undefined)toggle?.(b.toggle)}}/>
        <span>{child}</span>
      </div>;
      if(b.kind==="quote")return <blockquote key={k}>{child}</blockquote>;
      if(b.kind==="bullet")return <div key={k} className="kn-bullet"><span aria-hidden>{b.code?.match(/^\d/)?b.code:"•"}</span><span>{child}</span></div>;
      if(b.kind==="heading")return <div key={k} role="heading" tabIndex={-1} className="kn-head" data-head={noteKey(text)}
        aria-level={Math.min((b.level||1)+2,6)} data-rank={b.level}>{child}</div>;
      return text?<p key={k}>{child}</p>:<div key={k} className="kn-space" aria-hidden/>;
    })}
  </div>;
}
export function excerpt(card:Card,heading=""){
  const {row,info}=card;
  const start=heading?Math.max(0,info.blocks.findIndex(b=>b.kind==="heading"&&noteKey(b.text)===noteKey(heading))+1):0;
  const line=info.blocks.slice(start).find(b=>b.kind!=="meta"&&b.kind!=="heading"&&b.kind!=="rule"&&b.text.trim())?.text;
  return (line||row.finding||row.question||row.author||row.topic||row.action||"").slice(0,220);
}
