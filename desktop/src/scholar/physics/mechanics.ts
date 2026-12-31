import { tx } from "../labels";
import { finite, integer, lin, number, pos, rk4 } from "../math/numeric";
import { constants } from "../math/expressions";

export type Trajectory = {
  speed: number;
  angle: number;
  start: number;
  g: number;
  mass: number;
  area: number;
  drag: number;
  density: number;
  wind: number;
  step: number;
};
export function flight({
  speed,
  angle,
  start,
  g,
  mass,
  area,
  drag,
  density,
  wind,
  step,
}: Trajectory) {
  number(speed, tx("초속력"), 0, 1000);
  number(angle, tx("각도"), -90, 90);
  number(start, tx("높이"), 0, 10000);
  pos(g);
  pos(mass);
  pos(step);
  const k =
    (number(drag, tx("저항계수"), 0) *
      number(density, tx("밀도"), 0) *
      number(area, tx("단면적"), 0)) /
    2 /
    mass;
  const rad = (angle * Math.PI) / 180;
  const u = speed * Math.cos(rad),
    w = speed * Math.sin(rad);
  if (start === 0 && w <= 0)
    throw Error(tx("출발 높이나 위쪽 초기 속도가 양수여야 합니다."));
  const duration =
    w >= 0
      ? (w + Math.sqrt(w * w + 2 * g * start)) / g
      : (2 * start) / (Math.sqrt(w * w + 2 * g * start) - w);
  const field = (_t: number, [, , v, z]: number[]) => {
    const f = k * Math.hypot(v - wind, z);
    return [v, z, -f * (v - wind), -g - f * z];
  };
  function at(v: number[], dt: number) {
    return rk4(field, 0, v, dt, 1)[1].v;
  }
  function crossing(v: number[], dt: number, j: number) {
    let a = 0,
      b = dt;
    for (let it = 0; it < 42; it++) {
      const mid = (a + b) / 2;
      if (at(v, mid)[j] > 0) a = mid;
      else b = mid;
    }
    return { t: b, v: at(v, b) };
  }
  const startPoint = { t: 0, v: [0, start, u, w] },
    path = [startPoint];
  let top = startPoint;
  const dt = Math.min(step, duration / 45);
  for (let i = 0; i < 25000; i++) {
    const { t, v } = path[i];
    if (dt * k * Math.hypot(v[2] - wind, v[3]) > 0.25)
      throw Error(tx("저항에 비해 계산 간격이 큽니다. 시간 간격을 줄이세요."));
    const y = at(v, dt);
    if (v[3] > 0 && y[3] <= 0) {
      const peak = crossing(v, dt, 3);
      top = { t: t + peak.t, v: peak.v };
    }
    if (y[1] <= 0) {
      const hit = crossing(v, dt, 1);
      hit.v[1] = 0;
      const end = { t: t + hit.t, v: hit.v };
      path.push(end);
      const vacuum = lin(0, duration, 240).map((t) => ({
        t,
        v: [u * t, start + w * t - (g * t * t) / 2, u, w - g * t],
      }));
      return {
        path,
        top,
        end,
        vacuum,
        duration,
        k,
        range: duration * u,
        terminal: k ? Math.sqrt(g / k) : null,
      };
    }
    path.push({ t: t + dt, v: y });
  }
  throw Error(
    tx("25,000 스텝 안에 지면에 도달하지 못했습니다. 간격과 초기 조건을 조정하세요."),
  );
}

export type OscParams = {
  mass: number;
  k: number;
  b: number;
  drive: number;
  freq: number;
  x0: number;
  v0: number;
  duration: number;
  steps: number;
};
export function oscillation(o: OscParams) {
  const { mass: m, k, b, drive: A, freq: f, x0, v0, duration, steps } = o;
  pos(m);
  pos(k);
  number(b, tx("감쇠계수"), 0);
  number(f, tx("주파수"), 0);
  number(A, tx("힘 진폭"), 0);
  pos(duration);
  integer(steps, 100, 24000);
  const w0 = Math.sqrt(k / m),
    zeta = b / (2 * Math.sqrt(k * m)),
    w = 2 * Math.PI * f;
  const damp = b / (2 * m),
    wd = zeta < 1 ? w0 * Math.sqrt(1 - zeta * zeta) : null;
  const wr = zeta < Math.SQRT1_2 ? w0 * Math.sqrt(1 - 2 * zeta * zeta) : null;
  const det = (q: number) => Math.hypot(k - m * q * q, b * q);
  const driveResponse = (q: number) => A===0 ? 0 : (det(q) < 1e-13 * k ? null : A / det(q));
  const response = driveResponse(w);
  if ((Math.max(A ? w : 0, w0, 2 * damp) * duration) / steps > 0.25)
    throw Error(
      tx("진동 주기에 비해 간격이 큽니다. 스텝 수를 늘리거나 시간을 줄이세요."),
    );
  const time = rk4(
    (t, [x, v]) => [v, (A * Math.cos(w * t) - b * v - k * x) / m],
    0,
    [x0, v0],
    duration,
    steps,
  );
  const data = time.map(({ t, v: [x, v] }) => ({
    t,
    x,
    v,
    E: 0.5 * (k * x * x + m * v * v),
  }));
  const frequency = lin(0, Math.max(w0 * 3, w * 1.25), 901)
    .concat([w0, wr ?? 0, w])
    .sort((a, b) => a - b);
  const sweep = frequency
    .filter((v, i) => !i || v !== frequency[i - 1])
    .map((q) => ({
      hz: q / (2 * Math.PI),
      amplitude: driveResponse(q),
      phase:
        !A || driveResponse(q) === null
          ? null
          : (-Math.atan2(b * q, k - m * q * q) * 180) / Math.PI,
    }));
  return {
    w0,
    zeta,
    wd,
    wr,
    Q: zeta ? 1 / (2 * zeta) : Infinity,
    f0: w0 / (2 * Math.PI),
    response,
    sweep,
    data,
  };
}

