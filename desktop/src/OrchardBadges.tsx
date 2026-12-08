import { useEffect, useState } from "react";
import {
  Aperture, Apple, Archive, Banana, Bed, BookOpen, Bookmark, CalendarHeart, Check, Clock4, Coffee, Compass,
  CookingPot, Flame, Flower2, Footprints, Handshake, HeartHandshake,
  Hourglass, Leaf, LibraryBig, Lock, MoonStar, Orbit, ShoppingBasket, Sprout,
  Sun, Ticket, TreeDeciduous, TreePine, Trees, Trophy, Infinity as InfinityIcon, Telescope, KeyRound, Gem, type LucideIcon,
} from "lucide-react";
import qaWordmark from "./assets/calix-qa-tester-wordmark.svg";
import { DeveloperBadge } from "./DeveloperBadge";
import badgeNames from "../../learning_calendar/orchard_badge_catalog.json";
import { rpc } from "./bridge";
import { locale, t, useLanguage } from "./i18n";

const goals = {
  meals: ["먹이 {0}개 주기", 1],
  biggest_meal_day: ["하루에 먹이 {0}개 주기", 1],
  pets: ["쓰다듬기 {0}회", 1],
  pet_days: ["쓰다듬은 날 {0}일", 1],
  study_days: ["하루 10분 이상 집중 {0}일", 1],
  review_days: ["하루 10분 이상 복습 {0}일", 1],
  activities: ["서로 다른 학습 항목 {0}개 기록", 1],
  focused_seconds: ["누적 집중 {0}시간", 3600],
  best_day_seconds: ["하루에 {0}시간 집중", 3600],
  hyper_days: ["하루 4시간 이상 집중 {0}일", 1],
  level: ["성장 Lv. {0} 도달", 1],
  rest_days: ["하루 1분 이상 휴식 {0}일", 1],
  shared_days: ["10분 이상 집중하고 돌본 날 {0}일", 1],
  longest_streak: ["하루 10분 이상 집중 {0}일 연속", 1],
  longest_endurance_streak: ["하루 4시간 이상 집중 {0}일 연속", 1],
  deep_days: ["하루 6시간 이상 집중 {0}일", 1],
  steady_days: ["하루 2시간 이상 집중 {0}일", 1],
  longest_hyper_weeks: ["주 3일 이상, 12시간 집중 {0}주 연속", 1],
} as const;

type Metric = keyof typeof goals;
type Counts = Record<Metric, number> & { qa_tester: boolean; overrides?: Record<string, "grant" | "revoke"> };
type Badge = readonly [name: keyof typeof badgeNames, icon: LucideIcon, metric: Metric, goal: number, revealAt?: number];
type Category = { id: string; label: string; badges: readonly Badge[] };

const categories = [
  { id: "care", label: "돌봄", badges: [
    ["care-1", Apple, "meals", 1],
    ["care-2", ShoppingBasket, "meals", 25],
    ["care-3", HeartHandshake, "pets", 30],
    ["care-4", CalendarHeart, "pet_days", 14],
    ["care-5", CookingPot, "biggest_meal_day", 10],
  ] },
  { id: "study", label: "집중", badges: [
    ["study-1", Sprout, "study_days", 1],
    ["study-2", Leaf, "study_days", 7],
    ["study-3", TreeDeciduous, "study_days", 30],
    ["study-4", Trees, "study_days", 120],
    ["study-5", TreePine, "study_days", 365],
  ] },
  { id: "review", label: "복습", badges: [
    ["review-1", Bookmark, "review_days", 1],
    ["review-2", Flame, "review_days", 3],
    ["review-3", BookOpen, "review_days", 20],
    ["review-4", LibraryBig, "activities", 8],
    ["review-5", Archive, "activities", 20],
  ] },
  { id: "time", label: "시간", badges: [
    ["time-1", Hourglass, "focused_seconds", 1],
    ["time-2", Sun, "best_day_seconds", 4],
    ["time-3", MoonStar, "hyper_days", 10],
    ["time-4", Clock4, "focused_seconds", 100],
    ["time-5", Orbit, "focused_seconds", 1000],
  ] },
  { id: "growth", label: "성장 단계", badges: [
    ["growth-1", Banana, "level", 2],
    ["growth-2", Aperture, "level", 4],
    ["growth-3", Ticket, "level", 8],
    ["growth-4", Flower2, "level", 9, 9],
    ["growth-5", Trophy, "level", 20, 9],
  ] },
  { id: "journey", label: "여정", badges: [
    ["journey-1", Coffee, "rest_days", 1],
    ["journey-2", Bed, "rest_days", 7],
    ["journey-3", Footprints, "shared_days", 1],
    ["journey-4", Handshake, "shared_days", 30],
    ["journey-5", Compass, "longest_streak", 7],
  ] },
  { id: "hardcore", label: "하드코어", badges: [
    ["hardcore-1", Gem, "longest_hyper_weeks", 16],
    ["hardcore-2", CalendarHeart, "steady_days", 360],
    ["hardcore-3", InfinityIcon, "shared_days", 400],
    ["hardcore-4", KeyRound, "review_days", 300],
    ["hardcore-5", Telescope, "focused_seconds", 1350],
  ] },
] as const satisfies readonly Category[];

const alternatives: Partial<Record<Badge[0], [Metric, number]>> = {
  "hardcore-1": ["longest_endurance_streak", 100],
  "hardcore-2": ["deep_days", 120],
};

function badgeTargets(badge: Badge): [Metric, number][] {
  const alternate = alternatives[badge[0]];
  return alternate ? [[badge[2], badge[3]], alternate] : [[badge[2], badge[3]]];
}

