import { useDayInk, type DateInk } from "./calendarInk";
import { useEffect, useState } from "react";
import { Check, ChevronRight, Maximize2, Palette } from "lucide-react";
import { Modal, useCalix } from "./App";
import { dateKey } from "./dates";
import { formatFullDate } from "./dateEra";
import { locale, t, useLanguage } from "./i18n";
import { clockId, clockNames, clockParts, clockGroups, type ClockId, type ClockReading } from "./clockThemes";
import { ClockFace } from "./ClockFace";
import { ClockHarvest } from "./ClockLandscape";
import { Backdrop, OrchardBackdrop } from "./ClockScenes";
import { defaultStyle, type ClockStyle } from "./clockStyle";
import { ClockEditor, useClockPhoto } from "./ClockEditor";
import type { Sky } from "./plannerData";
import "./home-clock.css";
import { SkyControl } from "./Valley";
import { useCurrentWeather } from "./Weather";
import { useGlassSettings } from "./glassTheme";

const previewTime = clockParts(Date.UTC(2020, 0, 1, 1, 9, 36));

export function useKoreanDay() {
  const [day, setDay] = useState(() => dateKey());
  useEffect(() => {
    let timer: number;
    const check = () => {
      clearTimeout(timer);
      const now = Date.now();
      setDay(dateKey(new Date(now)));
      timer = window.setTimeout(check, 86400000 - ((now + 9 * 3600000) % 86400000) + 20);
    };
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return day;
}

type StageProps = {
  panorama?: boolean;
  clock: ClockId;
  weather?: Sky | "";
  caption?: ClockCaption;
  style?: ClockStyle;
  photo?: string;
};
function Stage({
  panorama,
  clock,
  weather,
  caption,
  reading,
  mini = false,
  style = defaultStyle,
  photo,
}: StageProps & { reading: ClockReading; mini?: boolean }) {
  const harvest = clock === "orchard";
  const Background = harvest ? OrchardBackdrop : Backdrop;
  return (
    <span
      className="clock-artwork"
      data-model={clock}
      data-ink={style.ink}
      data-align={style.align}
      data-compact={mini || undefined}
    >
      {!panorama && <Background style={style} photo={photo} hour={reading.h} weather={weather} />}
      {!panorama && harvest && <ClockHarvest small={mini} />}
      {!mini && caption && <span className="clock-caption">{caption.label}{"   "}<span data-calendar-ink={caption.tone}>{caption.weekday}</span></span>}
      <ClockFace clock={harvest ? "plain" : clock} reading={reading} preview={mini} />
    </span>
  );
}

function Sample({ clock }: { clock: ClockId }) {
  return (
    <span aria-hidden="true" className="clock-sample">
      {clock === "orchard" ? (
        <Stage clock="orchard" reading={previewTime} mini />
      ) : (
        <ClockFace clock={clock} reading={previewTime} preview />
      )}
    </span>
  );
}
function LiveClock(props: StageProps) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: number;
    const tick = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      timer = window.setTimeout(tick, 1000 - (current % 1000) + 10);
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const reading = clockParts(now);
  return (
    <time
      className="calix-live-clock"
      dateTime={reading.time}
      role="timer"
      aria-label={reading.time}
      aria-live="off"
    >
      <Stage {...props} reading={reading} />
    </time>
  );
}

function Picker({ onClose, caption, weather }: { onClose: () => void; caption: ClockCaption; weather?: Sky | "" }) {
  useLanguage();
  const { data } = useCalix();
  const current = clockId(data.preferences.home_clock);
  const [clock, choose] = useState(current);
  const [group, setGroup] = useState(
    () => clockGroups.find((x) => Object.hasOwn(x.clocks, current)) ?? clockGroups[0],
  );
  return (
    <ClockEditor
      onClose={onClose}
      clock={clock}
      preview={(style, photo) => (
        <LiveClock clock={clock} caption={caption} weather={weather} style={style} photo={photo} />
      )}
    >
      <div className="clock-category">
        {clockGroups.map((family) => (
          <button
            type="button"
            key={family.key}
            onClick={() => setGroup(family)}
            aria-pressed={family === group}
          >
            {t(family.label)}
            <small>{Object.keys(family.clocks).length}</small>
          </button>
        ))}
      </div>
      <div className="clock-tiles" data-group={group.key} role="group" aria-label={t(group.label)}>
        {(Object.keys(group.clocks) as ClockId[]).map((id) => (
          <button key={id} type="button" onClick={() => choose(id)} aria-pressed={id === clock}>
            <Sample clock={id} />
            <span className="clock-tile-label">
              {t(clockNames[id])}
              {id === clock && <Check size={13} strokeWidth={3} aria-hidden />}
            </span>
          </button>
        ))}
      </div>
    </ClockEditor>
  );
}
type ClockCaption = {label:string; weekday:string; tone:DateInk | undefined};
function useCaption(day: string): ClockCaption {
  useLanguage();
  const { data } = useCalix();
  const ink=useDayInk(day);
  const label=formatFullDate(day,data.preferences.date_era);
  const weekday=new Intl.DateTimeFormat(locale(), {
    weekday: "long", timeZone: "UTC",
  }).format(new Date(day+"T12:00:00Z"));
  return {label,weekday,tone:ink(day)};
}

export function ClockSetting() {
  const caption = useCaption(useKoreanDay());
  const { data } = useCalix();
  const id = clockId(data.preferences.home_clock);
  const [open, setOpen] = useState(false);
  return (
    <div className="setting-row clock-setting" data-setting="clock">
      <div>
        <strong>{t("홈 시계")}</strong>
        <small>{t(clockNames[id])}</small>
      </div>
      <button type="button" aria-label={t("시계 테마 변경")} onClick={() => setOpen(true)}>
        <Sample clock={id} />
        <ChevronRight size={16} />
      </button>
      {open && <Picker caption={caption} onClose={() => setOpen(false)} />}
    </div>
  );
}

export function HomeClock({ day, weather: manual }: { day: string; weather?: Sky | "" }) {
  const caption = useCaption(day);
  const live = useCurrentWeather();
  const weather = live?.sky || manual;
  const { data } = useCalix();
  const clock = clockId(data.preferences.home_clock);
  const style = data.clockStyle ?? defaultStyle;
  const [mode, setMode] = useState<"expand" | "pick" | null>(null);
  const glass = useGlassSettings();
  const panorama = glass.enabled && (style.scene === "auto" || glass.scene === "orchard");
  const { photo } = useClockPhoto(style.scene === "photo" && (!panorama || mode === "expand") ? style.photoKey : "");
  return (
    <section className="home-clock" aria-label={t("홈 시계")}>
      <button
        className="clock-enlarge"
        type="button"
        onClick={() => setMode("expand")}
        title={t("시계 크게 보기")}
        aria-label={caption.label + " " + caption.weekday + " / " + t("시계 크게 보기")}
      >
        <LiveClock clock={clock} caption={caption} weather={weather} style={style} photo={photo} panorama={panorama} />
        <Maximize2 size={16} aria-hidden />
      </button>
      <SkyControl/>
      <button
        type="button"
        className="icon-button clock-palette"
        onClick={() => setMode("pick")}
        title={t("시계 테마 변경")}
        aria-label={t("시계 테마 변경")}
      >
        <Palette size={17} />
      </button>
      {mode === "pick" && <Picker caption={caption} weather={weather} onClose={() => setMode(null)} />}
      {mode === "expand" && (
        <Modal
          title={t(clockNames[clock])}
          className="clock-expanded"
          onClose={() => setMode(null)}
          headerActions={
            <button
              className="icon-button"
              type="button"
              title={t("시계 테마 변경")}
              aria-label={t("시계 테마 변경")}
              onClick={() => setMode("pick")}
            >
              <Palette size={17} />
            </button>
          }
        >
          <LiveClock clock={clock} caption={caption} weather={weather} style={style} photo={photo} />
        </Modal>
      )}
    </section>
  );
}
