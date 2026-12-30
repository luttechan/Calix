import { tx } from "../labels";
import { Matrix } from "ml-matrix";
import { eigen, factor, checkMatrix, finiteMatrix } from "../math/algebra";
import { matrix, scalar, list } from "../math/input";
import { integer, finite } from "../math/numeric";
import { expression } from "../math/expressions";
import { transition } from "./lti";

export const controls = [
  {
    get name() { return tx("질량 용수철 감쇠기"); },
    a: "0 1\n-4 -0.6",
    b: "0\n1",
    c: "1 0\n0 1",
    d: "0\n0",
    init: "0 0",
    u: "1",
    k: "3 1.4",
    sample: "0.02",
    steps: "600",
    domain: "ct",
  },
  {
    get name() { return tx("두 입력과 두 출력"); },
    a: "-1 .4\n-.1 -2",
    b: "1 .1\n.2 1",
    c: "1 0\n0 1",
    d: "0 0\n0 0",
    init: "0.5 0",
    u: "sin(2*t)\n.7*cos(3*t)",
    k: "1 0\n0 1",
    sample: "0.02",
    steps: "420",
    domain: "ct",
  },
  {
    get name() { return tx("이중 적분기"); },
    a: "0 1\n0 0",
    b: "0\n1",
    c: "1 0",
    d: "0",
    init: "0 0",
    u: "1",
    k: "1 1.4",
    sample: "0.04",
    steps: "300",
    domain: "ct",
  },
  {
    get name() { return tx("이산 회전계"); },
    a: ".95 -.2\n.2 .95",
    b: "1\n.5",
    c: "1 0\n0 1",
    d: "0\n0",
    init: "1 -1",
    u: "0",
    k: ".2 .1",
    sample: "1",
    steps: "160",
    domain: "dt",
  },
];
export type StateInput = (typeof controls)[number];
function blockRank(A: Matrix, B: Matrix, relative: number) {
  const q = Matrix.zeros(A.rows, B.columns * A.rows);
  let m = B;
  for (let i = 0; i < A.rows; i++) {
    q.setSubMatrix(m, 0, i * B.columns);
    if (i + 1 < A.rows) m = finiteMatrix(A.mmul(m));
  }
  const { rank, s, tol, condition } = factor(q, relative);
  return { matrix: q.to2DArray(), rank, s, tol, condition };
}
function shape(a: Matrix, rows: number, cols: number, key: string) {
  if (a.rows !== rows || a.columns !== cols)
    throw Error(tx("{0} 행렬은 {1}행 {2}열이어야 합니다.", key, rows, cols));
  if (a.to1DArray().some((x) => Math.abs(x) > 1e8))
    throw Error(tx("{0} 행렬의 계수를 정규화하세요.", key));
}
export function simulate(f: StateInput, feedback = false, rel = "1e-10") {
  const A = checkMatrix(matrix(f.a, 10)),
    B = checkMatrix(matrix(f.b, 10)),
    C = checkMatrix(matrix(f.c, 10)),
    D = checkMatrix(matrix(f.d, 10));
  const n = A.rows,
    m = B.columns,
    r = C.rows;
  if (m > 5 || r > 5) throw Error(tx("입력과 출력은 각각 최대 5개입니다."));
  shape(A, n, n, "A");
  shape(B, n, m, "B");
  shape(C, r, n, "C");
  shape(D, r, m, "D");
  const K = feedback ? checkMatrix(matrix(f.k, 10)) : Matrix.zeros(m, n);
  shape(K, m, n, "K");
  const dt = scalar(f.sample, tx("표본 간격"), 1e-10, 1e7),
    steps = integer(scalar(f.steps, tx("분할 수")), 2, 5000);
  const formulas = f.u
    .trim()
    .split(/[\n;؛]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  if (formulas.length !== m)
    throw Error(tx("기준 입력을 행마다 한 식씩 {0}개 넣으세요.", m));
  const input = formulas.map((v) => expression(v, ["t", "n"]));
  const x0 = list(f.init, 10);
  if (x0.length !== n) throw Error(tx("상태 초깃값은 {0}개입니다.", n));
  const continuous = f.domain === "ct";
  const F = finiteMatrix(Matrix.sub(A, B.mmul(K))),
    G = finiteMatrix(Matrix.sub(C, D.mmul(K)));
  const tol = scalar(rel, tx("상대 문턱"), 1e-15, 0.01);
  const reachable = blockRank(F, B, tol),
    observable = blockRank(F.transpose(), G.transpose(), tol);
  observable.matrix = new Matrix(observable.matrix).transpose().to2DArray();
  const poles = eigen(F.to2DArray()).values.map(({ re, im, error }) => ({
    re,
    im,
    mag: Math.hypot(re, im),
    error,
  }));
  const edge = Math.max(...poles.map((a) => (continuous ? a.re : a.mag - 1)));
  const uncertain =
    1e-9 * Math.max(1, ...poles.map((p) => p.mag)) +
    Math.max(...poles.map((p) => p.error));
  const stability =
    edge > uncertain ? tx("불안정") : edge < -uncertain ? tx("점근 안정") : tx("경계 근처");
  let state = F,
    control = B;
  if (continuous) {
    const aug = Matrix.zeros(n + m, n + m)
      .setSubMatrix(F, 0, 0)
      .setSubMatrix(B, 0, n);
    const op = transition(aug, dt);
    state = op.subMatrix(0, n - 1, 0, n - 1);
    control = op.subMatrix(0, n - 1, n, n + m - 1);
  }
  let x = Matrix.columnVector(x0);
  const trace = [];
  let stopped = false;
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const target = Matrix.columnVector(
      input.map((fn) =>
        finite(
          fn({ t, n: i }),
          tx("입력식의 {0}번째 값이 정의되지 않습니다.", i),
        ),
      ),
    );
    const u = Matrix.sub(target, K.mmul(x)),
      y = Matrix.add(C.mmul(x), D.mmul(u));
    const point = {
      t,
      x: x.to1DArray(),
      ref: target.to1DArray(),
      u: u.to1DArray(),
      y: y.to1DArray(),
    };
    if (
      [...point.y, ...point.x, ...point.u].some(
        (v) => !Number.isFinite(v) || Math.abs(v) > 1e100,
      )
    ) {
      stopped = true;
      break;
    }
    trace.push(point);
    if (i < steps) x = Matrix.add(state.mmul(x), control.mmul(target));
  }
  if (!trace.length) throw Error(tx("첫 관측이 수치 범위를 벗어났습니다."));
  return {
    n,
    m,
    r,
    dt,
    poles,
    stability,
    reachable,
    observable,
    continuous,
    trace,
    stopped,
    Ad: state.to2DArray(),
    Bd: control.to2DArray(),
    C: G.to2DArray(),
    D: D.to2DArray(),
  };
}
