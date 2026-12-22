import { usePerformanceMode } from "./performanceMode";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { AudioLines, ChevronDown, Headphones, Pause, Play, Square, Volume2, VolumeX, X } from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Modal } from "./App";
import { t, useLanguage } from "./i18n";
import "./focus-sound.css";

const soundGroups = {
  "Binaural Beats": [
    ["alpha", "알파 파동"], ["beta", "베타 파동"], ["gamma", "감마 파동"],
    ["delta", "델타 파동"], ["theta", "세타 파동"],
  ],
  "환경음": [
    ["rain", "창가의 빗소리"], ["fireplace", "벽난로의 장작 소리"],
    ["city", "멀리 들리는 도시"], ["inside-car", "차창 너머로"], ["airplane", "비행기 객실"],
    ["white-noise", "백색소음"],
  ],
} as const;
const sounds = [...soundGroups["Binaural Beats"], ...soundGroups["환경음"]];
const files = import.meta.glob<string>("./assets/focus-audio/*.{mp3,ogg,wav}", {
  eager: true, query: "?url", import: "default",
});
const urls: Record<string, string> = {};
for (const [file, url] of Object.entries(files)) {
  const name = file.split("/").at(-1)!;
  const id = name.slice(0, name.lastIndexOf("."));
  if (name.endsWith(".ogg") || !urls[id]) urls[id] = url;
}
const availableGroups = Object.entries(soundGroups).map(([label, entries]) => ({
  label, entries: entries.filter(([id]) => urls[id]),
})).filter(group => group.entries.length > 0);
const available = sounds.filter(([id]) => urls[id]);
const defaultSound = available[0]?.[0] ?? "alpha";
const storageKey = "calix:focus-sound";
type Sound = typeof sounds[number][0];

function preferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    const sound = available.find(([id]) => id === stored.sound)?.[0] ?? defaultSound;
    const volume = typeof stored.volume === "number" && stored.volume >= 0 && stored.volume <= 1 ? stored.volume : 0.4;
    return { sound, volume };
  } catch {
    return { sound: defaultSound, volume: 0.4 };
  }
}

type Status = "idle" | "loading" | "playing" | "paused" | "stopped" | "error";
let state: { sound: Sound; volume: number; status: Status; position: number; duration: number } = {
  ...preferences(), status: "idle", position: 0, duration: 0,
};
let player: HTMLAudioElement | undefined;
let mediaUrl: string | undefined;
let pendingMedia: AbortController | undefined;
let request = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const read = () => state;
function publish(update: Partial<typeof state>) {
  state = { ...state, ...update };
  listeners.forEach(listener => listener());
}
function save(update: Partial<Pick<typeof state, "sound" | "volume">>) {
  publish(update);
  try { localStorage.setItem(storageKey, JSON.stringify({ sound: state.sound, volume: state.volume })); } catch { /* Use the in-memory setting. */ }
}
function setVolume(volume: number) {
  if (player) player.volume = volume;
  save({ volume });
}
function seek(position: number) {
  if (!player || !state.duration) return;
  player.currentTime = Math.max(0, Math.min(position, state.duration));
  publish({ position: player.currentTime });
}
function timeLabel(seconds: number) {
  const elapsed = Math.floor(seconds);
  const minutes = Math.floor(elapsed / 60);
  return minutes + ":" + String(elapsed % 60).padStart(2, "0");
}
function stop(status: Status = "stopped") {
  request++;
  pendingMedia?.abort();
  pendingMedia = undefined;
  const audio = player;
  player = undefined;
  audio?.pause();
  audio?.removeAttribute("src");
  audio?.load();
  if (mediaUrl) URL.revokeObjectURL(mediaUrl);
  mediaUrl = undefined;
  publish({ status, position: 0, duration: status === "stopped" ? state.duration : 0 });
}
// A profile restore must never start a track or raise the volume of a playing one.
if (typeof window !== "undefined") window.addEventListener("calix:display-restored", () => {
  const incoming = preferences();
  if (incoming.sound !== state.sound) stop("idle");
  else if (player && state.status === "playing" && incoming.volume > player.volume) pause();
  if (player) player.volume = incoming.volume;
  publish(incoming);
});
function pause() {
  if (state.status !== "playing") return;
  player?.pause();
  publish({ status: "paused" });
}
async function play() {
  const url = urls[state.sound];
  if (!url || state.status === "loading" || state.status === "playing") return;
  const token = ++request;
  const needsSource = !player;
  const audio = player ?? new Audio();
  player = audio;
  const syncClock = () => {
    if (player !== audio) return;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const position = duration ? Math.min(audio.currentTime, duration) : 0;
    if (duration !== state.duration || position !== state.position) publish({ duration, position });
  };
  audio.ontimeupdate = audio.ondurationchange = audio.onloadedmetadata = audio.onseeked = syncClock;
  audio.loop = true;
  audio.volume = state.volume;
  audio.onerror = () => { if (player === audio) stop("error"); };
  publish({ status: "loading" });
  try {
    if (needsSource) {
      let bytes: Blob;
      if (isTauri()) {
        const path = new URL(url, location.href).pathname;
        const data = await invoke<ArrayBuffer>("focus_sound_asset", { path });
        bytes = new Blob([data], { type: "audio/ogg" });
      } else {
        const controller = new AbortController();
        pendingMedia = controller;
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("Focus audio could not be loaded.");
        bytes = await response.blob();
      }
      if (token !== request) return;
      pendingMedia = undefined;
      // The Blob gives the media element a seekable source without a file download.
      mediaUrl = URL.createObjectURL(bytes);
      audio.src = mediaUrl;
    }
    await audio.play();
    if (token === request) publish({ status: "playing" });
  } catch {
    if (token === request) stop("error");
  }
}

