import {
  Bird, BookOpen, Castle, Cherry, Compass, Crown, Eclipse, Feather, Flame, Flower2,
  Gem, Hourglass, KeyRound, Leaf, MoonStar, Orbit, Snowflake, Sunrise, Trees, Waves, type LucideIcon,
} from "lucide-react";
import { currentLanguage, locale, t } from "./i18n";
import { goals, type Metric } from "./orchardMetrics";

export type Text = readonly [string, string, string, string, string];
export function label(words: Text) {
  return words[({ ko: 0, en: 1, ja: 2, "zh-Hans": 3, "zh-Hant": 4 } as const)[currentLanguage()]];
}

export const wardrobeName = () => label(["꾸미기","Style","着せ替え","装扮","裝扮"]);
export const slots = {
  title: () => label(["칭호","Title","称号","称号","稱號"]),
  frame: () => t("성장 테두리"),
  nameplate: () => label(["이름표","Nameplate","ネームプレート","名牌","名牌"]),
};
export type Slot = keyof typeof slots;
export type Progress = Partial<Record<Metric, number>>;
export type Target = readonly [Metric, number];

export const growthFrames = [
  { id: "summit", level: 8, name: "소요산 테두리", tint: "#64bf9e" },
  { id: "nectar", level: 12, name: "신들의 테두리", tint: "#fbb477" },
  { id: "quintessence", level: 16, name: "제5원소 테두리", tint: "#c7a4f8" },
  { id: "chalice", level: 20, name: "성배 테두리", tint: "#ffe497" },
] as const;

export type Outfit = {
  id: string;
  name: Text;
  icon: LucideIcon;
  colors: readonly [light: string, base: string, edge: string];
  cut: "laurel" | "wing" | "tide" | "spire" | "orbit" | "eclipse" | "crown" | "shift" | "horizon" | "void" | "nova" | "bloom" | "signal" | "film" | "infinity";
  storySet?: boolean;
  targets: readonly Target[];
  pinnacle?: boolean;
};

