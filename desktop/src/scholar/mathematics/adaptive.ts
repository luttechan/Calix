import { tx } from "../labels";
import { type VectorField, clamp, integer, number } from "../math/numeric";

// Dormand–Prince 5(4) pair. Use the accepted fifth-order value and a
// component-wise scaled infinity norm for the local error test.
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const E = [
  35 / 384 - 5179 / 57600,
  0,
  500 / 1113 - 7571 / 16695,
  125 / 192 - 393 / 640,
  -2187 / 6784 + 92097 / 339200,
  11 / 84 - 187 / 2100,
  -1 / 40,
];
export type Tolerance = { abs: number; rel: number };
export function rk45(
  f: VectorField,
  y0: number[],
  a: number,
  b: number,
  subdivisions: number,
  { rel, abs }: Tolerance,
) {
  integer(subdivisions, 2, 10000);
  number(rel, tx("상대 허용 오차"), 1e-12, 0.01);
  number(abs, tx("절대 허용 오차"), 1e-16, 1e4);
  if (
    !(b > a) ||
    !Number.isFinite(b - a) ||
    y0.some((x) => !Number.isFinite(x))
  )
    throw Error(tx("시간 범위와 초깃값을 확인하세요."));
  const points = [{ t: a, v: y0.slice(), error: 0 }];
  const maxStep = (b - a) / subdivisions;
  let x = a,
    h = maxStep,
    y = y0.slice(),
    rejected = 0,
    attempts = 0,
    peakRatio = 0,
    minStep = maxStep;
  let first = f(x, y);
  let calls = 1;
  if (first.length !== y.length || first.some((v) => !Number.isFinite(v)))
    throw Error(tx("초기 상태에서 미분식이 정의되지 않습니다."));
  while (x < b) {
    if (++attempts > 35000 || points.length > 25000)
      throw Error(
        tx("계산 간격이 너무 작습니다. 시간 범위를 줄이거나 강성 여부를 확인하세요."),
      );
    const last = b - x <= h * (1 + 1e-12);
    if (last) h = b - x;
    if (x + h === x || h < 1e-300)
      throw Error(tx("시간 간격이 너무 작습니다. 단위와 발산 여부를 확인하세요."));
    const k = [first];
    let next = y;
    for (let i = 1; i < C.length; i++) {
      next = y.map(
        (v, j) => v + h * A[i].reduce((s, w, z) => s + w * k[z][j], 0),
      );
      const slope = f(i >= 5 && last ? b : x + C[i] * h, next);
      calls++;
      k.push(slope);
    }
    const err = y.map((_, j) =>
      Math.abs(h * E.reduce((s, w, z) => s + w * k[z][j], 0)),
    );
    const ratio = Math.max(
      ...err.map(
        (v, j) => v / (abs + rel * Math.max(Math.abs(y[j]), Math.abs(next[j]))),
      ),
    );
    if (
      ratio <= 1 &&
      next.every((v) => Number.isFinite(v) && Math.abs(v) < 1e100)
    ) {
      x = last ? b : x + h;
      y = next;
      first = k[6];
      peakRatio = Math.max(peakRatio, ratio);
      minStep = Math.min(minStep, h);
      points.push({ t: x, v: y, error: Math.max(...err) });
      h = Math.min(maxStep, h * clamp(0.9 * ratio ** -0.2, 0.2, 5));
    } else {
      rejected++;
      h *= Number.isFinite(ratio) ? clamp(0.9 * ratio ** -0.2, 0.1, 0.5) : 0.1;
    }
  }
  const maxError = Math.max(...points.map((t) => t.error));
  return {
    points,
    end: points.at(-1)!,
    maxError,
    accepted: points.length - 1,
    rejected,
    calls,
    peakRatio,
    minStep,
  };
}
