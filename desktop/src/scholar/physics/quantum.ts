import { tx } from "../labels";
import { finite, integer, addAll, pos, number, type Fx } from "../math/numeric";
import { constants } from "../math/expressions";
export const electronMass = 9.1093837139e-31;
export const hbar2Over2me =
  ((constants.hp / (2 * Math.PI)) ** 2 / (2 * electronMass * constants.qe)) *
  1e18;
export type Potential = {
  left: number;
  right: number;
  parts: number;
  count: number;
  mass: number;
  potential: Fx;
};
const dot = (a: number[], b: number[]) => addAll(a.map((v, i) => v * b[i]));
/**
 * Real symmetric tridiagonal Dirichlet Hamiltonian. Use the Sturm count
 * of H - zI for bisection. Memory is O(grid points * requested states).
 */
export function stationary({
  left,
  right,
  parts,
  count,
  mass,
  potential,
}: Potential) {
  integer(parts, 40, 4096);
  integer(count, 1, Math.min(16, Math.floor(parts / 5)));
  number(mass, tx("유효질량"), 1e-7, 1e7);
  const h = pos((right - left) / parts, tx("공간 간격")),
    n = parts - 1;
  const c = finite(hbar2Over2me / mass / (h * h)),
    xs = Array.from({ length: n }, (_, i) => left + (i + 1) * h);
  if (!(c > 0) || xs[0] === left || xs[n - 1] === right)
    throw Error(tx("공간 간격을 조정하세요."));
  const V = xs.map((x) =>
    finite(potential(x), tx("격자 내부에서 퍼텐셜이 정의되지 않습니다.")),
  );
  const offset = Math.min(...V),
    diag = V.map((v) => 2 + (v - offset) / c);
  const upper = Math.max(...diag) + 2;
  if (!Number.isFinite(upper) || upper > 1e11)
    throw Error(
      tx("행렬 원소의 척도 차이가 너무 큽니다. 길이와 퍼텐셜을 확인하세요."),
    );
  const divisor = (q: number) => (Math.abs(q) < 1e-28 ? -1e-28 : q);
  function below(x: number) {
    let neg = 0,
      u = 0;
    for (let i = 0; i < n; i++) {
      const pivot = divisor(diag[i] - x - u);
      if (pivot < 0) neg++;
      u = 1 / pivot;
    }
    return neg;
  }
  function eigenvalue(k: number) {
    let lo = 0,
      hi = upper;
    for (let i = 0; i < 108; i++) {
      const mid = lo + (hi - lo) / 2;
      if (mid === lo || mid === hi) break;
      if (below(mid) <= k) lo = mid;
      else hi = mid;
    }
    return (hi + lo) / 2;
  }
  function inverse(x: number, rhs: number[]) {
    const pivots = Array<number>(n),
      v = rhs.slice();
    pivots[0] = divisor(diag[0] - x);
    for (let j = 1; j < n; j++) {
      pivots[j] = divisor(diag[j] - x - 1 / pivots[j - 1]);
      v[j] += v[j - 1] / pivots[j - 1];
    }
    v[n - 1] /= pivots[n - 1];
    for (let j = n - 2; j >= 0; j--) v[j] = (v[j] + v[j + 1]) / pivots[j];
    return v;
  }
  const basis: number[][] = [];
  const states = Array.from({ length: count }, (_, k) => {
    const target = eigenvalue(k);
    let v = xs.map(
      (_, i) =>
        Math.sin((Math.PI * (i + 1) * (k + 1)) / parts) +
        0.23 * Math.sin((i + 1) * (0.271 + k * 0.3701)) +
        0.13 * Math.cos((i + 1) * 2.39996),
    );
    // Slight shift avoids a singular solve at an exactly represented eigenvalue.
    for (let j = 0; j < 5; j++) {
      const rhs = inverse(target + Math.max(1, Math.abs(target)) * 4e-13, v);
      for (let repeat = 0; repeat < 2; repeat++)
        for (const q of basis) {
          const u = dot(q, rhs);
          for (let i = 0; i < n; i++) rhs[i] -= q[i] * u;
        }
      const length = Math.sqrt(dot(rhs, rhs));
      if (!(length > 0 && Number.isFinite(length)))
        throw Error(
          tx("고유상태를 분리하기 어렵습니다. 격자 수나 퍼텐셜을 조정하세요."),
        );
      v = rhs.map((x) => x / length);
    }
    const anchor = v.find((t) => Math.abs(t) > 1e-5 / Math.sqrt(n)) ?? 0;
    if (anchor < 0) v = v.map((t) => -t);
    basis.push(v);
    const av = v.map((t, i) => diag[i] * t - (v[i - 1] ?? 0) - (v[i + 1] ?? 0)),
      q = dot(av, v);
    const residual =
      Math.sqrt(addAll(av.map((x, i) => (x - q * v[i]) ** 2))) * c;
    if (
      !Number.isFinite(residual) ||
      residual > 1e-7 * c * Math.max(1, Math.abs(q))
    )
      throw Error(tx("고유상태 잔차가 큽니다. 계산 구간과 격자 수를 조정하세요."));
    const energy = finite(q * c + offset),
      prob = v.map((t) => t * t),
      psi = v.map((t) => t / Math.sqrt(h));
    const center = dot(xs, prob),
      stdev = Math.sqrt(
        dot(
          xs.map((x) => (x - center) ** 2),
          prob,
        ),
      ),
      potentialEnergy = dot(V, prob);
    return {
      n: k + 1,
      energy,
      residual,
      psi: [0, ...psi, 0],
      density: [0, ...prob.map((t) => t / h), 0],
      center,
      stdev,
      potentialEnergy,
      kinetic: energy - potentialEnergy,
    };
  });
  return { states, h, x: [left, ...xs, right], potential: [NaN, ...V, NaN] };
}
export function gridCheck(o: Potential) {
  if (o.parts % 2)
    throw Error(tx("성긴 격자와 비교하려면 짝수 분할을 입력하세요."));
  integer(o.parts, 160, 4096);
  const solution = stationary(o),
    other = stationary({ ...o, parts: o.parts / 2 });
  const variations = solution.states.map(
    ({ energy }, i) => energy - other.states[i].energy,
  );
  return { ...solution, variations };
}
