import { tx } from "../labels";
import { mathInput } from "../math/localNumber";
import Complex from "complex.js";
import {
  parse,
  type Node,
  realOp,
  compile,
  constants,
  tex,
} from "../math/expressions";
import { finite, fmt, engineering, integer } from "../math/numeric";
import { isScientific, scientific, type ScientificContext } from "../math/scientific";

export type Num = { re: number; im: number };
export const zero = { re: 0, im: 0 };
function ceval(tree: Node, ans: Num, deg: boolean): Complex {
  if (tree.op === "value") return new Complex(tree.x);
  if (tree.op === "name") {
    if (tree.key === "ans") return new Complex(ans.re, ans.im);
    if (tree.key === "i" || tree.key === "j") return Complex.I;
    return new Complex(constants[tree.key]);
  }
  const args = tree.args.map((t) => ceval(t, ans, deg));
  if (args.some((z) => !Number.isFinite(z.re) || !Number.isFinite(z.im)))
    throw Error(tx("연산 도중 유한하지 않은 값이 생겼습니다."));
  const [a, b] = args,
    k = tree.key,
    d = deg ? Math.PI / 180 : 1;
  switch (k) {
    case "+":
      return a.add(b);
    case "-":
      return a.sub(b);
    case "*":
      return a.mul(b);
    case "/":
      return a.div(b);
    case "neg":
      return a.neg();
    case "pct":
      return a.div(100);
    case "^":
    case "pow":
      return a.pow(b);
    case "arg":
      if (a.re === 0 && a.im === 0)
        throw Error(tx("0의 편각은 정의되지 않습니다."));
      return new Complex(a.arg() / d);
    case "abs":
      return new Complex(a.abs());
    case "re":
      return new Complex(a.re);
    case "im":
      return new Complex(a.im);
    case "conj":
      return a.conjugate();
    case "polar":
      if (a.im !== 0 || b.im !== 0 || a.re < 0)
        throw Error(tx("크기는 0 이상의 실수, 위상은 실수여야 합니다."));
      return new Complex(a.re * Math.cos(d * b.re), a.re * Math.sin(d * b.re));
    case "sqrt":
      return a.sqrt();
    case "cbrt":
      return a.pow(1 / 3);
    case "root":
      return a.pow(b.inverse());
    case "exp":
      return a.exp();
    case "ln":
      return a.log();
    case "log":
      if (b && b.re === 0 && b.im === 0) throw Error(tx("결과가 정의되지 않거나 계산 범위를 벗어납니다."));
      return a.log().div(b ? b.log() : Math.LN10);
    case "log10":
      return a.log().div(Math.LN10);
    case "log2":
      return a.log().div(Math.LN2);
    case "sin":
    case "cos":
    case "tan":
    case "cot":
    case "csc":
    case "sec":
      if (a.im === 0) return new Complex(realOp(k, a.re, 0, deg));
      return a.mul(d)[k]();
    case "sinc":
      return a.abs() === 0 ? Complex.ONE : a.mul(d).sin().div(a.mul(d));
    case "asin":
    case "acos":
    case "atan":
      return a[k]().div(d);
    case "sinh":
    case "cosh":
    case "tanh":
    case "asinh":
    case "acosh":
    case "atanh":
      return a[k]();
    default:
      if (a.im !== 0 || (b && b.im !== 0))
        throw Error(tx("{0}의 인수는 실수여야 합니다.", k));
      return new Complex(realOp(k, a.re, b?.re, deg));
  }
}
function usesAnswer(tree: Node): boolean {
  return tree.op === "name" ? tree.key === "ans" : tree.op === "call" && tree.args.some(usesAnswer);
}
export function calculate(
  raw: string,
  deg = false,
  complex = false,
  ans: Num = zero,
  context: ScientificContext = {},
) {
  if (isScientific(raw)) {
    if (complex) throw Error(tx("실수 모드에서 계산하세요."));
    const details = scientific(raw, deg, ans.im ? NaN : ans.re, context);
    const re = finite(details.value);
    return { re, im:0, magnitude:Math.abs(re),
      phase:re===0?undefined:re>0?0:deg?180:Math.PI, tex:details.tex, details };
  }
  const tree = parse(raw, complex ? ["i", "j", "ans"] : ["ans"]);
  if (!complex && ans.im !== 0 && usesAnswer(tree))
    throw Error(tx("이전 값은 복소수입니다."));
  const z: Num = complex
    ? ceval(tree, ans, deg)
    : { re: compile(tree, deg)({ ans: ans.re }), im: 0 };
  if (!(Number.isFinite(z.re) && Number.isFinite(z.im)))
    throw Error(tx("결과가 정의되지 않거나 계산 범위를 벗어납니다."));
  const magnitude = Math.hypot(z.re, z.im);
  return {
    re: z.re,
    im: z.im,
    magnitude,
    phase: magnitude
      ? Math.atan2(z.im, z.re) * (deg ? 180 / Math.PI : 1)
      : undefined,
    tex: tex(tree),
    details: undefined,
  };
}
export function renderNum(z: Num, mode = "auto", digits = 12) {
  const f = (n: number) =>
    mode === "eng"
      ? engineering(n, digits)
      : mode === "sci"
        ? n.toExponential(digits - 1)
        : fmt(n, digits);
  if (!z.im) return f(z.re);
  return (
    (z.re ? f(z.re) + (z.im < 0 ? " − " : " + ") : z.im < 0 ? "−" : "") +
    (Math.abs(z.im) === 1 ? "" : f(Math.abs(z.im))) +
    "i"
  );
}
export function literal(z: Num) {
  return String(z.re) + (z.im ? (z.im > 0 ? "+" : "") + z.im + "*i" : "");
}
export function radix(raw: string, base: number, width = 32, signed = false) {
  if (![2, 8, 10, 16].includes(base) || ![8, 16, 32, 64, 128].includes(width))
    throw Error(tx("진법과 비트 수를 선택하세요."));
  const input=mathInput(raw.trim()).replace(/^−/, "-");
  if(!/^[+-]?[a-fA-F0-9]+(?:_[a-fA-F0-9]+)*$/.test(input))
    throw Error(tx("선택한 진법에 맞춰 정수를 입력하세요. 0x 등의 접두사는 생략합니다."));
  const s = input.replaceAll("_", "").replace(/^\+/, "");
  const neg = s.startsWith("-"),
    digits = s.slice(neg ? 1 : 0);
  if (
    !digits ||
    digits.length > 180 ||
    ![...digits].every((k) => Number.isInteger(parseInt(k, base)))
  )
    throw Error(
      tx("선택한 진법에 맞춰 정수를 입력하세요. 0x 등의 접두사는 생략합니다."),
    );
  const n =
    BigInt(
      (base === 16 ? "0x" : base === 8 ? "0o" : base === 2 ? "0b" : "") +
        digits,
    ) * (neg ? -1n : 1n);
  const N = 2n ** BigInt(width),
    min = signed ? -N / 2n : 0n,
    max = signed && base === 10 ? N / 2n - 1n : N - 1n;
  if (n < min || n > max) throw Error(tx("{0}비트 범위를 벗어났습니다.", width));
  const u = BigInt.asUintN(width, n),
    i = BigInt.asIntN(width, n);
  return {
    unsigned: u.toString(),
    signed: i.toString(),
    hex: u
      .toString(16)
      .toUpperCase()
      .padStart(width / 4, "0"),
    oct: u.toString(8),
    bin: u.toString(2).padStart(width, "0"),
    inverse: BigInt.asUintN(width, ~u)
      .toString(16)
      .toUpperCase()
      .padStart(width / 4, "0"),
  };
}
export function bitValue(
  raw: string,
  base: number,
  width: number,
  signed: boolean,
  idx: number,
) {
  const bits = radix(raw, base, width, signed);
  const n = BigInt(bits.unsigned) ^ (1n << BigInt(integer(idx, 0, width - 1)));
  return (base === 10 && signed ? BigInt.asIntN(width, n) : n)
    .toString(base)
    .toUpperCase();
}
export const physicalConstants: [string, string, number, string, string][] = [
  ["c₀", "진공에서의 빛의 속력", constants.c0, "m/s", "정의값"],
  ["h", "플랑크 상수", constants.hp, "J s", "정의값"],
  ["ℏ", "환산 플랑크 상수", constants.hp / (2 * Math.PI), "J s", "h / 2π"],
  ["e", "기본 전하량", constants.qe, "C", "정의값"],
  ["Nₐ", "아보가드로 상수", constants.na, "1/mol", "정의값"],
  ["kᵦ", "볼츠만 상수", constants.kb, "J/K", "정의값"],
  ["R", "기체 상수", constants.na * constants.kb, "J/(mol K)", "Nₐ kᵦ"],
  ["F", "패러데이 상수", constants.na * constants.qe, "C/mol", "Nₐ e"],
  ["g₀", "표준 중력 가속도", constants.g0, "m/s²", "협약값"],
  ["mₑ", "전자 질량", 9.1093837139e-31, "kg", "2.8e-40"],
  ["mₚ", "양성자 질량", 1.67262192595e-27, "kg", "5.2e-37"],
  ["u", "원자 질량 상수", 1.66053906892e-27, "kg", "5.2e-37"],
  ["G", "뉴턴 중력 상수", 6.6743e-11, "m³/(kg s²)", "1.5e-15"],
  ["ε₀", "진공 유전율", 8.8541878188e-12, "F/m", "1.4e-21"],
  ["μ₀", "진공 투자율", 1.25663706127e-6, "N/A²", "2.0e-16"],
];
type Units = Record<string, number | [number, number]>;
const g = 9.80665,
  ft = 0.3048,
  lb = 0.45359237,
  psi = (lb * g) / 0.0254 ** 2;
