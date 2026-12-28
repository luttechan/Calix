import { Check, LoaderCircle, Music2, Pause, Play, RotateCcw, Upload, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chimeSource, deviceChime, initialChime, inspectChimeFile, releaseChime, stopChime, type Chime } from "./bootChime";
import { t } from "./i18n";
import { useGlassSettings } from "./glassTheme";
import "./startup-sound.css";

export function StartupSound({active}: {active:boolean}) {
  const beta = useGlassSettings().enabled;
  const [draft,setDraft] = useState<Chime>(initialChime);
  const [saved,setSaved] = useState<Chime>();
  const [busy,setBusy] = useState<"save"|"file"|"read"|null>("read");
  const [error,setError] = useState("");
  const [reset,setReset] = useState(false);
  const [notice,message] = useState("");
  const [preview,showPreview] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const dirty = saved && (saved.choice!==draft.choice || saved.volume!==draft.volume ||
    saved.enabled!==draft.enabled || saved.file?.clip!==draft.file?.clip);
  const stopPreview = () => {
    const audio = player.current;
    if (!audio) return;
    player.current = null;
    audio.onended = audio.onerror = null;
    releaseChime(audio);
    showPreview(false);
  };
  useEffect(() => {
    if (!active || saved || reset) return;
    let live = true;
    void deviceChime().then(value => {
      if (live) { setBusy(null);setSaved(value);setDraft(value); }
    }).catch(() => {
      if (live) { setBusy(null);setError("부팅음 설정을 읽을 수 없습니다.");setReset(true); }
    });
    return () => { live = false; };
  }, [active,saved,reset]);
  useEffect(() => {
    const hide = () => { if (document.hidden) stopPreview(); };
    if (!active) return;
    document.addEventListener("visibilitychange",hide);
    return () => { document.removeEventListener("visibilitychange",hide); stopPreview(); };
  }, [active]);

  function update(partial: Partial<Chime>) {
    if (partial.volume === undefined || partial.volume === 0) stopPreview();
    else if (player.current) player.current.volume = partial.volume;
    setDraft(current=>({...current,...partial}));
    setError("");message("");
  }
  function listen() {
    if (player.current) { stopPreview();return; }
    stopChime();
    setError("");message("");
    const audio = new Audio();
    const failed = () => {
      if (player.current !== audio) return;
      stopPreview();setError("음원을 재생하지 못했습니다.");
    };
    player.current = audio;
    audio.onended = stopPreview;
    audio.onerror = failed;
    audio.volume = draft.volume;
    try {
      audio.src = chimeSource(draft);
      showPreview(true);
      void audio.play().catch(failed);
    } catch { failed(); }
  }
  async function pick(file: File) {
    stopPreview();setBusy("file");setError("");message("");
    try { update({file:await inspectChimeFile(file),choice:"file"}); }
    catch (e) {
      const reason = e instanceof Error ? e.message : "";
      setError(reason==="size"?"10MB 이하의 음원 파일을 선택하세요.":
        reason==="duration"?"10초 이하의 음원을 선택하세요.":"이 파일은 재생할 수 없습니다.");
    } finally { setBusy(null); }
  }
  async function commit(change:Chime) {
    stopPreview();stopChime();setBusy("save");setError("");message("");
    try {
      const next = await deviceChime(change);
      setSaved(next);setDraft(next);setReset(false);message("저장됨");
    } catch { setError("부팅음을 저장하지 못했습니다."); }
    finally {setBusy(null);}
  }
  const title = draft.choice==="file"?draft.file?.label : draft.choice==="classic"?t("기존 로그인음"):"Clear Mobile Notification";
  return <form className="boot-sound" role="tabpanel" aria-labelledby="alarm-tab-boot" id="alarm-pane-boot"
    hidden={!active} onSubmit={e=>{e.preventDefault();if (!busy && dirty)void commit(draft);}}>
    <fieldset className="alarm-fields" disabled={!!busy || reset}>
      <div className="boot-tone" data-setting="startup-sound">
        <div className="boot-heading">
          <div><h3>{t("부팅음")}</h3><span>Calix 2.0</span></div>
          <button type="button" className="boot-switch" role="switch" aria-label={t("부팅음")} aria-checked={draft.enabled}
            onClick={()=>update({enabled:!draft.enabled})}><i/></button>
        </div>
        <div className="boot-choice" data-playing={preview} data-muted={!draft.enabled}>
          <div className="boot-clip">
            <img src="/assets/icons/calix.svg" width="51" height="51" alt=""/>
            <div>
              <strong dir="auto">{title}</strong>
              <span>{draft.choice==="file"?draft.file?.seconds.toFixed(1)+" s":draft.choice==="classic"?"Calix 1.x":"Universfield"}</span>
            </div>
            <button type="button" className="boot-preview" disabled={!draft.enabled||!draft.volume}
              onClick={listen} title={preview?t("정지"):t("미리 듣기")} aria-label={preview?t("정지"):t("미리 듣기")}>
              {preview?<Pause size={17} fill="currentColor"/>:<Play size={17} fill="currentColor"/>}
            </button>
          </div>
          <label className="boot-volume">
            {draft.enabled&&draft.volume ? <Volume2 aria-hidden size={17}/>:<VolumeX aria-hidden size={17}/>}
            <input aria-label={t("부팅음 음량")} type="range" min={0} max={1} step={.01} disabled={!draft.enabled}
              value={draft.volume} onChange={e=>update({volume:e.currentTarget.valueAsNumber})}/>
            <output>{Math.round(draft.volume*100)}%</output>
          </label>
        </div>
        <div className="boot-presets" role="group" aria-label={t("소리 선택")}>
          {(["calix","classic","file"] as const).map(key=>
            <div className="boot-item" key={key}>
              <button type="button" className="boot-option" data-tone={key} aria-pressed={key===draft.choice}
                onClick={()=>{
                  if (key==="file"&&!draft.file) { input.current?.click();return; }
                  update({choice:key});
                }}>
                {key==="file"?<Music2 size={16}/>:<i aria-hidden/>}
                <span>{key==="calix"?"Calix 2.0":key==="classic"?"Calix 1.x":draft.file?.label??t("음원 파일 선택")}</span>
                {key===draft.choice?<Check aria-hidden size={17}/>:key==="file"&&!draft.file?<Upload aria-hidden size={16}/>:null}
              </button>
              {key==="file" && draft.file && <>
                <button className="quiet" type="button" onClick={()=>input.current?.click()} title={t("파일 변경")} aria-label={t("파일 변경")}><Upload size={16}/></button>
                <button className="quiet" type="button" onClick={()=>update({choice:draft.choice==="file"?"calix":draft.choice,file:undefined})}
                  title={t("목록에서 제거")} aria-label={t("목록에서 제거")}><X size={17}/></button>
              </>}
            </div>)}
        </div>
        <input ref={input} type="file" hidden accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.opus" onChange={e=>{
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void pick(file);
        }}/>
        <div className="boot-limits"><span>{t("이 PC에만 저장")}</span><span>{t("최대 10초, 10MB")}</span></div>
        {!beta && <p className="boot-only">{t("화면 설정에서 Calix 2.0을 켜면 적용됩니다.")}</p>}
      </div>
    </fieldset>
    <div className="alarm-save">
      {error ? <span className="boot-failure" role="alert">{t(error)}</span> :
        <span role="status" aria-live="polite">{dirty?t("저장하지 않은 변경 사항"):notice?t(notice):""}</span>}
      {reset?<button type="button" onClick={()=>void commit(initialChime)} disabled={!!busy}><RotateCcw size={16}/>{t("기본값 복원")}</button> :
        <button type="submit" className="primary" disabled={!!busy||!dirty}>
          {busy&&<LoaderCircle size={16}/>}{t(busy==="save"?"저장 중":"저장")}
        </button>}
    </div>
  </form>;
}
