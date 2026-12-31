import { tx } from "../labels";
import { finite, number, integer, pos, addAll, type Pt } from "../math/numeric";
import { readCSV } from "../io";
import { prng } from "../statistics/distributions";
import { spectrum, welch, powerOf2 } from "../math/signal";
export function inputTable(s: string, header: boolean) {
  const r = readCSV(s, undefined, 262145);
  const names = header
    ? r.shift()!.map((t) => t.trim())
    : r[0].map((_, i) => tx("열 {0}", i + 1));
  if (
    names.length > 48 ||
    names.some((v) => !v) ||
    new Set(names).size !== names.length ||
    r.length < 4 ||
    r.length > 262144
  )
    throw Error(tx("4 ~ 262,144행의 자료와 겹치지 않는 열 이름을 확인하세요."));
  return { r, names };
}
export function measured(
  table: ReturnType<typeof inputTable>,
  yi: number,
  ti: number,
  manualFs: number,
  scale: number,
) {
  const { r, names } = table;
  integer(yi, 0, names.length - 1);
  integer(ti, -1, names.length - 1);
  if (ti === yi) throw Error(tx("시각과 신호는 서로 다른 열이어야 합니다."));
  const y = r.map((row, i) => number(row[yi], tx("{0}번째 신호", i + 1)));
  const t =
    ti < 0
      ? null
      : r.map((row, i) => number(row[ti], tx("{0}번째 시각", i + 1)) * scale);
  if (!t) return { y, start: 0, fs: pos(manualFs), irregular: 0 };
  const step = pos((t.at(-1)! - t[0]) / (t.length - 1), tx("평균 샘플 간격"));
  let err = 0;
  for (let i = 1; i < t.length; i++) {
    const delta = t[i] - t[i - 1];
    if (delta <= 0)
      throw Error(tx("{0}번째 시각은 직전 시각보다 늦어야 합니다.", i + 1));
    err = Math.max(err, Math.abs(delta / step - 1));
  }
  if (err > 0.00100001)
    throw Error(
      tx("표본 간격의 편차가 0.1%를 넘습니다. 누락된 표본이나 시간 단위를 확인하세요."),
    );
  return { y, start: t[0], fs: 1 / step, irregular: err };
}
export function generate(
  fs: number,
  count: number,
  f1: number,
  f2: number,
  amp: number,
  noise: number,
  seed: number,
) {
  pos(fs);
  integer(count, 8, 262144);
  number(noise, tx("잡음"), 0);
  number(amp, tx("진폭"), 0);
  number(f1, tx("첫 주파수"), 0);
  number(f2, tx("둘째 주파수"), 0);
  if (Math.max(f1, f2) >= fs / 2)
    throw Error(tx("성분 주파수를 표본화 주파수의 절반 미만으로 정하세요."));
  const rng = prng(seed);
  const y = Array.from(
    { length: count },
    (_, i) =>
      Math.sin((2 * Math.PI * f1 * i) / fs) +
      amp * Math.cos((2 * Math.PI * f2 * i) / fs) +
      noise * (2 * rng() - 1),
  );
  return { y, fs, start: 0, irregular: 0 };
}
export type SignalInput = ReturnType<typeof generate>;
export function analyseSignal(
  data: SignalInput,
  window: string,
  detrend: boolean,
  pad: number,
  avg: number,
  percent: number,
) {
  const { y, fs } = data,
    nfft = powerOf2(y.length) * integer(pad, 1, 4);
  if ((nfft & (nfft - 1)) !== 0)
    throw Error(tx("FFT 길이는 2의 거듭제곱이어야 합니다."));
  const main = spectrum(y, fs, window, detrend, nfft);
  const overlap = Math.floor((number(percent, tx("중첩"), 0, 99) * avg) / 100);
  const smooth = avg ? welch(y, fs, window, detrend, avg, overlap) : null;
  const peak = main.bins[main.peak];
  const rms = finite(Math.sqrt(addAll(y.map((t) => t * t)) / y.length));
  return { ...data, main, smooth, peak, rms, overlap, nfft };
}
export function envelope(data: Pt[], n = 4000) {
  if (data.length <= n) return data;
  const result: Pt[] = [];
  const block = Math.ceil(data.length / (n / 2));
  for (let i = 0; i < data.length; i += block) {
    let lo = i,
      hi = i;
    for (let j = i + 1; j < Math.min(data.length, i + block); j++) {
      if (data[j][1] < data[lo][1]) lo = j;
      if (data[j][1] > data[hi][1]) hi = j;
    }
    result.push(data[Math.min(lo, hi)]);
    if (lo !== hi) result.push(data[Math.max(lo, hi)]);
  }
  return result;
}