export const outfits: readonly Outfit[] = [
  { id:"dewdrop", name:["새벽의 정원사","Dawn Gardener","暁の庭師","拂晓园丁","拂曉園丁"],
    icon:Leaf, cut:"laurel", colors:["#baffcd","#123d38","#459b81"], targets:[["shared_days",1]] },
  { id:"cherry", name:["한입의 행복","One Sweet Bite","ひとくちの幸せ","一口甜蜜","一口甜蜜"],
    icon:Cherry, cut:"tide", colors:["#ffd2de","#51253f","#df6683"], targets:[["meals",30]] },
  { id:"swallow", name:["봄을 데려온 제비","Herald of Spring","春を呼ぶ燕","报春燕","報春燕"],
    icon:Bird, cut:"wing", colors:["#c0f4ff","#243b60","#689fe8"], targets:[["longest_streak",7]] },
  { id:"bloom", name:["꽃비를 걷는 자","Petal Walker","花吹雪を歩む者","踏花行者","踏花行者"],
    icon:Flower2, cut:"laurel", colors:["#fff0d7","#662c56","#f59ac4"], targets:[["pet_days",30]] },
  { id:"quill", name:["여백의 시인","Poet of the Margins","余白の詩人","留白诗人","留白詩人"],
    icon:Feather, cut:"wing", colors:["#ffe6ac","#53361d","#c28a47"], targets:[["review_days",20]] },
  { id:"tide", name:["달의 해류","Lunar Current","月の潮流","月之洋流","月之洋流"],
    icon:Waves, cut:"tide", colors:["#b9fff9","#0b375c","#29b3cd"], targets:[["focused_seconds",100]] },
  { id:"hearth", name:["불씨를 지키는 자","Keeper of Embers","残り火の番人","守火人","守火人"],
    icon:Flame, cut:"spire", colors:["#ffda8c","#651f22","#ff7650"], targets:[["hyper_days",30]] },
  { id:"north", name:["북극성의 인도자","Polestar Guide","北極星の導き手","北辰引路人","北辰引路人"],
    icon:Compass, cut:"orbit", colors:["#cbdeff","#1b2762","#7f91ff"], targets:[["study_days",100]] },
  { id:"grove", name:["숲의 파수꾼","Grove Sentinel","森の番人","守林人","守林人"],
    icon:Trees, cut:"laurel", colors:["#e2ffac","#18392e","#719852"], targets:[["shared_days",100],["level",8]] },
  { id:"moon", name:["월하의 사서","Moonlit Librarian","月下の司書","月下司书","月下司書"],
    icon:BookOpen, cut:"spire", colors:["#e5d6ff","#37245b","#9973da"], targets:[["review_days",100],["activities",8]] },
  { id:"frost", name:["겨울을 건넌 별","Star Beyond Winter","冬を越えた星","越冬之星","越冬之星"],
    icon:Snowflake, cut:"wing", colors:["#ecfcff","#224165","#6acfff"], targets:[["longest_streak",90]] },
  { id:"opal", name:["백야의 연금술사","Midnight Alchemist","白夜の錬金術師","白夜炼金术师","白夜鍊金術師"],
    icon:Gem, cut:"spire", colors:["#ffdbf8","#432468","#43bab2"], targets:[["level",13],["focused_seconds",500]] },
  { id:"midnight", name:["밤을 새기는 자","Night Engraver","夜を刻む者","刻夜者","刻夜者"],
    icon:MoonStar, cut:"orbit", colors:["#ffe5ac","#241c54","#9367cc"], targets:[["focused_seconds",1000],["steady_days",180]] },
  { id:"archive", name:["금서고의 열쇠","Key to the Forbidden Archive","禁書庫の鍵","禁书库之钥","禁書庫之鑰"],
    icon:KeyRound, cut:"crown", colors:["#ffce8a","#412231","#bf6955"], targets:[["review_days",240],["study_days",365]] },
  { id:"atlas", name:["천구의 설계자","Celestial Architect","天球の設計者","天球设计师","天球設計師"],
    icon:Orbit, cut:"orbit", colors:["#94fff5","#13254d","#8e69ed"], targets:[["level",22],["shared_days",300]] },
  { id:"keep", name:["불야성의 군주","Lord of the Sleepless City","不夜城の主","不夜城之主","不夜城之主"],
    icon:Castle, cut:"crown", colors:["#ffe9b4","#55203a","#e04167"], targets:[["hyper_days",300],["focused_seconds",2000]] },
  { id:"aeon", name:["시간의 묘지기","Warden of Lost Time","時の墓守","时间守墓人","時間守墓人"],
    icon:Hourglass, cut:"tide", colors:["#f4eaff","#302150","#b594ec"], targets:[["focused_seconds",3000],["shared_days",400]] },
  { id:"horizon", name:["지평선 너머의 왕","King Beyond the Horizon","地平の彼方の王","地平尽头之王","地平盡頭之王"],
    icon:Sunrise, cut:"wing", colors:["#fff1bf","#523344","#f4955b"], targets:[["level",30],["study_days",500]] },
  { id:"last-sun", name:["태양을 삼킨 자","Devourer of the Sun","太陽を呑む者","吞日者","吞日者"],
    icon:Eclipse, cut:"eclipse", colors:["#ffdbc0","#310e23","#ff374d"], pinnacle:true,
    targets:[["level",30],["focused_seconds",4000],["hyper_days",500],["shared_days",500]] },
  { id:"afterlight", name:["영겁의 끝에 홀로 남은 자","Last of Eternity","永劫の果てに残りし者","永劫尽头的独行者","永劫盡頭的獨行者"],
    icon:Crown, cut:"crown", colors:["#fff9dc","#22204c","#d4aa52"], pinnacle:true,
    targets:[["level",30],["focused_seconds",5000],["shared_days",730],["review_days",365]] },
];

export function requirement([metric, amount]: Target) {
  return t(goals[metric][0], [amount.toLocaleString(locale())]);
}
export function fraction([metric, amount]: Target, counts: Progress) {
  const value = counts[metric];
  return value && Number.isFinite(value) ? Math.max(0, Math.min(1, value / (amount * goals[metric][1]))) : 0;
}
export function available(item: Outfit, counts: Progress) {
  return item.targets.every(target => fraction(target, counts) === 1);
}
export function resolveSlot(slot: Slot, id: string, counts: Progress) {
  if (slot === "frame" && growthFrames.some(frame => frame.id === id && frame.level <= (counts.level ?? 0))) return id;
  return outfits.find(item => item.id === id && available(item, counts))?.id ?? "";
}