type ExternalMedia = { title: string; artist: string; source: string; playing: boolean };

function useExternalMedia() {
  const mode = usePerformanceMode();
  const [media, setMedia] = useState<ExternalMedia | null>(null);
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    let reading = false;
    let timer: number | undefined;
    const refresh = async () => {
      if (!active || document.hidden || reading) return;
      window.clearTimeout(timer);
      reading = true;
      try {
        const next = await invoke<ExternalMedia | null>("external_media_session");
        if (active) setMedia(previous => next && previous &&
          next.title === previous.title && next.artist === previous.artist &&
          next.source === previous.source && next.playing === previous.playing ? previous : next);
      } catch {
        if (active) setMedia(null);
      } finally {
        reading = false;
        if (active && !document.hidden) timer = window.setTimeout(refresh, mode === "low" ? 6000 : mode === "balanced" ? 4000 : 2500);
      }
    };
    const visible = () => {
      if (document.hidden) window.clearTimeout(timer);
      else void refresh();
    };
    void refresh();
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [mode]);
  return media;
}

export function FocusSoundTransport() {
  useLanguage();
  const { sound, status, volume, duration, position } = useSyncExternalStore(subscribe, read);
  const media = useExternalMedia();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const playing = status === "playing";
  const focusHasPriority = playing || status === "loading" || status === "paused";
  const external = focusHasPriority ? null : media;
  const backgroundMedia = focusHasPriority && media?.playing ? media : null;
  const TrackIcon = external ? AudioLines : Headphones;
  const visible = Boolean(external) || (status !== "idle" && status !== "error");
  useLayoutEffect(() => {
    const panel = popup.current;
    const button = trigger.current;
    if (!open || !visible || !panel || !button) return;
    const align = () => {
      const rect = button.parentElement!.getBoundingClientRect();
      const left = Math.max(10, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 10));
      panel.style.top = `${rect.bottom + 10}px`;
      panel.style.left = `${left}px`;
    };
    panel.showPopover({ source: button });
    align();
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, [open, visible]);
  useLayoutEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);
  if (!visible) return null;
  const track = external?.title ?? t(sounds.find(([id]) => id === sound)![1]);
  const label = external ? t(external.playing ? "재생 중" : "일시정지") :
    t(status === "playing" ? "재생 중" : status === "paused" ? "일시정지" : status === "loading" ? "불러오는 중" : "정지됨");
  const secondary = external ? external.artist || external.source : label;
  const action = t(playing ? "일시정지" : "재생");
  const title = t(external ? "외부 재생" : "집중 배경음");
  const percent = Math.round(volume * 100);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const panel = <>
    <div className="focus-sound-panel-heading">
      <div className="focus-sound-panel-cover"><TrackIcon size={22} aria-hidden="true" /></div>
      <div className="focus-sound-panel-title"><strong>{track}</strong><small>{secondary}</small></div>
      <button className="icon-button focus-tooltip" type="button" aria-label={t("닫기")} data-tooltip={t("닫기")} onClick={close}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
    {external ? <div className="focus-sound-external-source"><span>{external.source}</span><span>{label}</span></div> : <>
    <label className="focus-sound-timeline">
      <span>{t("재생 위치")}</span>
      <input type="range" className="focus-sound-seek" value={position}
        min={0} max={duration || 1} step={.1} disabled={!duration || status === "loading" || status === "stopped"}
        style={{ "--sound-fill": `${duration ? position / duration * 100 : 0}%` } as CSSProperties}
        aria-valuetext={timeLabel(position) + " / " + timeLabel(duration)}
        onChange={event => seek(Number(event.target.value))} />
      <span className="focus-sound-times" aria-hidden="true"><span>{timeLabel(position)}</span><span>{timeLabel(duration)}</span></span>
    </label>
    <label className="focus-sound-inline-volume">
      <span>{volume === 0 ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}{t("음량")}</span>
      <output aria-hidden="true">{percent}%</output>
      <input type="range" aria-label={t("음량")} min={0} max={100} value={percent} aria-valuetext={percent + "%"}
        style={{ "--sound-fill": `${percent}%` } as CSSProperties}
        onChange={event => setVolume(Number(event.target.value) / 100)} />
    </label>
    <div className="focus-sound-panel-actions">
      <button type="button" disabled={status === "stopped"} onClick={() => stop()}>
        <Square size={13} aria-hidden="true" />{t("정지")}
      </button>
      <button className="primary" type="button" disabled={status === "loading"} onClick={() => playing ? pause() : void play()}>
        {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}{action}
      </button>
    </div>
    {backgroundMedia && <div className="focus-sound-background-media" aria-label={t("외부 재생")} role="group">
      <AudioLines size={16} aria-hidden="true" />
      <div className="focus-sound-background-track" title={[backgroundMedia.title, backgroundMedia.artist].filter(Boolean).join("\n")}>
        <strong>{backgroundMedia.title}</strong>
        <small>{backgroundMedia.artist || backgroundMedia.source}</small>
      </div>
      <span className="focus-sound-background-label">{t("외부 재생")}</span>
    </div>}
    </>}
  </>;
  return <div className="focus-sound-transport" data-state={external ? external.playing ? "playing" : "paused" : status} role="group" aria-label={title}>
    <button ref={trigger} className="focus-sound-trigger" type="button" title={track}
      aria-label={`${title}, ${track}, ${secondary}`} aria-expanded={open} aria-haspopup="dialog"
      aria-controls={open ? popupId : undefined} onClick={() => setOpen(value => !value)}>
      <span className="focus-sound-mark"><TrackIcon size={16} aria-hidden="true" /></span>
      <span className="focus-sound-track"><strong>{track}</strong><small>{secondary}</small></span>
      <ChevronDown size={13} className="focus-sound-chevron" aria-hidden="true" />
    </button>
    {!external && <button className="focus-sound-toggle icon-button focus-tooltip" type="button" aria-label={action} data-tooltip={action}
      disabled={status === "loading"} onClick={() => playing ? pause() : void play()}>
      {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
    </button>}
    {open && ("showPopover" in HTMLElement.prototype
      ? <div ref={popup} id={popupId} className="focus-sound-panel" aria-label={title} role="dialog" popover="auto"
        onMouseDown={event => event.stopPropagation()} onToggle={event => { if (event.newState === "closed") setOpen(false); }}>
          {panel}
        </div>
      : <Modal title={title} onClose={close} className="focus-sound-dialog">
          <div id={popupId} className="focus-sound-panel-body">{panel}</div>
        </Modal>)}
  </div>;
}

