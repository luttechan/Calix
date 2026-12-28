import { useRef, useState } from "react";
import { FilePlus2, FolderOpen } from "lucide-react";
import { Modal } from "./App";
import { t } from "./i18n";
import { type Entry } from "./researchData";
import { message,useDesk } from "./researchController";
import { noteKey, readMarkdown, type Network } from "./noteNetwork";

type Intake = { ready: Entry[]; skipped: string[]; count:number };
export async function prepareNotes(items:File[],data:Network,day:string):Promise<Intake>{
  const ready:Entry[]=[], skipped:string[]=[];
  const seen=new Set<string>();
  const files=items.filter(file=>/\.md$/i.test(file.name)&&
    (!file.webkitRelativePath||!file.webkitRelativePath.split("/").slice(1).some(v=>v.startsWith("."))));
  if(files.length>120)return {ready,skipped,count:files.length};
  let bytes=0;
  const decoder=new TextDecoder("utf-8",{fatal:true});
  for(const file of files){
    const name=file.webkitRelativePath?file.webkitRelativePath.split("/").slice(1).join("/"):file.name;
    try{
      if(file.size<=48000 && bytes+file.size<=3_000_000){
        const row=readMarkdown(name,decoder.decode(await file.arrayBuffer()),day);
        if(row&&!data.resolve(row.title).length&&!seen.has(noteKey(row.title))){
          ready.push(row);seen.add(noteKey(row.title));bytes+=file.size;continue;
        }
      }
    }catch{/* Report the filename, never log the contents or the local path. */}
    skipped.push(name);
  }
  return {ready,skipped,count:files.length};
}

export function NoteImport({data,close,select}:{
  data:Network;close:()=>void;select:(id:string)=>void;
}){
  const {today,batch,notify}=useDesk();
  const [plan,update]=useState<Intake>();
  const [err,error]=useState("");
  const [reading,setReading]=useState(false),[saving,save]=useState(false);
  const locked=useRef(false);
  const pick=useRef<HTMLInputElement>(null),directory=useRef<HTMLInputElement>(null);
  async function inspect(el:HTMLInputElement){
    const items=Array.from(el.files||[]);el.value="";
    if(!items.length||locked.current)return;
    setReading(true);error("");update(undefined);
    try{update(await prepareNotes(items,data,today))}
    catch(reason){error(message(reason))}
    finally{setReading(false)}
  }
  async function apply(){
    if(!plan?.ready.length||reading||locked.current)return;
    if(plan.ready.some(row=>data.resolve(row.title).length)){error(t("같은 제목이 있습니다. 다른 제목을 입력하세요."));return}
    locked.current=true; save(true);error("");
    try{
      const opened=await batch(plan.ready);
      if(opened[0])select(opened[0].id);
      notify(t("노트 {0}개 가져옴",[opened.length]));
      close();
    }catch(reason){error(message(reason))}
    finally{locked.current=false;save(false)}
  }
  return <Modal title={t("Markdown 가져오기")} className="kn-import" beforeClose={()=>!locked.current} onClose={close}>
    <div className="kn-ingest">
      <p>{t("UTF-8 형식의 .md 파일을 연구 노트에 복사합니다. 파일당 12,000자, 한 번에 120개까지 가져올 수 있습니다.")}</p>
      <p>{t("동기화 시 다른 연구 노트와 같은 설정이 적용됩니다.")}</p>
      <input type="file" ref={pick} accept=".md" multiple hidden onChange={e=>void inspect(e.currentTarget)}/>
      <input type="file" ref={el=>{directory.current=el;el?.setAttribute("webkitdirectory","")}} multiple hidden onChange={e=>void inspect(e.currentTarget)}/>
      <div className="kn-tools">
        <button type="button" disabled={reading||saving} onClick={()=>pick.current?.click()}><FilePlus2 size={15}/>{t("파일 선택")}</button>
        <button type="button" disabled={reading||saving} onClick={()=>directory.current?.click()}><FolderOpen size={15}/>{t("폴더 선택")}</button>
      </div>
      {reading && <span role="status">{t("불러오는 중")}</span>}
      {plan && (plan.count>120||!plan.count?
        <p role="alert">{t(plan.count>120?"Markdown 파일을 120개 이하로 선택하세요.":"Markdown 파일이 없습니다.")}</p>:
        <>
          <h3>{t("가져올 노트")} {plan.ready.length}</h3>
          {plan.ready.length>0&&<ul>{plan.ready.map(row=><li key={row.title}>{row.title}</li>)}</ul>}
          {plan.skipped.length>0&&<details open>
            <summary>{t("중복 제목, 크기 또는 형식으로 제외")} {plan.skipped.length}</summary>
            <ul>{plan.skipped.map((name,i)=><li key={i}>{name}</li>)}</ul>
          </details>}
        </>)}
      {err && <div className="kn-error" role="alert">{err}</div>}
    </div>
    <div className="dialog-actions">
      <button type="button" disabled={saving} onClick={close}>{t("취소")}</button>
      <button type="button" disabled={!plan?.ready.length||saving||reading} onClick={()=>void apply()} className="primary">{t("가져오기")}</button>
    </div>
  </Modal>;
}