export type SlitParams = {
  lambda: number;
  width: number;
  spacing: number;
  L: number;
  bound: number;
  count: number;
};
export function slits({
  lambda,
  width,
  spacing,
  L,
  bound,
  count: N,
}: SlitParams) {
  pos(lambda);
  pos(width);
  pos(spacing);
  pos(L);
  pos(bound);
  integer(N, 1, 100);
  if (N > 1 && width > spacing) throw Error(tx("슬릿 폭이 중심 간격을 넘습니다."));
  const D = width + (N - 1) * spacing;
  const cycles = (2 * D * bound) / (Math.hypot(L, bound) * lambda);
  const n = 2 * Math.max(800, Math.ceil((10 * D * bound) / (L * lambda))) + 1;
  if (n > 24001 || cycles > 1800)
    throw Error(tx("광점이 너무 많습니다. 관측 폭을 줄이세요."));
  const sinc = (x: number) => (Math.abs(x) < 1e-8 ? 1 : Math.sin(x) / x);
  const data = lin(-bound, bound, n).map((y) => {
    const sin = y / Math.hypot(y, L);
    const a = (Math.PI * spacing * sin) / lambda,
      b = (Math.PI * width * sin) / lambda;
    const q = a - Math.round(a / Math.PI) * Math.PI;
    const envelope = sinc(b) ** 2,
      grating = N === 1 ? 1 : (sinc(N * q) / sinc(q)) ** 2;
    return {
      y,
      angle: Math.atan2(y, L),
      envelope,
      grating,
      intensity: grating * envelope,
    };
  });
  const band = (a: number) =>
    lambda >= a ? null : (L * lambda) / Math.sqrt(a * a - lambda * lambda);
  return {
    data,
    firstNull: band(width),
    firstOrder: N === 1 ? null : band(spacing),
    fresnel: D ** 2 / (lambda * L),
    D,
  };
}

export type Cycle = {
  kind: "carnot" | "otto";
  n: number;
  gamma: number;
  Tc: number;
  Th: number;
  ratio: number;
  volume: number;
};
// Each state holds the extensive entropy difference from A. Heat into
// the gas and work done by the gas are positive.
export function cycle({ n, gamma, Tc, Th, ratio, volume, kind }: Cycle) {
  pos(n);
  number(gamma, tx("비열비"), 1.02, 2);
  pos(Tc);
  pos(Th);
  pos(volume);
  number(ratio, tx("부피비"), 1.000001, 1000);
  if (Th <= Tc) throw Error(tx("고온부 온도는 저온부보다 높아야 합니다."));
  const R = constants.kb * constants.na,
    Cv = (n * R) / (gamma - 1),
    V = volume,
    r = ratio;
  const car = kind === "carnot";
  const expand = car ? (Th / Tc) ** (1 / (gamma - 1)) : r;
  if (!car && Th <= Tc * expand ** (gamma - 1))
    throw Error(
      tx("압축 후 온도가 최고 온도 이상입니다. 최고 온도를 높이거나 압축비를 낮추세요."),
    );
  const Tv = car
    ? [
        [Th, V],
        [Th, V * r],
        [Tc, V * r * expand],
        [Tc, V * expand],
      ]
    : [
        [Tc, V * r],
        [Tc * r ** (gamma - 1), V],
        [Th, V],
        [Th / r ** (gamma - 1), V * r],
      ];
  function state(t: number, v: number) {
    return {
      t,
      v,
      p: finite((n * R * t) / v),
      s: finite(Cv * Math.log(t / Tv[0][0]) + n * R * Math.log(v / Tv[0][1])),
    };
  }
  const states = Tv.map(([t, v]) => state(t, v));
  const legs = states.map((a, i) => {
    const b = states[(i + 1) % 4],
      isochoric = a.v === b.v,
      isothermal = a.t === b.t;
    const dU = Cv * (b.t - a.t);
    const W = isochoric
      ? 0
      : isothermal
        ? n * R * a.t * Math.log(b.v / a.v)
        : -dU;
    const Q = W + dU;
    const points = lin(0, 1, 111).map((t) => {
      const v = a.v * Math.exp(t * Math.log(b.v / a.v));
      return state(
        isochoric
          ? a.t + t * (b.t - a.t)
          : isothermal
            ? a.t
            : a.t * (a.v / v) ** (gamma - 1),
        v,
      );
    });
    return {
      kind: isochoric ? tx("등적") : isothermal ? tx("등온") : tx("단열"),
      Q,
      W,
      dU,
      points,
    };
  });
  const Qin = legs.reduce((s, l) => s + Math.max(0, l.Q), 0),
    work = legs.reduce((s, l) => s + l.W, 0);
  return {
    states,
    legs,
    Qin,
    work,
    efficiency: finite(work / Qin),
    limit: 1 - Tc / Th,
    closure: legs.reduce((s, l) => s + l.Q - l.W, 0),
  };
}