export function FocusSoundButton() {
  useLanguage();
  const [open, setOpen] = useState(false);
  const { sound: choice, volume, status } = useSyncExternalStore(subscribe, read);
  const playing = status === "playing";
  const pending = status === "loading";
  const title = t("집중 배경음");
  return <>
    <button className="icon-button focus-tooltip" type="button" aria-label={title} data-tooltip={title}
      onClick={() => setOpen(true)}><AudioLines size={18} aria-hidden="true" /></button>
    {open && <Modal title={title} onClose={() => setOpen(false)} className="focus-sound-dialog">
      <div className="focus-sound-controls">
        <label>{t("배경음 선택")}
          <select value={available.length ? choice : ""} disabled={pending || !available.length} onChange={event => {
            const sound = available.find(([id]) => id === event.target.value)?.[0];
            if (!sound) return;
            stop("idle");
            save({ sound });
          }}>
            {!available.length && <option value="">—</option>}
            {availableGroups.map(({ label, entries }) => <optgroup key={label} label={t(label)}>
              {entries.map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
            </optgroup>)}
          </select>
        </label>
        <label className="focus-sound-volume"><span>{t("음량")}</span><output>{Math.round(volume * 100)}%</output>
          <input type="range" aria-label={t("음량")} min={0} max={100} value={Math.round(volume * 100)}
            style={{ "--sound-fill": `${Math.round(volume * 100)}%` } as CSSProperties}
            onChange={event => setVolume(Number(event.target.value) / 100)} />
        </label>
        <div className="focus-sound-actions">
          {!urls[choice] && <small role="status">{t("등록된 음원이 없습니다.")}</small>}
          {status === "error" && <small role="alert">{t("배경음을 재생하지 못했습니다.")}</small>}
          <button type="button" className="primary" disabled={!urls[choice] || pending} onClick={() => playing ? pause() : void play()}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {t(playing ? "일시정지" : "재생")}
          </button>
        </div>
      </div>
    </Modal>}
  </>;
}
