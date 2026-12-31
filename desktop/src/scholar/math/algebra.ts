import { tx } from "../labels";
import {
  Matrix,
  SingularValueDecomposition as SVD,
  EigenvalueDecomposition as EVD,
  determinant,
} from "ml-matrix";
import { finite, number, addAll } from "./numeric";
export type Rows = number[][];
export function checkMatrix(rows: Rows, limit = 120) {
  if (
    !rows.length ||
    rows.length > limit ||
    !rows[0].length ||
    rows[0].length > limit ||
    rows.some(
      (r) =>
        r.length !== rows[0].length ||
        r.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e100),
    )
  )
    throw Error(tx("행과 열의 수, 원소의 크기를 확인하세요."));
  return new Matrix(rows);
}
export function finiteMatrix(a: Matrix) {
  if (!a.to1DArray().every(Number.isFinite))
    throw Error(tx("행렬 계산 범위를 벗어났습니다. 크기를 조정하세요."));
  return a;
}
export function factor(a: Matrix, rel?: number) {
  if (
    !a.columns ||
    !a.rows ||
    a.columns > 10000 ||
    a.rows > 100000 ||
    a.to1DArray().some((x) => !Number.isFinite(x) || Math.abs(x) > 1e100)
  )
    throw Error(tx("유효한 수치 행렬을 입력하세요."));
  const svd = new SVD(a, { autoTranspose: true }),
    s = svd.diagonal;
  if (s.some((v) => !Number.isFinite(v)))
    throw Error(tx("특잇값 분해에 실패했습니다."));
  const U = svd.leftSingularVectors,
    V = svd.rightSingularVectors;
  const tol = s[0] * (rel ?? Math.max(a.rows, a.columns) * Number.EPSILON);
  const rank = s.filter((v) => v > tol).length,
    condition = rank < s.length ? Infinity : s[0] / s.at(-1)!;
  const scaled = V.clone();
  for (let j = 0; j < s.length; j++)
    scaled.mulColumn(j, s[j] > tol ? 1 / s[j] : 0);
  const solve = (b: Matrix) => finiteMatrix(scaled.mmul(U.transpose().mmul(b)));
  return { rank, s, tol, condition, solve, U, V, scaled };
}
export function analyseMatrix(
  rows: Rows,
  rhs: Rows | null = null,
  rel?: number,
) {
  const A = checkMatrix(rows);
  if (rel !== undefined) number(rel, tx("상대 문턱"), 0, 0.9999);
  const { rank, s, tol, condition, U, V, solve, scaled } = factor(A, rel);
  const inverse = finiteMatrix(scaled.mmul(U.transpose()));
  const relative = finite(
    Matrix.sub(A, U.mmul(Matrix.diag(s)).mmul(V.transpose())).norm() /
      (A.norm() || 1),
  );
  let solution: Rows = [],
    residual: Rows = [],
    error: number[] = [];
  if (rhs) {
    const b = checkMatrix(rhs);
    if (b.rows !== A.rows) throw Error(tx("A와 B의 행 수를 맞추세요."));
    const x = solve(b),
      e = finiteMatrix(Matrix.sub(A.mmul(x), b));
    solution = x.to2DArray();
    residual = e.to2DArray();
    error = Array.from({ length: b.columns }, (_, j) =>
      Math.hypot(...e.getColumn(j)),
    );
  }
  const square = A.rows === A.columns;
  const det = square ? determinant(A) : null;
  return {
    rows: A.rows,
    cols: A.columns,
    square,
    rank,
    s,
    tol,
    condition,
    relative,
    U: U.to2DArray(),
    Vt: V.transpose().to2DArray(),
    det,
    inverse: inverse.to2DArray(),
    solution,
    residual,
    error,
  };
}
export function eigen(rows: Rows) {
  const A = checkMatrix(rows, 100);
  if (A.rows !== A.columns)
    throw Error(tx("고유값을 구하려면 정사각행렬을 입력하세요."));
  const E = new EVD(A),
    vr = E.eigenvectorMatrix,
    symmetric = A.isSymmetric();
  finiteMatrix(vr);
  const values = E.realEigenvalues.map((x, i) => {
    const im = finite(E.imaginaryEigenvalues[i]),
      re = finite(x);
    const u = vr.getColumn(im < 0 ? i - 1 : i),
      v =
        im === 0
          ? u.map(() => 0)
          : vr.getColumn(im < 0 ? i : i + 1).map((s) => (im < 0 ? -s : s));
    const norm = Math.hypot(...u, ...v);
    const sr = u.map((n) => n / norm),
      si = v.map((n) => n / norm);
    const err = rows.flatMap((r, j) => [
      addAll(r.map((a, i) => a * sr[i])) - (re * sr[j] - im * si[j]),
      addAll(r.map((a, i) => a * si[i])) - (im * sr[j] + re * si[j]),
    ]);
    return { re, im, sr, si, error: finite(Math.hypot(...err)) };
  });
  return { values, symmetric };
}
export function matrixOp(rows: Rows, b: Rows, operation: string) {
  const a = checkMatrix(rows);
  if (operation === "transpose") return a.transpose().to2DArray();
  if (operation === "gram")
    return finiteMatrix(a.transpose().mmul(a)).to2DArray();
  const u = checkMatrix(b);
  if (operation === "product") {
    if (a.columns !== u.rows)
      throw Error(tx("A의 열 수와 B의 행 수가 같아야 합니다."));
    return finiteMatrix(a.mmul(u)).to2DArray();
  }
  if (operation!=="sum" && operation!=="diff") throw Error(tx("행렬 연산을 선택하세요."));
  if (a.columns !== u.columns || a.rows !== u.rows)
    throw Error(tx("A와 B가 같은 크기여야 합니다."));
  return finiteMatrix(operation === "sum" ? a.add(u) : a.sub(u)).to2DArray();
}
