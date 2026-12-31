import { tx } from "../labels";
import { number, pos, finite, lin, logSpan, bisect } from "../math/numeric";
import { constants } from "../math/expressions";

export type Beam = {
  length: number;
  E: number;
  I: number;
  c: number;
  force: number;
  location: number;
  uniform: number;
  support: "cantilever" | "simple";
};
export function beam({
  length: L,
  E,
  I,
  c,
  force: P,
  location: a,
  uniform: w,
  support,
}: Beam) {
  pos(L, tx("길이"));
  pos(E, tx("탄성계수"));
  pos(I, tx("단면 2차 모멘트"));
  pos(c, tx("중립축 거리"));
  number(a, tx("하중 위치"), 0, L);
  finite(P);
  finite(w);
  const simple = support === "simple",
    EI = pos(E * I);
  const B = simple ? (P * a) / L + (w * L) / 2 : 0,
    A = P + w * L - B;
  const M0 = simple ? 0 : -P * a - (w * L * L) / 2;
  // Positive loads downward, positive moment is sagging, y positive upward.
  const shift = (x: number) =>
    0.5 * M0 * x * x +
    (A * x ** 3) / 6 -
    (w * x ** 4) / 24 -
    (P * Math.max(x - a, 0) ** 3) / 6;
  const C = simple ? -shift(L) / L : 0;
  const theta = (x: number) =>
    (C +
      M0 * x +
      (A * x * x) / 2 -
      (w * x ** 3) / 6 -
      (P * Math.max(x - a, 0) ** 2) / 2) /
    EI;
  function value(x: number, left = false) {
    const H = x > a || (x === a && !left) ? 1 : 0;
    const shear = A - w * x - P * H,
      M = M0 + A * x - (w * x * x) / 2 - P * Math.max(x - a, 0);
    return {
      x,
      shear,
      M,
      theta: finite(theta(x)),
      y: finite((shift(x) + x * C) / EI),
      stress: finite((-M * c) / I),
    };
  }
  const points = lin(0, L, 501).concat([a]);
  if (w !== 0)
    for (const v of [A / w, (A - P) / w]) if (v > 0 && v < L) points.push(v);
  const ordered = [...new Set(points)].sort((x, y) => x - y);
  const extra: number[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const x = ordered[i - 1],
      y = ordered[i];
    if (theta(x) * theta(y) < 0) extra.push(bisect(theta, x, y));
  }
  const data = [...new Set([...ordered, ...extra])]
    .sort((x, y) => x - y)
    .flatMap((x) =>
      x === a && x > 0 && x < L && P
        ? [value(x, true), value(x)]
        : [value(x, x === L)],
    );
  const peak = (k: "stress" | "y" | "M" | "shear" | "theta") =>
    data.reduce((u, v) => (Math.abs(v[k]) > Math.abs(u[k]) ? v : u));
  return {
    A,
    B,
    moment: -M0,
    data,
    deflection: peak("y"),
    momentPeak: peak("M"),
    stress: peak("stress"),
    slope: peak("theta"),
    shear: peak("shear"),
    closure: finite(A + B - w * L - P),
  };
}

