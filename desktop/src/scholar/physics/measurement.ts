import { scholarLocale, tx } from "../labels";
import { Matrix, EigenvalueDecomposition } from "ml-matrix";
import {
  addAll,
  finite,
  integer,
  mean,
  sd,
  slope,
  quartile,
} from "../math/numeric";
import { matrix, scalar } from "../math/input";
import { parse, compile, derive, constants, tex } from "../math/expressions";
import { prng } from "../statistics/distributions";
type Item = { name: string; value: number; u: number };
export function variables(raw: string): Item[] {
  const rows = raw
    .trim()
    .split(/\n/)
    .filter((s) => s.trim());
  if (!rows.length || rows.length > 12) throw Error(tx("변수는 1 ~ 12개입니다."));
  const used = new Set<string>();
  return rows.map((s, i) => {
    const a = s
      .trim()
      .toLowerCase()
      .split(/[,;،؛\s]+/);
    if (
      a.length !== 3 ||
      !/^[a-z]{1,14}\d{0,2}$/.test(a[0]) ||
      Object.hasOwn(constants, a[0]) ||
      used.has(a[0])
    )
      throw Error(tx("{0}행의 변수 이름과 값을 확인하세요.", i + 1));
    used.add(a[0]);
    const word = parse(a[0], [a[0]]);
    if (word.op !== "name") throw Error(tx("수학 함수는 변수로 쓸 수 없습니다."));
    return {
      name: a[0],
      value: scalar(a[1], tx("측정값")),
      u: scalar(a[2], tx("표준불확도"), 0),
    };
  });
}
export function uncertainty(
  expr: string,
  params: Item[],
  corr: string,
  k: number,
  N = 0,
  seed = 2026,
) {
  const m = params.length;
  if (!(k > 0)) throw Error(tx("포함인자는 양수여야 합니다."));
  const a = corr.trim() ? matrix(corr, 12) : Matrix.eye(m).to2DArray();
  if (a.length !== m || a[0].length !== m)
    throw Error(tx("변수 수와 상관행렬의 행, 열 수가 다릅니다."));
  if (
    a.some((r, i) =>
      r.some(
        (v, j) =>
          Math.abs(v) > 1 ||
          Math.abs(v - a[j][i]) > 1e-12 ||
          (i === j && v !== 1),
      ),
    )
  )
    throw Error(tx("상관행렬은 대칭이고 대각선 원소가 1이어야 합니다."));
  const eig = new EigenvalueDecomposition(new Matrix(a), {
      assumeSymmetric: true,
    }),
    ev = eig.realEigenvalues;
  if (ev.some((t) => t < -1e-11))
    throw Error(tx("상관행렬이 양의 준정부호가 아닙니다."));
  const L = eig.eigenvectorMatrix.clone();
  ev.forEach((t, j) => L.mulColumn(j, Math.sqrt(Math.max(t, 0))));
  const map = L.to2DArray();
  const form = parse(
      expr,
      params.map((t) => t.name),
    ),
    f = compile(form);
  const center = Object.fromEntries(params.map((v) => [v.name, v.value])),
    y = finite(f(center));
  const effects = params.map((v) => {
    let sensitivity: number,
      method = tx("기호");
    try {
      sensitivity = finite(compile(derive(form, v.name))(center));
    } catch {
      const size = Math.max(Math.abs(v.value), v.u, 1e-300);
      sensitivity = finite(
        slope((t) => f({ ...center, [v.name]: v.value + t * size }), 0) / size,
      );
      method = tx("수치");
    }
    return { ...v, sensitivity, method, impact: finite(sensitivity * v.u) };
  });
  const pairs = effects.flatMap((v, i) =>
    effects.slice(i).map((w, l) => ({
      a: v.name,
      b: w.name,
      r: a[i][i + l],
      term: finite((l ? 2 : 1) * v.impact * w.impact * a[i][i + l]),
    })),
  );
  const variance = finite(addAll(pairs.map((t) => t.term)));
  // Normalize before squaring so a representable standard uncertainty
  // survives even if its variance falls below the smallest positive double.
  const scale=Math.max(...effects.map(v=>Math.abs(v.impact)));
  const uc = scale===0 ? 0 : scale * Math.sqrt(Math.max(0,addAll(
    effects.flatMap((v,i)=>effects.slice(i).map((w,j)=>
      (j?2:1)*(v.impact/scale)*(w.impact/scale)*a[i][i+j]
    ))
  )));
  const U = finite(k * uc);
  const base = { form: tex(form), y, uc, U, effects, pairs, variance };
  if (!N) return { ...base, mc: null };
  integer(N, 100, 50000);
  const rng = prng(seed);
  let next: number | null = null;
  function normal() {
    if (next !== null) {
      const v = next;
      next = null;
      return v;
    }
    const mag = Math.sqrt(-2 * Math.log(1 - rng())),
      phase = 2 * Math.PI * rng();
    next = mag * Math.sin(phase);
    return mag * Math.cos(phase);
  }
  const scope = { ...center },
    vals: number[] = [],
    z = new Float64Array(m);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < m; j++) z[j] = normal();
    for (let j = 0; j < m; j++) {
      let v = 0;
      for (let l = 0; l < m; l++) v += z[l] * map[j][l];
      scope[params[j].name] = params[j].value + v * params[j].u;
    }
    const t = f(scope);
    if (Number.isFinite(t)) vals.push(t);
  }
  if (vals.length !== N)
    throw Error(
      tx("정규분포로 추출한 {0}건에서 수식이 정의되지 않습니다. 분포 가정을 확인하세요.", (N - vals.length).toLocaleString(scholarLocale())),
    );
  const sorted = vals.slice().sort((a, b) => a - b);
  const mc = {
    mean: finite(mean(vals)),
    u: finite(sd(vals)),
    low: quartile(sorted, 0.025),
    high: quartile(sorted, 0.975),
    vals,
    seed,
  };
  return { ...base, mc };
}
