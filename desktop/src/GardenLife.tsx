import { useWeekStart } from "./WeekBeginning";
import { weekColumn, weekOrders } from "./weekOrder";
import { useDayInk, weekdayInk } from "./calendarInk";
import {
  memo,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useImperativeHandle,
  type Ref,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Moon,
  Sunrise,
  Check,
  Feather,
  Minus,
  Plus,
  Sparkles,
  Heart,
  BatteryMedium,
} from "lucide-react";
import { t, useLanguage } from "./i18n";
import { lookBack, monthName, neighborMonth, weekdayName } from "./gardenDates";
import {
  checkIn,
  addDays,
  clockTime,
  duration,
  formatDate,
  minutes,
  sleepMinutes,
  weekday,
  type CheckIn,
  type PlanView,
} from "./plannerData";
import { PlanError, usePlannerDraft } from "./PlannerControls";
import { moods, moodLabels } from "./PlannerJournal";
import { PhotoTray, useStudyAlbum } from "./StudyAlbum";

const moodTone = ["", "sky", "iris", "mint", "amber", "rose"];

const MoodMonth = memo(function MoodMonth({
  day,
  today,
  rows,
  move,
  disabled,
  current,
}: {
  day: string;
  today: string;
  rows: Record<string, CheckIn>;
  move: (to: string) => void;
  disabled: boolean;
  current: number;
}) {
  useLanguage();
  const month = day.slice(0, 7),
    first = month + "-01",
    next = neighborMonth(day, 1);
  const dateInk=useDayInk(day);
  const origin = useWeekStart();
  const date0 = addDays(first, -weekColumn(weekday(first),origin));
  const days = Array.from({ length: 42 }, (_, i) => addDays(date0, i)).filter(
    (date, i) => date < next || (i % 7 !== 0 && addDays(date, -(i % 7)) < next),
  );
  return (
    <section className="mood-calendar">
      <header>
        <h3>
          <CalendarDays size={16} />
          {monthName(day)}
        </h3>
        <button
          type="button"
          className="icon-button"
          disabled={disabled || first <= "1900-01-01"}
          aria-label={t("이전 달")}
          onClick={() => move(addDays(first, -1))}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          disabled={disabled || next > today}
          aria-label={t("다음 달")}
          onClick={() => move(next)}
        >
          <ChevronRight size={16} />
        </button>
      </header>
      <div className="mood-cells">
        {days.slice(0, 7).map((d,i) => (
          <small key={d} data-calendar-ink={weekdayInk(weekOrders[origin][i])}>{weekdayName(d)}</small>
        ))}
        {days.map((d) => {
          if (!d.startsWith(month)) return <i key={d} />;
          const score = day === d ? current : rows[d]?.mood || 0;
          const Face = moods[score - 1],
            name = [formatDate(d), score ? t(moodLabels[score - 1]) : ""]
              .filter(Boolean)
              .join("  ");
          return (
            <button
              key={d}
              type="button"
              title={name}
              aria-label={name}
              aria-pressed={day === d}
              data-color={moodTone[score]}
              disabled={disabled || d > today}
              onClick={() => move(d)}
            >
              {Face ? <Face size={17} /> : null}
              <span data-calendar-ink={dateInk(d)}>{+d.slice(-2)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
});

export const dialAngle = (x: number, y: number) =>
  Math.atan2(Math.max(0, 137 - y), 150 - x) / Math.PI;
const arc = (v: number) => [
  150 - 116 * Math.cos(Math.PI * v),
  137 - 116 * Math.sin(Math.PI * v),
];
const tickMarks = Array.from({ length: 25 }, (_, i) => {
  const [a, b] = arc(i / 24);
  return (
    <circle
      key={i}
      cx={150 + (a - 150) * 0.878}
      cy={137 + (b - 137) * 0.878}
      r={i % 6 === 0 ? 1.65 : 0.83}
      fill="#f2e8fd"
      opacity=".6"
    />
  );
});

type SleepTimes = Pick<CheckIn, "bed" | "wake">;
type Drag = {
  id: number;
  opening?: Animation;
  anchor: SleepTimes;
  inverse: DOMMatrix;
  x: number;
  y: number;
  minutes: number;
};

export function sleepWindow(anchor: SleepTimes, span: number): SleepTimes {
  if (anchor.bed && !anchor.wake) {
    return { bed: anchor.bed, wake: clockTime((minutes(anchor.bed) + span) % 1440) };
  }
  const wake = anchor.wake || "07:00";
  return { wake, bed: clockTime((minutes(wake) + 1440 - span) % 1440) };
}

const MoonDial = memo(function MoonDial({ journal, day, bed, wake, set }: SleepTimes & {
  journal: Record<string, CheckIn>;
  day: string;
  set: (patch: Partial<SleepTimes>) => void;
}) {
  const dateInk = useDayInk(day);
  const lang = useLanguage();
  const ink = useId();
  const gesture = useRef<Drag | undefined>(undefined);
  const value = sleepMinutes({ bed, wake });
  const length = 12 * 60,
    ratio = Math.min(1, value / length),
    [x, y] = arc(ratio);
  const week = useMemo(() => lookBack(day).map(d => ({
    date: d, weekday: weekdayName(d), title: formatDate(d),
    past: sleepMinutes(journal[d] ?? { bed: "", wake: "" }),
  })), [day, journal, lang]);

  function choose(n: number) {
    const span = Math.min(Math.max(value, length), Math.max(15, Math.round(n)));
    if (value !== span) set(sleepWindow({ bed, wake }, span));
  }
  function point({ x, y, inverse }: Drag) {
    return new DOMPoint(x, y).matrixTransform(inverse);
  }
  function sample(state: Drag) {
    if (state.opening) {
      const inverse = track.current?.getScreenCTM()?.inverse();
      if (inverse && Number.isFinite(inverse.a)) state.inverse = inverse;
      if (state.opening.playState !== "running") state.opening = undefined;
    }
    const p = point(state);
    const n = Math.max(15, Math.round(dialAngle(p.x, p.y) * length / 15) * 15);
    if (state.minutes === n) return;
    state.minutes = n;
    set(sleepWindow(state.anchor, n));
  }
  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !e.isPrimary || gesture.current) return;
    const svg = e.currentTarget;
    const inverse = svg.getScreenCTM()?.inverse();
    if (!inverse || !Number.isFinite(inverse.a)) return;
    const state: Drag = {
      opening: svg.closest("dialog")?.getAnimations().find(a => a.id === "calix:open"),
      id: e.pointerId, anchor: { bed, wake }, minutes: value, inverse, x: e.clientX, y: e.clientY,
    };
    const p = point(state);
    if (Math.hypot(p.x - 150, p.y - 137) < 68) return;
    svg.setPointerCapture(state.id);
    svg.focus({ preventScroll: true });
    gesture.current = state;
    sample(state);
  }
  function drag(e: PointerEvent<SVGSVGElement>) {
    const state = gesture.current;
    if (state?.id !== e.pointerId) return;
    state.x = e.clientX;
    state.y = e.clientY;
    sample(state);
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    const state = gesture.current;
    if (state?.id !== e.pointerId) return;
    if (e.type === "pointerup") {
      state.x = e.clientX;
      state.y = e.clientY;
    }
    sample(state);
    gesture.current = undefined;
  }
  const track = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    // After opening, movement never forces layout. Refresh geometry only
    // after moving or resizing the panel.
    function sync() {
      const state = gesture.current;
      if (!state) return;
      const inverse = track.current?.getScreenCTM()?.inverse();
      if (inverse && Number.isFinite(inverse.a)) state.inverse = inverse;
    }
    const observer = new ResizeObserver(sync);
    if (track.current) observer.observe(track.current);
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
      gesture.current = undefined;
    };
  }, []);
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    const amount: Record<string, number> = {
      Home: 15,
      End: length,
      ArrowLeft: value - 15,
      ArrowDown: value - 15,
      ArrowRight: value + 15,
      ArrowUp: value + 15,
      PageDown: value - 60,
      PageUp: value + 60,
    };
    if (e.key in amount) {
      e.preventDefault();
      choose(amount[e.key]);
    }
  };
  const displayed = value ? duration(value * 60) : t("미기록");
  return (
    <section className="lunar-log">
      <header>
        <h3>
          <Moon size={16} />
          {t("수면")}
        </h3>
        <button
          type="button"
          className="icon-button"
          disabled={value <= 15}
          aria-label={t("수면 15분 줄이기")}
          onClick={() => choose(value - 15)}
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          className="icon-button"
          disabled={value >= length}
          aria-label={t("수면 15분 늘리기")}
          onClick={() => choose(value + 15)}
        >
          <Plus size={14} />
        </button>
      </header>
      <div className="lunar-scene">
        <svg
          ref={track}
          className="moon-dial"
          viewBox="0 0 300 154"
          role="slider"
          tabIndex={0}
          aria-label={t("수면 시간")}
          aria-valuemin={0}
          aria-valuemax={Math.max(value, length)}
          aria-valuenow={value}
          aria-valuetext={displayed}
          onPointerDown={start}
          onPointerMove={drag}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          onKeyDown={key}
        >
          <defs>
            <linearGradient id={ink + "sky"} x1="0" x2="1">
              <stop stopColor="#aa87f7" />
              <stop offset=".63" stopColor="#f0c9f2" />
              <stop offset="1" stopColor="#ffdb9c" />
            </linearGradient>
            <radialGradient id={ink + "halo"}>
              <stop stopColor="#fffac9" stopOpacity=".72" />
              <stop offset="1" stopColor="#ffd9eb" stopOpacity="0" />
            </radialGradient>
          </defs>
          {tickMarks}
          <path
            d="M34 137A116 116 0 0 1 266 137"
            fill="none"
            strokeWidth="8"
            stroke="#ddd9ff34"
            strokeLinecap="round"
          />
          <path
            d="M34 137A116 116 0 0 1 266 137"
            fill="none"
            strokeWidth="8"
            stroke={"url(#" + ink + "sky)"}
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={100 * ratio + " 101"}
          />
          <g transform={"translate(" + x + " " + y + ")"}>
            <circle r="24" fill={"url(#" + ink + "halo)"} />
            <circle r="13" fill="#fff9ea" />
            <path fill="#dbd2ec" d="M3 -12A12 12 0 1 1 -7 10A13 12 0 0 0 3 -12" />
            <g fill="#cfc3e0">
              <circle cx="-6" cy="1" r="2" />
              <circle cx="-1" cy="6" r="1" />
              <circle cx="6" cy="-6" r="1.7" />
            </g>
          </g>
        </svg>
        <div aria-hidden>
          <small>
            ZZ<span>Z</span>
          </small>
          <strong>{displayed}</strong>
          <span>{t("달을 끌어 조절")}</span>
        </div>
      </div>
      <div className="lunar-edit">
        <label>
          <span>
            <Moon size={13} />
            {t("취침")}
          </span>
          <input
            type="time"
            aria-label={t("취침")}
            value={bed}
            onChange={(e) => set({ bed: e.target.value })}
          />
        </label>
        <label>
          <span>
            <Sunrise size={13} />
            {t("기상")}
          </span>
          <input
            type="time"
            aria-label={t("기상")}
            value={wake}
            onChange={(e) => set({ wake: e.target.value })}
          />
        </label>
      </div>
      <div className="moon-week" aria-label={t("최근 7일")}>
        {week.map(({ date: d, weekday, title, past }) => {
          const span = d === day ? value : past;
          return (
            <div
              key={d}
              title={title + " / " + (span ? duration(span * 60) : t("미기록"))}
            >
              <i>
                <b style={{ height: Math.min((span / length) * 100, 100) + "%" }} />
              </i>
              <small data-calendar-ink={dateInk(d)}>{weekday}</small>
            </div>
          );
        })}
      </div>
    </section>
  );
});

