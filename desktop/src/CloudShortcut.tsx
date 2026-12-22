import { useEffect, useState } from "react";
import { rpc } from "./bridge";
import { useLanguage } from "./i18n";
import "./cloud-shortcut.css";

export type Signal = "off" | "online" | "busy" | "attention";
const bell = "calix:cloud-signal";

export function cloudSignal(value: Signal) {
  window.dispatchEvent(new CustomEvent<Signal>(bell, {detail:value}));
}

export function CloudEmblem({size=22}:{size?:number}) {
  return <svg viewBox="0 0 28 28" width={size} height={size} fill="none"
    stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8.2 22.5a6.2 6.2 0 0 1-1.4-12.2 8 8 0 0 1 15.4 1.8 5.3 5.3 0 0 1-1.1 10.4H8.2Z"/>
    <path d="M17.2 12.4a4.2 4.2 0 1 0-.7 5.3" strokeWidth="2.1"/>
    <path d="m16.8 15.4 1.3 1.3 2.65-2.7" strokeWidth="1.65"/>
  </svg>;
}

export function CloudShortcut({onOpen, expanded, disabled}:{
  onOpen:()=>void; expanded:boolean; disabled:boolean;
}) {
  const language = useLanguage();
  const [state,setState] = useState<Signal>("off");
  useEffect(() => {
    let fresh = true;
    function receive(evt:Event) {
      fresh = false;
      setState((evt as CustomEvent<Signal>).detail);
    }
    window.addEventListener(bell,receive);
    void rpc<{signal:Signal}>("cloud.indicator").then(value=>{
      if (fresh && value?.signal) setState(value.signal);
    }).catch(()=>{});
    return ()=>{fresh=false;window.removeEventListener(bell,receive);};
  },[]);
  const description = ({
    ko: {off:"로그인",online:"계정 연결됨",busy:"처리 중",attention:"확인 필요"},
    en: {off:"Sign in",online:"Signed in",busy:"Working",attention:"Check account"},
    ja: {off:"ログイン",online:"ログイン済み",busy:"処理中",attention:"要確認"},
    "zh-Hans": {off:"登录",online:"已登录",busy:"处理中",attention:"待确认"},
    "zh-Hant": {off:"登入",online:"已登入",busy:"處理中",attention:"待確認"},
  })[language][state];
  return <span className="workspace-action-hint cloud-shortcut" data-label={"CalixCloud  " + description}>
    <button type="button" className="icon-button" aria-label="CalixCloud" aria-description={description}
      aria-haspopup="dialog" aria-expanded={expanded} data-cloud-state={state}
      disabled={disabled} onClick={onOpen}>
      <CloudEmblem/>
    </button>
  </span>;
}