export function darcy(re: number, roughness: number) {
  pos(re, tx("레이놀즈수"));
  number(roughness, tx("상대 조도"), 0, 0.1);
  if (re < 2300) return { f: 64 / re, regime: "층류" as const };
  if (re < 4000) return { f: null, regime: "천이 구간" as const };
  const inv = bisect(
    (x) => x + 2 * Math.log10(roughness / 3.7 + (2.51 * x) / re),
    1,
    100,
  );
  return { f: 1 / (inv * inv), regime: "난류" as const };
}
export type Pipe = {
  diameter: number;
  length: number;
  roughness: number;
  flow: number;
  rho: number;
  mu: number;
  minor: number;
  lift: number;
  eff: number;
};
export function pipe({
  diameter: D,
  length: L,
  roughness: eps,
  flow: q,
  rho,
  mu,
  minor: K,
  lift,
  eff,
}: Pipe) {
  pos(D);
  pos(L);
  pos(rho);
  pos(mu);
  pos(q);
  number(eps, tx("관 조도"), 0, D * 0.1);
  number(K, tx("부차 손실계수"), 0);
  number(eff, tx("효율"), 0.001, 1);
  const g = constants.g0,
    area = (Math.PI * D * D) / 4;
  function at(Q: number) {
    const speed = Q / area,
      re = finite((rho * D * speed) / mu),
      { f, regime } = darcy(re, eps / D);
    const head = (K * speed * speed) / (2 * g);
    const hf = f === null ? null : finite((f * (L / D) * speed ** 2) / (2 * g));
    const loss = hf === null ? null : hf + head;
    const H = loss === null ? null : loss + lift;
    const power = H === null || H < 0 ? null : finite((rho * g * H * Q) / eff);
    return {
      Q,
      speed,
      re,
      f,
      regime,
      hf,
      head,
      loss,
      H,
      power,
      pressure: loss === null ? null : finite(rho * g * loss),
    };
  }
  const point = at(q),
    series = lin(q / 80, q * 2, 240).map(at);
  const moody = logSpan(100, 1e8, 440).map((re) => ({
    re,
    f: darcy(re, eps / D).f,
    smooth: darcy(re, 0).f,
  }));
  return { point, series, moody };
}

export type Circuit = {
  R: number;
  L: number;
  C: number;
  f: number;
  volts: number;
};
export function seriesRLC({ R, L, C, f, volts }: Circuit) {
  pos(R, tx("저항"));
  pos(L, tx("인덕턴스"));
  pos(C, tx("커패시턴스"));
  pos(f, tx("주파수"));
  pos(volts, tx("실효전압"));
  const f0 = pos(1 / (2 * Math.PI * Math.sqrt(L * C))),
    width = pos(R / (2 * Math.PI * L));
  const high = (Math.hypot(width, 2 * f0) + width) / 2,
    low = f0 ** 2 / high;
  function at(hz: number) {
    const w = 2 * Math.PI * hz,
      XL = w * L,
      XC = 1 / (w * C),
      X = XL - XC,
      Z = pos(Math.hypot(R, X)),
      I = volts / Z;
    const P = finite(I * I * R),
      reactive = finite(I * I * X);
    const phi = (-Math.atan2(X, R) * 180) / Math.PI;
    return {
      hz,
      Z,
      X,
      I,
      P,
      reactive,
      PF: R / Z,
      VR: I * R,
      VL: I * XL,
      VC: I * XC,
      phase: phi,
      gain: 20 * Math.log10(R / Z),
      q: volts * I,
    };
  }
  const lo = Math.min(low / 8, f / 2),
    hi = Math.max(high * 8, 2 * f);
  const freq = [
    ...new Set([...logSpan(lo, hi, 650), ...lin(low, high, 141), f0, f]),
  ].sort((x, y) => x - y);
  return {
    f0,
    low,
    high,
    width,
    Q: finite(f0 / width),
    point: at(f),
    sweep: freq.map(at),
  };
}

export type Stress = { sx: number; sy: number; txy: number; theta: number };
export function stress({ sx, sy, txy, theta }: Stress) {
  const a = (theta * Math.PI) / 180;
  const mid = (sx + sy) / 2,
    off = (sx - sy) / 2,
    R = Math.hypot(off, txy);
  const theta1 = R ? (Math.atan2(txy, off) * 90) / Math.PI : null;
  const x = off * Math.cos(2 * a) + txy * Math.sin(2 * a),
    y = -off * Math.sin(2 * a) + txy * Math.cos(2 * a);
  const first = mid + R,
    second = mid - R;
  const mises = finite(Math.hypot(first - second, first, second) / Math.SQRT2);
  const max3 = (Math.max(0, first) - Math.min(0, second)) / 2;
  const orbit = lin(0, 2 * Math.PI, 361).map((b) => ({
    s: mid + R * Math.cos(b),
    t: R * Math.sin(b),
  }));
  return {
    mid,
    R,
    theta1,
    first,
    second,
    tx: mid + x,
    ty: mid - x,
    tau: y,
    mises,
    max3,
    orbit,
  };
}
