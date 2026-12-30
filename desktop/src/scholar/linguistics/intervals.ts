import { tx } from "../labels";
import { type Tier } from "./textgrid";
import {
  checkVoice,
  analyse,
  pitchStats,
  type VoiceOptions,
} from "./acoustics";
import { quartile, clamp } from "../math/numeric";

export type Segment = {
  i: number;
  label: string;
  a: number;
  b: number;
  first: number;
  last: number;
  context: string;
};
export function prepareSegments(
  tier: Tier,
  other: Tier | undefined,
  rate: number,
  base: number,
  length: number,
  filter: string,
  start: number,
  count: number,
): Segment[] {
  if (tier.point || other?.point) throw Error(tx("구간 층을 선택하세요."));
  const spans = tier.items
    .map((t, i) => ({ ...t, i }))
    .filter(
      (t) =>
        t.label.trim() &&
        (!filter.trim() ||
          filter.trim().normalize() === t.label.trim().normalize()),
    );
  if (!spans.length) throw Error(tx("선택한 층에 분석할 구간이 없습니다."));
  if (start > spans.length || !Number.isInteger(start) || start < 1)
    throw Error(tx("시작 순번은 1 ~ {0} 범위입니다.", spans.length));
  if (count < 1 || count > 1000 || !Number.isInteger(count))
    throw Error(tx("한 번에 1 ~ 1,000개를 분석합니다."));
  const items = other?.items ?? [];
  let j = 0;
  return spans.slice(start - 1, start - 1 + count).map((t) => {
    const first = clamp(Math.round((t.a - base) * rate), 0, length),
      last = clamp(Math.round((t.b - base) * rate), first, length);
    const middle = (t.a + t.b) * 0.5;
    while (j < items.length && items[j].b <= middle) j++;
    const context =
      j < items.length && items[j].a <= middle ? items[j].label : "";
    return { ...t, first, last, context };
  });
}
export function measureIntervals(
  segments: Segment[],
  signal: Float32Array,
  rate: number,
  options: VoiceOptions,
  onProgress?: (done: number) => void,
) {
  checkVoice(rate, options);
  if (!segments.length || segments.length > 1000)
    throw Error(tx("한 번에 1 ~ 1,000개의 주석 구간을 선택하세요."));
  let total = 0;
  for (const s of segments) {
    if (
      s.first < 0 ||
      s.last > signal.length ||
      s.first > s.last ||
      s.a >= s.b ||
      !Number.isInteger(s.first) ||
      !Number.isInteger(s.last)
    )
      throw Error(tx("시간 범위를 확인하세요."));
    if (s.last - s.first <= rate * 60) total += s.last - s.first;
  }
  if (total > 300 * rate)
    throw Error(
      tx("분석 구간의 합은 최대 300초입니다."),
    );
  return segments.map((s, i) => {
    const src = signal.subarray(s.first, s.last);
    let status = "",
      f0: number | null = null,
      rms: number | null = null,
      voiced = 0,
      frames = 0;
    let f1: number | null = null,
      f2: number | null = null,
      f3: number | null = null;
    if (src.length > rate * 60) status = tx("60초 초과");
    else if (!src.length) status = tx("표본 없음");
    else {
      let energy = 0;
      for (const v of src) energy += v * v;
      if (energy > 0) rms = 10 * Math.log10(energy / src.length);
      if (!energy) status = tx("무음");
      else
        try {
          const { points } = analyse(src, rate, options, 0, false);
          const s = pitchStats(points);
          f0 = s.median;
          voiced = s.voiced;
          frames = points.length;
          const median = (key: "f1" | "f2" | "f3") => {
            const ordered = points
              .flatMap((p) => (p[key] == null ? [] : [p[key]]))
              .sort((a, b) => a - b);
            return ordered.length ? quartile(ordered, 0.5) : null;
          };
          if (voiced) {
            f1 = median("f1");
            f2 = median("f2");
            f3 = median("f3");
          } else status = tx("유성 프레임 없음");
        } catch (err) {
          status = (err as Error).message;
        }
    }
    if ((i + 1) % 4 === 0 || i === segments.length - 1) onProgress?.(i + 1);
    return {
      ...s,
      duration: (s.b - s.a) * 1000,
      rms,
      f0,
      voiced,
      frames,
      f1,
      f2,
      f3,
      status,
    };
  });
}
export type Measurement = ReturnType<typeof measureIntervals>[number];
export const intervalHead = [
  "이름",
  "상위 층 주석",
  "길이 (ms)",
  "F0 (Hz)",
  "RMS (dBFS)",
  "유성 프레임",
  "전체 프레임",
  "LPC 1 (Hz)",
  "LPC 2 (Hz)",
  "LPC 3 (Hz)",
  "시작 (s)",
  "끝 (s)",
  "층 내 번호",
  "비고",
];
export function intervalRows(results: Measurement[]) {
  return results.map((r) => [
    r.label,
    r.context,
    r.duration,
    r.f0,
    r.rms,
    r.voiced,
    r.frames,
    r.f1,
    r.f2,
    r.f3,
    r.a,
    r.b,
    r.i + 1,
    r.status,
  ]);
}
