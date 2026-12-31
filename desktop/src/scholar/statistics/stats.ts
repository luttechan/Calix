import { mathInput } from "../math/localNumber";
import { tx } from "../labels";
import { addAll, mean, quartile, sd, integer, clamp } from "../math/numeric";
import {
  tTwo,
  tCritical,
  prng,
  holm,
  fUpper,
  gammaUpper,
  fisher,
} from "./distributions";
import { readCSV } from "../io";
export const sampleData = `id,group,pre,post,hours,accuracy,result
S01,A,47,54,2.3,0.61,no
S02,A,53,62,3.1,0.71,no
S03,A,57,62,2.2,0.67,no
S04,A,66,71,3.7,0.77,yes
S05,A,60,68,3.5,0.70,no
S06,A,57,64,2.9,0.72,no
S07,A,65,72,2.8,0.74,yes
S08,A,72,84,4.1,0.85,yes
S09,B,49,60,3.8,0.69,no
S10,B,62,73,4.3,0.78,yes
S11,B,55,67,3.9,0.75,no
S12,B,58,77,5.1,0.78,yes
S13,B,69,81,4.7,0.82,yes
S14,B,61,78,5.4,0.80,yes
S15,B,64,79,4.5,0.83,yes
S16,B,70,90,6.3,0.92,yes
S17,C,50,62,4.2,0.66,no
S18,C,62,81,5.0,0.82,yes
S19,C,56,71,4.4,0.79,yes
S20,C,66,83,5.6,0.82,yes
S21,C,73,94,6.0,0.95,yes
S22,C,65,83,5.8,0.86,yes
S23,C,56,74,5.2,0.80,yes
S24,C,58,78,5.0,0.78,yes`;
export const missing = (s: string) =>
  !s?.trim() || /^(NA|N\/A|NULL|NAN|\.)$/i.test(s.trim());