type Log = Pick<CheckIn, "mood" | "energy" | "bed" | "wake" | "gratitude" | "win" | "oneLine">;
function prepare(entry: CheckIn): Log {
  return {
    bed: entry.bed,
    wake: entry.wake,
    mood: entry.mood,
    energy: entry.energy || 0,
    oneLine: entry.oneLine,
    win: entry.win,
    gratitude: [0, 1, 2].map((i) => entry.gratitude?.[i] || ""),
  };
}
const DailyNotes = memo(function DailyNotes({ patch, ...draft }: Pick<Log, "mood" | "energy" | "gratitude" | "oneLine"> & {
  patch: (entry: Partial<Log>) => void;
}) {
  useLanguage();
  return (
    <section className="day-moods">
      <h3>
        <Heart size={17} />
        {t("오늘의 기분")}
      </h3>
      <div className="mood-faces">
        {moods.map((Face, i) => (
          <button
            type="button"
            key={i}
            data-color={moodTone[i + 1]}
            aria-pressed={draft.mood === i + 1}
            onClick={() => patch({ mood: draft.mood === i + 1 ? 0 : i + 1 })}
          >
            <Face size={24} />
            <span>{t(moodLabels[i])}</span>
          </button>
        ))}
      </div>
      <div className="log-energy">
        <label>
          <BatteryMedium size={15} />
          {t("활력")}
          <input
            type="range"
            min="0"
            max="5"
            value={draft.energy}
            aria-valuetext={draft.energy ? draft.energy + " / 5" : t("미기록")}
            onChange={(e) => patch({ energy: +e.target.value })}
          />
        </label>
        <small>{draft.energy ? draft.energy + " / 5" : t("미기록")}</small>
      </div>
      <h3>
        <Sparkles size={17} />
        {t("좋았던 일 세 가지")}
      </h3>
      {draft.gratitude?.map((s, i) => (
        <label className="life-favor" key={i}>
          <span>0{i + 1}</span>
          <input
            type="text"
            aria-label={t("좋았던 일 {0}", [i + 1])}
            value={s}
            maxLength={120}
            onChange={(e) =>
              patch({
                gratitude: draft.gratitude!.map((a, j) =>
                  j === i ? e.target.value : a,
                ),
              })
            }
          />
        </label>
      ))}
      <label className="log-field">
        <span>
          <Feather size={16} />
          {t("오늘의 한 줄")}
        </span>
        <input
          type="text"
          value={draft.oneLine}
          maxLength={80}
          onChange={(e) => patch({ oneLine: e.target.value })}
        />
      </label>
    </section>
  );
});

