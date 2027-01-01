import {
  createContext, useContext, useLayoutEffect, useState, useSyncExternalStore,
  type MouseEvent as ReactMouseEvent, type KeyboardEvent as ReactKeyboardEvent,
  type FormEvent as ReactFormEvent,
} from "react";
import { Play, Volume1, Volume2, VolumeX } from "lucide-react";
import { t, useLanguage, type Language } from "../i18n";
import { acceptsMenuInput, menuAction } from "./menuAction";
import { MenuAudio, supportsWorkshop } from "./menuAudio";

const heading: Record<Language, string> = {
  ko: "메뉴 효과음", en: "Menu sounds", ja: "メニュー操作音",
  "zh-Hans": "菜单音效", "zh-Hant": "選單音效", de: "Menütöne",
  es: "Sonidos del menú", fr: "Sons du menu", "pt-BR": "Sons do menu",
  vi: "Âm thanh trình đơn", ru: "Звуки меню", ar: "أصوات القائمة",
};

export const MenuContext = createContext<MenuAudio | null>(null);
function useAudio(live: boolean, workshopOnly = false) {
  const [audio] = useState(() => new MenuAudio(workshopOnly));
  useLayoutEffect(() => {
    if (!live) return;
    const change = () => document.hidden ? audio.leave() : audio.enter();
    const hide = () => audio.leave();
    change();
    document.addEventListener("visibilitychange", change);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", change);
    return () => {
      document.removeEventListener("visibilitychange", change);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", change);
      audio.leave();
    };
  }, [audio, live]);

  return audio;
}

export function useWorkshopSounds(live: boolean, version?: string) {
  const parent = useContext(MenuContext);
  const shared = parent && supportsWorkshop(version) ? parent : null;
  const local = useAudio(live && !shared, true);
  const audio = shared ?? local;

  useLayoutEffect(() => {
    if (!live || !parent || shared) return;
    const sync = () => local.setVolume(Math.max(0, parent.volume()));
    sync();
    return parent.subscribe(sync);
  }, [live, local, parent, shared]);

  useLayoutEffect(() => {
    if (live) return () => audio.cancelWorkshop();
  }, [audio, live]);

  return { audio, standalone: !parent };
}

export function useMenuSounds(live: boolean) {
  const audio = useAudio(live);
  function onClickCapture(event: ReactMouseEvent) {
    if (!event.nativeEvent.isTrusted) return;
    const cue = menuAction(event.target);
    if (cue) audio.play(cue);
  }

  function onKeyDownCapture(event: ReactKeyboardEvent) {
    const target = event.target;
    if (!acceptsMenuInput(target)) return;
    if (event.key === "Escape" && !event.repeat && target.closest("dialog[open]") &&
        !target.matches("input,select,textarea")) audio.play("close");
    // Native buttons already dispatch click on Enter / Space. These views
    // additionally handle keys themselves without dispatching a click.
    if (event.key === " " && !event.repeat && target.matches(".focus-assistant-cheek")) audio.play("cheek");
    if (target.closest(".co-photo")) {
      if (event.key === "ArrowRight") audio.play("nextPhoto");
      if (event.key === "ArrowLeft") audio.play("prevPhoto");
    }
  }

  function onChangeCapture(event: ReactFormEvent) {
    const target = event.target;
    if (!acceptsMenuInput(target)) return;
    if (target.matches("select:not(.lr-picker)")) audio.play("tab");
    if (target instanceof HTMLInputElement && target.type === "checkbox") audio.play(target.checked ? "on" : "off");
  }
  return { audio, events: { onClickCapture, onKeyDownCapture, onChangeCapture } };
}

function useLevel() {
  const audio = useContext(MenuContext)!;
  const level = useSyncExternalStore(audio.subscribe, audio.volume);
  return { audio, volume: Math.max(0, level), title: heading[useLanguage()] };
}

export function MenuMute({ className = "co-audio-key" }: { className?: string }) {
  const { audio, volume, title } = useLevel();
  const Icon = !volume ? VolumeX : volume < 45 ? Volume1 : Volume2;
  const action = title + " " + t(volume ? "소리 끄기" : "소리 켜기");
  return <button type="button" className={className} data-co-quiet=""
      aria-label={title} aria-pressed={!!volume} title={action} onClick={() => audio.toggle()}>
    <Icon size={17}/>
  </button>;
}

export function MenuVolume() {
  const { audio, volume, title } = useLevel();
  function commit() {
    audio.save();
    if (audio.volume() > 0) audio.play("sample");
  }
  return <div className="co-menu-audio" data-co-quiet="">
    <h2>{title}</h2>
    <div className="co-audio-tools">
      <MenuMute/>
      <input type="range" min="0" max="100" step="1" value={volume}
        aria-label={title + " " + t("음량")} aria-valuetext={volume + "%"}
        onChange={e => audio.setVolume(e.currentTarget.valueAsNumber)}
        onPointerUp={commit} onBlur={() => audio.save()} onPointerCancel={() => audio.save()}
        onKeyUp={e => { if (/^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) commit(); }}/>
      <output dir="ltr">{volume}%</output>
      <button type="button" className="co-audio-test" disabled={!volume} onClick={() => audio.play("sample")}>
        <Play size={14}/>{t("미리 듣기")}
      </button>
    </div>
  </div>;
}
