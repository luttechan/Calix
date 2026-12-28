import { useCurrentWeather } from "./Weather";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Flower2,
  Plus,
  Minus,
  ListChecks,
  BookOpen,
  StretchHorizontal,
  Footprints,
  CalendarRange,
  Sparkles,
  ChartNoAxesColumn,
} from "lucide-react";
import { t } from "./i18n";
import { useCalix } from "./App";
import { saveGlass, useGlassSettings, type GlassScene } from "./glassTheme";
import { Valley } from "./Valley";
import { useWaterCount } from "./PlannerControls";
import { HabitEditor } from "./PlannerDaily";
import {
  addDays,
  checkIn,
  dueOn,
  routineStats,
  type Habit,
  type Planner,
  type PlanView,
  type Color,
} from "./plannerData";

export type GardenAction = "week" | "life" | "today";
const limit = 6;
const petals = Array.from({ length: 8 }, (_, i) => i * 45);
export function Ornament({ scene, lit }: { scene: GlassScene; lit: boolean }) {
  if (scene === "hill")
    return (
      <svg viewBox="0 0 40 56" aria-hidden className="leaf-specimen">
        <path
          d="M19 54Q24 36 19 18"
          fill="none"
          stroke="#4e9a6e"
          strokeWidth="2.9"
          strokeLinecap="round"
        />
        <path fill="#8ee08d" d="M21 45Q5 43 5 32Q19 31 21 45Z" />
        <path fill="#62bd85" d="M20 49Q23 33 37 36Q35 48 20 49Z" />
        <g className="plant-floret" fill="currentColor">
          {lit ? (
            <>
              {petals.map((a) => (
                <ellipse
                  key={a}
                  cx="19"
                  cy="11"
                  rx="4.4"
                  ry="9"
                  transform={"rotate(" + a + " 19 20)"}
                />
              ))}
              <circle cx="19" cy="20" r="6.4" fill="#ffdf88" />
              <circle cx="18" cy="18" r="3.6" fill="#fff6b2" />
            </>
          ) : (
            <>
              <path d="M19 32Q7 28 9 15L14 18L19 10L24 18L30 15Q30 29 19 32Z" />
              <path d="M19 32Q19 19 30 15Q31 28 19 32" fill="#ffffff5c" />
              <path d="M18 34Q7 31 9 26Q18 29 19 31L29 25Q27 34 18 34" fill="#67c28c" />
            </>
          )}
        </g>
      </svg>
    );
  if (scene === "reef")
    return (
      <svg viewBox="0 0 52 48" aria-hidden>
        <g className="plant-floret">
          <path d="M16 15Q36 4 50 24Q37 44 14 31L2 39Q5 24 0 12Z" fill="currentColor" />
          <path
            d="M19 14Q13 22 20 34M30 12Q23 20 31 34"
            strokeWidth="4"
            stroke="#fffbe8"
            fill="none"
          />
          <circle cx="40" cy="22" r="2.6" fill="#28304b" />
        </g>
      </svg>
    );
  if (scene === "pond")
    return (
      <svg viewBox="0 0 54 49" aria-hidden>
        <ellipse fill="#5ebb92" cx="27" cy="38" rx="26" ry="7" />
        <g fill="currentColor" className="plant-floret">
          {[-64, -39, 38, 63, 0].map((a) => (
            <path
              key={a}
              transform={"rotate(" + a + " 27 37)"}
              stroke="#ffedda"
              strokeWidth="1.2"
              d="M27 37Q13 22 27 6Q41 23 27 37Z"
            />
          ))}
          <path
            d="M27 37Q16 24 17 18Q31 22 27 37M27 37Q29 23 38 18Q38 33 27 37"
            fill="#fff3d8"
          />
        </g>
      </svg>
    );
  if (scene === "village")
    return (
      <svg viewBox="0 0 48 60" aria-hidden>
        <path stroke="#fbd48b" strokeWidth="2" d="M24 0V23" />
        <path d="M17 22L18 16H30L31 22" fill="#d18742" />
        <g className="plant-floret">
          <circle
            r="16"
            cx="24"
            cy="36"
            stroke="#ffe9a7"
            strokeWidth="2"
            fill={lit ? "currentColor" : "#abaeee51"}
          />
          <path d="M24 24Q25 36 36 36Q25 36 24 48Q23 36 12 36Q23 36 24 24Z" fill="#fffbd0" />
        </g>
      </svg>
    );
  if (scene === "orchard")
    return (
      <svg viewBox="0 0 48 54" aria-hidden>
        <path fill="#89d375" d="M24 19Q24 5 42 4Q40 16 24 19" />
        <path stroke="#77483d" d="M25 22Q24 9 17 7" fill="none" strokeWidth="3" />
        <g className="plant-floret">
          <path d="M24 19C-2 9-1 47 20 49H29C48 47 51 10 24 19Z" fill="currentColor" />
          <path stroke="#fffb" strokeWidth="4" d="M10 30Q11 25 15 25" strokeLinecap="round" />
          <path
            d="M20 34V37M31 34V37M24 38Q26 41 28 38"
            stroke="#241e3a"
            fill="none"
            strokeWidth="2"
          />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      <path
        className="plant-floret"
        strokeWidth="1.5"
        d="M24 3Q25 21 44 24Q26 26 24 45Q21 26 4 24Q22 22 24 3Z"
        stroke={lit ? "#fffbdf" : "#fff9ed"}
        fill={lit ? "currentColor" : "#8196e23d"}
      />
    </svg>
  );
}