function decimal(s: string) {
  const value = mathInput(s.trim()).replaceAll("−", "-");
  return /^[+\-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(value)
    ? Number(value) : NaN;
}
export function dataset(raw: string, header: boolean, delim: string) {
  const src = readCSV(raw, delim || undefined, 30001);
  const names = header
    ? src.shift()!.map((s) => s.trim())
    : src[0].map((_, i) => "V" + (i + 1));
  if (
    names.length > 150 ||
    src.length > 30000 ||
    names.length * src.length > 900000
  )
    throw Error(tx("자료 한도는 30,000행, 150열, 90만 칸입니다."));
  if (names.some((s) => !s) || new Set(names).size !== names.length)
    throw Error(tx("비어 있거나 중복되는 열 이름이 있습니다."));
  if (!src.length) throw Error(tx("값이 있는 행을 입력하세요."));
  const fields = names.map((name, i) => {
    const seen = new Set<string>();
    let empty = 0, nonNumeric = 0;
    for (const row of src) {
      const value = row[i].trim();
      if (missing(value)) { empty++; continue; }
      seen.add(value);
      if (!Number.isFinite(decimal(value))) nonNumeric++;
    }
    return {
      name,
      missing: empty,
      numeric: nonNumeric === 0 && empty < src.length,
      nonNumeric,
      levels: seen.size,
    };
  });
  return {
    fields,
    names,
    src,
    header,
    num: fields.filter((f) => f.numeric).map((f) => f.name),
  };
}
export type Data = ReturnType<typeof dataset>;
export function columns(
  d: Data,
  selected: string[],
  asText: string[] = [],
  subset?: [string, string],
) {
  const idx = selected.map((s) => d.names.indexOf(s));
  if (idx.some((i) => i < 0) || !idx.length)
    throw Error(tx("분석할 열을 선택하세요."));
  if (new Set(idx).size < selected.length)
    throw Error(tx("같은 열을 두 번 선택했습니다."));
  const rows: number[][] = [],
    texts: string[][] = [],
    ids: number[] = [],
    excluded: number[] = [];
  const sub = subset ? d.names.indexOf(subset[0]) : -1;
  if (subset && sub < 0) throw Error(tx("분석할 열을 선택하세요."));
  const text = selected.map(name => asText.includes(name));
  for (let i = 0; i < d.src.length; i++) {
    const r = d.src[i];
    if (subset && r[sub].trim() !== subset[1]) continue;
    const raw = idx.map((v) => r[v].trim());
    const id = i + (d.header ? 2 : 1);
    if (raw.some(missing)) {
      excluded.push(id);
      continue;
    }
    const x = raw.map((s, j) => {
      if (text[j]) return NaN;
      const v = decimal(s);
      if (!Number.isFinite(v) || Math.abs(v) > 1e70)
        throw Error(tx("{0}번째 레코드의 {1} 값을 확인하세요.", id, selected[j]));
      return v;
    });
    rows.push(x);
    texts.push(raw);
    ids.push(id);
  }
  if (!rows.length) throw Error(tx("선택한 열에 완전한 행이 없습니다."));
  return {
    rows,
    texts,
    ids,
    excluded,
    n: rows.length,
    series: (i: number) => rows.map((r) => r[i]),
    str: (i: number) => texts.map((r) => r[i]),
  };
}
export function describe(x: number[], level = 0.95) {
  const n = x.length;
  if (!n) throw Error(tx("표본이 없습니다."));
  const sorted = x.slice().sort((a, b) => a - b),
    q = (p: number) => quartile(sorted, p);
  const m = mean(x),
    s = n > 1 ? sd(x) : null,
    median = q(0.5);
  const margin =
    s === null ? null : (tCritical(n - 1, level) * s) / Math.sqrt(n);
  const mad = quartile(
    x.map((v) => Math.abs(v - median)).sort((a, b) => a - b),
    0.5,
  );
  const skew =
    n >= 3 && s !== null && s > 0
      ? (n / ((n - 1) * (n - 2))) * addAll(x.map((z) => ((z - m) / s) ** 3))
      : null;
  return {
    n,
    mean: m,
    sd: s,
    median,
    min: q(0),
    max: q(1),
    q1: q(0.25),
    q3: q(0.75),
    mad,
    skew,
    se: s !== null ? s / Math.sqrt(n) : null,
    low: margin === null ? null : m - margin,
    high: margin === null ? null : m + margin,
  };
}
export function histogram(x: number[], count = 0) {
  const a = describe(x),
    span = a.max - a.min;
  const fd = 2 * (a.q3 - a.q1) * x.length ** (-1 / 3);
  const n =
    span === 0
      ? 1
      : count
        ? integer(count, 1, 120)
        : clamp(Math.ceil(fd ? span / fd : Math.sqrt(x.length)), 3, 80);
  const width = span ? span / n : 1,
    l = span ? a.min : a.min - 0.5;
  const freq = new Array<number>(n).fill(0);
  for (const v of x) {
    const index = (v - l) / width;
    const boundary = Math.round(index);
    const atEdge = Math.abs(index - boundary) <= 4 * Number.EPSILON * Math.abs(index);
    freq[clamp(atEdge ? boundary : Math.floor(index), 0, n - 1)]++;
  }
  return freq.map((f, i) => [
    l + i * width,
    i === n - 1 && span ? a.max : l + (i + 1) * width,
    l + (i + 0.5) * width,
    f,
    f / (width * x.length),
  ]);
}
export function compare(
  x: number[],
  y: number[],
  type: "paired" | "welch" | "one",
  mu = 0,
  level = 0.95,
) {
  const n = x.length,
    m = y.length;
  if (n < 2 || (type !== "one" && m < 2) || (type === "paired" && m !== n))
    throw Error(
      tx("표본은 집단별 두 개 이상, 짝비교는 같은 수의 관측값이 필요합니다."),
    );
  const a = type === "paired" ? x.map((v, i) => v - y[i]) : x;
  const u = mean(a),
    sx = sd(a);
  let df = n - 1,
    se = sx / Math.sqrt(n),
    estimate = u,
    div = sx;
  if (type === "welch") {
    const sy = sd(y),
      scale = Math.max(sx,sy) || 1,
      v = (sx/scale)**2 / n,
      w = (sy/scale)**2 / m;
    df = (v + w) ** 2 / ((v * v) / (n - 1) + (w * w) / (m - 1));
    se = scale*Math.sqrt(v + w);
    estimate -= mean(y);
    div = Math.sqrt(((n - 1) * sx * sx + (m - 1) * sy * sy) / (n + m - 2));
  }
  if (!(se > 0))
    throw Error(tx("표준오차가 0입니다. 상수열 또는 일정한 차이를 확인하세요."));
  const t = (estimate - mu) / se,
    h = tCritical(df, level) * se;
  const effect = (estimate - mu) / div;
  return {
    n,
    m,
    estimate,
    se,
    t,
    df,
    p: tTwo(t, df),
    low: estimate - h,
    high: estimate + h,
    effect,
  };
}
export function groupsOf(labels: string[], x: number[]) {
  if(labels.length!==x.length) throw Error(tx("두 열의 길이가 일치해야 합니다."));
  const groups = new Map<string, number[]>();
  labels.forEach((key, i) => {
    const values = groups.get(key) || [];
    values.push(x[i]);
    groups.set(key, values);
  });
  return [...groups].map(([name, values]) => ({ name, values }));
}
export function anova(groups: { name: string; values: number[] }[]) {
  const k = groups.length;
  if (k < 2 || k > 30 || groups.some((g) => g.values.length < 2))
    throw Error(tx("2 ~ 30개 집단, 집단별 2개 이상의 관측값이 필요합니다."));
  const vars = groups.map((g) => ({
    name: g.name,
    n: g.values.length,
    m: mean(g.values),
    s: sd(g.values),
  }));
  const all = groups.flatMap((g) => g.values),
    n = all.length,
    m = mean(all);
  const between = addAll(vars.map((g) => g.n * (g.m - m) ** 2)),
    within = addAll(vars.map((g) => (g.n - 1) * g.s ** 2));
  if (!(within > 0)) throw Error(tx("집단 내 분산이 모두 0입니다."));
  const df1 = k - 1,
    df2 = n - k,
    ms = within / df2,
    F = between / df1 / ms;
  const pairs = groups.flatMap(({ name, values }, i) =>
    groups.slice(i + 1).map((b) => {
      try {
        const r = compare(values, b.values, "welch");
        return {
          a: name,
          b: b.name,
          estimate: r.estimate,
          p: r.p,
          t: r.t,
          df: r.df,
        };
      } catch {
        return {
          a: name,
          b: b.name,
          estimate: mean(values) - mean(b.values),
          p: null,
          t: null,
          df: null,
        };
      }
    }),
  );
  const ps = holm(pairs.map((v) => v.p ?? 1));
  return {
    n,
    k,
    vars,
    between,
    within,
    df1,
    df2,
    F,
    p: fUpper(F, df1, df2),
    eta: between / (between + within),
    omega: (between - df1 * ms) / (between + within + ms),
    pairs: pairs.map((z, i) => ({ ...z, holm: z.p === null ? null : ps[i] })),
  };
}
export function ranks(x: number[]) {
  const ordered = x.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v),
    out = x.slice();
  let l = 0;
  while (l < x.length) {
    let h = l + 1;
    while (h < x.length && ordered[h].v === ordered[l].v) h++;
    for (let i = l; i < h; i++) out[ordered[i].i] = (l + h + 1) / 2;
    l = h;
  }
  return out;
}
export function pearson(x: number[], y: number[]) {
  if(x.length!==y.length) throw Error(tx("두 열의 길이가 일치해야 합니다."));
  const a = mean(x),
    b = mean(y);
  const xx = addAll(x.map((v) => (v - a) ** 2)),
    yy = addAll(y.map((v) => (v - b) ** 2));
  if (!(xx > 0 && yy > 0))
    throw Error(tx("상수열의 상관계수는 정의되지 않습니다."));
  return clamp(
    addAll(x.map((v, i) => (v - a) * (y[i] - b))) /
      Math.sqrt(xx) /
      Math.sqrt(yy),
    -1,
    1,
  );
}
export function correlation(x: number[], y: number[], spearman = false) {
  if (x.length !== y.length || x.length < 3)
    throw Error(tx("같은 행에서 관측한 자료 세 쌍 이상이 필요합니다."));
  const n = x.length,
    a = spearman ? ranks(x) : x,
    b = spearman ? ranks(y) : y;
  const r = pearson(a, b),
    df = n - 2,
    t =
      Math.abs(r) === 1
        ? Math.sign(r) * Infinity
        : r * Math.sqrt(df / ((1 + r) * (1 - r)));
  return { r, df, n, t, p: tTwo(t, df) };
}
export function resample(
  x: number[],
  seed: number,
  n: number,
  kind: string,
  level = 0.95,
) {
  integer(n, 100, 20000);
  if (!x.length) throw Error(tx("표본이 없습니다."));
  if (!(level>0 && level<1)) throw Error(tx("신뢰수준은 0과 1 사이여야 합니다."));
  if (
    x.length * n > 10_000_000 ||
    (kind === "median" && x.length * n > 2500000)
  )
    throw Error(tx("재표집 횟수를 줄이세요."));
  const rng = prng(seed);
  const stat = (v: number[]) =>
    kind === "median"
      ? quartile(
          v.sort((a, b) => a - b),
          0.5,
        )
      : mean(v);
  const reps = Array.from({ length: n }, () =>
    stat(x.map(() => x[Math.floor(rng() * x.length)])),
  );
  const sorted = reps.slice().sort((a, b) => a - b);
  return {
    estimate: stat(x.slice()),
    low: quartile(sorted, (1 - level) / 2),
    high: quartile(sorted, 1 - (1 - level) / 2),
    bias: mean(reps) - stat(x.slice()),
    se: sd(reps),
    reps,
  };
}
export function contingency(a: string[], b: string[]) {
  const A = [...new Set(a)],
    B = [...new Set(b)];
  if (A.length < 2 || B.length < 2 || A.length > 64 || B.length > 64)
    throw Error(tx("각 열에 2 ~ 64개의 범주가 필요합니다."));
  const n = a.length,
    rows = A.map(() => 0),
    cols = B.map(() => 0),
    counts = A.map(() => B.map(() => 0));
  if (n !== b.length) throw Error(tx("두 열의 길이가 일치해야 합니다."));
  for (let i = 0; i < n; i++) {
    const j = A.indexOf(a[i]),
      k = B.indexOf(b[i]);
    rows[j]++;
    cols[k]++;
    counts[j][k]++;
  }
  const expected = A.map((_, j) => B.map((_, k) => (rows[j] * cols[k]) / n));
  const residual = counts.map((r, i) =>
    r.map((v, j) => (v - expected[i][j]) / Math.sqrt(expected[i][j])),
  );
  const stat = addAll(residual.flat().map((z) => z * z)),
    df = (A.length - 1) * (B.length - 1);
  const exact =
    df === 1
      ? fisher(counts[0][0], counts[0][1], counts[1][0], counts[1][1])
      : null;
  return {
    A,
    B,
    n,
    counts,
    expected,
    residual,
    stat,
    df,
    p: gammaUpper(df / 2, stat / 2),
    exact,
    v: Math.sqrt(stat / n / Math.min(A.length - 1, B.length - 1)),
    small: expected.flat().filter((v) => v < 5).length,
  };
}
