import { tx } from "../labels";
import { integer, number, clamp, mean, quartile } from "../math/numeric";
import {
  powerOf2,
  fft,
  windowFn,
  resampleBandlimited,
  type Samples,
} from "../math/signal";
export type VoiceOptions = {
  ceiling: number;
  floor: number;
  max: number;
  step: number;
  window: number;
  order: number;
  threshold: number;
};
export const defaultVoice = {
  ceiling: 5500,
  floor: 75,
  max: 450,
  step: 10,
  window: 25,
  order: 12,
  threshold: 0.65,
};
export type VoicePoint = {
  t: number;
  db: number | null;
  f0: number | null;
  periodicity: number;
  f1: number | null;
  f2: number | null;
  f3: number | null;
};
export type VoiceResult = {
  points: VoicePoint[];
  image: Float32Array;
  bins: number;
  times: number;
  ceiling: number;
  dt: number;
  df: number;
  fs: number;
  peak: number;
  clip: number;
  rms: number | null;
  maxDB: number;
  step: number;
};
function vertex(a: number, b: number, c: number) {
  const u = a - 2 * b + c;
  return !Number.isFinite(u) || Math.abs(u) < 1e-15
    ? 0
    : clamp(((a - c) * 0.5) / u, -0.5, 0.5);
}
export function pitch(
  frame: Samples,
  fs: number,
  floor: number,
  max: number,
  threshold = 0.65,
) {
  const start = Math.max(2, Math.floor(fs / max)),
    end = Math.min(Math.ceil(fs / floor), Math.floor((frame.length - 1) / 2));
  if (end <= start) throw Error(tx("기본 주파수 분석창을 늘리세요."));
  let dc = 0;
  for (const a of frame) dc += a;
  dc /= frame.length;
  const centered = Float64Array.from(frame, (z) => z - dc);
  const nfft = powerOf2(2 * frame.length),
    real = new Float64Array(nfft),
    imag = new Float64Array(nfft);
  real.set(centered);
  const energy = new Float64Array(frame.length + 1);
  for (let i = 0; i < frame.length; i++)
    energy[i + 1] = energy[i] + centered[i] ** 2;
  const total = energy[frame.length];
  if (total / frame.length < 1e-10) return { f0: null, periodicity: 0 };
  fft(real, imag);
  for (let i = 0; i < nfft; i++) {
    real[i] = real[i] * real[i] + imag[i] * imag[i];
    imag[i] = 0;
  }
  fft(real, imag, true);
  const val = new Float64Array(end + 2);
  for (let k = start - 1; k <= end + 1; k++) {
    const norm = Math.sqrt(energy[frame.length - k] * (total - energy[k]));
    val[k] = norm > 1e-14 ? clamp(real[k] / norm, -1, 1) : 0;
  }
  let score = 0,
    periodicity = 0,
    f0: number | null = null;
  for (let k = start; k <= end; k++) {
    const a = val[k - 1],
      b = val[k],
      c = val[k + 1];
    if (a > b || c > b || b <= 0) continue;
    const lag = k + vertex(a, b, c),
      freq = fs / lag;
    if (freq < floor * (1 - 0.0001) || freq > max * (1 + 0.0001)) continue;
    const strength = b - 0.035 * Math.log2(lag / start);
    if (strength > score) {
      score = strength;
      periodicity = b;
      f0 = freq;
    }
  }
  return { f0: periodicity >= threshold ? f0 : null, periodicity };
}
// Burg's forward/backward prediction errors. The display reports spectral
// envelope maxima, not tracked or hand-corrected phonological formants.
export function burg(frame: Samples, order: number) {
  const n = frame.length;
  if (n <= order + 1) throw Error(tx("LPC 차수에 비해 표본이 부족합니다."));
  let a = new Float64Array(order + 1);
  a[0] = 1;
  const ef = Float64Array.from(frame),
    eb = Float64Array.from(frame);
  for (let m = 1; m <= order; m++) {
    let cross = 0,
      norm = 0;
    for (let i = m; i < n; i++) {
      const f = ef[i],
        b = eb[i - 1];
      cross += f * b;
      norm += f * f + b * b;
    }
    if (norm <= 1e-20) break;
    const k = clamp((-2 * cross) / norm, -0.999999, 0.999999);
    for (let i = n - 1; i >= m; i--) {
      const f = ef[i],
        b = eb[i - 1];
      ef[i] = f + k * b;
      eb[i] = b + k * f;
    }
    const next = a.slice();
    for (let j = 1; j < m; j++) next[j] += k * a[m - j];
    next[m] = k;
    a = next;
  }
  return a;
}
export function envelopePeaks(frame: Samples, fs: number, order: number) {
  const n = frame.length,
    raw = new Float64Array(n),
    alpha = Math.exp((-2 * Math.PI * 50) / fs);
  for (let i = 1; i < n; i++)
    raw[i] =
      (frame[i] - alpha * frame[i - 1]) *
      (0.5 - 0.5 * Math.cos((i * 2 * Math.PI) / (n - 1)));
  const a = burg(raw, order);
  const m = 1024,
    re = new Float64Array(m),
    im = new Float64Array(m);
  re.set(a);
  fft(re, im);
  const mag = Float64Array.from(
    { length: m / 2 + 1 },
    (_, i) => -10 * Math.log10(Math.max(1e-24, re[i] ** 2 + im[i] ** 2)),
  );
  const peaks: number[] = [];
  for (let i = 2; i < m / 2 - 1; i++) {
    const a = mag[i - 1],
      b = mag[i],
      c = mag[i + 1];
    if (b <= a || b <= c) continue;
    const freq = ((i + vertex(a, b, c)) * fs) / m;
    if (
      freq > 90 &&
      freq < fs / 2 - 110 &&
      (!peaks.length || freq - peaks.at(-1)! > 75)
    )
      peaks.push(freq);
  }
  return peaks;
}
export function checkVoice(rate: number, o: VoiceOptions) {
  const { floor, max, ceiling, step, window, order, threshold } = o;
  integer(rate, 3000, 192000);
  number(floor, tx("F0 하한"), 40, 600);
  number(max, tx("F0 상한"), floor + 5, 1500);
  number(step, tx("프레임 간격"), 4, 100);
  number(ceiling, tx("주파수 상한"), 1500, Math.min(rate / 2, 10000));
  number(window, tx("분석창"), 5, 100);
  integer(order, 4, 30);
  number(threshold, tx("주기성 기준"), 0.1, 0.99);
  if (max > Math.round(ceiling * 2) / 3)
    throw Error(tx("F0 상한을 낮추거나 표시 주파수를 높이세요."));
}
export function analyse(
  samples: Float32Array,
  rate: number,
  o: VoiceOptions,
  origin = 0,
  showSpectrum = true,
): VoiceResult {
  checkVoice(rate, o);
  const { floor, max, ceiling, step, window, order, threshold } = o;
  if (!samples.length || samples.length / rate > 60.0001)
    throw Error(tx("한 번에 60초까지 분석합니다."));
  const fs = Math.round(ceiling * 2);
  const x = resampleBandlimited(samples, rate, fs);
  const win = Math.round(window * 0.001 * fs),
    pitchN = Math.max(Math.ceil((3 * fs) / floor), win),
    hop = Math.max(1, Math.round(step * 0.001 * fs));
  if (x.length < pitchN)
    throw Error(
      tx("선택 구간이 너무 짧습니다. {0} ms 이상 선택하세요.", Math.ceil((pitchN / fs) * 1000)),
    );
  const total = 1 + Math.floor((x.length - pitchN) / hop);
  if (total > 6000)
    throw Error(tx("프레임 수가 6,000개를 넘습니다. 분석 간격을 늘리세요."));
  const m = powerOf2(Math.max(512, win)),
    bins = m / 2 + 1,
    skip = Math.ceil(total / 1500),
    times = showSpectrum ? Math.ceil(total / skip) : 0;
  const image = new Float32Array(times * bins),
    winF = windowFn(win, "hann");
  const points: VoicePoint[] = [];
  let maxDB = -Infinity,
    clip = 0,
    peak = 0,
    energy = 0;
  for (const f of samples) {
    peak = Math.max(peak, Math.abs(f));
    energy += f * f;
    clip += Number(Math.abs(f) >= 0.999969);
  }
  for (let j = 0; j < total; j++) {
    const k = j * hop,
      off = k + Math.floor((pitchN - win) / 2),
      v = x.subarray(off, off + win);
    let amp = 0;
    for (const f of v) amp += f * f;
    const db = amp > 0 ? 10 * Math.log10(amp / win) : null;
    const { f0, periodicity } = pitch(
      x.subarray(k, k + pitchN),
      fs,
      floor,
      max,
      threshold,
    );
    const [f1, f2, f3] = f0 ? envelopePeaks(v, fs, order) : [];
    points.push({
      t: origin + (k + pitchN / 2) / fs,
      db,
      f0,
      periodicity,
      f1: f1 ?? null,
      f2: f2 ?? null,
      f3: f3 ?? null,
    });
    if (showSpectrum && j % skip === 0) {
      const re = new Float64Array(m),
        im = new Float64Array(m);
      for (let i = 0; i < win; i++) re[i] = v[i] * winF[i];
      fft(re, im);
      for (let i = 0; i < bins; i++) {
        const db =
          10 *
          Math.log10(Math.max(1e-18, (re[i] ** 2 + im[i] ** 2) / (win * win)));
        maxDB = Math.max(db, maxDB);
        image[(j / skip) * bins + i] = db;
      }
    }
  }
  return {
    points,
    image,
    bins,
    times,
    ceiling: fs / 2,
    dt: (skip * hop) / fs,
    df: fs / m,
    fs,
    maxDB: showSpectrum ? maxDB : 0,
    peak,
    clip,
    rms: energy ? 10 * Math.log10(energy / samples.length) : null,
    step: hop / fs,
  };
}
export function pitchStats(points: VoicePoint[]) {
  const active = points.filter((a) => a.f0 !== null);
  const sorted = active.map((a) => a.f0!).sort((a, b) => a - b);
  return {
    voiced: sorted.length,
    mean: sorted.length ? mean(sorted) : null,
    median: sorted.length ? quartile(sorted, 0.5) : null,
    st:
      sorted.length > 1
        ? 12 * Math.log2(quartile(sorted, 0.9) / quartile(sorted, 0.1))
        : null,
  };
}
