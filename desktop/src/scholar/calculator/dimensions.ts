import { tx } from "../labels";
import { constants, parse, realOp, tex, type Node } from "../math/expressions";
import { scalar } from "../math/input";
import { finite, fmt } from "../math/numeric";

export const base = ["kg", "m", "s", "A", "K", "mol", "cd"];
type D = number[];
type Quantity = { number: number; d: D; variable?: boolean };
const rules: Record<string, [number, ...number[]]> = {
  "1": [1],
  m: [1, 0, 1],
  s: [1, 0, 0, 1],
  g: [0.001, 1],
  A: [1, 0, 0, 0, 1],
  K: [1, 0, 0, 0, 0, 1],
  mol: [1, 0, 0, 0, 0, 0, 1],
  cd: [1, 0, 0, 0, 0, 0, 0, 1],
  Hz: [1, 0, 0, -1],
  N: [1, 1, 1, -2],
  Pa: [1, 1, -1, -2],
  J: [1, 1, 2, -2],
  W: [1, 1, 2, -3],
  C: [1, 0, 0, 1, 1],
  V: [1, 1, 2, -3, -1],
  F: [1, -1, -2, 4, 2],
  Ω: [1, 1, 2, -3, -2],
  S: [1, -1, -2, 3, 2],
  Wb: [1, 1, 2, -2, -1],
  T: [1, 1, 0, -2, -1],
  H: [1, 1, 2, -2, -2],
  rad: [1],
  sr: [1],
  lm: [1, 0, 0, 0, 0, 0, 0, 1],
  lx: [1, 0, -2, 0, 0, 0, 0, 1],
  Bq: [1, 0, 0, -1],
  Gy: [1, 0, 2, -2],
  Sv: [1, 0, 2, -2],
  kat: [1, 0, 0, -1, 0, 0, 1],
  L: [0.001, 0, 3],
  eV: [constants.qe, 1, 2, -2],
  bar: [1e5, 1, -1, -2],
  min: [60, 0, 0, 1],
  h: [3600, 0, 0, 1],
  d: [86400, 0, 0, 1],
  deg: [Math.PI / 180],
  t: [1e3, 1],
  Da: [1.66053906892e-27, 1],
  atm: [101325, 1, -1, -2],
  in: [0.0254, 0, 1],
  ft: [0.3048, 0, 1],
  lb: [0.45359237, 1],
  psi: [(0.45359237 * 9.80665) / 0.0254 ** 2, 1, -1, -2],
  Wh: [3600, 1, 2, -2],
};
const prefix: Record<string, number> = {
  da: 1,
  Q: 30,
  R: 27,
  Y: 24,
  Z: 21,
  E: 18,
  P: 15,
  T: 12,
  G: 9,
  M: 6,
  k: 3,
  h: 2,
  d: -1,
  c: -2,
  m: -3,
  µ: -6,
  u: -6,
  n: -9,
  p: -12,
  f: -15,
  a: -18,
  z: -21,
  y: -24,
  r: -27,
  q: -30,
};
const noPrefix = ["1", "min", "h", "d", "deg", "in", "ft", "lb", "psi", "atm"];
const blank = () => base.map(() => 0);
const unitless = (d: D) => d.every((x) => Math.abs(x) < 1e-10);
const scale = (d: D, s: number) => d.map((v) => finite(s * v));
const sum = (d: D, e: D, w = 1) => d.map((v, i) => v + w * e[i]);
export function formatDim(d: D) {
  return (
    d
      .map((v, i) =>
        Math.abs(v) < 1e-10
          ? ""
          : base[i] + (Math.abs(v - 1) < 1e-10 ? "" : "^" + fmt(v, 8)),
      )
      .filter(Boolean)
      .join(" ") || "1"
  );
}
function atom(name: string) {
  let unit = name,
    k = 1;
  if (!Object.hasOwn(rules, name)) {
    const p = Object.keys(prefix).find(
      (v) =>
        name.startsWith(v) &&
        !noPrefix.includes(name.slice(v.length)) &&
        Object.hasOwn(rules, name.slice(v.length)),
    );
    if (!p) throw Error(tx("단위 기호를 확인하세요. {0} (대소문자 구분)", name));
    unit = name.slice(p.length);
    k = 10 ** prefix[p];
  }
  const [constant, ...v] = rules[unit];
  return { number: k * constant, d: base.map((_, i) => v[i] ?? 0) };
}
export function parseUnit(raw: string): Quantity {
  if (raw.length > 120) throw Error(tx("단위를 120자 이내로 입력하세요."));
  const src = raw
    .trim()
    .replace(/[⋅·×]/g, "*")
    .replaceAll("μ", "µ")
    .replaceAll("−", "-")
    .replaceAll("²", "^2")
    .replaceAll("³", "^3")
    .replaceAll("°", "deg")
    .replaceAll("Ohm", "Ω")
    .replaceAll("ohm", "Ω");
  if (/deg[CF]/.test(src))
    throw Error(tx("온도는 단위 환산에서 K로 바꾼 뒤 넣으세요."));
  const tokens = src.match(/[a-zA-ZµΩ]+|[()+/*^-]|\d+|[^\s]/gu) ?? [];
  let i = 0;
  const match = (v: string) => {
    if (tokens[i] === v) {
      i++;
      return true;
    }
    return false;
  };
  const product = (depth: number): Quantity => {
    if (depth > 12) throw Error(tx("단위의 중첩 괄호를 줄이세요."));
    let number = 1,
      d = blank(),
      first = true;
    while (i < tokens.length && tokens[i] !== ")") {
      let sign = 1;
      if (!first) {
        if (match("/")) sign = -1;
        else match("*");
      }
      let v: Quantity;
      if (match("(")) {
        v = product(depth + 1);
        if (!match(")")) throw Error(tx("단위의 닫는 괄호가 필요합니다."));
      } else {
        const name = tokens[i++];
        if (!name || !/^(?:[a-zA-ZµΩ]+|1)$/.test(name))
          throw Error(tx("단위 기호와 연산자를 확인하세요."));
        v = atom(name);
      }
      if (match("^")) {
        if (match("-")) sign *= -1;
        else match("+");
        const exp = tokens[i++];
        if (!/^\d{1,2}$/.test(exp))
          throw Error(tx("단위의 지수는 정수로 입력하세요."));
        sign *= +exp;
      }
      d = sum(d, v.d, sign);
      number *= v.number ** sign;
      if (
        !(number >= 1e-240 && number <= 1e240) ||
        d.some((x) => Math.abs(x) > 64)
      )
        throw Error(tx("단위의 크기나 지수 범위를 확인하세요."));
      first = false;
    }
    if (first) throw Error(tx("단위가 없으면 1을 입력하세요."));
    return { number, d };
  };
  const out = product(0);
  if (i !== tokens.length) throw Error(tx("단위의 괄호를 확인하세요."));
  return out;
}
const unitsOfConstants: Record<string, string> = {
  c0: "m/s",
  g0: "m/s^2",
  qe: "C",
  hp: "J s",
  kb: "J/K",
  na: "1/mol",
};
const same = (a: D, b: D, op: string) => {
  if (!unitless(sum(a, b, -1)))
    throw Error(
      tx("{0}에서 차원이 다릅니다. {1} ↔ {2}", op, formatDim(a), formatDim(b)),
    );
};
function dimensional(n: Node, env: Record<string, Quantity>): Quantity {
  if (n.op === "value") return { number: n.x, d: blank() };
  if (n.op === "name") {
    if (Object.hasOwn(env, n.key)) return env[n.key];
    return {
      number: constants[n.key],
      d: parseUnit(unitsOfConstants[n.key] ?? "1").d,
    };
  }
  const [a, b] = n.args.map((t) => dimensional(t, env)),
    k = n.key;
  let d = a.d;
  if (
    k === "+" ||
    k === "-" ||
    k === "min" ||
    k === "max" ||
    k === "hypot" ||
    k === "mod" ||
    k === "atan2"
  ) {
    same(a.d, b.d, k);
    if (k === "atan2") d = blank();
  } else if (k === "*" || k === "/") d = sum(a.d, b.d, k === "*" ? 1 : -1);
  else if (k === "^" || k === "pow" || k === "root") {
    if (!unitless(b.d) || (b.variable && !unitless(a.d)))
      throw Error(tx("차원이 있는 밑에는 고정된 무차원 지수가 필요합니다."));
    d = scale(a.d, k === "root" ? 1 / b.number : b.number);
  } else if (k === "sqrt" || k === "cbrt")
    d = scale(a.d, k === "sqrt" ? 0.5 : 1 / 3);
  else if (!["neg", "abs", "pct", "conj", "re", "im"].includes(k)) {
    if (!unitless(a.d) || (b && !unitless(b.d)))
      throw Error(tx("{0} 함수는 무차원 인수만 받습니다. 현재 {1}", k, formatDim(a.d)));
    d = blank();
  }
  if (d.some((v) => Math.abs(v) > 1e6)) throw Error(tx("차원 지수가 너무 큽니다."));
  const value = finite(
    realOp(k, a.number, b?.number),
    tx("수식 정의역과 단위를 확인하세요."),
  );
  return { number: value, d, variable: !!(a.variable || b?.variable) };
}
type Item = {
  name: string;
  symbol: string;
  input: number;
  u: number;
  d: D;
  number: number;
};
export function parseQuantities(raw: string): Item[] {
  const lines = raw.split(/[\n;؛]+/).filter((t) => t.trim()),
    used = new Set<string>();
  if (lines.length > 18)
    throw Error(tx("변수는 최대 18개입니다."));
  return lines.map((line, i) => {
    const m = /^\s*([a-zA-Z]+\d*)\s*=\s*(\S+)\s+(.+?)\s*$/.exec(
      line.replace(/±|\+\/-/g, " ± "),
    );
    if (!m)
      throw Error(
        tx("{0}행을 ‘l = 3.2 cm’처럼 변수, 값, 단위 순으로 입력하세요.", i + 1),
      );
    const name = m[1].toLowerCase(),
      symbol = m[3];
    if (
      name.length > 16 ||
      Object.hasOwn(constants, name) ||
      used.has(name) ||
      parse(name, [name]).op !== "name"
    )
      throw Error(tx("변수 이름이 상수, 함수 또는 앞선 변수와 겹칩니다. {0}", name));
    used.add(name);
    const err = /^(?:±|\+\/-)\s*(\S+)\s+(.+)$/.exec(symbol);
    const unit = err ? err[2].trim() : symbol;
    const v = parseUnit(unit);
    const u = err ? finite(scalar(err[1], tx("표준불확도"), 0) * v.number) : 0;
    const input = scalar(m[2], tx("변수 {0}", name));
    return {
      name,
      symbol: unit,
      input,
      u,
      number: finite(input * v.number),
      d: v.d,
    };
  });
}
export function evaluateQuantity(raw: string, items: Item[], dst: string) {
  const expr = parse(
    raw,
    items.map((v) => v.name),
  );
  const result = dimensional(
    expr,
    Object.fromEntries(items.map((t) => [t.name, { ...t, variable: true }])),
  );
  const dest = dst.trim() ? parseUnit(dst) : { number: 1, d: result.d };
  same(result.d, dest.d, tx("결과 단위"));
  const unit = formatDim(result.d);
  return {
    value: finite(result.number / dest.number),
    d: result.d,
    si: result.number,
    formula: tex(expr),
    target: dst.trim() || unit,
    unit,
  };
}
// RREF of the SI exponent matrix. Each free column supplies one null
// vector. Verify the residual before displaying a dimensionless group.
export function piGroups(items: Item[]) {
  const a = base.map((_, i) => items.map((t) => t.d[i])),
    pivot: number[] = [];
  let k = 0;
  for (let c = 0; c < items.length && k < a.length; c++) {
    let pick = k;
    for (let i = k + 1; i < a.length; i++)
      if (Math.abs(a[i][c]) > Math.abs(a[pick][c])) pick = i;
    if (Math.abs(a[pick][c]) < 1e-12) continue;
    [a[pick], a[k]] = [a[k], a[pick]];
    const f = a[k][c];
    a[k] = a[k].map((t) => t / f);
    for (let i = 0; i < a.length; i++)
      if (i !== k) {
        const scale = a[i][c];
        a[i] = a[i].map((v, j) => v - scale * a[k][j]);
      }
    k++;
    pivot.push(c);
  }
  const sets = [];
  for (let k = 0; k < items.length; k++)
    if (!pivot.includes(k)) {
      const alpha = items.map((_, i) => +(i === k));
      pivot.forEach(
        (t, j) => (alpha[t] = Math.abs(a[j][k]) < 1e-12 ? 0 : -a[j][k]),
      );
      const err = items.reduce((d, x, i) => sum(d, x.d, alpha[i]), blank());
      if (!unitless(err))
        throw Error(tx("차원행렬의 계산 오차가 큽니다. 단위 표기를 확인하세요."));
      const product = items.reduce((m, x, i) => m * x.number ** alpha[i], 1);
      const formula = items
        .map(({ name }, i) =>
          alpha[i] === 0
            ? ""
            : name + (alpha[i] === 1 ? "" : "^(" + fmt(alpha[i], 9) + ")"),
        )
        .filter(Boolean)
        .join(" × ");
      sets.push({
        alpha,
        formula,
        value: Number.isFinite(product) ? product : null,
      });
    }
  return { rank: pivot.length, sets };
}