export function LifeEntry({
  plan,
  actions,
  close,
  photo,
  guard,
}: PlanView & { close: () => void; photo: boolean; guard: Ref<() => boolean> }) {
  const original = checkIn(plan),
    [draft, change] = useState(() => prepare(original));
  const [switchTo, request] = useState("");
  const album = useStudyAlbum(plan.rev.slice(0, 32), plan.day.slice(0, 7), photo);
  const busy = actions.busy || album.pending,
    valid = !draft.bed || draft.bed !== draft.wake;
  const dirty = JSON.stringify(draft) !== JSON.stringify(prepare(original));
  const exit = usePlannerDraft(close, busy, [draft]);
  useImperativeHandle(guard, () => exit.beforeClose);
  const { day, today } = plan;
  const patch = useCallback((update: Partial<Log>) => change(old => ({ ...old, ...update })), []);
  const move = useCallback((to: string) => {
    if (busy || to === day) return;
    if (dirty) request(to);
    else actions.read(to);
  }, [busy, day, dirty, actions.read]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    if (!dirty || (await actions.save("day", { id: day, ...draft }))) {
      if (switchTo) actions.read(switchTo);
      else close();
    }
  }
  const todayMonth = day.slice(0, 7);
  const days = useMemo(() => !photo ? [] : Array.from(
    new Set([...Object.keys(plan.journal), ...Object.keys(album.photos || {})]),
  )
    .filter(
      (d) =>
        d.startsWith(todayMonth) &&
        (album.photos?.[d]?.length ||
          plan.journal[d]?.win ||
          plan.journal[d]?.oneLine ||
          plan.journal[d]?.gratitude?.some(Boolean)),
    )
    .sort()
    .reverse(), [photo, plan.journal, album.photos, todayMonth]);
  return (
    <>
      <form onSubmit={save}>
        <div className="garden-dayline">
          <button
            className="icon-button"
            type="button"
            disabled={busy || day <= "1900-01-01"}
            aria-label={t("이전 날")}
            onClick={() => move(addDays(day, -1))}
          >
            <ChevronLeft size={17} />
          </button>
          <strong>{formatDate(day, "long")}</strong>
          <button
            type="button"
            className="icon-button"
            disabled={busy || day >= today}
            aria-label={t("다음 날")}
            onClick={() => move(addDays(day, 1))}
          >
            <ChevronRight size={17} />
          </button>
          <button type="button" disabled={busy || day === today} onClick={() => move(today)}>
            {t("오늘")}
          </button>
        </div>
        <div className="life-pages" data-album={photo || undefined} inert={actions.busy}>
          {!photo ? (
            <>
              <MoonDial
                bed={draft.bed}
                wake={draft.wake}
                journal={plan.journal}
                day={day}
                set={patch}
              />
              <DailyNotes patch={patch} mood={draft.mood} energy={draft.energy}
                gratitude={draft.gratitude} oneLine={draft.oneLine} />
            </>
          ) : (
            <>
              <section className="album-current">
                <PhotoTray album={album} day={day} blocked={busy} />
                <label className="log-field">
                  <span>
                    <Feather size={16} />
                    {t("오늘의 한 줄")}
                  </span>
                  <input
                    type="text"
                    value={draft.oneLine}
                    maxLength={80}
                    onChange={(e) => patch({ oneLine: e.target.value })}
                  />
                </label>
                <label className="log-field">
                  <span>
                    <Sparkles size={16} />
                    {t("칭찬 일기")}
                  </span>
                  <textarea
                    maxLength={320}
                    rows={4}
                    value={draft.win}
                    onChange={(e) => patch({ win: e.target.value })}
                    placeholder={t("내가 잘한 일")}
                  />
                </label>
              </section>
              <section className="album-shelf">
                <header>
                  <h3>{monthName(day)}</h3>
                  <small>{t("{0}일", [days.length])}</small>
                </header>
                <div>
                  {days.map((d) => {
                    const items = album.photos?.[d] ?? [],
                      row = plan.journal[d];
                    return (
                      <button
                        type="button"
                        className="garden-photo"
                        key={d}
                        aria-pressed={day === d}
                        disabled={busy}
                        onClick={() => move(d)}
                      >
                        {items[0] ? (
                          <img src={items[0].thumb} alt={t("공부 사진")} />
                        ) : (
                          <div className="photo-page">
                            <Feather size={24} />
                          </div>
                        )}
                        <time>{formatDate(d)}</time>
                        <span>
                          {row?.oneLine ||
                            row?.win ||
                            row?.gratitude?.find(Boolean) ||
                            t("사진 {0}장", [items.length])}
                        </span>
                      </button>
                    );
                  })}
                  {!days.length && (
                    <small>{album.photos ? t("이달의 기록 없음") : t("불러오는 중")}</small>
                  )}
                </div>
              </section>
            </>
          )}
          <MoodMonth
            day={day}
            today={today}
            current={draft.mood}
            rows={plan.journal}
            move={move}
            disabled={busy}
          />
        </div>
        <PlanError actions={actions} inline />
        <footer className="garden-footer">
          {!valid && <strong role="alert">{t("취침 시각과 기상 시각이 같습니다.")}</strong>}
          {switchTo ? (
            <>
              <span>{t("저장 후 {0}로 이동할까요?", [formatDate(switchTo)])}</span>
              <button type="button" disabled={busy} onClick={() => request("")}>
                {t("계속 편집")}
              </button>
              <button type="button" disabled={busy} onClick={() => actions.read(switchTo)}>
                {t("저장 안 함")}
              </button>
            </>
          ) : (
            <button type="button" onClick={exit.cancel} disabled={busy}>
              {t("취소")}
            </button>
          )}
          <button type="submit" className="primary" disabled={!valid || busy}>
            <Check size={16} />
            {t(switchTo ? "저장 후 이동" : "저장")}
          </button>
        </footer>
      </form>
      {exit.confirmation}
    </>
  );
}
