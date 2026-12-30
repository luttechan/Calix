import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PixelFruit } from "./PixelFruit";
import { renderWorldEnd } from "./worldEndArt";
import { useLanguage } from "./i18n";
import "./worldEnd.css";

const copy = {
  ko: ["세상이 끝나는 곳","빛을 놓아주기","첫 빛을 본 자","태초의 하늘","닫기","다시 시도","기록을 저장하지 못했습니다."],
  en: ["Where the World Ends","Release the light","Witness to First Light","The First Sky","Close","Retry","Could not save your progress."],
  ja: ["世界の果て","光を放す","最初の光を見た者","始まりの空","閉じる","再試行","記録を保存できませんでした。"],
  de: ["Am Ende der Welt","Das Licht loslassen","Zeuge des ersten Lichts","Der erste Himmel","Schließen","Erneut versuchen","Fortschritt nicht gespeichert."],
  es: ["Donde acaba el mundo","Liberar la luz","Testigo de la primera luz","El primer cielo","Cerrar","Reintentar","No se pudo guardar el progreso."],
  fr: ["Au bout du monde","Libérer la lumière","Témoin de la première lueur","Le premier ciel","Fermer","Réessayer","Impossible d’enregistrer la progression."],
  "pt-BR": ["Onde o mundo acaba","Libertar a luz","Testemunha da primeira luz","O primeiro céu","Fechar","Tentar de novo","Não foi possível salvar o progresso."],
  vi: ["Nơi tận cùng thế giới","Để ánh sáng ra đi","Người thấy ánh sáng đầu tiên","Bầu trời nguyên sơ","Đóng","Thử lại","Không lưu được tiến độ."],
  ru: ["На краю мира","Отпустить свет","Свидетель первого света","Первозданное небо","Закрыть","Повторить","Не удалось сохранить прогресс."],
  ar: ["حيث ينتهي العالم","أطلِق النور","شاهد النور الأول","السماء الأولى","إغلاق","إعادة المحاولة","تعذّر حفظ التقدم."],
  "zh-Hans": ["世界尽头","放开光芒","初光见证者","太初之空","关闭","重试","未能保存记录。"],
  "zh-Hant": ["世界盡頭","放開光芒","初光見證者","太初之空","關閉","重試","未能儲存紀錄。"]
};
export function useWorldEndText() {
  const lang = useLanguage();
  return copy[lang as keyof typeof copy] ?? copy.en;
}
export function WorldEnd({ completed, finish, close }: {completed:boolean;finish:()=>Promise<void>;close:()=>void}) {
  const words=useWorldEndText();
  const dialog=useRef<HTMLDialogElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const sound=useRef<AudioContext | null>(null);
  const [phase,setPhase]=useState<"approach"|"release"|"credits">("approach");
  const [ready,setReady]=useState(false), [dawn,setDawn]=useState(false), [failed,setFailed]=useState(false);
  const submit=useRef(finish);
  submit.current=finish;
  const already=useRef(completed);
  async function save() {
    setFailed(false);
    if(already.current) return;
    try {await submit.current();already.current=true;} catch {setFailed(true);}
  }
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>{el.close(); if(sound.current) void sound.current.close();};
  },[]);
  useEffect(()=>{
    if(phase==="credits") return;
    const c=canvas.current?.getContext("2d");
    if(!c) return;
    let frame=0, elapsed=0, last=performance.now();
    const slow=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function tick(now:number){
      if(!document.hidden) elapsed+=Math.min(now-last,100)/1000;
      last=now;
      renderWorldEnd(c!,phase==="approach"?"approach":"release",elapsed,slow);
      if(phase==="approach" && elapsed>=4.8){setReady(true);return;}
      if(phase==="release" && elapsed>=9.5) setDawn(true);
      if(phase==="release" && elapsed>=15){setPhase("credits");void save();return;}
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[phase]);
  function release(){
    setPhase("release");
    try {
      const audio=new AudioContext();sound.current=audio;
      for(const [delay,hz,volume,length] of [[0,53,.06,1.1],[2,40,.09,2],[2.15,147,.035,3],[8,220,.025,4],[8.5,330,.022,4],[9,440,.016,4]]) {
        const osc=audio.createOscillator(),gain=audio.createGain(),start=audio.currentTime+delay;
        osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,start);
        gain.gain.exponentialRampToValueAtTime(volume,start+.25);
        gain.gain.exponentialRampToValueAtTime(.0001,start+length);
        osc.connect(gain).connect(audio.destination);osc.start(start);osc.stop(start+length);
      }
    } catch { /* Silent playback remains available. */ }
  }
  return createPortal(<dialog ref={dialog} className="world-end" aria-label={words[0]} onCancel={e=>{e.preventDefault();close();}}>
    {phase!=="credits" ? <>
      <canvas ref={canvas} width={384} height={216} aria-hidden="true"/>
      {dawn && <div className="world-tomato"><PixelFruit tier={0} grape={false} name="Lv. 1" fire={false}/></div>}
      {phase==="approach" && ready && <button autoFocus className="world-release" onClick={release}>{words[1]}</button>}
    </> : <div className="world-credits"><small>CALIX PROJECT</small><h2>{words[0]}</h2><p>Thank you for coming this far.</p>
      {failed ? <button onClick={()=>void save()}>{words[6]} {words[5]}</button> : completed || already.current ? <p>{words[2]}　/　{words[3]}</p> : null}
    </div>}
    <button className="world-close" aria-label={words[4]} onClick={close}>×</button>
  </dialog>,document.body);
}