function badgeDescription(badge: Badge, format: (value: number) => string) {
  return badgeTargets(badge).map(([metric, goal]) => t(goals[metric][0], [format(goal)])).join(" / " + t("또는") + " ");
}

function isEarned(badge: Badge, counts: Counts) {
  const override = counts.overrides?.[badge[0]];
  return override ? override === "grant" : badgeTargets(badge).some(([metric, goal]) => (counts[metric] ?? 0) >= goal * goals[metric][1]);
}

export function orchardBadgeRequirements(earnedTier: number, format: (value: number) => string) {
  return categories.map(group => ({
    id: group.id,
    label: t(group.label),
    badges: group.badges.flatMap((badge: Badge) => {
      const [id, icon, , , revealAt] = badge;
      return revealAt && earnedTier + 1 < revealAt ? [] : [{ id, icon, name: t(badgeNames[id]), description: badgeDescription(badge, format) }];
    }),
  }));
}

export function OrchardBadges() {
  useLanguage();
  const [category, setCategory] = useState<string | null>(null);
  const [earnedOnly, setEarnedOnly] = useState(false);
  const [counts, setCounts] = useState<Counts>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      void rpc<Counts>("focus.orchard.badges").then(result => {
        if (live && current === request) { setCounts(result); setFailed(false); }
      }).catch(() => { if (live && current === request) setFailed(true); });
    };
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener("calix:focus-rewards-changed", load);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("calix:focus-rewards-changed", load);
    };
  }, [retry]);
  if (!counts) return failed ? <div className="orchard-journal-retry">
    <p role="status">{t("기념 배지를 불러오지 못했습니다.")}</p>
    <button type="button" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>{t("다시 시도")}</button>
  </div> : <p role="status">{t("불러오는 중")}</p>;

  const total = categories.reduce((sum, group) => sum + group.badges.length, 0);
  const earned = categories.reduce((sum, group) => sum + group.badges.filter(badge => isEarned(badge, counts)).length, 0);
  const format = new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 });
  const groups = categories.filter(group => !category || group.id === category);
  const hasVisible = groups.some(group => !earnedOnly || group.badges.some(badge => isEarned(badge, counts)));

  return <section className="orchard-journal-panel orchard-badges">
    <div className="calix-special-badges orchard-special-badges">
      <aside className="orchard-qa-badge" data-granted={counts.qa_tester}>
        <img className="qa-wordmark" src={qaWordmark} alt="Calix QA Tester" />
        {counts.qa_tester ? <Check size={17} aria-label={t("획득")} /> : <Lock size={15} aria-label={t("잠김")} />}
      </aside>
      {counts.overrides?.["calix-developer"] === "grant" && <DeveloperBadge />}
    </div>
    <header>
      <h3>{t("기념 배지")}</h3>
      <strong>{earned} / {total}</strong>
    </header>
    <div className="orchard-badge-controls">
      <div className="segmented orchard-badge-categories" role="group" aria-label={t("배지 분류")}>
        <button type="button" aria-pressed={category === null} className={!category ? "selected" : undefined}
          onClick={() => setCategory(null)}>{t("전체")}</button>
        {categories.map(group => <button type="button" key={group.id} aria-pressed={category === group.id}
          className={category === group.id ? "selected" : undefined} onClick={() => setCategory(group.id)}>{t(group.label)}</button>)}
      </div>
      <label><input type="checkbox" checked={earnedOnly} onChange={event => setEarnedOnly(event.target.checked)} />
        {t("획득한 배지만")}</label>
    </div>
    {groups.map(group => {
      const badges = group.badges.map((badge, index) => ({ badge, index, done: isEarned(badge, counts) }))
        .filter(({ done }) => !earnedOnly || done);
      return badges.length > 0 && <section className="orchard-badge-group" key={group.id} data-category={group.id}>
        <h4>{t(group.label)}</h4>
        <ul className="orchard-badge-list">
          {badges.map(({ badge, index, done }) => {
            const [name, Icon, , , revealAt] = badge;
            if (revealAt && counts.level < revealAt && !done) return <li key={name} data-design={index} data-secret="true">
              <span className="orchard-medal" aria-hidden="true"><Lock size={19} /></span>
              <strong>???</strong>
              <small>{t("잠김")}</small>
            </li>;
            const [[metric, goal]] = badgeTargets(badge).sort(([left, a], [right, b]) =>
              (counts[right] ?? 0) / (b * goals[right][1]) - (counts[left] ?? 0) / (a * goals[left][1]));
            const [, scale] = goals[metric];
            const required = goal * scale;
            const current = Math.min(counts[metric] ?? 0, required);
            const revoked = counts.overrides?.[name] === "revoke";
            const description = badgeDescription(badge, value => format.format(value));
            return <li key={name} data-design={index} data-complete={done}>
              <span className="orchard-medal" aria-hidden="true"><Icon size={23} strokeWidth={1.65} /></span>
              <strong>{t(badgeNames[name])}</strong>
              <small>{description}</small>
              {done ? <Check className="orchard-badge-status" size={13} aria-label={t("획득")} /> : revoked ? <Lock size={13} aria-label={t("잠김")} /> : <div className="orchard-badge-progress">
                <progress max={required} value={current} aria-label={description} />
                <span>{format.format(current / scale)} / {format.format(goal)}</span>
              </div>}
            </li>;
          })}
        </ul>
      </section>;
    })}
    {!hasVisible && <p role="status">{t("획득한 배지 없음")}</p>}
  </section>;
}
