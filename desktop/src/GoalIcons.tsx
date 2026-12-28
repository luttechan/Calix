import {
  Target,
  BookOpen,
  GraduationCap,
  Coffee,
  Sprout,
  Languages,
  Footprints,
  Music,
  Star,
  Plane,
  Code,
  Heart,
} from "lucide-react";
import { t } from "./i18n";
import { type GoalSymbol } from "./plannerData";

const symbols = {
  target: [Target, "목표"],
  book: [BookOpen, "독서"],
  graduation: [GraduationCap, "학업"],
  coffee: [Coffee, "휴식"],
  sprout: [Sprout, "습관"],
  languages: [Languages, "외국어"],
  run: [Footprints, "운동"],
  music: [Music, "음악"],
  star: [Star, "별"],
  plane: [Plane, "여행"],
  code: [Code, "개발"],
  heart: [Heart, "건강"],
} as const;
export function GoalIcon({ icon = "target", size = 17 }: { icon?: GoalSymbol; size?: number }) {
  const Icon = (symbols[icon] ?? symbols.target)[0];
  return <Icon size={size} aria-hidden />;
}
export function GoalMark({
  icon,
  change,
}: {
  icon?: GoalSymbol;
  change: (icon: GoalSymbol) => void;
}) {
  return (
    <div role="group" aria-label={t("목표 아이콘")} className="goal-marks">
      {(Object.keys(symbols) as GoalSymbol[]).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={k === (icon || "target")}
          aria-label={t(symbols[k][1])}
          title={t(symbols[k][1])}
          onClick={() => change(k)}
        >
          <GoalIcon icon={k} size={17} />
        </button>
      ))}
    </div>
  );
}