export const units: Record<string, Units> = {
  길이: {
    m: 1,
    km: 1e3,
    cm: 1e-2,
    mm: 1e-3,
    µm: 1e-6,
    nm: 1e-9,
    Å: 1e-10,
    pm: 1e-12,
    in: 0.0254,
    ft,
    yd: 0.9144,
    mi: 1609.344,
    nmi: 1852,
    au: 149597870700,
    광년: constants.c0 * 365.25 * 86400,
  },
  넓이: {
    "m²": 1,
    "km²": 1e6,
    "cm²": 1e-4,
    "mm²": 1e-6,
    "in²": 0.0254 ** 2,
    "ft²": ft ** 2,
    ha: 1e4,
  },
  부피: {
    "m³": 1,
    "cm³": 1e-6,
    "mm³": 1e-9,
    L: 0.001,
    mL: 1e-6,
    µL: 1e-9,
    "gal (US)": 0.003785411784,
    "gal (UK)": 0.00454609,
    "ft³": ft ** 3,
  },
  질량: {
    kg: 1,
    g: 1e-3,
    mg: 1e-6,
    µg: 1e-9,
    t: 1e3,
    lb,
    oz: lb / 16,
    u: 1.66053906892e-27,
  },
  밀도: { "kg/m³": 1, "g/cm³": 1e3, "g/L": 1, "lb/ft³": lb / ft ** 3 },
  "압력과 응력": {
    Pa: 1,
    hPa: 100,
    kPa: 1e3,
    MPa: 1e6,
    GPa: 1e9,
    bar: 1e5,
    mbar: 100,
    atm: 101325,
    Torr: 101325 / 760,
    psi,
    ksi: psi * 1000,
    "N/mm²": 1e6,
    "kgf/cm²": g * 10000,
  },
  힘: { N: 1, kN: 1e3, mN: 1e-3, µN: 1e-6, kgf: g, lbf: lb * g, dyn: 1e-5 },
  토크: {
    "N m": 1,
    "N cm": 0.01,
    "N mm": 0.001,
    "lbf ft": lb * g * ft,
    "kgf m": g,
  },
  에너지: {
    J: 1,
    kJ: 1e3,
    MJ: 1e6,
    mJ: 0.001,
    eV: constants.qe,
    keV: 1e3 * constants.qe,
    MeV: 1e6 * constants.qe,
    "cal (열화학)": 4.184,
    "kcal (열화학)": 4184,
    Wh: 3600,
    kWh: 3.6e6,
    erg: 1e-7,
  },
  일률: {
    W: 1,
    mW: 1e-3,
    µW: 1e-6,
    kW: 1e3,
    MW: 1e6,
    PS: 75 * g,
    "hp (기계)": 550 * ft * lb * g,
  },
  온도: {
    K: 1,
    "°C": [1, 273.15],
    "°F": [5 / 9, (459.67 * 5) / 9],
    "°R": 5 / 9,
  },
  "온도 차이": { ΔK: 1, "Δ°C": 1, "Δ°F": 5 / 9 },
  시간: {
    s: 1,
    ms: 1e-3,
    µs: 1e-6,
    ns: 1e-9,
    ps: 1e-12,
    min: 60,
    h: 3600,
    d: 86400,
  },
  "주파수와 각속도": {
    Hz: 1,
    kHz: 1e3,
    MHz: 1e6,
    GHz: 1e9,
    THz: 1e12,
    rpm: 1 / 60,
    "rad/s": 1 / (2 * Math.PI),
  },
  각도: {
    rad: 1,
    "°": Math.PI / 180,
    "′": Math.PI / 10800,
    "″": Math.PI / 648000,
    gon: Math.PI / 200,
    turn: 2 * Math.PI,
  },
  속력: {
    "m/s": 1,
    "cm/s": 0.01,
    "km/h": 1 / 3.6,
    mph: 1609.344 / 3600,
    kn: 1852 / 3600,
    "ft/s": ft,
    c: constants.c0,
  },
  동점도: { "m²/s": 1, "mm²/s": 1e-6, St: 1e-4, cSt: 1e-6 },
  점도: { "Pa s": 1, "mPa s": 1e-3, P: 0.1, cP: 0.001 },
  "부피 유량": {
    "m³/s": 1,
    "m³/h": 1 / 3600,
    "L/s": 0.001,
    "L/min": 0.001 / 60,
    "gal/min (US)": 0.003785411784 / 60,
  },
  음압: { Pa: 1, mPa: 0.001, µPa: 1e-6, "dyn/cm²": 0.1 },
  데이터: {
    bit: 1,
    B: 8,
    kB: 8e3,
    MB: 8e6,
    GB: 8e9,
    KiB: 8 * 1024,
    MiB: 8 * 1024 ** 2,
    GiB: 8 * 1024 ** 3,
  },
};
export function convert(group: string, from: string, to: string, x: number) {
  const u = units[group];
  if (!u || !Object.hasOwn(u, from) || !Object.hasOwn(u, to))
    throw Error(tx("단위를 선택하세요."));
  const pair = (f: Units[string]) => (typeof f === "number" ? [f, 0] : f);
  const [a, b] = pair(u[from]),
    [c, d] = pair(u[to]);
  const base = a * x + b;
  if (group === "온도" && base < -1e-10) throw Error(tx("절대영도 미만입니다."));
  const v = finite((base - d) / c);
  return Math.abs(base - d) <
    Number.EPSILON * Math.max(Math.abs(base), Math.abs(d), Math.abs(b)) * 2
    ? 0
    : v;
}
export function decibel(x: number, src: string, R: number) {
  if (!["dBm", "dBW", "W", "mW", "V", "dBV", "dBu"].includes(src) || !(R > 0) || !Number.isFinite(R))
    throw Error(tx("단위와 실수 저항을 확인하세요."));
  const W =
    src === "dBm"
      ? 10 ** ((x - 30) / 10)
      : src === "dBW"
        ? 10 ** (x / 10)
        : src === "W"
          ? x
          : src === "mW"
            ? x / 1000
            : ((src === "V"
                ? x
                : (src === "dBu" ? Math.sqrt(0.6) : 1) * 10 ** (x / 20)) / Math.sqrt(R)) ** 2;
  if (!(W > 0) || !Number.isFinite(W) || (x <= 0 && src === "V"))
    throw Error(tx("전력과 RMS 전압은 양수여야 합니다."));
  const V = finite(Math.sqrt(W) * Math.sqrt(R));
  return {
    W,
    mW: finite(W * 1e3),
    V,
    dBm: 10 * Math.log10(W) + 30,
    dBW: 10 * Math.log10(W),
    dBV: 20 * Math.log10(V),
    dBu: 20 * Math.log10(V / Math.sqrt(0.6)),
  };
}
