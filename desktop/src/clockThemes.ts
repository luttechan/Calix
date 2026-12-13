export const standardClocks = {
  plain: "기본 디지털",
  minimal: "시와 분",
  twelve: "12시간제",
  mono: "모노",
  serif: "세리프",
  dial: "바늘 시계",
  numerals: "숫자 다이얼",
  index: "인덱스",
  fine: "가는 바늘",
  duo: "아날로그와 디지털",
} as const;
export const retroClocks = {
  nixie: "닉시관",
  flip: "플립 보드",
  led: "세븐 세그먼트",
  lcd: "포켓 LCD",
  matrix: "도트 전광판",
  tape: "카세트테이프",
} as const;
export const designClocks = {
  terminal: "공항 시계",
  studio: "스튜디오",
  classic: "아이보리",
  rings: "타임 링",
} as const;
export const specialClocks = {
  orchard: "별빛 과수원",
  orbit: "별의 항로",
  sunset: "노을 정거장",
  tide: "푸른 해안",
} as const;
export const clockGroups = [
  { key: "basic", label: "기본", clocks: standardClocks },
  { key: "retro", label: "레트로", clocks: retroClocks },
  { key: "design", label: "디자인", clocks: designClocks },
  { key: "calix", label: "Calix", clocks: specialClocks },
] as const;
export const clockNames = { ...standardClocks, ...retroClocks, ...designClocks, ...specialClocks };
export type ClockId = keyof typeof clockNames;
export function clockId(value: unknown): ClockId {
  return typeof value === "string" && Object.hasOwn(clockNames, value) ? (value as ClockId) : "plain";
}
export function clockParts(now: number) {
  // The calendar and focus ledger use the same Korean day boundary.
  const d = new Date(now + 9 * 3600_000);
  const h = d.getUTCHours(),
    m = d.getUTCMinutes(),
    s = d.getUTCSeconds();
  const [hours, minutes, seconds] = [h, m, s].map((n) => String(n).padStart(2, "0"));
  return {
    h,
    m,
    s,
    hours,
    minutes,
    seconds,
    weekday: d.getUTCDay(),
    time: [hours, minutes, seconds].join(":"),
  };
}
export type ClockReading = ReturnType<typeof clockParts>;