export function todayHabits(plan: Planner) {
  const checks = checkIn(plan).checks;
  return plan.habits
    .filter((h) => dueOn(h, plan.day))
    .map((habit) => ({ habit, lit: checks.includes(habit.id) }));
}
export function toggleHabit({ plan, actions }: PlanView, habit: Habit) {
  if (actions.busy || !dueOn(habit, plan.day) || plan.day > plan.today) return;
  actions.toggleHabit(habit.id);
}
type Slot = ReturnType<typeof todayHabits>[number];

function Garland({
  items,
  scene,
  hover,
  select,
  disabled,
  toggle,
}: {
  items: Slot[];
  scene: GlassScene;
  hover: string;
  select: (id: string) => void;
  disabled: boolean;
  toggle: (habit: Habit) => void;
}) {
  const suspended = scene === "lake" || scene === "village";
  const space = scene === "orchard" ? 82 : 92;
  const xs = items.map(
    (_, i) => 50 + (space * (i - (items.length - 1) / 2)) / Math.max(5, items.length - 1),
  );
  const ys = items.map((_, i) =>
    scene === "lake"
      ? [53, 25, 48, 17, 49, 29][i]
      : scene === "village"
        ? [24, 41, 52, 52, 41, 24][i]
        : scene === "reef"
          ? [65, 24, 45, 72, 49, 21][i]
          : [54, 64, 44, 57, 43, 62][i],
  );
  return (
    <div className="valley-garland" role="group" aria-label={t("오늘의 습관")}>
      {suspended && (
        <svg
          className="sky-thread"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          {items.slice(1).map((item, i) => (
            <line
              key={item.habit.id}
              x1={xs[i]}
              x2={xs[i + 1]}
              y1={ys[i]}
              y2={ys[i + 1]}
              vectorEffect="non-scaling-stroke"
              className={item.lit && items[i].lit ? "shining" : ""}
            />
          ))}
        </svg>
      )}
      {items.map(({ habit, lit }, i) => (
        <button
          key={habit.id}
          type="button"
          className="growth-node"
          style={{ left: xs[i] + "%", top: ys[i] + "%" }}
          data-color={habit.color}
          disabled={disabled}
          onPointerEnter={() => select(habit.id)}
          onPointerLeave={() => select("")}
          data-lift={hover === habit.id || undefined}
          aria-label={habit.title}
          aria-pressed={lit}
          onClick={() => toggle(habit)}
        >
          <Ornament scene={scene} lit={lit} />
          <span className="garden-tip">{habit.title}</span>
        </button>
      ))}
    </div>
  );
}
export function WaterGlass({ plan, actions }: PlanView) {
  const { value, step: set } = useWaterCount({ plan, actions }),
    setting = useGlassSettings(),
    { notify } = useCalix();
  const id = "cup-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [edit, setEdit] = useState(false),
    [draft, setDraft] = useState("");
  const goal = setting.water;
  const bubbles = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    // Rewind the existing CSS animation. Inserting a new SVG subtree on
    // each tap invalidates the layout of the entire responsive workspace.
    if (!value) return;
    for (const animation of bubbles.current?.getAnimations?.() ?? []) {
      animation.currentTime = 0;
    }
  }, [value]);
  return (
    <section className="garden-water glass">
      <header>
        <Droplet size={17} />
        <h2>{t("물 마시기")}</h2>
      </header>
      <div className="garden-fill">
        <button
          type="button"
          aria-label={t("물 한 잔 추가")}
          className="water-tumbler"
          disabled={actions.busy || value === 99}
          onClick={() => set(1)}
        >
          <svg viewBox="0 0 104 120" aria-hidden>
            <defs>
              <clipPath id={id}>
                <path d="M14 12Q51 5 90 12L81 102Q56 116 23 102Z" />
              </clipPath>
              <linearGradient id={id + "glow"}>
                <stop stopColor="#ffffff8a" />
                <stop offset=".16" stopColor="#ffffff16" />
                <stop offset=".73" stopColor="#d9f2ff16" />
                <stop offset="1" stopColor="#ffffff73" />
              </linearGradient>
              <linearGradient id={id + "liquid"} x2=".16" y2="1">
                <stop stopColor="#8be6ff" />
                <stop offset="1" stopColor="#4487e9" />
              </linearGradient>
            </defs>
            <ellipse cx="52" cy="110" rx="29" ry="4.1" fill="#18106626" />
            <g clipPath={"url(#" + id + ")"}>
              <g
                className="rising-water"
                style={{
                  transform:
                    "translateY(" +
                    (value ? 102 - 84 * Math.min(1, value / goal) : 119) +
                    "px)",
                }}
              >
                <path fill={"url(#" + id + "liquid)"} d="M5 0Q52-7 99 0V115H5Z" opacity=".9" />
                <path
                  className="water-ripple"
                  fill="#b1f6ff"
                  d="M0 1Q15-6 35 0T65 1T105 0Q64 14 0 1Z"
                />
                <g ref={bubbles} className="water-drops" fill="#effcff" opacity=".8"
                   visibility={value ? undefined : "hidden"}>
                  <circle cx="33" cy="17" r="1.7" />
                  <circle cx="41" cy="29" r="2.1" />
                  <circle cx="67" cy="15" r="2.4" />
                  <circle cx="56" cy="41" r="1.2" />
                  <circle cx="31" cy="51" r="2.5" />
                </g>
              </g>
              <path fill={"url(#" + id + "glow)"} d="M0 0H104V118H0Z" />
            </g>
            <path
              d="M14 12L23 102Q56 116 81 102L90 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
            />
            <path
              d="M22 23L25 53M26 60L27 70"
              stroke="#fff"
              strokeOpacity=".71"
              strokeWidth="3.4"
              strokeLinecap="round"
            />
            <ellipse
              cx="52"
              cy="12"
              rx="38"
              ry="5"
              fill="#fff2"
              stroke="currentColor"
              strokeWidth="2.2"
            />
          </svg>
        </button>
        <div>
          <strong aria-live="polite">
            {value}
            <span> / {t("{0}잔", [goal])}</span>
          </strong>
          {edit ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!Number.isInteger(+draft) || +draft < 1 || +draft > 99) return;
                if (!saveGlass({ ...setting, water: +draft }))
                  notify(t("이 PC에 테마를 저장하지 못했습니다."), true);
                setEdit(false);
              }}
            >
              <input
                autoFocus
                type="number"
                aria-label={t("하루 목표")}
                min="1"
                max="99"
                required
                value={draft}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    setEdit(false);
                  }
                }}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" aria-label={t("저장")}>
                <Check size={14} />
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="cup-target"
              onClick={() => {
                setDraft(String(goal));
                setEdit(true);
              }}
            >
              {t("목표 변경")}
            </button>
          )}
          {!edit && (
            <div className="cup-step">
              <button
                type="button"
                disabled={actions.busy || !value}
                aria-label={t("물 한 잔 빼기")}
                onClick={() => set(-1)}
              >
                <Minus size={15} />
              </button>
              <button
                type="button"
                disabled={actions.busy || value === 99}
                aria-label={t("물 한 잔 추가")}
                onClick={() => set(1)}
              >
                <Plus size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function Garden({
  children,
  plan,
  actions,
  onOpen,
  viewDaily,
  custom,
}: {
  children: ReactNode;
  plan?: Planner;
  actions: PlanView["actions"];
  onOpen: (action: GardenAction) => void;
  viewDaily: () => void;
  custom: boolean;
}) {
  const { enabled, scene } = useGlassSettings();
  const [edit, setEdit] = useState<{ title: string; color: Color }>();
  const [filter, choose] = useState<"all" | "to" | "done">("all");
  const [hover, lift] = useState("");
  const [index, page] = useState(0);
  const slots = plan ? todayHabits(plan) : [];
  const n = slots.filter((s) => s.lit).length;
  const visible = slots.filter((s) => filter === "all" || s.lit === (filter === "done"));
  const maxPage = Math.max(0, Math.ceil(visible.length / limit) - 1),
    current = Math.min(index, maxPage);
  const displayed = visible.slice(current * limit, (current + 1) * limit);
  const toggle = (h: Habit) => {
    if (plan) toggleHabit({ plan, actions }, h);
  };
  const source = plan ? checkIn(plan) : null;
  const forecast = useCurrentWeather();
  // Preserve the original home tree when turning the preview off.
  return (
    <>
      <div
        className="home-start"
        data-garden={enabled ? scene : undefined}
        data-personal={(enabled && custom && scene !== "orchard") || undefined}
        data-finished={(enabled && slots.length > 0 && n === slots.length) || undefined}
      >
        {enabled && (
          <div className="valley-stage" key={scene}>
            <Valley name={scene} weather={forecast?.sky || source?.weather} />
            {slots.length > 0 && (
              <Garland
                items={displayed}
                scene={scene}
                hover={hover}
                select={lift}
                disabled={actions.busy}
                toggle={toggle}
              />
            )}
          </div>
        )}
        {children}
      </div>
      {enabled && plan && (
        <div className="garden-today">
          <section className="garden-panel glass">
            <header>
              <div>
                <Flower2 size={18} />
                <h2>{t("오늘의 습관")}</h2>
                {slots.length > 0 && (
                  <small aria-live="polite">
                    {n} / {slots.length}
                  </small>
                )}
              </div>
              {slots.length > 0 && (
                <div className="garden-filters" role="group" aria-label={t("습관")}>
                  {(
                    [
                      ["all", "전체"],
                      ["to", "미완료"],
                      ["done", "완료"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => {
                        choose(key);
                        page(0);
                      }}
                    >
                      {t(label)}
                    </button>
                  ))}
                </div>
              )}
              <div className="garden-shortcuts">
                {maxPage > 0 && (
                  <>
                    <button
                      type="button"
                      aria-label={t("이전")}
                      disabled={!current}
                      onClick={() => page(current - 1)}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <small>
                      {current + 1} / {maxPage + 1}
                    </small>
                    <button
                      type="button"
                      aria-label={t("다음")}
                      disabled={current === maxPage}
                      onClick={() => page(current + 1)}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </>
                )}
                {(
                  [
                    ["today", "오늘의 기록", Sparkles],
                    ["life", "생활 균형", ChartNoAxesColumn],
                    ["week", "주간 회고", CalendarRange],
                  ] as const
                ).map(([action, label, Icon]) => (
                  <button
                    type="button"
                    title={t(label)}
                    aria-label={t(label)}
                    key={action}
                    onClick={() => onOpen(action)}
                  >
                    <Icon size={15} />
                    <span>{t(label)}</span>
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t("습관 관리")}
                  title={t("습관 관리")}
                  onClick={viewDaily}
                >
                  <ListChecks size={16} />
                </button>
                <button
                  type="button"
                  disabled={actions.busy}
                  aria-label={t("습관 추가")}
                  title={t("습관 추가")}
                  onClick={() => setEdit({ title: "", color: "sky" })}
                >
                  <Plus size={18} />
                </button>
              </div>
            </header>
            {displayed.length > 0 ? (
              <div className="garden-tiles" data-count={displayed.length}>
                {displayed.map(({ habit, lit }) => {
                  const streak = routineStats(plan, habit, plan.day);
                  return (
                    <button
                      key={habit.id}
                      className="habit-tile"
                      type="button"
                      title={habit.title}
                      onClick={() => toggle(habit)}
                      aria-pressed={lit}
                      disabled={actions.busy}
                      data-color={habit.color}
                      data-lift={hover === habit.id || undefined}
                      onPointerEnter={() => lift(habit.id)}
                      onPointerLeave={() => lift("")}
                      onFocus={() => lift(habit.id)}
                      onBlur={() => lift("")}
                    >
                      <i>{lit && <Check size={14} />}</i>
                      <b>{habit.title}</b>
                      <span>
                        {streak.consecutive
                          ? t("연속 {0}회", [streak.consecutive])
                          : t("{0}회", [streak.done])}
                      </span>
                      <Ornament scene={scene} lit={lit} />
                      <em className="habit-week" aria-hidden>
                        {weekTrack(plan, habit).map((v, i) => (
                          <i data-result={v} key={i} />
                        ))}
                      </em>
                    </button>
                  );
                })}
              </div>
            ) : slots.length ? (
              <button type="button" className="garden-again" onClick={() => choose("all")}>
                {filter === "to" ? t("오늘의 습관을 모두 마쳤어요.") : t("완료한 습관 없음")}{" "}
                <ChevronRight size={15} />
              </button>
            ) : (
              <div className="garden-suggestions">
                {(
                  [
                    ["아침 산책", "amber", Footprints],
                    ["책 읽기", "sky", BookOpen],
                    ["스트레칭", "mint", StretchHorizontal],
                  ] as const
                ).map(([title, color, Icon]) => (
                  <button
                    key={title}
                    type="button"
                    disabled={actions.busy}
                    data-color={color}
                    onClick={() => setEdit({ title: t(title), color })}
                  >
                    <Icon size={19} />
                    <b>{t(title)}</b>
                    <Plus size={15} />
                  </button>
                ))}
              </div>
            )}
            {edit && (
              <HabitEditor
                plan={plan}
                actions={actions}
                preset={edit}
                close={() => {
                  setEdit(undefined);
                  choose("all");
                  page(0);
                }}
              />
            )}
          </section>
          <WaterGlass plan={plan} actions={actions} />
        </div>
      )}
    </>
  );
}
function weekTrack(plan: Planner, habit: Habit) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(plan.day, i - 6);
    return plan.journal[day]?.checks.includes(habit.id)
      ? "yes"
      : dueOn(habit, day)
        ? "miss"
        : "off";
  });
}
