import { tx } from "../labels";
import { finite, pos, integer, clamp, addAll } from "./numeric";
export type Samples = Float32Array | Float64Array | number[];
export function powerOf2(n: number) {
  return 2 ** Math.ceil(Math.log2(Math.max(n, 1)));
}
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  if (!n || n !== im.length || n & (n - 1) || n > 2 ** 22)
    throw Error(tx("FFT 길이는 2의 거듭제곱이어야 합니다."));
  for (let i = 1, j = 0; i < n; i++) {
    let k = n >> 1;
    while (j & k) {
      j ^= k;
      k >>= 1;
    }
    j |= k;
    if (i < j) {
      let a = re[j];
      re[j] = re[i];
      re[i] = a;
      a = im[j];
      im[j] = im[i];
      im[i] = a;
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const step = ((inverse ? 2 : -2) * Math.PI) / size,
      half = size >>> 1;
    const c = Math.cos(step),
      s = Math.sin(step);
    for (let start = 0; start < n; start += size) {
      let wr = 1,
        wi = 0;
      for (let i = start; i < start + half; i++) {
        const j = i + half,
          r = wr * re[j] - wi * im[j],
          v = wr * im[j] + wi * re[j];
        re[j] = re[i] - r;
        im[j] = im[i] - v;
        re[i] += r;
        im[i] += v;
        const prev = wr;
        wr = wr * c - wi * s;
        wi = prev * s + wi * c;
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}
export function windowFn(n: number, kind: string) {
  return Float64Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n;
    switch (kind) {
      case "hann":
        return 0.5 - 0.5 * Math.cos(a);
      case "hamming":
        return 0.54 - 0.46 * Math.cos(a);
      case "blackman":
        return 0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a);
      case "rect":
        return 1;
      default:
        throw Error(tx("창 함수를 선택하세요."));
    }
  });
}
export function spectrum(
  values: Samples,
  fs: number,
  kind = "hann",
  removeMean = true,
  nfft = powerOf2(values.length),
) {
  integer(values.length, 4, 262144);
  integer(nfft, values.length, 524288);
  pos(fs, tx("표본화 주파수"));
  const n = values.length,
    w = windowFn(n, kind);
  let sum = 0,
    wSum = 0,
    power = 0;
  for (let i = 0; i < n; i++) {
    sum += finite(values[i]);
    wSum += w[i];
    power += w[i] * w[i];
  }
  const re = new Float64Array(nfft),
    im = new Float64Array(nfft);
  for (let i = 0; i < n; i++)
    re[i] = (values[i] - (removeMean ? sum / n : 0)) * w[i];
  fft(re, im);
  const df = fs / nfft;
  let peak = 0;
  const bins = Array.from({ length: nfft / 2 + 1 }, (_, i) => {
    const factor = i === 0 || i === nfft / 2 ? 1 : 2;
    const mag = finite(
      Math.hypot(re[i], im[i]),
      tx("스펙트럼 계산 범위를 벗어났습니다."),
    );
    const amplitude = (factor * mag) / wSum,
      psd = finite((factor * mag ** 2) / (fs * power));
    return {
      freq: i * df,
      amplitude,
      psd,
      phase: Math.atan2(im[i], re[i]),
      db: 20 * Math.log10(amplitude),
    };
  });
  for (let i = 0; i < bins.length; i++)
    if (bins[i].amplitude > bins[peak].amplitude) peak = i;
  return {
    bins,
    peak,
    df,
    enbw: (fs * power) / wSum ** 2,
    dc: sum / n,
    total: finite(addAll(bins.map((b) => b.psd * df))),
  };
}
export function welch(
  values: Samples,
  fs: number,
  kind: string,
  removeMean: boolean,
  segment: number,
  overlap: number,
) {
  integer(segment, 8, Math.min(values.length, 65536));
  integer(overlap, 0, segment - 1);
  const step = segment - overlap,
    nfft = powerOf2(segment),
    count = 1 + Math.floor((values.length - segment) / step);
  if (count * segment > 1500000)
    throw Error(tx("계산 구간 수가 많습니다. 중첩률을 낮추세요."));
  const power = new Float64Array(nfft / 2 + 1);
  for (let i = 0; i < count; i++) {
    const r = spectrum(
      values.slice(i * step, i * step + segment),
      fs,
      kind,
      removeMean,
      nfft,
    );
    r.bins.forEach((b, j) => (power[j] += b.psd / count));
  }
  const bins = Array.from(power, (p, i) => ({ freq: (i * fs) / nfft, psd: p }));
  return {
    bins,
    count,
    nfft,
    tail: values.length - (count - 1) * step - segment,
  };
}
export function resampleBandlimited(
  x: Samples,
  source: number,
  target: number,
) {
  if (!(source > 0 && target > 0 && target <= source && Number.isFinite(source)))
    throw Error(tx("표본 주파수를 확인하세요."));
  if (source === target) return Float64Array.from(x);
  const ratio = source / target,
    radius = Math.ceil(12 * ratio);
  const n = Math.floor(x.length / ratio),
    out = new Float64Array(n);
  if (radius > 256 || n > 1_500_000)
    throw Error(tx("분석할 구간을 짧게 지정하세요."));
  const coeffs = new Map<number, Float64Array>();
  for (let i = 0; i < n; i++) {
    const t = i * ratio,
      start = Math.floor(t),
      phase = Math.round((t - start) * 512);
    let coeff = coeffs.get(phase);
    if (!coeff) {
      coeff = Float64Array.from({ length: 2 * radius + 1 }, (_, j) => {
        const u = j - radius - phase / 512,
          k = (Math.PI * 0.94 * u) / ratio;
        const w =
          0.42 +
          0.5 * Math.cos((Math.PI * u) / radius) +
          0.08 * Math.cos((2 * Math.PI * u) / radius);
        return Math.abs(u) > radius
          ? 0
          : (Math.abs(k) < 1e-9 ? 1 : Math.sin(k) / k) * w;
      });
      coeffs.set(phase, coeff);
    }
    let s = 0,
      w = 0;
    for (
      let j = Math.max(0, radius - start);
      j < Math.min(coeff.length, x.length - start + radius);
      j++
    ) {
      s += coeff[j] * x[start + j - radius];
      w += coeff[j];
    }
    out[i] = s / w;
  }
  return out;
}
export function waveFile(data: Samples, rate: number) {
  integer(rate, 1, 768000);
  if (data.length > 30_000_000 || !data.length)
    throw Error(tx("WAV 범위를 확인하세요."));
  const n = 44 + data.length * 2,
    b = new Uint8Array(n),
    v = new DataView(b.buffer);
  const tag = (pos: number, s: string) => {
    for (let j = 0; j < s.length; j++) b[pos + j] = s.charCodeAt(j);
  };
  tag(0, "RIFF");
  v.setUint32(4, n - 8, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, 2 * rate, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  v.setUint32(40, n - 44, true);
  for (let i = 0; i < data.length; i++)
    v.setInt16(
      44 + i * 2,
      clamp(Math.round(finite(data[i]) * 32768), -32768, 32767),
      true,
    );
  return b;
}
export function parsePCM(buffer: ArrayBuffer) {
  const b = new Uint8Array(buffer),
    v = new DataView(buffer);
  const tag = (i: number) =>
    String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let sr = 0,
    nc = 0,
    bits = 0,
    format = 0,
    align = 0;
  for (let i = 12; i + 8 <= b.length;) {
    const label = tag(i),
      len = v.getUint32(i + 4, true);
    i += 8;
    if (i + len > b.length) throw Error(tx("WAV 데이터 길이가 맞지 않습니다."));
    if (label === "fmt " && len >= 16) {
      format = v.getUint16(i, true);
      nc = v.getUint16(i + 2, true);
      sr = v.getUint32(i + 4, true);
      align = v.getUint16(i + 12, true);
      bits = v.getUint16(i + 14, true);
      if (format === 65534 && len >= 40) format = v.getUint16(i + 24, true);
    } else if (label === "data" && align) {
      if (!(
        ([8, 16, 24, 32].includes(bits) && format === 1) ||
        ([32, 64].includes(bits) && format === 3)
      ))
        return null;
      if (
        nc < 1 ||
        nc > 32 ||
        align !== (bits / 8) * nc ||
        len % align !== 0 ||
        sr < 3000 ||
        sr > 192000 ||
        (len / align) * nc > 32_000_000 ||
        !len
      )
        throw Error(tx("WAV의 표본 수, 채널 수 또는 헤더를 확인하세요."));
      const channels = Array.from(
        { length: nc },
        () => new Float32Array(len / align),
      );
      for (let j = 0; j < len / align; j++)
        for (let c = 0; c < nc; c++) {
          const a = i + j * align + (c * bits) / 8;
          let x: number;
          if (format === 3)
            x = bits === 32 ? v.getFloat32(a, true) : v.getFloat64(a, true);
          else if (bits === 8) x = (b[a] - 128) / 128;
          else if (bits === 16) x = v.getInt16(a, true) / 32768;
          else if (bits === 24)
            x =
              ((b[a + 2] << 24) | (b[a + 1] << 16) | (b[a] << 8)) / 2147483648;
          else x = v.getInt32(a, true) / 2147483648;
          channels[c][j] = finite(Math.fround(x));
        }
      return { sr, channels };
    }
    i += len + (len & 1);
  }
  return null;
}
